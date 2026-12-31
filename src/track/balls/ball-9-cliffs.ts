import { type Vec3, add, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../../simulation/vector";
import type { Station } from "../index";
import { type Flat, type Moulding, type Plane, fence, onPlane, plate } from "../mouldings";
import { DEGREE, type Extra, type Three, place } from "./ball-3-kit";

/**
 * A cliff: a flat slab standing in the shell, leaning and turned. Spots on it are given by `u`
 * along it and `v` up it, the same on both of its faces. Face 1 looks along `u` x `v`, face -1 away.
 */
export interface Cliff {
  middle: Vec3;
  u: Vec3;
  v: Vec3;
}
export type Face = 1 | -1;

/** Half of its thickness. */
export const HALF = 0.13;
const FLOOR = HALF + 0.02;

/** `along` and `over` are level: the way that u goes, and the way its top leans, by so many degrees. */
export function cliff(middle: Three, along: Three, over: Three, lean: number): Cliff {
  const [u, side] = [unit(place(along)), unit(place(over))];
  const level = unit(subtract(side, scale(u, dot(side, u))));
  return { middle: place(middle), u, v: add(scale({ x: 0, y: 1, z: 0 }, Math.cos(lean * DEGREE)), scale(level, Math.sin(lean * DEGREE))) };
}
export const facing = ({ u, v }: Cliff, face: Face): Vec3 => scale(cross(u, v), face);
/** The spot at u and v, so far in front of the middle of the slab on that face. */
export const spotOn = (it: Cliff, face: Face, u: number, v: number, off = HALF): Vec3 =>
  add(add(it.middle, add(scale(it.u, u), scale(it.v, v))), scale(facing(it, face), off));
export const wayOn = (it: Cliff, face: Face, u: number, v: number, off = 0): Vec3 => add(add(scale(it.u, u), scale(it.v, v)), scale(facing(it, face), off));

/** Track that lies on a face, which is then the floor. `lift` holds it off by so much more. */
export const onFace = (it: Cliff, face: Face) => (u: number, v: number, du: number, dv: number, { lift = 0, climb = 0, ...extra }: Extra & { lift?: number; climb?: number } = {}): Station => ({
  at: spotOn(it, face, u, v, FLOOR + lift),
  heading: unit(wayOn(it, face, du, dv, climb)),
  up: facing(it, face),
  width: 1.5,
  rim: 0,
  lips: [0.5, 0.5],
  thickness: 0.2,
  ...extra,
});

/** The plane of a face, for fences and pegs, and how to draw on it by u and v. */
export function drawing(it: Cliff, face: Face, off = HALF): { plane: Plane; flat: (points: readonly Flat[]) => Flat[] } {
  return {
    plane: { at: spotOn(it, face, 0, 0, off), heading: it.v, up: facing(it, face) },
    flat: (points) => points.map(([u, v]): Flat => [face * u, v]),
  };
}
export function fenceOn(it: Cliff, face: Face, color: Moulding["color"], path: readonly Flat[], height: number, thickness = 0.18, off = HALF + 0.02): Moulding {
  const { plane, flat } = drawing(it, face, off);
  return fence(plane, color, flat(path), height, thickness);
}

/** The slab itself. Corners of the outline that would come too near the shell are drawn in to it. */
export function slab(it: Cliff, color: Moulding["color"], outline: readonly Flat[], holes: readonly (readonly Flat[])[], radius = 8.4): Moulding {
  const { plane, flat } = drawing(it, 1);
  const n = facing(it, 1);
  const off = dot(it.middle, n);
  const foot: Flat = [-dot(it.middle, it.u), -dot(it.middle, it.v)];
  const most = Math.sqrt(radius ** 2 - (Math.abs(off) + HALF) ** 2);
  const inside = outline.map(([u, v]): Flat => {
    const far = Math.hypot(u - foot[0], v - foot[1]);
    const share = Math.min(1, most / far);
    return [foot[0] + (u - foot[0]) * share, foot[1] + (v - foot[1]) * share];
  });
  return plate(plane, color, flat(inside), holes, 2 * HALF);
}

/** Any track, and its fittings, at places by so far onwards, to the right and above a station. */
export function by({ at, heading, up }: Station, onwards: number, right: number, above: number): Vec3 {
  const [ahead, top] = [unit(heading), unit(up)];
  return add(at, add(add(scale(ahead, onwards), scale(cross(ahead, top), right)), scale(top, above)));
}
/** Around a bend in its own floor, to the left or by a negative angle to the right. */
export function turned(from: Station, radius: number, degrees: number, extra: Extra = {}): Station[] {
  const [ahead, up] = [unit(from.heading), unit(from.up)];
  const inwards = scale(cross(up, ahead), Math.sign(degrees) * radius);
  const count = Math.max(1, Math.ceil(Math.abs(degrees) / 31));
  return Array.from({ length: count }, (_, i) => {
    const turn = fromRotationVector(scale(up, (degrees * DEGREE * (i + 1)) / count));
    return { ...from, at: subtract(add(from.at, inwards), rotate(turn, inwards)), heading: rotate(turn, ahead), up, ...extra };
  });
}
/** A floor that rolls over sideways into a wall, or back, under a marble that goes smoothly on. */
export function bank(from: Station, to: Station, count = 7): Station[] {
  const [a, b] = [unit(from.up), unit(to.up)];
  const [start, end] = [add(from.at, scale(a, 0.5)), add(to.at, scale(b, 0.5))];
  const far = length(subtract(end, start));
  const [out, onto] = [scale(unit(from.heading), far), scale(unit(to.heading), far)];
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  const spot = (t: number): { at: Vec3; up: Vec3 } => {
    const [t2, t3] = [t * t, t * t * t];
    const centre = add(add(scale(start, 2 * t3 - 3 * t2 + 1), scale(out, t3 - 2 * t2 + t)), add(scale(end, 3 * t2 - 2 * t3), scale(onto, t3 - t2)));
    const way = unit(add(add(scale(start, 6 * t2 - 6 * t), scale(out, 3 * t2 - 4 * t + 1)), add(scale(end, 6 * t - 6 * t2), scale(onto, 3 * t2 - 2 * t))));
    const eased = 3 * t2 - 2 * t3;
    const towards = add(scale(a, Math.sin((1 - eased) * angle)), scale(b, Math.sin(eased * angle)));
    const up = unit(subtract(towards, scale(way, dot(towards, way))));
    return { at: subtract(centre, scale(up, 0.5)), up };
  };
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const mix = (x: number, y: number) => x + (y - x) * t;
    // The floor itself swings around below the marble, so it heads its own way.
    const heading = unit(subtract(spot(Math.min(1, t + 0.01)).at, spot(Math.max(0, t - 0.01)).at));
    return {
      ...to, ...spot(t), heading, width: mix(from.width, to.width), rim: 0,
      lips: [mix(from.lips?.[0] ?? 0.6, to.lips?.[0] ?? 0.6), mix(from.lips?.[1] ?? 0.6, to.lips?.[1] ?? 0.6)],
    };
  });
}
/** A wall across the end of a lane, `on` centimetres on from a station. */
export function stop(on: Station, onwards: number, height: number, color: Moulding["color"], thickness = 0.18): Moulding {
  const half = on.width / 2 + 0.14;
  return plate({ at: by(on, onwards + thickness / 2, 0, 0), heading: on.up, up: on.heading }, color, [[-half, -0.18], [half, -0.18], [half, height - 0.15], [half - 0.15, height], [0.15 - half, height], [-half, height - 0.15]], [], thickness);
}
export const apart = (a: Vec3, b: Vec3) => length(subtract(a, b));
export { onPlane };
