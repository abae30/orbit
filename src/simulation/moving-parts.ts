import RAPIER from "@dimforge/rapier3d-compat";
import type { Hinge, MovingPart } from "../track";
import { type Pose, conjugate, cross, length, multiply, rotate, seenFrom, subtract, unit } from "./vector";

/** Grams per cubic centimetre. */
const PLASTIC_DENSITY = 1.1;
/** Stands in for friction in the hinges: how fast a swing dies away, per second. */
const HINGE_DAMPING = 2;

/**
 * The parts of the track that swing on hinges. Each is a loose body held to the
 * maze ball by its hinge alone, with nothing to drive it, so only gravity, the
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
    if (hinge.drag) {
      // A motor told to stand still can only slow the swing, in proportion to its speed.
      joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
      joint.configureMotorVelocity(0, hinge.drag * swingingInertia(body, hinge));
    }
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
  };
}

/** How hard a part is to turn about its hinge: about its own middle, and more for hanging away from the axle. */
function swingingInertia(body: RAPIER.RigidBody, hinge: Hinge): number {
  body.recomputeMassPropertiesFromColliders();
  const axis = unit(hinge.axis);
  const own = rotate(conjugate(body.principalInertiaLocalFrame()), axis);
  const inertia = body.principalInertia();
  const aboutItsMiddle = inertia.x * own.x ** 2 + inertia.y * own.y ** 2 + inertia.z * own.z ** 2;
  const arm = length(cross(axis, subtract(body.localCom(), hinge.at)));
  return aboutItsMiddle + body.mass() * arm ** 2;
}
