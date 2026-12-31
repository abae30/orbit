import { type Vec3, add, cross, dot, length, lerp, scale, subtract, unit } from "../../simulation/vector";
import type { Edges, Station } from "../index";

/** How ball 1 lays its lanes: rows of places, on the plate and on the inside of the shell. */

export const DEGREE = Math.PI / 180;
export const UP: Vec3 = { x: 0, y: 1, z: 0 };
export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** A level direction from the middle. 0 is the front, 90 the right, 180 the back, 270 the left. */
export const out = (degrees: number) => v(Math.sin(degrees * DEGREE), 0, Math.cos(degrees * DEGREE));
/** The level direction that goes round from there, towards greater angles. */
export const onwards = (degrees: number) => out(degrees + 90);
export const around = (degrees: number, radius: number, y = 0) => add(scale(out(degrees), radius), v(0, y, 0));
/** A direction from the middle, so many degrees up from level. */
export const facing = (degrees: number, up: number) => add(scale(out(degrees), Math.cos(up * DEGREE)), v(0, Math.sin(up * DEGREE), 0));

export interface Place {
  at: Vec3;
  up?: Vec3;
  /** Worked out from its neighbours where left out. */
  heading?: Vec3;
  width?: number;
  lips?: Edges;
}
type Extra = Omit<Place, "at">;

export const p = (x: number, y: number, z: number, extra: Extra = {}): Place => ({ at: v(x, y, z), ...extra });

/** A place near the shell with its floor against it, so that the marble runs as on the shell itself. `level` leans it towards lying flat. */
export const onShell = (direction: Vec3, far: number, { level = 0, ...extra }: Extra & { level?: number } = {}): Place => ({
  at: scale(unit(direction), far),
  up: unit(lerp(scale(unit(direction), -1), UP, level)),
  ...extra,
});

/** The direction part of the way along the shortest arc from one to another. */
export function between(a: Vec3, b: Vec3, t: number): Vec3 {
  const [from, to] = [unit(a), unit(b)];
  const angle = Math.acos(dot(from, to));
  return add(scale(from, Math.sin((1 - t) * angle) / Math.sin(angle)), scale(to, Math.sin(t * angle) / Math.sin(angle)));
}

/** Moulded track through a row of places. */
export function lane(places: readonly Place[], shape: { width: number; lips: Edges }): Station[] {
  const spots = places.map(({ at }) => at);
  const ups = places.map(({ up }) => unit(up ?? UP));
  const change = (of: readonly Vec3[], i: number) => {
    const [a, b] = [Math.max(0, i - 1), Math.min(of.length - 1, i + 1)];
    let far = 0;
    for (let k = a; k < b; k++) far += length(subtract(spots[k + 1]!, spots[k]!));
    return scale(subtract(of[b]!, of[a]!), 1 / far);
  };
  return places.map((place, i): Station => {
    const heading = unit(place.heading ?? change(spots, i));
    const up = unit(subtract(ups[i]!, scale(heading, dot(ups[i]!, heading))));
    return { at: place.at, heading, up, rolling: change(ups, i), rim: 0, width: place.width ?? shape.width, lips: place.lips ?? shape.lips };
  });
}

/** A station as a place, to carry on from in another row. */
export const from = ({ at, heading, up, width, lips }: Station): Place => ({ at, heading, up, width, lips: lips! });

/** Which way is right of a station's heading. */
export const rightOf = ({ heading, up }: Station) => unit(cross(heading, up));
/** A spot by a station: along its heading, to its right and above its floor. */
export const beside = (station: Station, along: number, right: number, above: number) =>
  add(station.at, add(scale(unit(station.heading), along), add(scale(rightOf(station), right), scale(unit(station.up), above))));

export const steps = (a: number, b: number, count: number) => Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
