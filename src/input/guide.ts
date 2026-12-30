import type { Pose, Quat, SimulationState, Vec3 } from "../simulation";
import { conjugate, cross, dot, length, rotate, scale, subtract, unit } from "../simulation/vector";
import { type Spot, type Track, buildTrack } from "../track";

/** Where the player wants the marble to go, seen from above: right, and towards them. At most 1 long. */
export interface Push {
  right: number;
  near: number;
}

/** The marble's speed at a full push, in cm/s. */
const SPEED = 9;
/** How hard it is brought to that speed, per second. */
const EAGER = 5;
/** The share of a push across the track that is kept, so that it need not be aimed exactly. */
const ACROSS = 0.3;
/** How near the end of the track, in centimetres, the marble starts to run at a gap. */
const RUN_UP = 1.8;
/** From the running surface up to the middle of a marble on it, with a hair to spare. */
const CENTRE = 0.52;
/** And how much faster than it must, in cm/s, if that lands it too. */
const LEAP = 2;
/** How far off the track's own direction a push may be and still count in full: the cosine of that angle. */
const ROUGHLY = 0.6;
/** Radians that a full push across the track leans it, so that every push is seen to do something. */
const SIDEWAYS = 0.15;
/** Centimetres from the middle of the track beyond which the marble is pushed no further aside. */
const FROM_MIDDLE = 0.4;
/** The steepest that the track is leant, in radians. */
const STEEPEST = 0.35;
/** The maze ball goes around so as to keep the marble within this angle of the front, at so many radians a second. */
const FRONT = { within: 0.35, gain: 1.5, most: 0.9 };

/**
 * Turns the maze ball for a player who steers the marble. The marble is moved by
 * nothing but the maze ball's own turning: the track is held level under it, and
 * leant the way that it is to go.
 */
export function createGuide(track: Track) {
  const { below } = buildTrack(track.sections);
  /** The turn for the next so many seconds, as a rotation vector in screen axes. */
  /** The gentlest speed that carries the marble over a gap just ahead of it on to track again. Null without a gap, or a way over. */
  function leapFrom(local: Vec3, spot: Spot, orientation: Quat, parts: readonly Pose[]): number | null {
    // Along the middle of the track, so that a bend is not taken for its end.
    let last = spot;
    for (let gone = 0; ; gone += 0.3) {
      if (gone > RUN_UP) return null;
      const next = below(plus(last.at, plus(scale(last.heading, 0.3), scale(last.up, CENTRE))), parts);
      if (!next || next.gap > 0.4 || next.travelled < last.travelled) break;
      last = next;
    }
    // It leaves as far to one side as it is now.
    const aside = dot(subtract(local, spot.at), cross(spot.heading, spot.up));
    const off = plus(plus(last.at, scale(last.up, CENTRE)), scale(cross(last.heading, last.up), aside));
    const fall = rotate(conjugate(orientation), { x: 0, y: -981 / 2, z: 0 });
    const lands = (speed: number) => {
      for (let t = 0.02; t < 0.25; t += 0.01) {
        const at = plus(plus(off, scale(last.heading, speed * t)), scale(fall, t * t));
        const under = below(at, parts);
        if (under && under.travelled > last.travelled + 0.3 && under.gap < 0.12) return true;
      }
      return false;
    };
    for (let speed = 6; speed <= 30; speed += 2) if (lands(speed)) return speed + (lands(speed + LEAP) ? LEAP : 0);
    return null;
  }

  return (push: Push, { orientation, position: centre, marble, parts }: SimulationState, seconds: number): Vec3 => {
    const from = subtract(marble.position, centre);
    const local = rotate(conjugate(orientation), from);
    const around = goAround(from, seconds);
    const wish = { x: push.right * SPEED, y: 0, z: push.near * SPEED };
    // The marble rides around with the maze ball, or the track would slip along under it.
    const riding = seconds > 0 ? cross(scale(around, 1 / seconds), from) : around;
    const velocity = subtract(marble.velocity, riding);

    const spot = below(local, parts);
    if (spot && spot.gap < 0.6) {
      const heading = rotate(orientation, spot.heading);
      // Anything steeper is a wall that stops the marble, not a floor to bring under it.
      if (heading.y < -0.6) return around;
      const ahead = unit({ ...heading, y: 0 });
      if (!spot.finish && dot(wish, ahead) > 0.4 * SPEED) {
        const leap = leapFrom(local, spot, orientation, parts);
        if (leap) {
          return leant(rotate(orientation, spot.up), scale(ahead, leap), velocity, 1 - 0.5 ** (seconds * 60), 3 * seconds, 8);
        }
      }
      const full = SPEED * Math.hypot(push.right, push.near);
      const straight = dot(wish, ahead);
      const across = subtract(wish, scale(ahead, straight));
      // Less and less as the marble leaves the middle, and none when mostly pushed along, or narrow track would lose it.
      const aside = dot(subtract(from, rotate(orientation, spot.at)), across) / Math.max(length(across), 1e-9);
      const held = Math.min(1, Math.max(0, 1 - aside / FROM_MIDDLE));
      const mostly = Math.max(0, (length(across) / Math.max(full, 1e-9) - 0.8) / 0.2);
      const wanted = plus(scale(ahead, Math.max(-full, Math.min(full, straight / ROUGHLY))), scale(across, ACROSS * held));
      const tipped = scale(across, (SIDEWAYS * held * mostly) / SPEED);
      return plus(leant(rotate(orientation, spot.up), wanted, velocity, 1 - 0.5 ** (seconds * 60), 3 * seconds, EAGER, tipped), around);
    }
    // In the air there is nothing to lean.
    if (length(from) < 9.2) return around;
    // Fallen: the marble stays at the bottom, and the shell is rolled along under it.
    return plus(leant(scale(unit(from), -1), wish, velocity, 1 - 0.85 ** (seconds * 60), 1.5 * seconds), around);
  };
}

/**
 * Tells the turn that would level the track under the marble, as a rotation vector
 * in screen axes. None when there is no track under it, or it is all but a wall.
 */
export function createLeveller(track: Track) {
  const { below } = buildTrack(track.sections);
  return ({ orientation, position: centre, marble, parts }: SimulationState): Vec3 => {
    const spot = below(rotate(conjugate(orientation), subtract(marble.position, centre)), parts);
    if (!spot || spot.gap > 0.6) return LEVEL;
    const up = rotate(orientation, spot.up);
    if (up.y < 0.2) return LEVEL;
    const axis = cross(up, { x: 0, y: 1, z: 0 });
    const size = length(axis);
    return size < 1e-6 ? LEVEL : scale(axis, Math.atan2(size, up.y) / size);
  };
}

const LEVEL: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * Part of the turn that slopes the surface facing `up` so that the marble gets the
 * wanted velocity, and leans it by `extra` besides.
 */
function leant(up: Vec3, wanted: Vec3, velocity: Vec3, share: number, most: number, eager = EAGER, extra = LEVEL): Vec3 {
  // Tilting by an angle a rolls a marble at 5/7 g sin a.
  const push = scale(subtract(wanted, { ...velocity, y: 0 }), (eager * 1.4) / 981);
  const asked = plus(push, extra);
  const lean = scale(asked, Math.min(1, STEEPEST / Math.max(length(asked), 1e-9)));
  const goal = unit({ x: lean.x, y: 1, z: lean.z });
  const axis = cross(up, goal);
  const angle = Math.atan2(length(axis), dot(up, goal));
  return angle < 1e-6 ? { x: 0, y: 0, z: 0 } : scale(unit(axis), Math.min(most, angle * share));
}

/** The turn about the upright axis that brings the marble around to the player's side. */
function goAround({ x, z }: Vec3, seconds: number): Vec3 {
  const aside = Math.atan2(x, z);
  const over = Math.max(0, Math.abs(aside) - FRONT.within);
  // Near the axis it hardly matters, and a small movement would be a large angle.
  const speed = Math.min(FRONT.most, FRONT.gain * over) * Math.min(1, Math.hypot(x, z) / 4);
  return { x: 0, y: -Math.sign(aside) * speed * seconds, z: 0 };
}

function plus(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
