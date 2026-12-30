import type { Quat, Vec3 } from "../simulation";
import { conjugate, fromRotationVector, fromUpTo, multiply, rotate, scale, subtract, toRotationVector } from "../simulation/vector";

/** As near to straight above or below as the player can look from, in radians. */
const STEEPEST = (88 * Math.PI) / 180;

/** Where the player looks from, relative to how the phone alone would show the maze ball. */
export interface Orbit {
  /** Radians the scene is turned about the room's vertical, anticlockwise from above. */
  around: number;
  /** Radians the eye is raised towards straight above. */
  over: number;
}

/**
 * The player's viewpoint, moved by a finger. It never touches the maze ball, the
 * marble or gravity: it only decides from where they are seen, and so what the
 * phone's left, right, near and far mean to the hand.
 */
export function createPerspective() {
  let orbit: Orbit = { around: 0, over: 0 };

  /** From what is seen on the screen to the phone's own axes. */
  function seenToPhone(up: Vec3): Quat {
    const toRoom = conjugate(fromUpTo(up));
    const eye = multiply(
      fromRotationVector({ x: 0, y: -orbit.around, z: 0 }),
      fromRotationVector({ x: -orbit.over, y: 0, z: 0 }),
    );
    return multiply(multiply(conjugate(toRoom), eye), toRoom);
  }

  return {
    orbit: (): Orbit => orbit,
    /** Move the eye by a drag in shell radii, so that the near side follows the finger. */
    look(right: number, down: number, up: Vec3) {
      // How high the phone itself is looking from.
      const held = Math.asin(Math.max(-1, Math.min(1, up.z)));
      const height = Math.max(-STEEPEST, Math.min(STEEPEST, held + orbit.over + down));
      orbit = { around: orbit.around + right, over: height - held };
    },
    /**
     * The turn of the maze ball, in the phone's axes, that looks on the screen
     * like the phone's own `turn`, while up went from `before` to `after`.
     */
    turn(turn: Vec3, before: Vec3, after: Vec3): Vec3 {
      const turned = multiply(fromRotationVector(turn), conjugate(seenToPhone(before)));
      return toRotationVector(multiply(seenToPhone(after), turned));
    },
    /** Gravity as it is, with any jolt on top of it going the way it looks on the screen. */
    pull(pull: Vec3, up: Vec3): Vec3 {
      const gravity = scale(up, -981);
      const jolt = rotate(seenToPhone(up), subtract(pull, gravity));
      return { x: gravity.x + jolt.x, y: gravity.y + jolt.y, z: gravity.z + jolt.z };
    },
    reset() {
      orbit = { around: 0, over: 0 };
    },
  };
}
