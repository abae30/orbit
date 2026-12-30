import RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS, SHELL_RADIUS } from "../dimensions";
import type { BuiltTrack, Spot } from "../track";
import { type Pose, type Vec3, length, seenFrom, subtract } from "./vector";

export interface Progress {
  /**
   * `fallen` once the marble touches the shell, or lies against some part of the
   * track other than its running surface. It is `on-track` again as soon as it is
   * back on that. Otherwise the last status holds, so a jump across a gap that
   * brushes the edges is not a fall.
   *
   * `finished` once the marble has settled in the finish cup, until it leaves it.
   */
  status: "on-track" | "fallen" | "finished";
  /** The step the marble is on, or was last on, counting from 1. */
  step: number;
}

/** Nearer than this, in centimetres, counts as touching. */
const TOUCH = 0.03;
/** Seconds against the track's edges or underside before that counts as a fall. */
const BRUSH = 0.25;
/** The marble has settled once it stays within this many centimetres for so many seconds. */
const SETTLED = { within: 0.05, seconds: 0.5 };

/** Fixes the track to the maze ball's body and watches the marble's way along it. */
export function createTrackContact(
  world: RAPIER.World,
  mazeBall: RAPIER.RigidBody,
  marble: RAPIER.Collider,
  built: BuiltTrack,
) {
  // One mesh for the whole track: the engine smooths over the joins between a
  // mesh's own triangles, but not between colliders.
  if (built.solid.indices.length > 0) {
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(
        built.solid.vertices,
        built.solid.indices,
        RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
      )
        // The hand moves the maze ball, so its exact mass means nothing. Left to
        // itself, the engine works it out from the whole mesh every time the shell's
        // wall moves; with none at all, a resting marble never quite goes to sleep.
        .setMassProperties(
          100,
          { x: 0, y: 0, z: 0 },
          { x: 2000, y: 2000, z: 2000 },
          { x: 0, y: 0, z: 0, w: 1 },
        )
        .setFriction(0.3)
        .setRestitution(0.4),
      mazeBall,
    );
  }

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
  /** Where the marble last came to a stop in the finish cup, and for how long it has stayed. */
  let resting: { at: Vec3; seconds: number } | null = null;

  /** Whether a marble here, over this spot, has come to rest in the finish cup or still lies in it. */
  function finished(position: Vec3, spot: Spot | null): boolean {
    if (!spot?.finish || spot.gap > MARBLE_RADIUS) {
      resting = null;
      return false;
    }
    // Once settled, being jostled about in the cup does not undo it.
    if (progress.status === "finished") return true;
    if (!resting || length(subtract(position, resting.at)) > SETTLED.within) {
      resting = { at: position, seconds: 0 };
    }
    resting.seconds += world.timestep;
    return resting.seconds > SETTLED.seconds;
  }

  return {
    /** The maze ball or the moving part that the marble rests against, if any. */
    touching(): RAPIER.RigidBody | null {
      let body: RAPIER.RigidBody | null = null;
      world.contactPairsWith(marble, (other) => {
        if (touches(other)) body = other.parent();
      });
      return body;
    },
    /** Call after every physics step, with how the moving parts lie in the maze ball. */
    follow(marbleAt: Vec3, parts: readonly Pose[]): Progress {
      const position = seenFrom(
        { position: mazeBall.translation(), orientation: mazeBall.rotation() },
        marbleAt,
      );
      const spot = built.below(position, parts);
      if (finished(position, spot)) {
        astray = 0;
        progress = { status: "finished", step: spot!.step };
        return progress;
      }
      if (progress.status === "finished") progress = { status: "on-track", step: progress.step };

      let touchesTrack = false;
      world.contactPairsWith(marble, (other) => {
        if (other.shape.type === RAPIER.ShapeType.TriMesh) touchesTrack ||= touches(other);
      });
      if (touchesTrack) {
        if (spot && spot.gap < TOUCH) {
          astray = 0;
          progress = { status: "on-track", step: spot.step };
        } else {
          astray += world.timestep;
          if (astray > BRUSH) progress = { status: "fallen", step: progress.step };
        }
      } else if (length(position) > SHELL_RADIUS - MARBLE_RADIUS - TOUCH) {
        progress = { status: "fallen", step: progress.step };
      }
      return progress;
    },
  };
}
