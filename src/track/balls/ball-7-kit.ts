import { SHELL_RADIUS } from "../../dimensions";
import { type Vec3, add, cross, dot, length, scale, subtract, unit } from "../../simulation/vector";
import type { Edges, Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, plate, rivet, tube } from "../mouldings";

/** What ball 7 is drawn with: lanes through rows of places, and the pegs, rivets and hoops on them. */

export const DEGREE = Math.PI / 180;
export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const UP = v(0, 1, 0);

/** Directions at a place, square to one another, and places by them: ahead, above and to the right. */
export function frame({ at, heading, up }: Pick<Station, "at" | "heading" | "up">) {
  const above = unit(up);
  const ahead = unit(subtract(heading, scale(above, dot(heading, above))));
  const right = cross(ahead, above);
  const way = (x: number, y: number, z = 0): Vec3 => add(add(scale(ahead, x), scale(above, y)), scale(right, z));
  return { ahead, above, right, way, place: (x: number, y: number, z = 0) => add(at, way(x, y, z)) };
}

type Shape = Partial<Pick<Station, "width" | "lips" | "thickness">>;
/** A place that a lane passes through. Its heading follows from its neighbours', unless given. */
export interface Knot extends Shape {
  at: Vec3;
  up?: Vec3;
  heading?: Vec3;
}
export const k = (x: number, y: number, z: number, more: Omit<Knot, "at"> = {}): Knot => ({ at: v(x, y, z), ...more });

export interface Part extends Omit<Section, "stations"> {
  knots: readonly Knot[];
  /** Of all its knots that say nothing else. */
  shape?: Shape;
}
export type Laid = Omit<Section, "stations"> & { stations: Station[] };

/** One smooth line of track from part to part, carrying on from a station or starting by itself. */
export function course(from: Station | null, parts: readonly Part[]): Laid[] {
  const all: { knot: Knot; part: number }[] = from ? [{ knot: from, part: -1 }] : [];
  parts.forEach(({ knots, shape }, part) => knots.forEach((knot) => all.push({ knot: { ...shape, ...knot }, part })));
  const upOf = ({ up }: Knot) => unit(up ?? UP);
  const stations = all.map(({ knot }, i): Station => {
    const [before, after] = [all[i - 1]?.knot, all[i + 1]?.knot];
    const way = (a: Knot, b: Knot) => subtract(b.at, a.at);
    let heading = knot.heading;
    let rolling: Vec3 | undefined;
    if (before && after) {
      const [a, b] = [way(before, knot), way(knot, after)];
      const [la, lb] = [length(a), length(b)];
      heading ??= add(scale(a, lb / la), scale(b, la / lb));
      const turned = scale(subtract(upOf(after), upOf(before)), 1 / (la + lb));
      if (length(turned) > 1e-6) rolling = turned;
    }
    heading ??= after ? way(knot, after) : way(before!, knot);
    return { rim: 0, width: 1.35, lips: [0.4, 0.4], ...knot, up: upOf(knot), heading: unit(heading), ...(rolling && { rolling }) };
  });
  return parts.map(({ knots: _, shape: __, ...part }, p) => {
    const first = all.findIndex((it) => it.part === p);
    const last = all.length - 1 - [...all].reverse().findIndex((it) => it.part === p);
    return { ...part, stations: stations.slice(Math.max(0, first - 1), last + 1) };
  });
}
export const endOf = ({ stations }: { stations: readonly Station[] }): Station => stations.at(-1)!;
/** A straight piece from one distance ahead of a station to another. */
export const straight = (on: Pick<Station, "at" | "heading" | "up">, from: number, to: number, shape: { width: number; lips: Edges; thickness?: number }, right = 0, above = 0): Station[] => {
  const { place, ahead, above: up } = frame(on);
  return [from, to].map((x) => ({ at: place(x, above, right), heading: ahead, up, rim: 0, ...shape }));
};

const RIM = SHELL_RADIUS - 0.02;
/** A square peg from some plastic straight out to the shell. It starts at `from`, which should lie inside that plastic. */
export function peg(from: Vec3, color: TrackColor, facing: Vec3 = UP, wide = 0.8, thick = 0.5): Moulding {
  const out = unit(from);
  const up = unit(subtract(facing, scale(out, dot(facing, out))));
  const [half, near] = [wide / 2, length(from)];
  return plate({ at: scale(up, thick / 2), heading: out, up }, color, [[-half, near], [half, near], [half, RIM - 0.25], [half - 0.12, RIM], [0.12 - half, RIM], [-half, RIM - 0.25]], [], thick);
}
/** The same from beneath the floor of some track. */
export function pegged(on: Station, color: TrackColor, wide = 0.8): Moulding {
  const { place, above, right, ahead } = frame(on);
  const root = place(0, -0.2);
  const out = unit(root);
  // Where it leaves aslant, it starts lower, so that no corner of it comes up through the floor.
  const rises = (wide / 2) * Math.abs(dot(out, right)) + 0.25 * Math.abs(dot(out, ahead)) - 0.1;
  return peg(add(root, scale(out, Math.max(0, rises / Math.max(0.3, -dot(out, above))))), color, on.heading, wide);
}
/** A flat bar from one place to another, `wide` across and facing about `up`. */
export function bar(a: Vec3, b: Vec3, up: Vec3, color: Moulding["color"], wide = 0.6, thick = 0.3): Moulding {
  const heading = subtract(b, a);
  const top = unit(subtract(up, scale(heading, dot(up, heading) / dot(heading, heading))));
  const [long, half] = [length(heading), wide / 2];
  return plate({ at: add(a, scale(top, thick / 2)), heading, up: top }, color, [[-half, 0], [half, 0], [half, long], [-half, long]], [], thick);
}
/** A pair of rivets side by side through the floor of some track, seen from behind it. */
export const riveted = (on: Station, back = 0, deep = 0.3): Moulding[] => {
  const { place, above } = frame(on);
  return [0.42, -0.42].map((aside) => rivet(place(back, -deep, aside), scale(above, -1), 0.2));
};
/** A hoop that stands over some track, for the marble to pass through. */
export const hoop = (on: Station, color: TrackColor, inner = 1.0): Moulding => {
  const { place, ahead } = frame(on);
  return tube(place(-0.15, 0.42), ahead, color, inner, inner + 0.16, 0.3, 36);
};
export const box = (wide: number, long: number, x = 0, y = 0): Flat[] => [[x - wide / 2, y - long / 2], [x + wide / 2, y - long / 2], [x + wide / 2, y + long / 2], [x - wide / 2, y + long / 2]];
