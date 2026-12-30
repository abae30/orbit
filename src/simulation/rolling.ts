import type RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS } from "../dimensions";
import { type Vec3, add, cross, length, scale, subtract } from "./vector";

/** Steepest slope, as rise over run, that rolling resistance alone can hold the marble on. */
const RESISTANCE = 0.005;

/**
 * Rolling resistance, which the physics engine does not model: a steady drag on
 * the marble's motion over whatever it touches, so that it comes to a stop
 * instead of creeping for ever. It can only slow that motion, never cause any.
 */
export function resistRolling(
  marble: RAPIER.RigidBody,
  mazeBall: RAPIER.RigidBody,
  gravity: number,
  dt: number,
) {
  // How the maze ball is moving where the marble is.
  const turning = mazeBall.angvel();
  const arm = subtract(marble.translation(), mazeBall.translation());
  const carried = add(mazeBall.linvel(), cross(turning, arm));

  const travel = subtract(marble.linvel(), carried);
  const spin = subtract(marble.angvel(), turning);
  const speed = Math.max(length(travel), length(spin) * MARBLE_RADIUS);
  if (speed === 0) return;
  // A rolling sphere picks up 5/7 of the slope's pull, so resists by as much.
  const kept = Math.max(0, 1 - ((5 / 7) * RESISTANCE * gravity * dt) / speed);
  const slowed = (relative: Vec3, surface: Vec3) => add(surface, scale(relative, kept));
  marble.setLinvel(slowed(travel, carried), false);
  marble.setAngvel(slowed(spin, turning), false);
}
