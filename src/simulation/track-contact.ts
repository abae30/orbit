import RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS, SHELL_RADIUS } from "../dimensions";
import { type Track, buildTrack } from "../track";
import { type Vec3, conjugate, length, rotate, subtract } from "./vector";

export interface Progress {
  /**
   * `fallen` once the marble touches the shell, or lies against some part of the
   * track other than its running surface. It is `on-track` again as soon as it is
   * back on that. Otherwise the last status holds, so a jump across a gap that
   * brushes the edges is not a fall.
   */
  status: "on-track" | "fallen";
  /** The step the marble is on, or was last on, counting from 1. */
  step: number;
}

/** Nearer than this, in centimetres, counts as touching. */
const TOUCH = 0.03;
/** Seconds against the track's edges or underside before that counts as a fall. */
const BRUSH = 0.25;

/** Fixes the track to the maze ball's body and watches the marble's way along it. */
export function createTrackContact(
  world: RAPIER.World,
  mazeBall: RAPIER.RigidBody,
  marble: RAPIER.Collider,
  track: Track,
) {
  const built = buildTrack(track.sections);
  // One mesh for the whole track: the engine smooths over the joins between a
  // mesh's own triangles, but not between colliders.
  const solid =
    built.solid.indices.length > 0
      ? world.createCollider(
          RAPIER.ColliderDesc.trimesh(
            built.solid.vertices,
            built.solid.indices,
            RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
          )
            .setFriction(0.3)
            .setRestitution(0.4),
          mazeBall,
        )
      : null;

  function touches(other: RAPIER.Collider): boolean {
    let touching = false;
    world.contactPair(marble, other, (manifold) => {
      for (let i = 0; i < manifold.numContacts(); i++) {
        if (manifold.contactDist(i) < TOUCH) touching = true;
      }
    });
    return touching;
  }

  let progress: Progress = { status: "on-track", step: 1 };
  /** Seconds spent touching other parts of the track since the running surface. */
  let astray = 0;

  return {
    /** Whether the marble rests against the track or the shell. */
    touchesAnything(): boolean {
      let touching = false;
      world.contactPairsWith(marble, (other) => {
        touching ||= touches(other);
      });
      return touching;
    },
    /** Call after every physics step. */
    follow(position: Vec3): Progress {
      const offset = subtract(position, mazeBall.translation());
      if (solid && touches(solid)) {
        const spot = built.below(rotate(conjugate(mazeBall.rotation()), offset));
        if (spot && spot.gap < TOUCH) {
          astray = 0;
          progress = { status: "on-track", step: spot.step };
        } else {
          astray += world.timestep;
          if (astray > BRUSH) progress = { status: "fallen", step: progress.step };
        }
      } else if (length(offset) > SHELL_RADIUS - MARBLE_RADIUS - TOUCH) {
        progress = { status: "fallen", step: progress.step };
      }
      return progress;
    },
  };
}
