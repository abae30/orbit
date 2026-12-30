import {
  BackSide,
  type CubeTexture,
  CustomBlending,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  OneFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  ZeroFactor,
} from "three";
import { SHELL_RADIUS } from "../dimensions";
import { scratchTexture } from "./scratches";

/** Thickness of the plastic. The marble touches its inside, at SHELL_RADIUS. */
const WALL = 0.28;
/** The outside of the shell. */
export const OUTER_RADIUS = SHELL_RADIUS + WALL;

/** Where the two halves meet: a raised lip on each, with a fine groove between. */
const LIP = { height: 0.11, halfWidth: 0.14, groove: 0.05 };

const OPTICS = /* glsl */ `
  #define INDEX 1.5
  #define INSIDE ${SHELL_RADIUS.toFixed(4)}
  #define OUTSIDE ${OUTER_RADIUS.toFixed(4)}
  uniform samplerCube studio;

  vec3 studioLight(vec3 direction, float level) {
    return textureLod(studio, direction, level).rgb;
  }

  /** Share of unpolarized light reflected where it passes between air and plastic. */
  float reflected(float cosIn, float from, float to) {
    cosIn = clamp(cosIn, 0.0, 1.0);
    float sinOut = from / to * sqrt(1.0 - cosIn * cosIn);
    if (sinOut >= 1.0) return 1.0;
    float cosOut = sqrt(1.0 - sinOut * sinOut);
    float s = (from * cosIn - to * cosOut) / (from * cosIn + to * cosOut);
    float p = (from * cosOut - to * cosIn) / (from * cosOut + to * cosIn);
    return 0.5 * (s * s + p * p);
  }

  /** Where a ray inside the plastic heads once it has left through the outside. */
  vec3 leaving(vec3 point, vec3 direction) {
    float along = dot(point, direction);
    vec3 exit = point + direction * (sqrt(max(0.0, along * along - dot(point, point) + OUTSIDE * OUTSIDE)) - along);
    vec3 outward = normalize(exit);
    vec3 free = refract(direction, -outward, INDEX);
    if (dot(free, free) > 0.0) return free;
    // The moulding's unevenness makes a few rays at the rim a hair too flat to leave. They skim off.
    float steep = dot(direction, outward);
    return steep > 0.7 ? normalize(direction - steep * outward) : direction;
  }
`;

/**
 * The shell's true shape: a sphere with the lip raised around its equator.
 */
const SHAPE = /* glsl */ `
  /** Height of the lip at a distance along the surface from the join. */
  float raised(float distance) {
    return ${LIP.height.toFixed(4)} * smoothstep(${(LIP.halfWidth * 1.5).toFixed(4)}, ${(LIP.halfWidth * 0.7).toFixed(4)}, abs(distance));
  }

  float lip(float distance) {
    float groove = distance / 0.034;
    return raised(distance) - ${LIP.groove.toFixed(4)} * exp(-groove * groove);
  }

  float fromJoin(vec3 local) {
    return ${OUTER_RADIUS.toFixed(4)} * atan(local.y, length(local.xz));
  }

  /** Which way the surface faces at a point, taking the lip's slope from 'distance'. */
  vec3 shapeNormal(vec3 local, float distance) {
    float slope = (lip(distance + 0.004) - lip(distance - 0.004)) / 0.008;
    vec3 outward = normalize(local);
    float flat_ = max(length(outward.xz), 1e-4);
    vec3 north = vec3(-outward.y * outward.xz / flat_, flat_).xzy;
    return normalize(outward - slope * north);
  }
`;

const VERTEX = /* glsl */ `
  ${SHAPE}
  varying vec3 vPoint;
  varying vec3 vLocal;
  varying vec2 vMap;
  varying vec3 vCentre;
  varying mat3 vTurn;
  void main() {
    // The groove is only shaded: cut into the shape, it is a hairline that breaks up into dashes edge-on.
    vLocal = position + normalize(position) * raised(fromJoin(position));
    vMap = uv;
    vCentre = modelMatrix[3].xyz;
    vec4 world = modelMatrix * vec4(vLocal, 1.0);
    vPoint = world.xyz - vCentre;
    vTurn = mat3(modelMatrix);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const VARYINGS = /* glsl */ `
  ${SHAPE}
  varying vec3 vPoint;
  varying vec3 vLocal;
  varying vec2 vMap;
  varying vec3 vCentre;
  varying mat3 vTurn;

  /** Moulded plastic is never perfectly even, which makes reflections waver. */
  vec3 uneven(vec3 p) {
    return 0.002 * vec3(
      sin(p.y * 0.9 + 1.7 * sin(p.z * 0.43)) + 0.5 * sin(p.z * 1.7 + p.x),
      sin(p.z * 0.8 + 1.3 * sin(p.x * 0.51)) + 0.5 * sin(p.x * 1.9 + p.y),
      sin(p.x * 0.7 + 1.9 * sin(p.y * 0.37)) + 0.5 * sin(p.y * 1.6 + p.z)
    );
  }

  /** What one ray sees. 'blur' is the mip level that suits how fast the surface turns. */
  vec4 look(vec3 ray, vec3 normal, float blur);

  /**
   * What one pixel sees. The lip is only a few pixels wide and turns sharply
   * within each, so there a pixel is the average of several rays across it.
   * With only one, the lip breaks up into dashes.
   */
  vec4 lookAcrossPixel() {
    vec3 ray = normalize(vPoint + vCentre - cameraPosition);
    float distance = fromJoin(vLocal);
    // At the very rim the estimate of a pixel's width runs away.
    float width = min(fwidth(distance), ${(LIP.halfWidth).toFixed(4)});
    bool onLip = abs(distance) < ${(LIP.halfWidth * 1.5).toFixed(4)} + width;
    int count = onLip ? 16 : 1;
    float part = width / float(count);
    vec4 sum = vec4(0.0);
    vec3 before = shapeNormal(vLocal, distance - 0.5 * width);
    for (int i = 0; i < count; i++) {
      vec3 after = shapeNormal(vLocal, distance - 0.5 * width + float(i + 1) * part);
      float blur = clamp(log2(length(after - before) * 512.0 + 1e-6), 0.0, 5.0);
      sum += look(ray, normalize(normalize(vTurn * (before + after)) + uneven(vLocal)), blur);
      before = after;
    }
    return sum / float(count);
  }
`;

/**
 * The near side. It follows each ray through both surfaces of the plastic, so
 * the wall shows as a bright and dark band at the edge and what is inside is
 * bent more and more towards it. It draws over three's own picture of
 * everything solid (the transmission buffer), which holds only opaque objects.
 */
const FRONT = /* glsl */ `
  ${OPTICS}
  ${VARYINGS}
  uniform sampler2D transmissionSamplerMap;
  uniform sampler2D scratches;
  uniform mat4 projectionMatrix;

  #include <common>
  #include <dithering_pars_fragment>

  /** How much 'slant' below changes from one pixel to the next. */
  float softness;

  vec3 withinShell(vec3 point, vec3 direction, float blur) {
    // Aim at what lies half way through, where the ray passes nearest the centre.
    vec3 aim = point + direction * max(-dot(point, direction), 0.0);
    vec4 screen = projectionMatrix * viewMatrix * vec4(aim + vCentre, 1.0);
    return textureLod(transmissionSamplerMap, screen.xy / screen.w * 0.5 + 0.5, min(blur, 4.0)).rgb;
  }

  vec4 look(vec3 ray, vec3 normal, float blur) {
    float facing = max(dot(-ray, normal), 0.0);
    float first = reflected(facing, 1.0, INDEX);
    vec3 mirrored = reflect(ray, normal);

    vec3 bent = refract(ray, normal, 1.0 / INDEX);
    float along = dot(vPoint, bent);
    float reach = along * along - dot(vPoint, vPoint) + INSIDE * INSIDE;
    vec3 through;
    float path;
    if (reach <= 0.0) {
      // Only the lip is thick enough to be crossed without meeting the inside.
      path = -2.0 * along;
      through = studioLight(leaving(vPoint, bent), blur);
    } else {
      path = -along - sqrt(reach);
      vec3 point = vPoint + bent * path;
      vec3 inner = normalize(normalize(point) + 0.3 * uneven(vLocal * 1.3 + 4.0));
      float onto = dot(-bent, inner);
      float second = reflected(onto, INDEX, 1.0);
      // Past this angle no light gets inside. Soften the change over a pixel or two.
      float slant = INDEX * sqrt(max(0.0, 1.0 - onto * onto));
      second = max(second, smoothstep(1.0 - 2.0 * softness, 1.0, slant));
      through = second * studioLight(leaving(point, reflect(bent, inner)), blur);
      if (second < 1.0) through += (1.0 - second) * withinShell(point, refract(bent, inner, INDEX), blur);
    }
    through *= exp(-path * vec3(0.045, 0.028, 0.024));
    vec3 color = first * studioLight(mirrored, blur) + (1.0 - first) * through;

    // A scratch scatters light from all around, most of all near a highlight.
    vec3 scattered = 0.55 * studioLight(normal, 7.0) + 0.5 * studioLight(mirrored, 5.0);
    color = mix(color, scattered, 0.42 * texture2D(scratches, vMap).r);
    return vec4(color, 1.0);
  }

  void main() {
    softness = fwidth(length(cross(vPoint, normalize(vPoint + vCentre - cameraPosition)))) / INSIDE;
    gl_FragColor = lookAcrossPixel();
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }
`;

/**
 * The far side, seen through the near one. It dims what is behind it and adds
 * its own reflections, which a hollow surface turns upside down.
 */
const BACK = /* glsl */ `
  ${OPTICS}
  ${VARYINGS}

  vec4 look(vec3 ray, vec3 normal, float blur) {
    float facing = max(dot(ray, normal), 0.0);
    float surface = reflected(facing, 1.0, INDEX);
    // Both faces of the wall reflect.
    float mirrored = 2.0 * surface / (1.0 + surface);

    vec3 bent = refract(ray, -normal, 1.0 / INDEX);
    vec3 away = leaving(vPoint, bent);
    // The near side has already bent the ray by as much again.
    vec3 beyond = studioLight(normalize(2.0 * away - ray), blur);
    float seen = min(dot(beyond, vec3(0.3333)), 1.0);

    vec3 glow = mirrored * studioLight(reflect(ray, -normal), blur);
    // Blended as: glow + alpha * what is behind.
    return vec4(glow, (1.0 - mirrored) * seen);
  }

  void main() {
    gl_FragColor = lookAcrossPixel();
  }
`;

/** The clear sphere. `studio` is what it reflects. With `level`, its halves meet around the maze ball's own y axis. */
export function createShell(studio: CubeTexture, level = false): Group {
  const geometry = shellGeometry();
  const shell = new Group();

  const back = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: { studio: { value: studio } },
      vertexShader: VERTEX,
      fragmentShader: BACK,
      side: BackSide,
      depthWrite: false,
      // Not `transparent`: only opaque objects show through the near side.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: SrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    }),
  );
  back.scale.setScalar(SHELL_RADIUS / OUTER_RADIUS);
  // Behind everything the shell holds.
  back.renderOrder = -1;

  // A physical material only so that three provides the transmission buffer.
  const clear = new MeshPhysicalMaterial({ transmission: 1 });
  clear.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      studio: { value: studio },
      scratches: { value: scratchTexture() },
    });
    shader.vertexShader = VERTEX;
    shader.fragmentShader = FRONT;
  };
  const front = new Mesh(geometry, clear);

  shell.add(back, front);
  // Off level, so that the join reads as a curve from the front.
  if (!level) shell.rotation.set(0.33, 0, -0.2);
  return shell;
}

/** A sphere with extra rows where the lip rises. */
function shellGeometry(): LatheGeometry {
  const seam = LIP.halfWidth * 2.2;
  const heights: number[] = [];
  // Distances along the surface from the join, close together at the lip.
  for (let i = 0; i <= 60; i++) heights.push(-seam + (2 * seam * i) / 60);
  const quarter = (Math.PI / 2) * OUTER_RADIUS;
  for (let i = 1; i <= 64; i++) {
    const height = seam + ((quarter - seam) * i) / 64;
    heights.push(height);
    heights.unshift(-height);
  }
  const points = heights.map((height) => {
    const latitude = height / OUTER_RADIUS;
    return new Vector2(Math.max(0, OUTER_RADIUS * Math.cos(latitude)), OUTER_RADIUS * Math.sin(latitude));
  });
  const around = 256;
  const geometry = new LatheGeometry(points, around);
  const uv = geometry.attributes.uv!;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, heights[i % heights.length]! / (2 * quarter) + 0.5);
  }
  return geometry;
}
