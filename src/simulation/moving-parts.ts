import RAPIER from "@dimforge/rapier3d-compat";
import type { MovingPart } from "../track";
import { type Pose, conjugate, multiply, seenFrom } from "./vector";

/** Grams per cubic centimetre. */
const PLASTIC_DENSITY = 1.1;
/** Stands in for friction in the hinges: how fast a swing dies away, per second. */
const HINGE_DAMPING = 2;

/**
 * The parts of the track that swing on hinges. Each is a loose body held to the
 * maze ball by its hinge alone, with no motor or spring, so only gravity, the
 * marble and the maze ball's own motion move it.
 */
export function createMovingParts(
  world: RAPIER.World,
  mazeBall: RAPIER.RigidBody,
  parts: readonly MovingPart[],
) {
  // Every body's origin is the maze ball's centre, so a part that has not moved
  // from its starting pose has the same pose as the maze ball.
  const placed = (): Pose => ({
    position: mazeBall.translation(),
    orientation: mazeBall.rotation(),
  });
  const { position, orientation } = placed();

  const bodies = parts.map(({ hinge, solid }) => {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setRotation(orientation)
        .setAngularDamping(HINGE_DAMPING),
    );
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(
        solid.vertices,
        solid.indices,
        RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
      )
        .setDensity(PLASTIC_DENSITY)
        .setFriction(0.3)
        .setRestitution(0.4),
      body,
    );
    const joint = world.createImpulseJoint(
      RAPIER.JointData.revolute(hinge.at, hinge.at, hinge.axis),
      mazeBall,
      body,
      true,
    ) as RAPIER.RevoluteImpulseJoint;
    // The hinge's limits stop it, not the track or the shell.
    joint.setContactsEnabled(false);
    if (hinge.limits) joint.setLimits(...hinge.limits);
    return body;
  });

  return {
    /** How each part has moved from its starting pose, in the maze ball's own axes. */
    poses(): Pose[] {
      const ball = placed();
      const toLocal = conjugate(ball.orientation);
      return bodies.map((body) => ({
        position: seenFrom(ball, body.translation()),
        orientation: multiply(toLocal, body.rotation()),
      }));
    },
    /** Puts every part back in its starting pose, still, wherever the maze ball is now. */
    returnToStart() {
      const { position, orientation } = placed();
      for (const body of bodies) {
        body.setTranslation(position, true);
        body.setRotation(orientation, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    },
  };
}
