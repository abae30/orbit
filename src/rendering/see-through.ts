import { type Material, type Mesh, type MeshStandardMaterial, type Object3D, Vector3 } from "three";
import type { Vec3 } from "../simulation";
import type { PreparedTrack } from "./prepare";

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
  /** The marble's centre, in the room. */
  marble: { value: Vector3 };
  /** Where clearing begins and is full, in front of the marble. */
  inFront: { value: Vector3 };
}

/** One moment, for whatever goes with the marble. */
export interface Moment {
  eye: Vec3;
  marble: Vec3;
  fallen: boolean;
  elapsed: number;
}

/**
 * One way to show the marble where track hides it. The GLSL goes into the plastic's
 * shader (see plastic.ts) and may use what that declares: `marble` and `inFront`,
 * `vViewPosition`, `vOwn`, `vStrip`, `vSeen`, `vColor_`, `vPiece`, `viewMatrix`.
 *
 * Each mesh of the track is drawn by one material while it cannot hide the marble, with
 * PASS_ undefined. When it may, the mesh is drawn with PASS_ 1, before or after the marble
 * as three sorts them, and again with each of `materials`, in order, after everything solid.
 */
export interface SeeThroughStyle {
  /** Shown to the player. */
  name: string;
  /** Centimetres from the marble's middle, as the player sees it, beyond which nothing changes. */
  reach: number;
  /** Uniforms of its own, made afresh for each track. */
  uniforms?(): Record<string, { value: unknown }>;
  /** Functions, ahead of the plastic's `main`. */
  declarations: string;
  /** At the end of the plastic's coloring, where `diffuseColor` is known but no light has fallen. */
  coloring: string;
  /** After light and tone mapping, where `gl_FragColor` is known. */
  finishing?: string;
  /**
   * What more to draw each mesh with where it may hide the marble. `clear` is the plastic with
   * PASS_ 2, which blends by its alpha. Never make a material `transparent`: that would vanish
   * where it is seen through the shell.
   */
  materials(given: { clear: MeshStandardMaterial; uniforms: SeeThroughUniforms & Record<string, { value: unknown }> }): Material[];
  /**
   * For a style that chooses by itself what opens, piece by piece. Called once for each track.
   * It then draws what is open itself, and `materials` and `reach` count for nothing.
   */
  dress?(
    track: { meshes: readonly Mesh[]; pieces: PreparedTrack["pieces"] },
    given: { clear: MeshStandardMaterial; uniforms: SeeThroughUniforms & Record<string, { value: unknown }> },
  ): Dressing;
  /** Something that goes with the marble, in the room. It is moved to the marble's middle, and does not show in reflections. */
  companion?(uniforms: SeeThroughUniforms & Record<string, { value: unknown }>): Object3D;
  /** Called for each frame, before it is drawn. */
  update?(moment: Moment, uniforms: SeeThroughUniforms & Record<string, { value: unknown }>): void;
}

export interface Dressing {
  /** For each mesh, what more to draw while it is open. It becomes the mesh's child. */
  layers: readonly Object3D[];
  /** Called for each frame, before it is drawn. Says of each mesh whether it is open. */
  update(moment: Moment): boolean[];
  dispose(): void;
}

/** Whether a ball around `middle` could have anything in it that is to be cleared, for an eye at `eye`. */
export function mayBeInTheWay(middle: Vec3, radius: number, eye: Vec3, marble: Vec3, from: number, reach: number): boolean {
  const sight = { x: marble.x - eye.x, y: marble.y - eye.y, z: marble.z - eye.z };
  const far = Math.hypot(sight.x, sight.y, sight.z);
  const to = { x: middle.x - eye.x, y: middle.y - eye.y, z: middle.z - eye.z };
  const along = (to.x * sight.x + to.y * sight.y + to.z * sight.z) / far;
  // The player may look a little past the marble, so leave some room.
  if (along - radius > far - from + 0.2) return false;
  const aside = Math.sqrt(Math.max(0, to.x ** 2 + to.y ** 2 + to.z ** 2 - along ** 2));
  return aside < radius + reach;
}

/** One mesh of the track, and those that draw it again where it hides the marble. */
export interface Layers {
  solid: Mesh;
  /** Shows the mesh as wholly solid, or so that the marble shows behind it. */
  open(on: boolean): void;
}

/** Opens the window wherever the track hides the marble, or in those meshes that `choose` names. */
export function createSeeThrough(
  layers: readonly Layers[],
  { inFront }: SeeThroughUniforms,
  reach: number,
  choose?: Dressing["update"],
) {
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
    update(view: Moment) {
      const step = view.elapsed / EASE;
      loose = Math.min(1, Math.max(0, loose + (view.fallen ? step : -step)));
      const ease = (a: number, b: number) => a + (b - a) * loose;
      const { playing, fallen } = IN_FRONT;
      inFront.value.set(ease(playing.from, fallen.from), ease(playing.full, fallen.full), 0);
      show(
        choose?.(view) ?? layers.map(({ solid }) => {
          if (!solid.geometry.boundingSphere) solid.geometry.computeBoundingSphere();
          const { center, radius } = solid.geometry.boundingSphere!;
          middle.copy(center).applyMatrix4(solid.matrixWorld);
          return mayBeInTheWay(middle, radius, view.eye, view.marble, inFront.value.x, reach);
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
