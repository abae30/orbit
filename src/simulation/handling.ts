import {
  IDENTITY,
  type Quat,
  type Vec3,
  conjugate,
  fromRotationVector,
  length,
  multiply,
  normalize,
  toRotationVector,
} from "./vector";

/** Seconds for the maze ball to close about two thirds of the gap to the hand. */
const LAG = 0.04;
/**
 * The furthest, in radians, the hand can get ahead before it slips on the shell.
 * It bounds both the top turning speed (MAX_LEAD / LAG) and the time to settle.
 */
const MAX_LEAD = 0.8;

/**
 * The feel of the maze ball in the hand: it chases the pose the player asked
 * for with a little weight, and settles there without coasting.
 */
export function createHandling() {
  let asked: Quat = { ...IDENTITY };
  let held: Quat = { ...IDENTITY };

  return {
    /** Rotate by a vector in screen axes: direction is the axis, length the angle. */
    turn(rotation: Vec3) {
      asked = normalize(multiply(fromRotationVector(rotation), asked));
      const lead = toRotationVector(multiply(asked, conjugate(held)));
      const angle = length(lead);
      if (angle > MAX_LEAD) asked = normalize(multiply(scaled(lead, MAX_LEAD / angle), held));
    },
    /** The pose after `dt` more seconds. */
    advance(dt: number): Quat {
      const lead = toRotationVector(multiply(asked, conjugate(held)));
      held = normalize(multiply(scaled(lead, 1 - Math.exp(-dt / LAG)), held));
      return held;
    },
  };
}

function scaled(v: Vec3, by: number): Quat {
  return fromRotationVector({ x: v.x * by, y: v.y * by, z: v.z * by });
}
