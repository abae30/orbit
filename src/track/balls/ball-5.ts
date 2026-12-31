import { type Vec3, add, conjugate, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../../simulation/vector";
import type { Section, Station, Track, TrackColor } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, type Plane, arc, circle, plate, rivet, slot, tube } from "../mouldings";
import { type Ring, sweep } from "../ribbon";

export const name = "The roller coaster";

/**
 * One long line at every height: up from the start in front, right beneath the bottom, up the
 * right side, over the top, down and across a gap into a loop, around the front on a rail, and
 * through a dish and a corkscrew to two rods at the back.
 *
 * `on` gives places near the shell by degrees up from the middle and degrees around it, as seen
 * from above: 0 is to the right, 90 at the back, 180 to the left and 270 in front.
 */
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

/** From the middle of the shell to the floors that face it. A loose marble still passes behind them. */
const INSIDE = 8.45;
const on = (lat: number, lon: number, shape: Shape & { radius?: number } = {}): Knot => {
  const { radius = INSIDE, ...rest } = shape;
  const out = vec(Math.cos(lat * DEGREE) * Math.cos(lon * DEGREE), Math.sin(lat * DEGREE), -Math.cos(lat * DEGREE) * Math.sin(lon * DEGREE));
  return { at: scale(out, radius), up: scale(out, -1), ...rest };
};
const at = (x: number, y: number, z: number, up: Vec3 = UP, shape: Shape & { heading?: Vec3 } = {}): Knot => ({ at: vec(x, y, z), up: unit(up), ...shape });

const LANE: Shape = { width: 1.35, lips: [0.4, 0.4] };
type Made = Omit<Section, "stations"> & { stations: Station[] };
interface Part extends Omit<Section, "stations"> {
  knots: Knot[];
  /** Of all its knots that say nothing else. */
  shape?: Shape;
  /** It does not carry on from the part before. */
  apart?: boolean;
}

/** The whole line through the knots, as one smooth curve from part to part. */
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
/** Narrower than the marble, which rides on its two lips, hardly higher than on a floor. */
const RAIL: Shape = { width: 0.5, lips: [0.15, 0.15] };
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
    knots: [at(-2.8, -4.4, 3.15, vec(0.1, 1, 0)), at(-4.6, -4.15, 2.6, vec(0.2, 1, -0.05)), at(-6.2, -3.8, 1.75, vec(0.5, 1, -0.15)), at(-7.3, -3.45, 0.35, vec(0.85, 0.6, -0.1)), on(-25, 171), on(-32, 165)],
  },
  {
    name: "strap beneath", color: "lime", steps: 6,
    knots: [on(-43, 164), on(-57, 164), on(-72, 164), on(-87, 164), on(-78, 346), on(-63, 346), on(-48, 346), on(-33, 347)],
  },
  {
    name: "slalom", color: "purple", steps: 3, shape: { width: 2.4, lips: [0.55, 0.55] },
    knots: [on(-20, 348), on(-6, 350), on(9, 357), on(18, 9, { width: 1.35, lips: [0.6, 0.6] })],
  },
  {
    name: "wavy wall", color: "orange", steps: 3,
    // It sways from side to side, and the crests of its walls go up and down.
    knots: [on(22, 17), on(25.5, 25), on(26, 34), on(29.5, 42), on(30.5, 52)].map((knot, i) => ({ ...knot, lips: i % 2 ? [0.6, 1.05] : [1.05, 0.6] })),
  },
  { name: "strap over the top", color: "lime", steps: 5, knots: [on(38, 63), ...[-5.0, -3.0, -1.0, 1, 3.0].map(over)] },
  {
    name: "dive", color: "yellow", steps: 3, shape: HIGH,
    knots: [over(4.9), at(2.3, 5.25, 6.1, vec(-0.35, -0.1, -0.9)), at(2.0, 4.0, 5.7, vec(-0.35, 0.65, -0.65)), at(1.4, 3.5, 4.45), at(0.45, 3.45, 2.4)],
  },
  {
    // The jump comes down between high walls on the way into it.
    name: "loop", color: "orange", steps: 6, apart: true, shape: { lips: [0.5, 0.5] },
    knots: [
      at(-0.15, 2.4, 1.2, UP, { width: 1.9, lips: [0.8, 0.8] }), at(-0.8, 2.25, -0.1, UP, { width: 1.6, lips: [0.8, 0.8] }),
      ...coil(LOOP.bottom, FORTH, scale(LEFT, LOOP.drift), LOOP.radius, 0, 360, 12, eased),
    ],
  },
  {
    name: "bank", color: "lime", steps: 3, shape: { lips: [0.4, 0.55] },
    knots: [at(-4.25, 2.05, -2.5, vec(-0.1, 1, 0)), at(-4.75, 2.35, -3.6, vec(-0.1, 1, 0.05)), at(-5.75, 2.85, -4.25, vec(0, 1, 0.15)), at(-6.75, 3.45, -3.55, vec(0.1, 1, 0.1)), at(-7.1, 3.9, -2.4, vec(0.15, 1, 0))],
  },
  {
    name: "thin rail", color: "purple", steps: 7,
    knots: [
      // Its lips sink before it narrows, or the marble would wedge between them.
      at(-7.15, 4.3, 0, vec(0.08, 1, 0), { width: 1.1, lips: [0.3, 0.35] }), railed(191.5, 4.35, 7.1, { width: 0.85, lips: [0.17, 0.17] }),
      railed(204, 4.3, 7.1, { width: 0.63, lips: [0.15, 0.15] }), railed(217, 4.1, 7.2), railed(231, 3.8, 7.4), railed(245, 2.9, 7.75), railed(259, 1.8, 8), railed(273, 0.8, 8), railed(286, 0.1, 7.9),
      railed(297, -0.2, 7.5, { width: 1.1, lips: [0.35, 0.35] }), at(4.3, -0.3, 5.4, UP, { width: 1.15, lips: [0.35, 0.35] }),
    ],
  },
  { name: "dish", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: DISH.radius, wall: 0.6, gaps: [{ at: 0, wide: 56 }] } },
  {
    name: "drop in", color: "yellow", steps: 2, apart: true, shape: { lips: [0.5, 0.5] },
    knots: [
      { at: add(DISH.at, add(scale(DISH.out, 1.3), vec(0, -0.03, 0))), up: UP, heading: DISH.out, width: 1.3, lips: [0.35, 0.35] },
      at(4.3, -1.6, 2.3, vec(0, 1, -0.5)), at(3.9, -3.3, 0.8, vec(0, 0.8, -0.8)),
    ],
  },
  { name: "corkscrew", color: "purple", steps: 8, shape: { width: 1.2, lips: [0.5, 0.5] }, knots: coil(COILS.bottom, vec(0, 0, -1), vec(-COILS.pitch, 0, 0), COILS.radius, 0, 360 * COILS.turns, 24) },
  {
    name: "way on to the rods", color: "yellow", steps: 2,
    knots: [at(-2.05, -5.0, -3.3), at(-1.3, -5.4, -5.35, vec(0, 0.8, 0.5)), on(-41, 88), on(-41, 76, { thickness: 0.36 })],
  },
  { name: "twin rods", color: "orange", steps: 2, knots: [], form: { kind: "rods", apart: 0.62, radius: 0.14 }, tucked: true },
  { name: "finish cup", color: "lime", steps: 1, finish: true, apart: true, knots: [on(-34, 40, { radius: 8.72, width: 1.5, lips: [0.8, 0.8] }), on(-31, 30, { radius: 8.72, width: 1.6, lips: [0.8, 0.8] }), on(-28, 20, { radius: 8.72, width: 1.5, lips: [0.8, 0.8] })] },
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
    { ...from, at: by(from, -0.5, 0, -0.1), rolling: undefined },
    { ...from, at: by(from, -0.15, 0, 0), rolling: undefined },
    ...[on(-39.5, 64), on(-37, 52)].map((knot): Station => ({ ...from, rolling: undefined, ...knot, heading: unit(subtract(to.at, from.at)), width: 1 })),
    // They end above the cup's floor, so that the marble drops off them and does not roll back.
    { ...to, at: by(to, 0.2, 0, 0.26), rolling: undefined },
    { ...to, at: by(to, 0.6, 0, -0.1), heading: unit(subtract(scale(to.heading, 0.5), to.up)), up: unit(add(to.up, scale(to.heading, 0.5))), rolling: undefined },
  ];
}

// ---- What is moulded on to the line, and what holds it.

/** Slices of a section's ribbon, evenly spaced, from so far after its start to so far before its end. */
function slices(title: string, every: number, after = every, before = every): Ring[] {
  const rings = sweep(named(title).stations);
  const gone: number[] = [0];
  rings.slice(1).forEach((ring, i) => gone.push(gone[i]! + length(subtract(ring.at, rings[i]!.at))));
  const long = gone.at(-1)! - after - before;
  const count = Math.max(1, Math.round(long / every));
  return Array.from({ length: count + 1 }, (_, i) => rings[gone.findIndex((it) => it >= after + (long * i) / count - 1e-6)]!);
}
/** The slice at a share of the way along a section. */
const partway = (title: string, share: number): Ring => {
  const rings = slices(title, 0.2, 0, 0);
  return rings[Math.round(share * (rings.length - 1))]!;
};
const spot = ({ at, heading, up, right }: Pick<Ring, "at" | "heading" | "up" | "right">, on: number, across: number, above: number): Vec3 =>
  add(at, add(add(scale(heading, on), scale(right, across)), scale(up, above)));
const box = (wide: number, long: number, x = 0, y = 0): Flat[] => [[x - wide / 2, y - long / 2], [x + wide / 2, y - long / 2], [x + wide / 2, y + long / 2], [x - wide / 2, y + long / 2]];
const LIP = 0.15;
const halfOf = (ring: Ring) => ring.lipped!.width / 2 + LIP;

/** Flat bars across the underside, as stiffen a moulded strap. */
const ribs = (title: string, color: TrackColor, every: number, deep = 0.09): Moulding[] =>
  slices(title, every).map((ring) => plate({ at: spot(ring, 0, 0, -0.29 - deep), heading: ring.heading, up: scale(ring.up, -1) }, color, box(2 * halfOf(ring), 0.22), [], deep + 0.03));

/** Square teeth along the outside of both lips. */
const teeth = (title: string, color: TrackColor, every: number, out = 0.16): Moulding[] =>
  slices(title, every, every / 2, every / 2).flatMap((ring) =>
    [-1, 1].map((side) => {
      const lip = Math.max(0.1, ring.lipped!.lips[side < 0 ? 0 : 1]);
      return plate({ at: spot(ring, 0, side * (halfOf(ring) + out / 2 - 0.02), lip - 0.1), heading: ring.heading, up: ring.up }, color, box(out + 0.04, 0.34), [], lip + 0.1);
    }),
  );

/** A pair of riveted lugs beside the line, where one part is fastened to the next. */
const fastened = (ring: Ring, color: TrackColor): Moulding[] =>
  [-1, 1].flatMap((side) => {
    const at = spot(ring, 0, side * (halfOf(ring) + 0.2), -0.02);
    const outline: Flat[] = [...arc(0, 0, 0.34, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 10), [-side * 0.3, side * 0.34], [-side * 0.3, -side * 0.34]];
    return [plate({ at, heading: ring.heading, up: ring.up }, color, outline, [], 0.26), rivet(at, ring.up, 0.2)];
  });
const joint = (title: string, color: TrackColor): Moulding[] => fastened(slices(title, 0.8, 0.75, 0)[0]!, color);

/** A round peg that stands on the floor. */
const peg = (ring: Ring, across: number, color: TrackColor): Moulding =>
  plate({ at: spot(ring, 0, across, 0.62), heading: ring.heading, up: ring.up }, color, circle(0, 0, 0.2), [], 0.7);

const hoop = (ring: Ring, color: TrackColor, radius = 1.0, long = 0.6): Moulding =>
  tube(spot(ring, -long / 2, 0, 0.45), ring.heading, color, radius, radius + 0.17, long, 40);

/** Closes a lane off across its end. */
const stop = (ring: Ring, color: TrackColor, height: number): Moulding =>
  plate({ at: spot(ring, 0.05, 0, height), heading: ring.heading, up: ring.up }, color, box(2 * halfOf(ring), 0.2), [], height + 0.3);

/** A square pin from something near the shell out to it. */
const pin = (from: Vec3, color: TrackColor, wide = 0.7): Moulding => {
  const out = unit(from);
  const heading = Math.abs(out.y) > 0.9 ? vec(0, 0, 1) : UP;
  return plate({ at: scale(out, 9.97), heading, up: out }, color, box(wide, wide * 0.75), [], 9.97 - length(from));
};
/** The same from the outer edge of a lane that does not lie with its back to the shell. */
const sidePin = (ring: Ring, color: TrackColor, wide = 0.7): Moulding => {
  const side = Math.sign(dot(ring.right, ring.at));
  const from = spot(ring, 0, side * (halfOf(ring) - 0.09), -0.13);
  const out = unit(from);
  return plate({ at: scale(out, 9.97), heading: ring.up, up: out }, color, box(wide, 0.3), [], 9.97 - length(from));
};
const beneath = (ring: Ring): Vec3 => spot(ring, 0, 0, -0.2);

/** A flat deck that the start is let into, much cut away. */
const deck: Plane = { at: vec(0, -5.18, 0), heading: vec(0, 0, -1), up: UP };
const DECK: Flat[] = [...arc(0, 0, 6.85, 222, 322), [4.0, -2.9], [2.6, -2.4], [-2.2, -2.1], [-4.4, -3.2]];

/** An upright pier under the dish, with windows in it. Seen from outside the shell. */
const pierOut = unit(vec(DISH.at.x, 0, DISH.at.z));
const pier: Plane = { at: vec(DISH.at.x, DISH.at.y - 0.15, DISH.at.z), heading: UP, up: pierOut };
const PIER = { wide: 2.3, deep: 1.0, tall: 4.1 };

/** A flat bar across the outsides of the coils, and what stands on it. */
const spine: Plane = { at: vec(COILS.bottom.x - COILS.pitch, COILS.bottom.y + 2 * COILS.radius + 0.55, COILS.bottom.z), heading: vec(0, 0, -1), up: UP };
/** Another beneath the loop's two feet. */
const feet = [partway("loop", 0.2), partway("loop", 1)].map(beneath) as [Vec3, Vec3];
const across = unit(subtract(feet[1], feet[0]));
const sleeper: Plane = { at: add(scale(add(feet[0], feet[1]), 0.5), vec(0, -0.06, 0)), heading: vec(across.z, 0, -across.x), up: UP };
/** Between the two stands a web with round holes. */
const WEB = { x: -1.2, wide: 1.5 };
const webFoot = vec(WEB.x, spine.at.y - 0.1, spine.at.z);
const webHead = vec(sleeper.at.x + 0.9, sleeper.at.y - 0.1, sleeper.at.z + 0.3);
const webUp = subtract(webHead, webFoot);
const web: Plane = { at: scale(add(webFoot, webHead), 0.5), heading: webUp, up: vec(0.35, 0, 1) };
const tall = length(webUp);

const slalom = slices("slalom", 1.85, 2.2, 2.2);
/** Where the pegs stand, and how far to the right of the middle. */
export const pegs = slalom.map((ring, i) => ({ at: ring.at, across: i % 2 ? 0.42 : -0.42 }));
const dressing: Record<string, Moulding[]> = {
  dish: [
    plate({ ...pier, at: add(pier.at, scale(pierOut, PIER.deep / 2)) }, "lime",
      [[-PIER.wide / 2, 0], [PIER.wide / 2, 0], [PIER.wide / 2 - 0.25, -PIER.tall], [-PIER.wide / 2 + 0.25, -PIER.tall]],
      [circle(0, -0.85, 0.5), [...arc(0, -2.25, 0.55, 0, 180), [-0.55, -3.5], [0.55, -3.5]]], PIER.deep),
  ],
  home: [plate(deck, "yellow", DECK, [slot(0, 0, 5.9, 0.6, 231, 252), slot(0, 0, 4.7, 0.6, 226, 246), slot(0, 0, 5.9, 0.6, 288, 312), slot(0, 0, 4.7, 0.6, 292, 316), circle(2.3, -3.5, 0.4)])],
  lift: [hoop(partway("lift", 0.24), "purple", 1.05), ...teeth("lift", "yellow", 1.5)],
  "strap beneath": [...joint("strap beneath", "lime"), ...ribs("strap beneath", "lime", 1.35), ...[0.3, 0.75].map((share) => pin(beneath(partway("strap beneath", share)), "lime"))],
  slalom: [...joint("slalom", "purple"), ...slalom.map((ring, i) => peg(ring, pegs[i]!.across, "lime")),
    ...slalom.map((ring, i) => rivet(spot(ring, 0, pegs[i]!.across, -0.29), scale(ring.up, -1), 0.2)), ...ribs("slalom", "purple", 1.6), pin(beneath(partway("slalom", 0.52)), "purple", 0.9)],
  "wavy wall": [...joint("wavy wall", "orange"), ...ribs("wavy wall", "orange", 1.3)],
  "strap over the top": [...joint("strap over the top", "lime"), ...ribs("strap over the top", "lime", 1.35), ...[0.3, 0.8].map((share) => pin(beneath(partway("strap over the top", share)), "lime"))],
  dive: [...joint("dive", "yellow"), ...ribs("dive", "yellow", 1.2), hoop(partway("dive", 0.7), "purple", 1.05)],
  loop: [
    plate(sleeper, "lime", box(4.2, 0.7), [], 0.24),
    ...[-1.75, 1.75].map((x) => rivet(add(sleeper.at, add(scale(across, x), vec(0, -0.24, 0))), vec(0, -1, 0), 0.2)),
    plate(web, "lime", box(WEB.wide, tall), [-1, 0, 1].map((i) => circle(0, (i * tall) / 3.1, 0.36)), 0.3),
    ...slices("loop", 1.15, 5.4, 1.2).map((ring) => plate({ at: spot(ring, 0, 0, -0.29 - 0.42), heading: ring.heading, up: scale(ring.up, -1) }, "orange", box(0.5, 0.5), [], 0.46)),
  ],
  bank: [...joint("bank", "lime"), ...ribs("bank", "lime", 1.3), sidePin(partway("bank", 0.8), "lime")],
  "thin rail": [...joint("thin rail", "purple"), ...[0.42, 0.66].map((share) => sidePin(partway("thin rail", share), "yellow", 0.6))],
  "drop in": [...ribs("drop in", "yellow", 1.1)],
  corkscrew: [
    ...joint("corkscrew", "purple"),
    plate(spine, "yellow", box(5.6, 0.7), [box(1.2, 0.26, -1.15), box(1.2, 0.26, 1.15)], 0.26),
    ...[-1, 0, 1].map((i) => rivet(add(spine.at, vec(i * COILS.pitch, 0, 0)), UP, 0.2)),
  ],
  "way on to the rods": [...joint("way on to the rods", "yellow"), ...ribs("way on to the rods", "yellow", 1.3)],
  "finish cup": [stop(partway("finish cup", 1), "lime", 0.9), hoop(partway("finish cup", 0.12), "purple", 0.95, 0.4), pin(beneath(partway("finish cup", 0.5)), "lime")],
};
for (const [title, mouldings] of Object.entries(dressing)) named(title).mouldings = mouldings;

/** Play opens with the top of the ball tipped towards the player, so the marble lies a little way up the curve at the mouth. */
const TIPPED = 18 * DEGREE;
const opening = fromRotationVector(vec(TIPPED, 0, 0));
const lying = (): Vec3 => {
  const hollow = start.hollow;
  // The middle of that curve, straight above the hollow.
  const middle = add(hollow.at, scale(unit(hollow.up), 2.6));
  return add(middle, rotate(conjugate(opening), scale(UP, -2.1)));
};

export const ball: Track = { start: lying(), opening, ring: "purple", sections };
