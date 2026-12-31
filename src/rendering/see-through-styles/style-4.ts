import {
  CustomBlending,
  FrontSide,
  LessEqualDepth,
  type Material,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  ZeroFactor,
} from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { SeeThroughStyle, SeeThroughUniforms } from "../see-through";

/** How far the softness around the marble's picture goes, in marble radii from its middle. */
const HALO = 2.6;

/** How much of the picture shows over the plastic, at most. */
const STRENGTH = 0.62;
/** And how much of the glow around it. */
const GLOW = 0.95;

/**
 * Lays a picture of the marble over what hides it. The plastic below is drawn whole and
 * stays as it is; this goes onto its nearest surface only, however many layers there are,
 * for the depth of the others is already hidden.
 */
function createPicture(uniforms: SeeThroughUniforms & Record<string, { value: unknown }>): Material {
  return new ShaderMaterial({
    uniforms: { marble: uniforms.marble, inFront: uniforms.inFront, finishes: uniforms.finishes! },
    vertexShader: /* glsl */ `
      attribute float piece;
      attribute vec4 strip;
      uniform highp sampler2D finishes;
      varying vec3 vSpot;
      varying vec4 vStrip;
      flat varying vec3 vPlastic;
      void main() {
        vec4 spot = modelViewMatrix * vec4(position, 1.0);
        vSpot = spot.xyz;
        vStrip = strip;
        vPlastic = texelFetch(finishes, ivec2(0, int(piece + 0.5)), 0).rgb;
        gl_Position = projectionMatrix * spot;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 marble;
      uniform vec3 inFront;
      varying vec3 vSpot;
      varying vec4 vStrip;
      flat varying vec3 vPlastic;

      void main() {
        vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
        vec3 ray = normalize(vSpot);
        float along = dot(middle, ray);
        // How far from the marble's middle the line of sight passes, in its radii.
        vec3 miss = (ray * along - middle) / ${MARBLE_RADIUS.toFixed(3)};
        float aside = length(miss);
        float over = smoothstep(inFront.x, mix(inFront.x, inFront.y, 0.6), vSpot.z - middle.z);
        if (aside >= ${HALO.toFixed(3)} || over <= 0.0) discard;

        // Light that came through the plastic has its color.
        float most = max(max(vPlastic.r, vPlastic.g), vPlastic.b);
        vec3 pure = vPlastic / most;

        // The steel, blurred as through frosted plastic: dark all around its edge, so that
        // the whole ball stands out, with the bright ceiling above and the white page below.
        vec2 at = miss.xy;
        float ceiling = 1.0 - smoothstep(0.10, 0.62, length((at - vec2(-0.10, 0.34)) * vec2(0.85, 1.15)));
        float page = smoothstep(0.35, 0.75, -at.y) * (1.0 - smoothstep(0.62, 0.95, aside));
        float light = 0.07 + 1.1 * ceiling + 0.22 * page;
        // On dark plastic a dark ball would be lost, so there it is the ball's edge that is pale.
        float dark = 1.0 - smoothstep(0.04, 0.2, dot(vPlastic, vec3(0.2126, 0.7152, 0.0722)));
        light = mix(light, 0.24 + 0.85 * ceiling + 0.6 * smoothstep(0.45, 0.85, aside), dark);
        vec3 steel = light * mix(vec3(1.0), pure, 0.45 - 0.2 * dark);

        float inside = 1.0 - smoothstep(0.80, 1.10, aside);
        // The plastic around it is lit from within.
        float glow = ${GLOW.toFixed(3)} * (1.0 - 0.45 * dark) * pow(max(0.0, 1.0 - aside / ${HALO.toFixed(3)}), 1.5);
        vec3 lit = mix(pure, vec3(1.0), 0.45);
        float ball = ${STRENGTH.toFixed(3)} + 0.16 * dark;
        float cover = mix(glow, ball, inside);
        vec3 color = mix(lit * glow, steel * ball, inside);
        // The rounded lips of the plastic pass in front almost untouched, as they are thickest there.
        float lips = mix(0.6, 1.0, smoothstep(0.55, 0.95, abs(vStrip.z)));
        gl_FragColor = vec4(color, cover) * over * lips;
      }
    `,
    side: FrontSide,
    // Its picture is laid on ready-made: what it gives, plus what it leaves of the plastic.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    depthFunc: LessEqualDepth,
    depthWrite: false,
    // The very surface that is there already must count as in front.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/** The track stays whole, and a dimmed picture of the marble shows on what hides it, in that plastic's color. */
export const style: SeeThroughStyle = {
  name: "Marble shows through",
  reach: MARBLE_RADIUS * HALO,
  declarations: "",
  coloring: "",
  materials: ({ uniforms }) => [createPicture(uniforms)],
};
