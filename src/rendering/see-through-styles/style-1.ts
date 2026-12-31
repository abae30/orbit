import { CustomBlending, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor, SrcColorFactor, type Vector3, ZeroFactor } from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { SeeThroughStyle, SeeThroughUniforms } from "../see-through";
import { createKeyLight } from "../studio";

/** How much the nearest layer covers what is behind it, close around the marble and right over it. */
const NEAREST = { around: 0.52, over: 0.22 };
/** How much each layer covers besides, the nearest included, so that every one of them counts. */
const EACH = { around: 0.12, over: 0.06 };
/** How much of the light from behind takes on the nearest layer's color, around the marble and right over it. */
const TINT = { around: 0.8, over: 0.35 };
/** How much darker it is in a thin soft line around the marble. */
const RIM = 0.42;
/** In centimetres from the marble's middle, as the player sees it: glassiest up to the first, solid from the second. */
const AREA = { glass: 0.5, solid: 3.8 };
/**
 * How far in front of the marble's middle glass begins and is full, right over the marble. Nearer
 * than elsewhere, as even the floor under the marble hides it from below. In effect out to `until`.
 */
const CLOSE = { from: 0.5, full: 0.8, until: MARBLE_RADIUS * 2.8 };
/** Below this a spot counts as solid. */
const LEAST = "0.004";

/** GLSL for how glassy a spot is, from 0 to 1. Needs the uniforms `marble` and `inFront`. */
const GLASS = /* glsl */ `
  /** By how far to the side of the marble it is seen, by how far in front it lies, and that distance to the side. */
  vec3 glassy(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    float aside = length(spot * (middle.z / spot.z) - middle);
    float close = 1.0 - smoothstep(${MARBLE_RADIUS.toFixed(3)}, ${CLOSE.until.toFixed(3)}, aside);
    vec2 range = mix(inFront.xy, min(inFront.xy, vec2(${CLOSE.from.toFixed(3)}, ${CLOSE.full.toFixed(3)})), close);
    return vec3(
      1.0 - smoothstep(${AREA.glass.toFixed(3)}, ${AREA.solid.toFixed(3)}, aside),
      smoothstep(range.x, range.y, spot.z - middle.z),
      aside);
  }
  /** The marble's own round shape, slightly soft, and a line around it. */
  vec2 marked(float aside) {
    float shape = 1.0 - smoothstep(${(MARBLE_RADIUS * 0.94).toFixed(3)}, ${(MARBLE_RADIUS * 1.1).toFixed(3)}, aside);
    return vec2(shape, (1.0 - shape) * (1.0 - smoothstep(${(MARBLE_RADIUS * 1.1).toFixed(3)}, ${(MARBLE_RADIUS * 1.8).toFixed(3)}, aside)));
  }
`;

/** In the plastic's shader: PASS_ 1 draws what is solid, and PASS_ 2 the nearest layer of what is glass. */
const COLORING = /* glsl */ `
  #ifdef PASS_
  vec3 glassy_ = glassy(-vViewPosition);
  float glass_ = glassy_.x * glassy_.y;
  #if PASS_ == 1
  if (glass_ > ${LEAST}) discard;
  #else
  if (glass_ <= ${LEAST}) discard;
  vec2 marked_ = marked(glassy_.z);
  diffuseColor.a = 1.0 - mix(${(1 - NEAREST.around).toFixed(3)}, ${(1 - NEAREST.over).toFixed(3)}, marked_.x) * glass_;
  diffuseColor.rgb *= 1.0 - ${RIM.toFixed(3)} * marked_.y * glassy_.y;
  #endif
  #endif
`;

const VERTEX = /* glsl */ `
  attribute vec4 seen;
  attribute float piece;
  uniform highp sampler2D finishes;
  varying vec3 vSpot;
  varying vec3 vNormal_;
  varying float vOpen;
  flat varying vec3 vColor_;
  void main() {
    vec4 spot = modelViewMatrix * vec4(position, 1.0);
    vSpot = spot.xyz;
    vNormal_ = mat3(modelMatrix) * normal;
    vOpen = seen.a;
    vColor_ = texelFetch(finishes, ivec2(0, int(piece + 0.5)), 0).rgb;
    gl_Position = projectionMatrix * spot;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vSpot;
  varying vec3 vNormal_;
  varying float vOpen;
  flat varying vec3 vColor_;
  uniform vec3 marble;
  uniform vec3 inFront;
  uniform vec3 light;
  ${GLASS}
  void main() {
    vec3 glassy_ = glassy(vSpot);
    if (glassy_.x * glassy_.y <= ${LEAST}) discard;
    // Seen through another layer, so a rough idea of the light will do.
    float lit = 0.35 + 0.3 * vOpen + 0.35 * max(0.0, dot(normalize(vNormal_), light));
    // Not by distance to the side: that the nearest layer sees to.
    gl_FragColor = vec4(vColor_ * lit, 1.0 - mix(${(1 - EACH.around).toFixed(3)}, ${(1 - EACH.over).toFixed(3)}, marked(glassy_.z).x) * glassy_.y);
  }
`;

type Uniforms = SeeThroughUniforms & Record<string, { value: unknown }>;

/**
 * Every layer, thinly over what is behind it. So thin that it hardly matters in which
 * order they come, which is why nothing jumps when that changes.
 */
function createEveryLayer({ marble, inFront, finishes, light }: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { marble, inFront, finishes: finishes!, light: light! },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // Never `transparent`, or it would vanish where it is seen through the shell.
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
}

/** Draws nothing, but lets only the nearest layer be drawn after it. Set back slightly, or it would hide that too. */
function createNearestOnly({ marble, inFront }: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { marble, inFront },
    vertexShader: /* glsl */ `
      varying vec3 vSpot;
      void main() {
        vec4 spot = modelViewMatrix * vec4(position, 1.0);
        vSpot = spot.xyz;
        gl_Position = projectionMatrix * spot;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vSpot;
      uniform vec3 marble;
      uniform vec3 inFront;
      ${GLASS}
      void main() {
        vec3 glassy_ = glassy(vSpot);
        if (glassy_.x * glassy_.y <= ${LEAST}) discard;
        gl_FragColor = vec4(1.0);
      }
    `,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

/** Colors what is seen through the nearest layer, as a filter does. Without it, plastic over the white page turns milky. */
function createFilter({ marble, inFront, finishes, light }: Uniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { marble, inFront, finishes: finishes!, light: light! },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vSpot;
      flat varying vec3 vColor_;
      uniform vec3 marble;
      uniform vec3 inFront;
      ${GLASS}
      void main() {
        vec3 glassy_ = glassy(vSpot);
        float glass = glassy_.x * glassy_.y;
        if (glass <= ${LEAST}) discard;
        vec2 marked_ = marked(glassy_.z);
        vec3 tint = sqrt(vColor_ / max(max(vColor_.r, vColor_.g), vColor_.b));
        tint = mix(vec3(1.0), tint, mix(${TINT.around.toFixed(3)}, ${TINT.over.toFixed(3)}, marked_.x) * glassy_.y);
        gl_FragColor = vec4(tint * (1.0 - ${RIM.toFixed(3)} * marked_.y * glassy_.y), 1.0);
      }
    `,
    blending: CustomBlending,
    blendSrc: ZeroFactor,
    blendDst: SrcColorFactor,
    depthWrite: false,
  });
}

function towardsLight(): Vector3 {
  const { position, target } = createKeyLight();
  return position.clone().sub(target.position).normalize();
}

/**
 * What is in front of the marble turns to colored glass, most of all right over it and
 * less and less to the sides. The nearest layer keeps all its shading, and those
 * between it and the marble each add a little of their color.
 */
export const style: SeeThroughStyle = {
  name: "Tinted glass",
  reach: AREA.solid,
  uniforms: () => ({ light: { value: towardsLight() } }),
  declarations: GLASS,
  coloring: COLORING,
  materials: ({ clear, uniforms }) => [createEveryLayer(uniforms), createNearestOnly(uniforms), createFilter(uniforms), clear],
};
