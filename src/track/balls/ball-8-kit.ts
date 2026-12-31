import { type Vec3, add, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../../simulation/vector";
import type { Section, Station } from "../index";
import type { Moulding } from "../mouldings";
import { type Ring, sweep } from "../ribbon";

/** What ball 8 is drawn with: places on spheres, smooth lines through them, and bars bent to any curve. */
export const DEGREE = Math.PI / 180;
export const UP: Vec3 = { x: 0, y: 1, z: 0 };
export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** A direction by degrees up from level and around, seen from above: 0 is to the right, 90 behind, 180 left and 270 in front. */
export const towards = (up: number, around: number): Vec3 =>
  vec(Math.cos(up * DEGREE) * Math.cos(around * DEGREE), Math.sin(up * DEGREE), -Math.cos(up * DEGREE) * Math.sin(around * DEGREE));

export type Shape = Partial<Pick<Station, "width" | "lips" | "thickness">>;
/** A place that a line passes through. Its heading follows from its neighbours', unless given. */
export interface Knot extends Shape {
  at: Vec3;
  up: Vec3;
  heading?: Vec3;
}
export const at = (x: number, y: number, z: number, up: Vec3 = UP, shape: Shape & { heading?: Vec3 } = {}): Knot => ({ at: vec(x, y, z), up: unit(up), ...shape });
/** Near the shell, with the floor's back to it. */
export const facingIn = (up: number, around: number, radius: number, shape: Shape = {}): Knot => {
  const out = towards(up, around);
  return { at: scale(out, radius), up: scale(out, -1), ...shape };
};
/** With the floor's back to the middle. */
export const facingOut = (up: number, around: number, radius: number, shape: Shape = {}): Knot => {
  const out = towards(up, around);
  return { at: scale(out, radius), up: out, ...shape };
};

/**
 * The line that the seam of a tennis ball makes, on which the marble goes about the outside of
 * the nest: up over the top, down one side, beneath, up behind and over the top again.
 */
const LOBE = 0.25;
export const seam = (degrees: number): Vec3 => {
  const t = degrees * DEGREE;
  const [a, b] = [1 - LOBE, LOBE];
  return unit(vec(a * Math.cos(t) + b * Math.cos(3 * t), -2 * Math.sqrt(a * b) * Math.sin(2 * t), -(a * Math.sin(t) - b * Math.sin(3 * t))));
};
export const onSeam = (degrees: number, radius: number, shape: Shape = {}): Knot => {
  const out = seam(degrees);
  return { at: scale(out, radius), up: out, ...shape };
};

export interface Part extends Omit<Section, "stations"> {
  knots: Knot[];
  /** Of all its knots that say nothing else. */
  shape?: Shape;
  /** It does not carry on from the part before. */
  apart?: boolean;
}
export type Made = Omit<Section, "stations"> & { stations: Station[] };

/** The whole line through the knots, as one smooth curve from part to part. */
export function course(parts: readonly Part[], first?: Knot): Made[] {
  const all: { knot: Knot; part: number }[] = first ? [{ knot: first, part: -1 }] : [];
  parts.forEach(({ knots, shape }, part) => knots.forEach((knot) => all.push({ knot: { ...shape, ...knot }, part })));
  const starts = (i: number) => i === 0 || (all[i]!.part !== all[i - 1]!.part && !!parts[all[i]!.part]!.apart);
  const stations = all.map(({ knot }, i): Station => {
    const before = starts(i) ? undefined : all[i - 1]!.knot;
    const after = i + 1 < all.length && !starts(i + 1) ? all[i + 1]!.knot : undefined;
    let heading = knot.heading;
    let rolling: Vec3 | undefined;
    if (before && after) {
      const [a, b] = [subtract(knot.at, before.at), subtract(after.at, knot.at)];
      const [la, lb] = [length(a), length(b)];
      heading ??= unit(add(scale(a, lb / la), scale(b, la / lb)));
      rolling = scale(subtract(after.up, before.up), 1 / (la + lb));
    }
    heading = unit(heading ?? (after ? subtract(after.at, knot.at) : subtract(knot.at, before!.at)));
    const up = unit(subtract(knot.up, scale(heading, dot(knot.up, heading))));
    return { rim: 0, width: 1.4, lips: [0.45, 0.45], ...knot, up, heading, ...(rolling && { rolling }) };
  });
  return parts.map(({ knots, shape: _, apart, ...part }, p) => {
    if (knots.length === 0) return { ...part, stations: [] };
    const from = all.findIndex((it) => it.part === p);
    return { ...part, stations: stations.slice(apart || from === 0 ? from : from - 1, from + knots.length) };
  });
}

/** Bends up the way it faces, or by a negative angle over and away from it. */
export function curl(from: Knot & { heading: Vec3 }, radius: number, degrees: number, extra: Shape = {}): (Knot & { heading: Vec3 })[] {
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

/** Places along a ribbon by how far along it they are, to the right of its middle and above its floor. */
export function along(stations: readonly Station[]) {
  const rings = sweep(stations);
  const gone = [0];
  rings.slice(1).forEach((ring, i) => gone.push(gone[i]! + length(subtract(ring.at, rings[i]!.at))));
  const long = gone.at(-1)!;
  const ringAt = (far: number): Ring => {
    const i = gone.findIndex((it) => it >= Math.min(long, Math.max(0, far)) - 1e-6);
    return rings[Math.max(0, i)]!;
  };
  return {
    long,
    ringAt,
    spot(far: number, right = 0, above = 0): Vec3 {
      const { at, heading, right: side, up } = ringAt(far);
      const over = far < 0 ? far : Math.max(0, far - long);
      return add(at, add(scale(heading, over), add(scale(side, right), scale(up, above))));
    },
  };
}

/** A place that a bar runs through: the middle of its foot, and which way it stands up. */
export interface Rest {
  at: Vec3;
  up: Vec3;
}

/** A bar with a rectangular section and worn edges, along any curve. `round` closes it on itself. */
export function bar(color: Moulding["color"], path: readonly Rest[], wide: number, high: number, round = false): Moulding {
  const vertices: number[] = [];
  const normals: number[] = [];
  const strip: number[] = [];
  const indices: number[] = [];
  const c = Math.min(0.05, wide / 4, high / 4);
  const [w, h] = [wide / 2, high];
  /** Its outline, clockwise seen along it. */
  const corners = [[-w, h - c], [c - w, h], [w - c, h], [w, h - c], [w, c], [w - c, 0], [c - w, 0], [-w, c]] as const;
  const count = path.length;
  const frames = path.map(({ at, up }, i) => {
    const before = path[round ? (i + count - 1) % count : Math.max(0, i - 1)]!.at;
    const after = path[round ? (i + 1) % count : Math.min(count - 1, i + 1)]!.at;
    const ahead = unit(subtract(after, before));
    const top = unit(subtract(up, scale(ahead, dot(up, ahead))));
    return { at, ahead, top, right: cross(ahead, top) };
  });
  const push = ({ at, top, right }: (typeof frames)[number], [x, y]: readonly [number, number], normal: Vec3, i: number) => {
    const spot = add(at, add(scale(right, x), scale(top, y)));
    vertices.push(spot.x, spot.y, spot.z);
    normals.push(normal.x, normal.y, normal.z);
    strip.push(x, i, y > h / 2 ? 1 : -1, high);
    return vertices.length / 3 - 1;
  };
  const slices = frames.map((frame, i) =>
    corners.map((from, k) => {
      const to = corners[(k + 1) % corners.length]!;
      const size = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const normal = add(scale(frame.right, -(to[1] - from[1]) / size), scale(frame.top, (to[0] - from[0]) / size));
      return [push(frame, from, normal, i), push(frame, to, normal, i)] as const;
    }),
  );
  for (let i = 0; i < (round ? count : count - 1); i++) {
    const [here, next] = [slices[i]!, slices[(i + 1) % count]!];
    corners.forEach((_, k) => {
      const [a, b] = here[k]!;
      const [d, e] = next[k]!;
      indices.push(a, b, d, d, b, e);
    });
  }
  if (!round) {
    for (const [i, sign] of [[0, -1], [count - 1, 1]] as const) {
      const frame = frames[i]!;
      const cap = corners.map((corner) => push(frame, corner, scale(frame.ahead, sign), i));
      for (let k = 1; k + 1 < cap.length; k++) indices.push(cap[0]!, ...(sign > 0 ? [cap[k + 1]!, cap[k]!] : [cap[k]!, cap[k + 1]!]));
    }
  }
  return { color, shape: { vertices: new Float32Array(vertices), normals: new Float32Array(normals), strip: new Float32Array(strip), indices: new Uint32Array(indices) } };
}

/** A straight bar whose top faces some way. */
export const strut = (color: Moulding["color"], from: Vec3, to: Vec3, up: Vec3, wide: number, high: number): Moulding => {
  const ahead = unit(subtract(to, from));
  const top = unit(subtract(up, scale(ahead, dot(up, ahead))));
  return bar(color, [from, to].map((spot) => ({ at: subtract(spot, scale(top, high / 2)), up: top })), wide, high);
};

/** Part of a hoop about the middle of the ball, or about a line through it: from one angle to another around `axis`. */
export function hoop(color: Moulding["color"], axis: Vec3, radius: number, wide: number, { off = 0, from = 0, to = 360, high = 0.22, start = UP }: { off?: number; from?: number; to?: number; high?: number; start?: Vec3 } = {}): Moulding {
  const line = unit(axis);
  const aside = Math.abs(dot(unit(start), line)) > 0.99 ? vec(1, 0, 0) : start;
  const zero = unit(subtract(aside, scale(line, dot(aside, line))));
  const other = cross(line, zero);
  const round = to - from >= 360;
  const inner = Math.sqrt(radius ** 2 - off ** 2);
  const count = Math.ceil(((to - from) / 360) * (20 + radius * 6));
  const path = Array.from({ length: round ? count : count + 1 }, (_, i): Rest => {
    const a = (from + ((to - from) * i) / count) * DEGREE;
    const place = add(scale(line, off), add(scale(zero, inner * Math.cos(a)), scale(other, inner * Math.sin(a))));
    return { at: place, up: unit(place) };
  });
  return bar(color, path, wide, high, round);
}

/** A thin wall that stands on a ribbon's floor along a path, by how far along and to the right of its middle. */
export function wallOn(stations: readonly Station[], color: Moulding["color"], path: readonly (readonly [far: number, right: number])[], height = 0.8, thick = 0.18): Moulding {
  const line = along(stations);
  const rests: Rest[] = [];
  path.forEach(([far, right], i) => {
    const [f0, r0] = path[i - 1] ?? [far, right];
    const count = i === 0 ? 1 : Math.max(1, Math.ceil(Math.hypot(far - f0, right - r0) / 0.5));
    for (let k = 1; k <= count; k++) {
      const f = f0 + ((far - f0) * k) / count;
      rests.push({ at: line.spot(f, r0 + ((right - r0) * k) / count, -0.08), up: line.ringAt(f).up });
    }
  });
  return bar(color, rests, thick, height + 0.08);
}
