import { type Vec3, add, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../../simulation/vector";
import type { Edges, Section, Station } from "../index";
import { type Flat, type Moulding, type Plane, plate, rivet, thickened } from "../mouldings";
import { turnedSolid } from "../shapes";

/** What ball 3 is drawn with. Places are given as seen from above: x to the right, y away from the player, and height. */
export const DEGREE = Math.PI / 180;
export type Three = readonly [x: number, y: number, height: number];
export const place = ([x, y, height]: Three): Vec3 => ({ x, y: height, z: -y });
export const flat = ({ x, y, z }: Vec3): Three => [x, -z, y];

export type Extra = Partial<Pick<Station, "width" | "lips" | "thickness" | "rolling">>;
export const at = (where: Three, heading: Three, up: Three, extra: Extra = {}): Station => ({
  at: place(where),
  heading: unit(place(heading)),
  up: unit(place(up)),
  width: 1.5,
  rim: 0,
  lips: [0.4, 0.4],
  thickness: 0.2,
  ...extra,
});

/** Each face of the three plates: where a lane lies on it, by its own two measures, and which way it faces. */
export const HALF = 0.13;
const FLOOR = HALF + 0.02;
type OnFace = (u: number, v: number, du: number, dv: number, extra?: Extra) => Station;
/** On the level plate, by x and y. */
export const onTop: OnFace = (x, y, dx, dy, extra) => at([x, y, FLOOR], [dx, dy, 0], [0, 0, 1], extra);
export const beneath: OnFace = (x, y, dx, dy, extra) => at([x, y, -FLOOR], [dx, dy, 0], [0, 0, -1], extra);
/** On the front of the plate that stands across, by x and height. */
export const onFront: OnFace = (x, h, dx, dh, extra) => at([x, -FLOOR, h], [dx, 0, dh], [0, -1, 0], extra);
/** On the left of the plate that stands from front to back, by y and height. */
export const onLeft: OnFace = (y, h, dy, dh, extra) => at([-FLOOR, y, h], [0, dy, dh], [-1, 0, 0], extra);

/** The plates, for cutting them out and standing things on them. The upright ones are drawn by x and height, and by y and height. */
export const level = (height = HALF): Plane => ({ at: place([0, 0, height]), heading: place([0, 1, 0]), up: place([0, 0, 1]) });
export const across = (forward = HALF): Plane => ({ at: place([0, -forward, 0]), heading: place([0, 0, 1]), up: place([0, -1, 0]) });
export const alongside = (right = HALF): Plane => ({ at: place([right, 0, 0]), heading: place([0, 0, 1]), up: place([1, 0, 0]) });

/** Lets the lane roll over evenly through each station between two others. */
export function eased(stations: readonly Station[]): Station[] {
  return stations.map((here, i) => {
    const [before, after] = [stations[i - 1], stations[i + 1]];
    if (!before || !after || here.rolling) return here;
    const [came, goes] = [length(subtract(here.at, before.at)), length(subtract(after.at, here.at))];
    const turned = subtract(unit(after.up), unit(before.up));
    return length(turned) < 1e-6 ? here : { ...here, rolling: scale(turned, 1 / (came + goes)) };
  });
}

/** Up the way it faces, as where one plate meets another, or by a negative angle over and away from it. */
export function curl(from: Station, radius: number, degrees: number, extra: Extra = {}): Station[] {
  const [ahead, up] = [unit(from.heading), unit(from.up)];
  const sign = Math.sign(degrees);
  const count = Math.max(2, Math.round(Math.abs(degrees) / 40));
  const middle = add(from.at, scale(up, sign * radius));
  const axis = scale(cross(ahead, up), sign);
  return Array.from({ length: count }, (_, i) => {
    const turn = fromRotationVector(scale(axis, (Math.abs(degrees) * DEGREE * (i + 1)) / count));
    return { ...from, at: add(middle, rotate(turn, scale(up, -sign * radius))), heading: rotate(turn, ahead), up: rotate(turn, up), ...extra };
  });
}
export const onwards = (from: Station, by: number, extra: Extra = {}): Station => ({ ...from, at: add(from.at, scale(unit(from.heading), by)), ...extra });

export const lane = (name: string, color: Section["color"], steps: number, stations: readonly Station[], rest: Partial<Section> = {}): Section => ({
  name, color, steps, stations: eased(stations), ...rest,
});
export const last = ({ stations }: { stations: readonly Station[] }): Station => stations.at(-1)!;

/** A round peg with a domed head, standing on a floor. */
export function peg(foot: Vec3, up: Vec3, color: Moulding["color"], radius = 0.2, height = 0.85): Moulding {
  return {
    color,
    shape: turnedSolid(foot, up, [[-0.1, 0], [-0.1, radius], [height - radius * 0.8, radius], [height - radius * 0.35, radius * 0.82], [height - radius * 0.08, radius * 0.45], [height, 0]], 18),
  };
}

/** The plane that a station's floor lies in, with its heading. */
export const floorOf = ({ at, heading, up }: Station): Plane => ({ at, heading, up });

/** A flat bar between two places, `wide` across and facing `up`. */
export function bar(from: Three, to: Three, up: Three, color: Moulding["color"], wide = 0.7, thick = 0.3): Moulding {
  const [a, b, face] = [place(from), place(to), place(up)];
  const heading = subtract(b, a);
  const top = unit(subtract(face, scale(heading, dot(face, heading) / dot(heading, heading))));
  const long = length(heading);
  const half = wide / 2;
  return plate({ at: add(a, scale(top, thick / 2)), heading, up: top }, color, [[-half, 0], [half, 0], [half, long], [-half, long]], [], thick);
}

/** Two rivets side by side. */
export const rivets = (where: Three, along: Three, up: Three, apart = 0.8): Moulding[] =>
  [-0.5, 0.5].map((side) => rivet(add(place(where), scale(unit(place(along)), side * apart)), place(up), 0.2));

export const ring = (points: readonly Flat[]): Flat[] => points.slice(0, -1);
/** A window with round corners. */
export function pane(x: number, y: number, wide: number, tall: number, round = 0.45): Flat[] {
  const [w, t] = [wide / 2 - round, tall / 2 - round];
  return ([[w, t, 0], [-w, t, 90], [-w, -t, 180], [w, -t, 270]] as const).flatMap(([cx, cy, from]) =>
    [0, 22.5, 45, 67.5, 90].map((more): Flat => [x + cx + round * Math.cos((from + more) * DEGREE), y + cy + round * Math.sin((from + more) * DEGREE)]),
  );
}
export const strip = (path: readonly Flat[], wide: number): Flat[] => thickened(path, wide);
export const LIPS = (left: number, right = left): { lips: Edges } => ({ lips: [left, right] });
