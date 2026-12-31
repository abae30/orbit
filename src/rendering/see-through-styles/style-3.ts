import {
  BackSide,
  CustomBlending,
  FrontSide,
  GreaterDepth,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
} from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { SeeThroughStyle, SeeThroughUniforms } from "../see-through";

/** How much of a face stays once it is thin: of the nearest part, and of each one behind that. */
const FACE = { nearest: 0.46, further: 0.26 };
/** And right over the marble, or three layers would drown it. Its lips stay half as much again. */
const OVER_MARBLE = { nearest: 0.25, further: 0.07 };
/** The same for the lips, the narrow sides between two faces. */
const LIP = { nearest: 0.68, further: 0.4 };
/** And for the lines. */
const LINE = { nearest: 0.95, further: 0.5 };
/** Width of a line in centimetres, and the least in pixels, so that it neither shimmers nor breaks up. */
const LINE_WIDTH = { own: 0.045, pixels: 2 };
/** Width of the line around the outside of a part, in centimetres, zoomed out. Close up it grows less than the part. */
const CONTOUR = 0.045;
/** Width of the outline of the marble itself, again in centimetres and at least so many pixels. */
const RING_WIDTH = { own: 0.045, pixels: 2 };
/**
 * Around the marble as the player sees it, in centimetres from its middle: faces are
 * thin up to the first and solid from the second. It is a long way, so that no ring shows.
 */
const AREA = { thin: MARBLE_RADIUS * 1.7, solid: MARBLE_RADIUS * 4.4 };
/** Below this a spot counts as solid. */
const LEAST = "0.004";

/** GLSL for how thin a spot is, from 0 to 1. Needs the uniforms `marble` and `inFront`. */
const THINNESS = /* glsl */ `
  float thinness(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    // Where the line of sight through this spot passes the marble.
    float aside = length(spot * (middle.z / spot.z) - middle);
    return (1.0 - smoothstep(${AREA.thin.toFixed(3)}, ${AREA.solid.toFixed(3)}, aside))
      * smoothstep(inFront.x, mix(inFront.x, inFront.y, 0.4), spot.z - middle.z);
  }
`;

/** GLSL for a plastic's own color, deeper. */
const DEEPER = /* glsl */ `
  vec3 deeper(vec3 own) {
    return own * mix(vec3(0.3), own / max(max(own.r, own.g), own.b), 0.5) * 0.35;
  }
`;

/** GLSL for how strongly lines are drawn. Sooner gone than the faces turn solid, or they would leave a gray fringe. */
const STRENGTH = "smoothstep(0.06, 0.4, thin_)";

const DECLARATIONS = /* glsl */ `
  ${THINNESS}
  ${DEEPER}
  #ifdef PASS_
  float thin_ = 0.0;
  float line_ = 0.0;
  float lip_ = 0.0;

  /** Centimetres from the marble's outline to where the line of sight through this spot passes, outwards. */
  float fromMarble(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    return length(spot * (middle.z / spot.z) - middle) - ${MARBLE_RADIUS.toFixed(3)};
  }

  /** A line where 'from' is 0, given how much that changes from pixel to pixel, so many pixels wide. */
  float drawn(float from, float change, float wide) {
    return 1.0 - smoothstep(0.5 * wide - 0.5, 0.5 * wide + 0.5, abs(from) / max(change, 1e-5));
  }

  /** Finds the outlines of the plastic at this spot, and whether it is on a lip. */
  void outline() {
    float pixel = max(length(fwidth(vViewPosition)) * 0.6, 1e-5);
    float wide = max(${LINE_WIDTH.pixels.toFixed(2)}, ${LINE_WIDTH.own.toFixed(3)} / pixel);
    // The outermost that is seen of anything round.
    float facing = dot(normalize(vNormal), normalize(vViewPosition));
    float turning = fwidth(facing);
    line_ = (1.0 - smoothstep(wide - 0.5, wide + 0.5, facing / max(turning, 1e-5))) * smoothstep(0.004, 0.02, turning);
    // What was turned on a lathe is all one side.
    float side = abs(vStrip.z);
    float lathed = step(side + abs(vStrip.x), 1e-4);
    lip_ = (1.0 - smoothstep(0.9, 0.98, side)) * (1.0 - lathed);
    // Where a face ends and its lip begins.
    line_ = max(line_, drawn(side - 0.94, fwidth(vStrip.z), wide) * (1.0 - lathed));
  }
  #endif
`;

/**
 * PASS_ is 1 for what is solid, 2 for the nearest thin layer and 3 for those behind it.
 * All of a spot's thin layers are in front of all its solid ones.
 */
const COLORING = /* glsl */ `
  #ifdef PASS_
  thin_ = thinness(-vViewPosition);
  #if PASS_ == 1
  if (thin_ > ${LEAST}) discard;
  #else
  outline();
  if (thin_ <= ${LEAST}) discard;
  // A little lit from within, or in the shade it would look gray.
  totalEmissiveRadiance += diffuseColor.rgb * 0.3 * thin_;
  #endif
  #endif
`;

/** Lines are drawn after light has fallen, for they are the same in the shade. */
const FINISHING = /* glsl */ `
  #if defined(PASS_) && PASS_ > 1
  {
    #if PASS_ == 2
    vec3 stays = vec3(${FACE.nearest.toFixed(3)}, ${LIP.nearest.toFixed(3)}, ${LINE.nearest.toFixed(3)});
    float over_ = ${OVER_MARBLE.nearest.toFixed(3)};
    #else
    vec3 stays = vec3(${FACE.further.toFixed(3)}, ${LIP.further.toFixed(3)}, ${LINE.further.toFixed(3)});
    float over_ = ${OVER_MARBLE.further.toFixed(3)};
    #endif
    float outside = fromMarble(-vViewPosition);
    float soft_ = max(fwidth(outside), 1e-4);
    float over = 1.0 - smoothstep(-0.5 * soft_, 0.5 * soft_, outside);
    stays.xy = mix(stays.xy, vec2(over_, over_ * 1.5), over);
    vec3 deep = deeper(vColor_.rgb);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, deep, line_ * ${STRENGTH});
    float stay = mix(mix(stays.x, stays.y, lip_), stays.z, line_);
    #if PASS_ == 2
    // The marble's own outline, as a drawing would show what lies behind. Lines of the part in front cross it.
    float ring = drawn(outside, soft_, max(${RING_WIDTH.pixels.toFixed(2)}, ${RING_WIDTH.own.toFixed(3)} / soft_)) * (1.0 - line_) * ${STRENGTH};
    gl_FragColor.rgb = mix(gl_FragColor.rgb, deep * 0.5, ring);
    stay = mix(stay, 0.8, ring);
    #endif
    gl_FragColor.a = mix(1.0, stay, thin_);
  }
  #endif
`;

/** Draws nothing, but tells the nearest thin layer from the rest. Set back slightly, or it would hide that too. */
function createNearest({ marble, inFront }: SeeThroughUniforms): ShaderMaterial {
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
      ${THINNESS}
      void main() {
        if (thinness(vSpot) <= ${LEAST}) discard;
        gl_FragColor = vec4(1.0);
      }
    `,
    side: FrontSide,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

/** Never `transparent`, or it would vanish where it is seen through the shell. */
const BLENDED = {
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,
  blendDst: OneMinusSrcAlphaFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const;

/**
 * The line around the outside of each part: its far side, a little larger all around, so
 * that only the rim of it shows. Lines within the shader above cannot reach past the part.
 */
function createContour(uniforms: SeeThroughUniforms & Record<string, { value: unknown }>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { marble: uniforms.marble, inFront: uniforms.inFront, finishes: uniforms.finishes! },
    vertexShader: /* glsl */ `
      attribute float piece;
      uniform highp sampler2D finishes;
      varying vec3 vSpot;
      flat varying vec3 vOwn;
      void main() {
        vec4 spot = modelViewMatrix * vec4(position, 1.0);
        float zoom = projectionMatrix[1][1] * ${Math.tan((12.5 * Math.PI) / 180).toFixed(4)};
        vec2 aside = (normalMatrix * normal).xy;
        spot.xy += aside / max(length(aside), 0.2) * ${CONTOUR.toFixed(3)} / sqrt(max(zoom, 1.0));
        vSpot = spot.xyz;
        vOwn = texelFetch(finishes, ivec2(0, int(piece + 0.5)), 0).rgb;
        gl_Position = projectionMatrix * spot;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vSpot;
      flat varying vec3 vOwn;
      uniform vec3 marble;
      uniform vec3 inFront;
      ${THINNESS}
      ${DEEPER}
      void main() {
        float thin_ = thinness(vSpot);
        if (thin_ <= ${LEAST}) discard;
        gl_FragColor = vec4(deeper(vOwn), ${LINE.nearest.toFixed(3)} * ${STRENGTH});
      }
    `,
    side: BackSide,
    depthWrite: false,
    ...BLENDED,
  });
}

/** The same plastic as `clear`, for the layers that the nearest one hides. */
function createFurther(clear: MeshStandardMaterial): MeshStandardMaterial {
  const further = new MeshStandardMaterial({
    roughness: clear.roughness,
    shadowSide: clear.shadowSide,
    ...BLENDED,
    depthFunc: GreaterDepth,
    depthWrite: false,
  });
  further.defines = { ...clear.defines, PASS_: 3 };
  further.onBeforeCompile = (shader, renderer) => {
    clear.onBeforeCompile(shader, renderer);
    // Soft shadows are most of the work, and no one sees their grain on something so faint.
    shader.fragmentShader = shader.fragmentShader.replace("uniform int shadowSamples;", "const int shadowSamples = 4;");
  };
  further.customProgramCacheKey = clear.customProgramCacheKey;
  return further;
}

/** Faces in front of the marble thin out, while their lips and outlines stay, like a drawing of clear plastic. */
export const style: SeeThroughStyle = {
  name: "Outlines",
  reach: AREA.solid,
  declarations: DECLARATIONS,
  coloring: COLORING,
  finishing: FINISHING,
  materials({ clear, uniforms }) {
    clear.depthWrite = false;
    return [createNearest(uniforms), createFurther(clear), clear, createContour(uniforms)];
  },
};
