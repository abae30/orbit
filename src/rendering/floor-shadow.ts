import {
  CustomBlending,
  Mesh,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector3,
} from "three";
import type { Vec3 } from "../simulation";
import { OUTER_RADIUS } from "./shell";

/** Space between the resting maze ball and the floor. */
const HOVER = 1.1;
const FLOOR = -(OUTER_RADIUS + HOVER);

/**
 * The shadow under the maze ball and nothing else: beyond it the floor is not
 * drawn at all, which keeps the page exactly white. How dark each point is
 * follows from how much of the light above it the maze ball covers, so the
 * shadow moves, spreads and tightens as the maze ball is shaken.
 */
export function createFloorShadow() {
  const centre = new Vector3();
  const object = new Mesh(
    new PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      uniforms: { centre: { value: centre } },
      vertexShader: /* glsl */ `
        varying vec3 vPoint;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vPoint = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPoint;
        uniform vec3 centre;
        #include <common>
        const float R = ${OUTER_RADIUS.toFixed(3)};

        /** Share of an evenly bright sky hidden by the sphere. */
        float covered(vec3 to) {
          float d2 = dot(to, to);
          return clamp(to.y / sqrt(d2) * R * R / d2, 0.0, 1.0);
        }

        void main() {
          vec3 to = centre - vPoint;
          float sky = covered(to);
          // The overhead box and key light come from one side, so fall to the other.
          vec3 lit = to + to.y * vec3(-0.1, 0.0, 0.06);
          float under = exp(-dot(lit.xz, lit.xz) / (R * R * 0.42) * (11.4 / to.y));
          float dark = 0.22 * sky * sky + 0.36 * under * pow(11.4 / to.y, 2.0);
          // Light from the front throws it backwards. It ends short of the bottom of the window.
          vec2 aside = (vPoint.xz - centre.xz - vec2(1.0, -3.0)) / vec2(14.5, 9.2);
          dark *= 1.0 - smoothstep(0.3, 1.0, length(aside));
          // Finer than the screen's steps, so that the fall-off does not band.
          dark += (rand(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.004, dark);
          gl_FragColor = vec4(vec3(0.1, 0.1, 0.115), dark);
        }
      `,
      depthWrite: false,
      // Not `transparent`, or it would vanish where it is seen through the shell.
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
  object.position.y = FLOOR;
  object.renderOrder = -2;
  return {
    object,
    /** Follow the maze ball's centre. */
    follow(position: Vec3) {
      centre.copy(position);
    },
  };
}
