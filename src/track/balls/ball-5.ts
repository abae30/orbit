import { type Vec3, add, cross, length, scale, subtract, unit } from "../../simulation/vector";
import { type Section, type Station, type Track, restingOn } from "../index";
import { home } from "../moulded";

export const name = "The roller coaster";

const DEGREE = Math.PI / 180;
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

type Shape = Partial<Pick<Station, "width" | "lips" | "thickness">>;
/** A place that the line passes through. Its heading follows from its neighbours', unless given. */
interface Knot extends Shape {
  at: Vec3;
  up: Vec3;
  heading?: Vec3;
}

const INSIDE = 8.45;
const on = (lat: number, lon: number, shape: Shape & { radius?: number; lean?: Vec3 } = {}): Knot => {
  const { radius = INSIDE, lean, ...rest } = shape;
  const out = vec(Math.cos(lat * DEGREE) * Math.cos(lon * DEGREE), Math.sin(lat * DEGREE), -Math.cos(lat * DEGREE) * Math.sin(lon * DEGREE));
  return { at: scale(out, radius), up: lean ? unit(lean) : scale(out, -1), ...rest };
};
const at = (x: number, y: number, z: number, up: Vec3 = UP, shape: Shape & { heading?: Vec3 } = {}): Knot => ({ at: vec(x, y, z), up: unit(up), ...shape });

const LANE: Shape = { width: 1.35, lips: [0.4, 0.4] };
type Made = Omit<Section, "stations"> & { stations: Station[] };
interface Part extends Omit<Section, "stations"> {
  knots: Knot[];
  shape?: Shape;
  apart?: boolean;
}

function course(first: Station, parts: readonly Part[]): Made[] {
  const all: { knot: Knot; part: number }[] = [{ knot: first, part: -1 }];
  parts.forEach(({ knots, shape }, part) => knots.forEach((knot) => all.push({ knot: { ...LANE, ...shape, ...knot }, part })));
  const starts = (i: number) => i === 0 || (all[i]!.part !== all[i - 1]!.part && parts[all[i]!.part]!.apart);
  const stations = all.map(({ knot }, i): Station => {
    const before = starts(i) ? undefined : all[i - 1]?.knot;
    const after = i + 1 < all.length && !starts(i + 1) ? all[i + 1]!.knot : undefined;
    const way = (a: Knot, b: Knot) => subtract(b.at, a.at);
    let heading = knot.heading;
    let rolling: Vec3 | undefined;
    if (before && after) {
      const [a, b] = [way(before, knot), way(knot, after)];
      const [la, lb] = [length(a), length(b)];
      heading ??= unit(add(scale(a, lb / la), scale(b, la / lb)));
      rolling = scale(subtract(after.up, before.up), 1 / (la + lb));
    }
    heading ??= unit(after ? way(knot, after) : way(before!, knot));
    return { rim: 0, width: 1.35, lips: [0.4, 0.4], ...knot, heading, ...(rolling && { rolling }) };
  });
  return parts.map(({ knots: _k, shape: _s, apart, ...part }, p) => {
    const from = all.findIndex((it) => it.part === p);
    if (from < 0) return { ...part, stations: [] };
    const to = all.length - 1 - [...all].reverse().findIndex((it) => it.part === p);
    return { ...part, stations: stations.slice(apart ? from : from - 1, to + 1) };
  });
}

/** Turns inside a circle, as in a loop. Angles from the bottom, going forwards and up. */
function coil(bottom: Vec3, forwards: Vec3, drift: Vec3, radius: number, from: number, to: number, count: number, drifted = (degrees: number) => degrees / 360): Knot[] {
  return Array.from({ length: count + 1 }, (_, i): Knot => {
    const degrees = from + ((to - from) * i) / count;
    const a = degrees * DEGREE;
    const out = add(scale(forwards, Math.sin(a)), scale(UP, -Math.cos(a)));
    return { at: add(add(bottom, scale(UP, radius)), add(scale(out, radius), scale(drift, drifted(degrees)))), up: scale(out, -1) };
  });
}

const start = home({ color: "yellow", out: vec(0, -0.35, 1), down: vec(0, -1, 0), leaves: "left", level: 70 });

const HIGH: Shape = { lips: [0.6, 0.6] };
const RAIL: Shape = { width: 0.42, lips: [0.2, 0.2] };
const FORTH = unit(vec(-0.5, 0, -1));
const LEFT = vec(FORTH.z, 0, -FORTH.x);
const LOOP = { bottom: vec(-1.75, 2.1, -2.35), radius: 2.3, drift: 2.4 };
/** The loop has moved aside before it comes down past its own beginning. */
const eased = (degrees: number) => {
  const share = Math.min(1, degrees / 290);
  return share * share * (3 - 2 * share);
};
const COILS = { bottom: vec(3.55, -4.9, -1), radius: 1.75, turns: 2, pitch: 2.3 };
const DISH = { at: vec(4.8, -1.0, 4.4), radius: 1.5, out: unit(vec(-0.2, 0, -1)) };

/** The top strap keeps this far to the right of the middle. */
const STRAP = 2.4;
const over = (z: number): Knot => {
  const spot = vec(STRAP, Math.sqrt(INSIDE ** 2 - STRAP ** 2 - z ** 2), z);
  return { at: spot, up: scale(spot, -1 / INSIDE) };
};
const railed = (lon: number, y: number, radius: number, shape: Shape = RAIL): Knot =>
  at(radius * Math.cos(lon * DEGREE), y, -radius * Math.sin(lon * DEGREE), UP, shape);

const parts: Part[] = [
  {
    name: "lift", color: "yellow", steps: 4,
    knots: [at(-3.0, -4.35, 2.95, vec(0.15, 1, 0)), at(-5.6, -3.9, 2.6, vec(0.6, 1, -0.1)), on(-23, 196), on(-22, 180), on(-30, 168)],
  },
  {
    name: "strap beneath", color: "lime", steps: 6,
    knots: [on(-43, 164), on(-57, 164), on(-72, 164), on(-87, 164), on(-78, 346), on(-63, 346), on(-48, 346), on(-33, 347)],
  },
  {
    name: "slalom", color: "purple", steps: 3, shape: { width: 2.4, lips: [0.55, 0.55] },
    knots: [on(-20, 348), on(-7, 350), on(6, 355), on(14, 5, { width: 1.8 })],
  },
  {
    name: "wavy wall", color: "orange", steps: 3, shape: { lips: [0.75, 0.75] },
    knots: [on(22, 20), on(27, 35), on(30, 50)],
  },
  { name: "strap over the top", color: "lime", steps: 5, knots: [on(38, 62), ...[-5.0, -3.0, -1.0, 1, 3.0].map(over)] },
  {
    name: "dive", color: "yellow", steps: 3, shape: HIGH,
    knots: [over(4.9), at(2.3, 5.2, 5.95, vec(-0.35, -0.1, -0.9)), at(2.0, 4.0, 5.5, vec(-0.35, 0.65, -0.65)), at(1.4, 3.5, 4.3), at(0.45, 3.45, 2.4)],
  },
  {
    name: "landing", color: "orange", steps: 1, apart: true,
    knots: [at(-0.15, 2.4, 1.2, UP, { width: 1.9, lips: [0.8, 0.8] }), at(-0.8, 2.25, -0.1, UP, { width: 1.6, lips: [0.8, 0.8] })],
  },
  { name: "loop", color: "orange", steps: 6, shape: { lips: [0.5, 0.5] }, knots: coil(LOOP.bottom, FORTH, scale(LEFT, LOOP.drift), LOOP.radius, 0, 360, 12, eased) },
  {
    name: "bank", color: "lime", steps: 3,
    knots: [at(-5.0, 2.1, -3.7, vec(-0.35, 1, 0.1)), at(-6.3, 2.6, -4.1, vec(0.1, 1, 0.8)), on(22, 160), on(29, 173)],
  },
  {
    name: "thin rail", color: "purple", steps: 7,
    knots: [
      on(33, 187, { lean: vec(0.5, 0.8, 0), width: 1.1, lips: [0.35, 0.35] }),
      railed(200, 4.7, 6.9), railed(216, 4.45, 7.1), railed(231, 3.8, 7.4), railed(245, 2.9, 7.75), railed(259, 1.8, 8), railed(273, 0.8, 8), railed(286, 0.1, 7.9),
      railed(297, -0.2, 7.5, { width: 1.1, lips: [0.35, 0.35] }), at(4.3, -0.3, 5.4, UP, { width: 1.15, lips: [0.35, 0.35] }),
    ],
  },
  { name: "dish", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: DISH.radius, wall: 0.6, gaps: [{ at: 0, wide: 56 }] } },
  {
    name: "drop in", color: "yellow", steps: 2, apart: true, shape: { lips: [0.5, 0.5] },
    knots: [
      { at: add(DISH.at, add(scale(DISH.out, 1.2), vec(0, -0.03, 0))), up: UP, heading: DISH.out, width: 1.3 },
      at(4.3, -1.6, 2.3, vec(0, 1, -0.5)), at(3.9, -3.3, 0.8, vec(0, 0.8, -0.8)),
    ],
  },
  { name: "corkscrew", color: "purple", steps: 8, shape: { width: 1.2, lips: [0.5, 0.5] }, knots: coil(COILS.bottom, vec(0, 0, -1), vec(-COILS.pitch, 0, 0), COILS.radius, 0, 360 * COILS.turns, 24) },
  {
    name: "way on to the rods", color: "lime", steps: 2,
    knots: [at(-2.0, -5.0, -3.2), at(-1.2, -5.4, -5.2, vec(0, 0.8, 0.5)), on(-41, 88), on(-41, 76)],
  },
  { name: "twin rods", color: "orange", steps: 2, knots: [], form: { kind: "rods", apart: 0.62, radius: 0.15 }, tucked: true },
  { name: "finish cup", color: "lime", steps: 1, finish: true, apart: true, knots: [on(-34, 40, { width: 1.5, lips: [0.6, 0.6] }), on(-31, 30, { width: 1.5, lips: [0.6, 0.6] }), on(-28, 20, { width: 1.5, lips: [0.6, 0.6] })] },
];

const sections: Made[] = [...start.sections.map((it) => ({ ...it, stations: [...it.stations] })), ...course(start.end, parts)];
const named = (title: string) => sections.find(({ name }) => name === title)!;

named("dish").stations = [{ at: DISH.at, heading: DISH.out, up: UP, width: 1, rim: 0 }];

/** A place by a station: so far on, to the right and above. */
const by = ({ at, heading, up }: Station, on: number, right: number, above: number): Vec3 =>
  add(at, add(add(scale(unit(heading), on), scale(cross(unit(heading), unit(up)), right)), scale(unit(up), above)));
{
  const [from, to] = [named("way on to the rods").stations.at(-1)!, named("finish cup").stations[0]!];
  named("twin rods").stations = [
    { ...from, at: by(from, -0.5, 0, -0.13), rolling: undefined },
    { ...from, at: by(from, -0.15, 0, 0), rolling: undefined },
    ...[on(-39.5, 64), on(-37, 52)].map((knot, i): Station => ({ ...from, rolling: undefined, ...knot, heading: unit(subtract(to.at, from.at)), width: 1, ...(i < 0 && {}) })),
    { ...to, at: by(to, 0.15, 0, 0.04), rolling: undefined },
    { ...to, at: by(to, 0.5, 0, -0.1), rolling: undefined },
  ];
}

export const ball: Track = { start: restingOn(start.hollow), ring: "purple", sections };
