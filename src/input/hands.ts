import type { Quat, Vec3 } from "../simulation";
import { add, conjugate, length, rotate, scale, subtract } from "../simulation/vector";
import { STEERING, type Steering } from "./steering";

const STILL: Vec3 = { x: 0, y: 0, z: 0 };
const DEGREE = Math.PI / 180;
/** Seconds by which the maze ball trails the hand that turns it. */
const TRAIL = 0.04;
/** Longest gap between frames, in seconds, that counts in full. */
const LONGEST = 0.1;

/**
 * Steers the maze ball by the phone: tilted from level it keeps turning that way, and
 * held level it stops. Turns are rotation vectors in screen axes.
 */
export function createHands(steering: Readonly<Steering> = STEERING) {
  let last: Quat | null = null;
  let level: Quat | null = null;
  let lean = STILL;
  let turning = STILL;
  let paused = false;

  /** Take the way the phone is held now as level. */
  function begin() {
    level = last;
    lean = turning = STILL;
  }

  return {
    /** The turn of the maze ball for a new reading of the phone's pose. */
    turn(pose: Quat): Vec3 {
      last = pose;
      if (paused || !level) begin();
      paused = false;
      const before = lean;
      lean = tiltSince(level!, pose);
      // Moving with the hand at once, it brakes as soon as the phone is tilted back.
      return scale(subtract(lean, before), steering.snappiness);
    },
    /**
     * The turn of the maze ball for time going by, however still the phone is. Ask once for
     * each frame. `toLevel` is the turn that would level the track under the marble.
     */
    pass(elapsed: number, toLevel: Vec3 = STILL): Vec3 {
      if (paused || !level) return STILL;
      const seconds = Math.min(LONGEST, elapsed);
      const far = length(lean);
      const over = far - steering.deadZone * DEGREE;
      const speed = Math.min(steering.topSpeed * DEGREE, steering.sensitivity * Math.max(0, over));
      const wanted = over > 0 ? scale(lean, speed / far) : STILL;
      // The maze ball trails what it is asked for, so ask that much ahead.
      const by = add(scale(wanted, seconds), scale(subtract(wanted, turning), TRAIL));
      turning = wanted;
      return over > 0 ? by : add(by, scale(toLevel, 1 - Math.exp(-seconds * steering.selfLevel)));
    },
    level: begin,
    /** Leave out however the phone is moved until the next reading, and go on from there. */
    pause() {
      paused = true;
    },
  };
}

/** How far the phone is tipped up from lying flat, and how far its right side is up, in radians. */
function tilt(pose: Quat) {
  const up = rotate(conjugate(pose), { x: 0, y: 0, z: 1 });
  return { back: Math.atan2(up.y, up.z), side: Math.asin(Math.min(1, Math.max(-1, up.x))) };
}

/** How much further it is tipped up, about x, and has its right side up, about z, than at first. */
function tiltSince(first: Quat, pose: Quat): Vec3 {
  const now = tilt(pose);
  const at = tilt(first);
  const back = now.back - at.back;
  return { x: Math.atan2(Math.sin(back), Math.cos(back)), y: 0, z: now.side - at.side };
}
