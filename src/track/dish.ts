import { MARBLE_RADIUS } from "../dimensions";
import { type Vec3, add, dot, scale, subtract, unit } from "../simulation/vector";
import type { BowlSpot } from "./bowl";
import { type Moulding, type Plane, arc, circle, fence, plate } from "./mouldings";
import type { Station } from "./ribbon";

/**
 * A round, flat-floored dish with an upright wall, for the marble to drop into and leave by a
 * gap. The section has one station: the middle of its floor, with `heading` towards the way out.
 */
export interface Dish {
  kind: "dish";
  radius: number;
  /** Height of its wall. */
  wall: number;
  /** Openings in the wall: the direction of their middle, in degrees to the right of `heading`, and how wide each is, in degrees. */
  gaps: readonly { at: number; wide: number }[];
}

const FLOOR = 0.2;
const WALL = 0.16;

/** Its plastic, the floor first, and how to tell where in it a marble is. */
export function buildDish(station: Station, { radius, wall, gaps }: Dish, color: Moulding["color"]) {
  const plane: Plane = station;
  const outer = radius + WALL;
  const floor = plate(plane, color, circle(0, 0, outer), [], FLOOR);
  // Angles on the plane are anticlockwise from the right, and `heading` is at 90.
  const open = gaps.map(({ at, wide }) => ({ from: 90 - at - wide / 2, to: 90 - at + wide / 2 })).sort((a, b) => a.from - b.from);
  const spans: [number, number][] =
    open.length === 0
      ? [[0, 180], [180, 360]]
      : open.map(({ to }, i) => [to, i + 1 < open.length ? open[i + 1]!.from : open[0]!.from + 360]);
  const walls = spans.filter(([from, to]) => to - from > 1).map(([from, to]) => fence(plane, color, arc(0, 0, radius + WALL / 2, from, to), wall, WALL));
  const up = unit(station.up);
  const heading = unit(subtract(station.heading, scale(up, dot(station.heading, up))));
  const look = (marble: Vec3): BowlSpot | null => {
    const from = subtract(marble, station.at);
    const y = dot(from, up);
    const flat = subtract(from, scale(up, y));
    if (y < 0 || y > 3 || Math.hypot(flat.x, flat.y, flat.z) > outer) return null;
    const along = dot(flat, heading);
    return { travelled: along + radius, gap: y - MARBLE_RADIUS, at: add(station.at, flat), heading, up };
  };
  return { mouldings: [floor, ...walls], number: { along: 0, size: Math.min(1.05, radius * 0.8) }, look, length: 2 * radius };
}
