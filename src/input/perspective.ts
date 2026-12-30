import type { Quat, Vec3 } from "../simulation";
import { conjugate, fromRotationVector, fromUpTo, multiply, rotate, scale, subtract, toRotationVector } from "../simulation/vector";

/**
 * The side the player looks from, moved by fingers. It only ever goes around the
 * room's vertical, so down stays down on the screen just as the phone is held.
 * It never touches the maze ball, the marble or gravity: it only decides from
 * where they are seen, and so what left, right, near and far mean to the hand.
 */
export function createPerspective() {
  /** Radians the scene is turned about the vertical, anticlockwise from above. */
  let around = 0;

  /** From what is seen on the screen to the phone's own axes. */
  function seenToPhone(up: Vec3): Quat {
    const toRoom = conjugate(fromUpTo(up));
    const eye = fromRotationVector({ x: 0, y: -around, z: 0 });
    return multiply(multiply(conjugate(toRoom), eye), toRoom);
  }

  return {
    around: () => around,
    /** Go around by a sideways drag in shell radii, so that the near side follows the finger. */
    drag(right: number) {
      around += right;
    },
    /** Go around by a twist of two fingers, in radians anticlockwise on the screen. */
    twist(angle: number, up: Vec3) {
      // Seen from below, the same turn looks the other way round.
      around += up.z < 0 ? -angle : angle;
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
      around = 0;
    },
  };
}
