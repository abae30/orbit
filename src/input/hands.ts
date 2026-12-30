import type { Quat, Vec3 } from "../simulation";
import type { Push } from "./guide";
import { type Steering, usualSteering } from "./steering";
import { add, conjugate, fromRotationVector, length, multiply, rotate, scale, subtract, toRotationVector } from "../simulation/vector";

/** What a way of playing is told each time the phone is found to have moved. */
interface Reading {
  /** How the phone is turned in the room, now and at the reading before. */
  pose: Quat;
  before: Quat;
  /**
   * The screen's axes, as if it stood upright, in the room: x to the holder's right,
   * y up and z towards the holder. They go around with the holder.
   */
  scene: Quat;
  /** The pose and scene when play began. */
  level: { pose: Quat; scene: Quat };
  /** Seconds since the reading before. */
  seconds: number;
  /** Whether a finger is on the screen. */
  touched: boolean;
}

/** One way for the phone to turn the maze ball. Turns are rotation vectors in screen axes. */
interface Feel {
  /** The turn for a movement of the phone. */
  moved(reading: Reading): Vec3;
  /** The turn for time going by, however still the phone is. `toLevel` is the one that would level the track under the marble. */
  passed?(seconds: number, toLevel: Vec3): Vec3;
  /** The phone's tilt in degrees: to the right, and towards the player. */
  leans?(): Push;
  /** Where the phone's tilt sends the marble. */
  pushes?(): Push;
}

export interface Version {
  name: string;
  /** What to expect, for the player who compares them. */
  hint: string;
  /** Whether the player steers the marble, and the maze ball turns by itself. */
  guided?: boolean;
  /** Whether the player can adjust it. */
  adjustable?: boolean;
  /** Starts it afresh, level as the phone is held now. It goes by `steering` as that changes. */
  begin(steering: Steering): Feel;
}

const STILL: Vec3 = { x: 0, y: 0, z: 0 };
const DEGREE = Math.PI / 180;

/** The phone's own turn since the reading before, to its holder's right, up and towards them. */
const byHolder = ({ pose, before, scene }: Reading) =>
  rotate(conjugate(scene), toRotationVector(multiply(pose, conjugate(before))));

/** How many times as far the maze ball turns, for a phone turning this fast in radians a second. */
function quickened(speed: number): number {
  const [slow, fast, most] = [40 * DEGREE, 200 * DEGREE, 2.5];
  return 1 + (most - 1) * Math.min(1, Math.max(0, (speed - slow) / (fast - slow)));
}

/** For steering the marble: radians of tilt that do nothing, and that push it fully. */
const PUSH = { rest: 3 * DEGREE, full: 20 * DEGREE };

/** Seconds by which the maze ball trails the hand that turns it. */
const TRAIL = 0.04;

/** Ways to play that the owner is choosing between, from number 6 on. All but one will go. */
export const FIRST_VERSION = 6;
export const VERSIONS: readonly Version[] = [
  {
    name: "The one you liked",
    hint: "Just as it was, to compare with.",
    begin: () => ({
      moved: ({ pose, before, level }) =>
        rotate(conjugate(level.pose), toRotationVector(multiply(pose, conjugate(before)))),
    }),
  },
  {
    name: "True spin",
    hint: "The ball copies your phone exactly. Turn all the way around and so does the ball.",
    begin: () => ({ moved: byHolder }),
  },
  {
    name: "Look under",
    hint: "Like 7, but raise the phone and the ball tips back to show its underside.",
    begin: () => ({
      moved(reading) {
        const { x, y, z } = byHolder(reading);
        return { x: -x, y, z };
      },
    }),
  },
  {
    name: "Quick wrist",
    hint: "Move slowly for fine control. Flick, and the ball turns much further.",
    begin() {
      let speed = 0;
      return {
        moved(reading) {
          const by = byHolder(reading);
          if (reading.seconds <= 0) return by;
          // Evened out over a few readings, as single ones are uneven.
          speed += (length(by) / reading.seconds - speed) * (1 - Math.exp(-reading.seconds / 0.05));
          return scale(by, quickened(speed));
        },
      };
    },
  },
  {
    name: "Grab it",
    hint: "The phone turns the ball only while your thumb is on the screen. Let go, move back, grab again.",
    begin: () => ({ moved: (reading) => (reading.touched ? scale(byHolder(reading), 1.75) : STILL) }),
  },
  {
    name: "Springs back",
    hint: "The ball tips twice as far as the phone, and comes back when you do.",
    begin() {
      let tipped: Quat | null = null;
      return {
        moved({ pose, level }) {
          const own = multiply(
            multiply(conjugate(level.scene), multiply(pose, conjugate(level.pose))),
            level.scene,
          );
          // Twice over, which also goes on smoothly past half a turn.
          const now = multiply(own, own);
          const by = tipped ? toRotationVector(multiply(now, conjugate(tipped))) : toRotationVector(now);
          tipped = now;
          return by;
        },
      };
    },
  },
  {
    name: "Steer",
    hint: "Tilt a little and the ball keeps turning that way. Hold level, and it stops and levels itself.",
    adjustable: true,
    begin(steering) {
      let lean = STILL;
      let turning = STILL;
      return {
        moved({ pose, level }) {
          const before = lean;
          lean = tiltSince(level.pose, pose);
          // Moving with the hand at once, it brakes as soon as the phone is tilted back.
          return scale(subtract(lean, before), steering.snappiness);
        },
        passed(seconds, toLevel) {
          const far = length(lean);
          const over = far - steering.deadZone * DEGREE;
          const speed = Math.min(steering.topSpeed * DEGREE, steering.sensitivity * Math.max(0, over));
          const wanted = over > 0 ? scale(lean, speed / far) : STILL;
          // The maze ball trails what it is asked for, so ask that much ahead.
          const by = add(scale(wanted, seconds), scale(subtract(wanted, turning), TRAIL));
          turning = wanted;
          return over > 0 ? by : add(by, scale(toLevel, 1 - Math.exp(-seconds * steering.selfLevel)));
        },
        leans: () => ({ right: -lean.z / DEGREE, near: lean.x / DEGREE }),
      };
    },
  },
  {
    name: "Steer the marble",
    hint: "Tilt, or drag a thumb, to say where the marble goes. The ball turns itself to take it there.",
    guided: true,
    begin() {
      let lean = STILL;
      return {
        moved({ pose, level }) {
          lean = tiltSince(level.pose, pose);
          return STILL;
        },
        pushes() {
          const far = length(lean);
          if (far <= PUSH.rest) return { right: 0, near: 0 };
          const strength = Math.min(1, (far - PUSH.rest) / (PUSH.full - PUSH.rest)) / far;
          // Its right side up, things roll left. Its top up, they roll towards the player.
          return { right: -lean.z * strength, near: lean.x * strength };
        },
      };
    },
  },
];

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

/** Tells which way whoever holds the phone faces. */
function createFacing() {
  /** Radians from the phone's top edge, clockwise, to the side of the screen that is up in the room. */
  let lean = 0;
  return (pose: Quat): Quat => {
    const up = rotate(conjugate(pose), { x: 0, y: 0, z: 1 });
    // Tipped on past lying flat, the screen's lower side is up. The holder has not turned around.
    const over = up.x * Math.sin(lean) + up.y * Math.cos(lean) < 0 ? -1 : 1;
    const off = Math.atan2(over * up.x, over * up.y) - lean;
    // Lying flat, no side of the screen is up, so it stays as it was.
    const sure = Math.min(1, Math.max(0, (Math.hypot(up.x, up.y) - 0.2) / 0.4));
    lean += sure * Math.atan2(Math.sin(off), Math.cos(off));
    const right = rotate(pose, { x: Math.cos(lean), y: -Math.sin(lean), z: 0 });
    return multiply(
      fromRotationVector({ x: 0, y: 0, z: Math.atan2(right.y, right.x) }),
      fromRotationVector({ x: Math.PI / 2, y: 0, z: 0 }),
    );
  };
}

/** Longest gap between frames or readings, in seconds, that counts in full. */
const LONGEST = 0.1;

/** Follows the phone, and says how that turns the maze ball. */
export function createHands(version: Version = VERSIONS[0]!, steering: Steering = usualSteering()) {
  let feel = version.begin(steering);
  let facing = createFacing();
  let last: Reading["level"] | null = null;
  let level: Reading["level"] | null = null;
  let paused = false;

  /** Take the way the phone is held now as where play begins. */
  function begin() {
    level = last;
    feel = version.begin(steering);
  }

  return {
    /** Play another way from here on. */
    use(next: Version) {
      version = next;
      begin();
    },
    /** The turn of the maze ball for a new reading of the phone's pose, so many seconds after the last. */
    turn(pose: Quat, { seconds = 1 / 60, touched = false } = {}): Vec3 {
      if (paused) facing = createFacing();
      const before = paused || !last ? pose : last.pose;
      const scene = facing(pose);
      last = { pose, scene };
      if (paused || !level) begin();
      paused = false;
      return feel.moved({ pose, before, scene, level: level!, seconds: Math.min(LONGEST, seconds), touched });
    },
    /** The turn of the maze ball for time going by. Ask once for each frame. */
    pass(seconds: number, toLevel: Vec3 = STILL): Vec3 {
      return paused || !level ? STILL : (feel.passed?.(Math.min(LONGEST, seconds), toLevel) ?? STILL);
    },
    /** Where the phone's tilt sends the marble, in a version where the player steers that. */
    pushes: (): Push => (paused ? null : feel.pushes?.()) ?? { right: 0, near: 0 },
    /** The phone's tilt in degrees, in a version that goes by that. */
    leans: (): Push => feel.leans?.() ?? { right: 0, near: 0 },
    level: begin,
    /** Leave out however the phone is moved until the next reading, and go on from there. */
    pause() {
      paused = true;
    },
  };
}
