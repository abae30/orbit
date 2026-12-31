import {
  type Color,
  CustomBlending,
  DataTexture,
  FloatType,
  FrontSide,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  SrcAlphaFactor,
  Vector3,
} from "three";
import { MARBLE_RADIUS } from "../dimensions";
import { CLEARNESS, SEE_THROUGH, type SeeThroughUniforms } from "./see-through";

/** What the track's material is told from frame to frame. */
export interface Surroundings extends SeeThroughUniforms {
  /** The marble's centre, in the room. */
  marble: { value: Vector3 };
  /** How often the shadow map is read for each pixel. Fewer leaves more grain in soft shadows. */
  shadowSamples: { value: number };
}

export function createSurroundings(): Surroundings {
  return {
    marble: { value: new Vector3(0, 1000, 0) },
    inFront: { value: new Vector3() },
    shadowSamples: { value: 1 },
  };
}

/** How one piece of the track differs from the others. They all share one material, so any can share a mesh. */
export interface Finish {
  color: Color;
  /** Where the piece starts and ends, by the `strip` attribute. */
  from: number;
  to: number;
  /** Whether another section begins right at its start and end. */
  seams: readonly [boolean, boolean];
  metal?: boolean;
}

/** Texels that describe one piece. */
const TEXELS = 2;

/** One row for each piece: color and metal; the seams' places. */
function finishTexture(finishes: readonly Finish[]): DataTexture {
  const texels = finishes.flatMap(({ color, from, to, seams, metal }) => [
    ...color.toArray(), metal ? 1 : 0,
    // A seam too far off to see is none.
    0, 0, seams[0] ? from : from - 1000, seams[1] ? to : to + 1000,
  ]);
  const texture = new DataTexture(new Float32Array(texels), TEXELS, finishes.length, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

const VARYINGS = /* glsl */ `
  varying vec4 vStrip;
  varying vec4 vSeen;
  varying vec3 vOwn;
  flat varying vec4 vColor_;
  flat varying vec2 vExtent;
`;

const VERTEX_DECLARATIONS = /* glsl */ `
  attribute vec4 strip;
  attribute vec4 seen;
  /** Which piece it belongs to, as a row of the texture below. */
  attribute float piece;
  uniform highp sampler2D finishes;
  ${VARYINGS}
`;

const VERTEX = /* glsl */ `
  vStrip = strip;
  vSeen = seen;
  vOwn = position;
  {
    int row = int(piece + 0.5);
    vColor_ = texelFetch(finishes, ivec2(0, row), 0);
    vExtent = texelFetch(finishes, ivec2(1, row), 0).zw;
  }
`;

const DECLARATIONS = /* glsl */ `
  ${VARYINGS}
  uniform vec3 marble;
  uniform vec3 inFront;
  ${CLEARNESS}

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  /** Turns the normal by how a height in centimetres changes from pixel to pixel. */
  vec3 raised(vec3 normal, float height) {
    vec3 dx = dFdx(-vViewPosition);
    vec3 dy = dFdy(-vViewPosition);
    vec3 r1 = cross(dy, normal);
    vec3 r2 = cross(normal, dx);
    float det = dot(dx, r1);
    vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
    return normalize(abs(det) * normal - slope);
  }
`;

/**
 * Shadows from a broad light, which are crisp where something touches and softer
 * the further off it is. Stands in for three's own, which are equally soft everywhere.
 */
const SOFT_SHADOW = /* glsl */ `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  uniform int shadowSamples;

  float softShadow(sampler2DShadow map, vec2 size, float intensity, float bias, float radius, vec4 coord) {
    vec3 at = coord.xyz / coord.w;
    at.z += bias;
    if (any(lessThan(at.xy, vec2(0.0))) || any(greaterThan(at.xy, vec2(1.0))) || at.z > 1.0) return 1.0;
    // Follow the slope of the surface itself, or it would shade itself where the light grazes it.
    vec3 dx = dFdx(coord.xyz);
    vec3 dy = dFdy(coord.xyz);
    float area = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = vec2(dx.z * dy.y - dy.z * dx.y, dy.z * dx.x - dx.z * dy.x) * sign(area) / max(abs(area), 1e-12);
    slope *= min(1.0, 5.0 / max(length(slope), 1e-6));
    float turn = interleavedGradientNoise(gl_FragCoord.xy) * PI2;
    // What still hides the light from a spot this much nearer to it is at least as far away.
    float away = 0.0;
    float weight = 0.0;
    for (int i = 0; i < 6; i++) {
      float step_ = float(i + 1) / 6.0;
      vec2 aside = vogelDiskSample(i, 6, turn) * (0.004 + 0.02 * step_);
      float blocked = 1.0 - texture(map, vec3(at.xy + aside, at.z + min(dot(aside, slope), 0.0) - 0.24 * step_ * step_));
      away += blocked * 0.24 * step_ * step_;
      weight += blocked;
    }
    float spread = clamp((weight > 0.0 ? away / weight : 0.0) * 0.2, 0.002, 0.015);
    float lit = 0.0;
    for (int i = 0; i < shadowSamples; i++) {
      vec2 aside = vogelDiskSample(i, shadowSamples, turn) * spread;
      lit += texture(map, vec3(at.xy + aside, at.z + dot(aside, slope) - spread * 0.05));
    }
    return mix(1.0, lit / float(shadowSamples), intensity);
  }

  /** From 0 where the surface turns away from the light to 1 where it clearly faces it. */
  float faced = 1.0;
  /** The share of the light that reaches this spot, once looked up. */
  float inLight = 0.0;

  /** Without the share above, light would glint along the rims through gaps in the shadow map. */
  float facedShadow(sampler2DShadow map, vec2 size, float intensity, float bias, float radius, vec4 coord) {
    if (faced <= 0.0) return 0.0;
    inLight = softShadow(map, size, intensity, bias, radius, coord);
    return faced * inLight;
  }
  #define getShadow facedShadow
  #endif
`;

const COLORING = /* glsl */ `
  diffuseColor.rgb = vColor_.rgb;
  // Pigment is never spread perfectly evenly.
  diffuseColor.rgb *= 0.985 + 0.03 * noise(vOwn * 1.1);
  // The hairline where two sections meet.
  vec2 fromSeam = vec2(vStrip.y - vExtent.x, vExtent.y - vStrip.y);
  float seam = 1.0 - smoothstep(0.012, 0.03, min(fromSeam.x, fromSeam.y));
  diffuseColor.rgb *= 1.0 - 0.6 * seam;
  ${SEE_THROUGH}
`;

const ROUGHNESS = /* glsl */ `
  roughnessFactor += 0.03 * vColor_.a;
  // Handled plastic is polished in some places and dull in others.
  roughnessFactor += 0.11 * (noise(vOwn * 1.7 + 3.0) - 0.5);
  // A highlight along a rim is thinner than a pixel, and would break up into dashes.
  roughnessFactor += 0.22 * smoothstep(0.0, 0.02, fwidth(vStrip.z));
`;

const RELIEF = /* glsl */ `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  faced = smoothstep(0.0, 0.22, dot(normal, directionalLights[0].direction));
  #endif
  {
    // Only broad unevenness: anything finer breaks highlights up into grain.
    float height = 0.0035 * noise(vOwn * 3.1);
    // The line around the edges where the two halves of the mould met.
    height += 0.006 * exp(-pow(vStrip.z / 0.13, 2.0)) * step(0.05, vStrip.w);
    normal = raised(normal, height);
  }
`;

const LIGHT = /* glsl */ `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  if (vColor_.a < 0.5) {
    // Light that enters the other side and comes out through this one. The shadow is
    // looked up nearer the light, past the thickness of the plastic itself.
    vec3 towards = directionalLights[0].direction;
    float facing = dot(geometryNormal, towards);
    // Where the light falls straight on, both are the same, so save looking twice.
    float through = facing > 0.45 ? inLight : softShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0,
      directionalLightShadows[0].shadowBias - 0.022, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    float thin = exp(-2.2 * vStrip.w) * (1.0 + 0.7 * (1.0 - abs(vStrip.z)));
    // Plastic holds on to some of the light, which makes its color deeper.
    vec3 inner = diffuseColor.rgb * mix(vec3(1.0), diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b), 0.75);
    vec3 key = directionalLights[0].color * RECIPROCAL_PI;
    // Some also spreads sideways, past the edge of the shade.
    float wrapped = max(0.0, (facing + 0.35) / 1.35) - max(0.0, facing);
    reflectedLight.directDiffuse += inner * key * through * (0.75 * thin * max(0.0, -facing) + 0.55 * wrapped);
    reflectedLight.indirectDiffuse += inner * RECIPROCAL_PI * getIBLIrradiance(-geometryNormal) * 0.3 * thin * vSeen.a;
  }
  #endif
`;

const SHADE = /* glsl */ `
  {
    vec3 to = (viewMatrix * vec4(marble, 1.0)).xyz + vViewPosition;
    float far = max(length(to), ${MARBLE_RADIUS.toFixed(3)});
    float hidden = max(0.0, dot(geometryNormal, to / far)) * ${(MARBLE_RADIUS ** 2).toFixed(4)} / (far * far);
    float open = vSeen.a * (1.0 - 0.9 * hidden);
    vec3 fromRoom = reflectedLight.indirectDiffuse * mix(open, 1.0, 0.06);
    // Light that the plastic around this spot sends back to it, in its own color.
    vec3 fromTrack = diffuseColor.rgb * RECIPROCAL_PI * vSeen.rgb * (irradiance * 0.45 + 0.35);
    reflectedLight.indirectDiffuse = fromRoom + fromTrack * (1.0 - hidden);
    reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), open, material.roughness);
  }
`;

/**
 * Moulded plastic. It stays opaque to the renderer, or it would vanish inside the
 * shell, and adds what makes thin plastic look like itself: light glowing through
 * it, soft shade and borrowed color between its pieces, and fine unevenness.
 * Its geometry needs the attributes `strip`, `seen` and `piece`, the last being an
 * index into `finishes`.
 */
export function createPlastic(surroundings: Surroundings, finishes: readonly Finish[]): Plastics {
  const uniforms = { ...surroundings, finishes: { value: finishTexture(finishes) } };
  return {
    whole: plastic(uniforms),
    solid: plastic(uniforms, 1),
    clear: plastic(uniforms, 2),
  };
}

/** One plastic in three parts: all of it as solid, or what is solid and what is clear with a window for the marble. */
export interface Plastics {
  whole: MeshStandardMaterial;
  solid: MeshStandardMaterial;
  clear: MeshStandardMaterial;
}

function plastic(uniforms: Record<string, { value: unknown }>, pass?: 1 | 2): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    roughness: 0.25,
    // The back sides would include the hidden ends of each piece.
    shadowSide: FrontSide,
  });
  // Part of what tells one compiled shader from another.
  if (pass) material.defines = { ...material.defines, PASS_: pass };
  if (pass === 2) {
    // Never `transparent`, or it would vanish where it is seen through the shell.
    material.blending = CustomBlending;
    material.blendSrc = SrcAlphaFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    material.blendSrcAlpha = OneFactor;
    material.blendDstAlpha = OneMinusSrcAlphaFactor;
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_DECLARATIONS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${DECLARATIONS}\n${SOFT_SHADOW}\nvoid main() {`)
      .replace("#include <color_fragment>", COLORING)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${ROUGHNESS}`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vColor_.a;")
      .replace("#include <normal_fragment_maps>", RELIEF)
      .replace("#include <aomap_fragment>", LIGHT + SHADE);
  };
  return material;
}
