import { FrontSide, ShaderMaterial } from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { SeeThroughStyle, SeeThroughUniforms } from "../see-through";

/** How solid the track looks where it is in the way of the marble. */
const FADED_OPACITY = 0.22;
/**
 * The window around the marble, in centimetres from its middle as the player sees
 * it: all clear up to the first, and solid from the second.
 */
const WINDOW = { clear: MARBLE_RADIUS * 1.5, solid: MARBLE_RADIUS * 2.9 };
/** GLSL for how clear a spot is, from 0 to 1. Needs the uniforms `marble` and `inFront`. */
const CLEARNESS = /* glsl */ `
  float clearness(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    // Where the line of sight through this spot passes the marble.
    float aside = length(spot * (middle.z / spot.z) - middle);
    return (1.0 - smoothstep(${WINDOW.clear.toFixed(3)}, ${WINDOW.solid.toFixed(3)}, aside))
      * smoothstep(inFront.x, inFront.y, spot.z - middle.z);
  }
`;
/** Below this a spot counts as solid. */
const LEAST = "0.004";

/**
 * For the plastic's shader. The track is drawn twice where the marble is behind it:
 * first what is solid, then, once the marble itself is drawn, what is clear.
 * PASS_ is 1 for the one and 2 for the other.
 */
const SEE_THROUGH = /* glsl */ `
  #ifdef PASS_
  float clear_ = clearness(-vViewPosition);
  #if PASS_ == 1
  if (clear_ > ${LEAST}) discard;
  #else
  if (clear_ <= ${LEAST}) discard;
  diffuseColor.a = 1.0 - ${(1 - FADED_OPACITY).toFixed(2)} * clear_;
  // Paler, and a little lit from within, or in the shade it would look gray.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.1 * clear_);
  totalEmissiveRadiance += diffuseColor.rgb * 0.6 * clear_;
  #endif
  #endif
`;

/**
 * Draws nothing, but keeps all but the nearest clear layer from being drawn, so that
 * the marble is never behind more than one. Set back slightly, or it would hide that too.
 */
function createNearestOnly({ marble, inFront }: SeeThroughUniforms): ShaderMaterial {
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
      ${CLEARNESS}
      void main() {
        if (clearness(vSpot) <= ${LEAST}) discard;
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

/** A clear round window in a single faint layer: all else in front of the marble is left out. */
export const cutout: SeeThroughStyle = {
  name: "Cutout",
  reach: WINDOW.solid,
  declarations: CLEARNESS,
  coloring: SEE_THROUGH,
  materials: ({ clear, uniforms }) => [createNearestOnly(uniforms), clear],
};
