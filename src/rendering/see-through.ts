import { FrontSide, type Mesh, ShaderMaterial, Vector3 } from "three";
import { MARBLE_RADIUS } from "../dimensions";
import type { Vec3 } from "../simulation";

/** How solid the track looks where it is in the way of the marble. */
const FADED_OPACITY = 0.22;
/**
 * The window around the marble, in centimetres from its middle as the player sees
 * it: all clear up to the first, and solid from the second.
 */
export const WINDOW = { clear: MARBLE_RADIUS * 1.5, solid: MARBLE_RADIUS * 2.9 };
/**
 * How far in front of the marble's middle the track must be to clear at all, and
 * fully. So what the marble lies on stays solid, though not the far wall of its channel.
 */
export const IN_FRONT = {
  playing: { from: 0.75, full: 1.3 },
  /** Loose on the shell it lies on no track, so even what it leans on may clear. */
  fallen: { from: 0.45, full: 0.7 },
};
/** Seconds to go from the one to the other. */
const EASE = 0.2;

export interface SeeThroughUniforms {
  /** Where clearing begins and is full, in front of the marble. */
  inFront: { value: Vector3 };
}

/** GLSL for how clear a spot is, from 0 to 1. Needs the uniforms `marble` and `inFront`. */
export const CLEARNESS = /* glsl */ `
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
export const SEE_THROUGH = /* glsl */ `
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
export function createNearestOnly(marble: { value: Vector3 }, { inFront }: SeeThroughUniforms): ShaderMaterial {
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

/** Whether a ball around `middle` could have anything in it that is to be cleared, for an eye at `eye`. */
export function mayBeInTheWay(middle: Vec3, radius: number, eye: Vec3, marble: Vec3, from: number): boolean {
  const sight = { x: marble.x - eye.x, y: marble.y - eye.y, z: marble.z - eye.z };
  const far = Math.hypot(sight.x, sight.y, sight.z);
  const to = { x: middle.x - eye.x, y: middle.y - eye.y, z: middle.z - eye.z };
  const along = (to.x * sight.x + to.y * sight.y + to.z * sight.z) / far;
  // The player may look a little past the marble, so leave some room.
  if (along - radius > far - from + 0.2) return false;
  const aside = Math.sqrt(Math.max(0, to.x ** 2 + to.y ** 2 + to.z ** 2 - along ** 2));
  return aside < radius + WINDOW.solid;
}

/** One mesh of the track, and the two more that draw its clear part. */
export interface Layers {
  solid: Mesh;
  /** Shows the mesh as wholly solid, or with a window in it. */
  open(on: boolean): void;
}

/** Opens the window wherever the track hides the marble. */
export function createSeeThrough(layers: readonly Layers[], { inFront }: SeeThroughUniforms) {
  let loose = 0;
  let open: boolean[] = layers.map(() => false);
  const middle = new Vector3();

  function show(next: boolean[]) {
    layers.forEach((layer, i) => {
      if (open[i] !== next[i]) layer.open(next[i]!);
    });
    open = next;
  }

  return {
    /** World matrices must be up to date. */
    update(view: { eye: Vec3; marble: Vec3; fallen: boolean; elapsed: number }) {
      const step = view.elapsed / EASE;
      loose = Math.min(1, Math.max(0, loose + (view.fallen ? step : -step)));
      const ease = (a: number, b: number) => a + (b - a) * loose;
      const { playing, fallen } = IN_FRONT;
      inFront.value.set(ease(playing.from, fallen.from), ease(playing.full, fallen.full), 0);
      show(
        layers.map(({ solid }) => {
          if (!solid.geometry.boundingSphere) solid.geometry.computeBoundingSphere();
          const { center, radius } = solid.geometry.boundingSphere!;
          middle.copy(center).applyMatrix4(solid.matrixWorld);
          return mayBeInTheWay(middle, radius, view.eye, view.marble, inFront.value.x);
        }),
      );
    },
    /** Calls `draw` with the whole track solid, as the marble reflects it. */
    whileSolid(draw: () => void) {
      const before = open;
      show(layers.map(() => false));
      draw();
      show(before);
    },
    /** Calls `draw` with a window in every mesh, so that nothing is prepared in the middle of play. */
    whileOpen(draw: () => void) {
      const before = open;
      show(layers.map(() => true));
      draw();
      show(before);
    },
  };
}

export type SeeThrough = ReturnType<typeof createSeeThrough>;
