import {
  type Quat,
  type Vec3,
  conjugate,
  fromRotationVector,
  length,
  multiply,
  normalize,
  scale,
  toRotationVector,
} from "./vector";

/** Seconds for the maze ball to close about two thirds of the gap to the hand. */
const LAG = 0.04;
/**
 * The furthest, in radians, the hand can get ahead before it slips on the shell.
 * It bounds both the top turning speed (MAX_LEAD / LAG) and the time to settle.
 */
const MAX_LEAD = 0.8;

/** Seconds from a shake to the maze ball's furthest point, whence it springs back. */
const SHAKE_TIME = 0.05;
/**
 * The furthest, in centimetres, that shakes can throw the hand from centre. One
 * shake then shifts the maze ball by 1 cm at most, and however they pile up the
 * shell stays within this distance and below 2 * MAX_THROW / SHAKE_TIME in speed.
 * Contacts give way if it moves much faster, so raise it with care.
 */
const MAX_THROW = Math.E;

/**
 * The feel of the maze ball in the hand: it chases the pose the player asked
 * for with a little weight, and settles there without coasting. A shake throws the
 * hand off centre; the hand comes back, and the maze ball chases it out and home.
 */
export function createHandling(opening: Quat) {
  let asked = opening;
  let held = opening;
  let hand: Vec3 = { x: 0, y: 0, z: 0 };
  let shift: Vec3 = { x: 0, y: 0, z: 0 };

  return {
    /** Rotate by a vector in screen axes: direction is the axis, length the angle. */
    turn(rotation: Vec3) {
      asked = normalize(multiply(fromRotationVector(rotation), asked));
      const lead = toRotationVector(multiply(asked, conjugate(held)));
      const angle = length(lead);
      if (angle > MAX_LEAD) asked = normalize(multiply(scaled(lead, MAX_LEAD / angle), held));
    },
    /** The pose the hand is at already, which the maze ball is still catching up with. */
    asked: (): Quat => asked,
    /** Jolt the maze ball by a vector in screen axes: the shift it will peak at. */
    shake(push: Vec3) {
      // Chasing a hand that returns at the same rate peaks at 1/e of the throw.
      hand = {
        x: hand.x + push.x * Math.E,
        y: hand.y + push.y * Math.E,
        z: hand.z + push.z * Math.E,
      };
      const reach = length(hand);
      if (reach > MAX_THROW) hand = scale(hand, MAX_THROW / reach);
    },
    /** The pose after `dt` more seconds. */
    advance(dt: number): { orientation: Quat; position: Vec3 } {
      const lead = toRotationVector(multiply(asked, conjugate(held)));
      held = normalize(multiply(scaled(lead, 1 - Math.exp(-dt / LAG)), held));

      const time = dt / SHAKE_TIME;
      const left = Math.exp(-time);
      shift = {
        x: (shift.x + hand.x * time) * left,
        y: (shift.y + hand.y * time) * left,
        z: (shift.z + hand.z * time) * left,
      };
      hand = scale(hand, left);
      return { orientation: held, position: shift };
    },
  };
}

function scaled(v: Vec3, by: number): Quat {
  return fromRotationVector(scale(v, by));
}
