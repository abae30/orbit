import RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS, SHELL_RADIUS } from "../dimensions";
import { type Vec3, conjugate, fromUpTo, length, multiply, rotate } from "./vector";

/**
 * The inside of the shell, as the marble feels it.
 *
 * A mesh sphere would have flat faces the marble rattles over and thin walls it
 * could tunnel through. A round marble only ever touches a round shell at the
 * point nearest to it, so instead a solid half-space is kept tangent to the
 * shell at that point. The contact is perfectly smooth and has no far side.
 *
 * The half-space belongs to the maze ball's body, so friction sees the shell's
 * surface moving as it turns. Everything inside the shell is on the open side of
 * the half-space wherever it sits, so it can never foul the track.
 */
export function createShellContact(world: RAPIER.World, mazeBall: RAPIER.RigidBody) {
  const wall = world.createCollider(
    new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 }))
      .setTranslation(0, -SHELL_RADIUS, 0)
      .setFriction(0.3)
      .setRestitution(0.4),
    mazeBall,
  );

  return {
    /** Call before every physics step with where the marble and shell will be after it. */
    follow(marble: Vec3, centre: Vec3) {
      const offset = { x: marble.x - centre.x, y: marble.y - centre.y, z: marble.z - centre.z };
      const distance = length(offset);
      // Well inside, the wall is out of reach wherever it was last put. Leaving it
      // alone there lets a marble resting on the track fall asleep.
      if (distance < SHELL_RADIUS - 3 * MARBLE_RADIUS) return;

      const inward = { x: -offset.x / distance, y: -offset.y / distance, z: -offset.z / distance };
      const toLocal = conjugate(mazeBall.rotation());
      const local = rotate(toLocal, inward);
      wall.setTranslationWrtParent({
        x: -local.x * SHELL_RADIUS,
        y: -local.y * SHELL_RADIUS,
        z: -local.z * SHELL_RADIUS,
      });
      wall.setRotationWrtParent(multiply(toLocal, fromUpTo(inward)));
    },
  };
}
