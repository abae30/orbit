import { type Color, type DataTexture, FrontSide, MeshStandardMaterial, Vector2, Vector3, Vector4 } from "three";
import { MARBLE_RADIUS } from "../dimensions";
import { CELL_WIDTH, MARGIN, SPREAD, digitTexture } from "./numerals";

/** What all the track's materials share. */
export interface Surroundings {
  /** The marble's centre, in the room. */
  marble: { value: Vector3 };
  digits: { value: DataTexture };
  /** How often the shadow map is read for each pixel. Fewer leaves more grain in soft shadows. */
  shadowSamples: { value: number };
}

export function createSurroundings(): Surroundings {
  return { marble: { value: new Vector3(0, 1000, 0) }, digits: { value: digitTexture() }, shadowSamples: { value: 1 } };
}

export interface PlasticOptions {
  color: Color;
  /** Printed on the running surface, and in what color. `along` is where, as in the `strip` attribute. */
  number?: { value: number; along: number; size: number; ink: Color } | null;
  /** Where the piece starts and ends, by the `strip` attribute. */
  from: number;
  to: number;
  /** Whether another section begins right at its start and end. */
  seams: readonly [boolean, boolean];
  metal?: boolean;
}

export interface Plastic extends MeshStandardMaterial {
  /**
   * How solid the pieces at either end are, from 0 to 1. A faded piece meets a
   * solid one gradually, and not at a hard edge.
   */
  neighbours: Vector2;
}

const VARYINGS = /* glsl */ `
  varying vec4 vStrip;
  varying vec4 vSeen;
  varying vec3 vOwn;
`;

const DECLARATIONS = /* glsl */ `
  ${VARYINGS}
  uniform vec3 marble;
  uniform sampler2D digits;
  /** Tens, or -1 for none; ones, or -1 for no number; place along the track; height. */
  uniform vec4 number;
  uniform vec3 ink;
  uniform vec3 solidColor;
  uniform vec2 extent;
  uniform vec2 neighbours;
  uniform vec2 seams;
  #define SPREAD ${SPREAD.toFixed(3)}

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

  /** How far inside a digit's stroke a spot is, in digit heights. The digit is centred and 1 high. */
  float digit(float which, vec2 at) {
    vec2 cell = vec2(at.x / ${(CELL_WIDTH / (1 - 2 * MARGIN)).toFixed(4)}, at.y * ${(1 - 2 * MARGIN).toFixed(4)}) + 0.5;
    vec2 inCell = step(vec2(0.01), cell) * step(cell, vec2(0.99));
    float stored = textureLod(digits, vec2((which + cell.x) / 10.0, cell.y), 0.0).r;
    return (stored * inCell.x * inCell.y * step(0.0, which) - 0.5) * 2.0 * SPREAD;
  }

  /** How far inside the number a spot is, in centimetres. */
  float inNumber() {
    vec2 at = vec2(vStrip.y - number.z, -vStrip.x) / number.w;
    float apart = number.x < 0.0 ? 0.0 : 0.36;
    float inside = max(digit(number.y, at - vec2(apart, 0.0)), digit(number.x, at + vec2(apart, 0.0)));
    // Only on the running surface.
    return mix(-SPREAD, inside, step(0.98, vStrip.z)) * number.w;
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
  float number_ = inNumber();
  float soft = clamp(fwidth(number_), 0.004, 0.05);
  float inked = smoothstep(-0.5 * soft, 0.5 * soft, number_);
  {
    // Where a faded piece meets a solid one, it becomes as solid.
    vec2 near = 1.0 - smoothstep(0.0, 0.42, vec2(vStrip.y - extent.x, extent.y - vStrip.y));
    float solid = max(near.x * neighbours.x, near.y * neighbours.y);
    diffuseColor = mix(diffuseColor, vec4(solidColor, 1.0), solid);
    totalEmissiveRadiance *= 1.0 - solid;
  }
  // Pigment is never spread perfectly evenly.
  diffuseColor.rgb *= 0.985 + 0.03 * noise(vOwn * 1.1);
  // The hairline where two sections meet.
  vec2 fromSeam = vec2(vStrip.y - extent.x, extent.y - vStrip.y) + 10.0 * (1.0 - seams);
  float seam = 1.0 - smoothstep(0.012, 0.03, min(fromSeam.x, fromSeam.y));
  diffuseColor.rgb *= 1.0 - 0.6 * seam;
  diffuseColor.rgb = mix(diffuseColor.rgb, ink, inked);
  totalEmissiveRadiance *= mix(vec3(1.0), ink, inked);
`;

const ROUGHNESS = /* glsl */ `
  float grain = noise(vOwn * 24.0);
  // Handled plastic is polished in some places and dull in others.
  roughnessFactor += 0.11 * (noise(vOwn * 1.7 + 3.0) - 0.5) + 0.07 * (grain - 0.5) + 0.12 * inked;
  // A highlight along a rim is thinner than a pixel, and would break up into dashes.
  roughnessFactor += 0.22 * smoothstep(0.0, 0.02, fwidth(vStrip.z));
`;

const RELIEF = /* glsl */ `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  faced = smoothstep(0.0, 0.22, dot(normal, directionalLights[0].direction));
  #endif
  {
    // Fine texture from the mould fades out where it is too small to see.
    float pixel = length(fwidth(vOwn));
    float height = 0.0011 * grain * (1.0 - smoothstep(0.02, 0.05, pixel));
    height += 0.0035 * noise(vOwn * 3.1);
    // The line around the edges where the two halves of the mould met.
    height += 0.006 * exp(-pow(vStrip.z / 0.13, 2.0)) * step(0.05, vStrip.w);
    // Numbers are pressed into the plastic.
    height -= 0.012 * smoothstep(-0.02, 0.02, number_);
    normal = raised(normal, height);
  }
`;

const LIGHT = /* glsl */ `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  if (metalness < 0.5) {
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
 * Its geometry needs the attributes `strip` and `seen`.
 */
export function createPlastic(
  surroundings: Surroundings,
  { color, number, from, to, seams, metal = false }: PlasticOptions,
): Plastic {
  const material = new MeshStandardMaterial({
    color,
    roughness: metal ? 0.28 : 0.25,
    metalness: metal ? 1 : 0,
    // The back sides would include the hidden ends of each piece.
    shadowSide: FrontSide,
  });
  const neighbours = new Vector2();
  const tens = number && number.value > 9 ? Math.floor(number.value / 10) : -1;
  const uniforms = {
    ...surroundings,
    number: {
      value: number ? new Vector4(tens, number.value % 10, number.along, number.size) : new Vector4(-1, -1, 0, 1),
    },
    ink: { value: number?.ink ?? color },
    solidColor: { value: color.clone() },
    extent: { value: new Vector2(from, to) },
    neighbours: { value: neighbours },
    seams: { value: new Vector2(...seams.map(Number)) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 strip;\nattribute vec4 seen;\n${VARYINGS}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStrip = strip;\nvSeen = seen;\nvOwn = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${DECLARATIONS}\n${SOFT_SHADOW}\nvoid main() {`)
      .replace("#include <color_fragment>", COLORING)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${ROUGHNESS}`)
      .replace("#include <normal_fragment_maps>", RELIEF)
      .replace("#include <aomap_fragment>", LIGHT + SHADE);
  };
  return Object.assign(material, { neighbours });
}
