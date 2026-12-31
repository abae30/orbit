import { type Vec3, add, conjugate, dot, fromUpTo, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Section, type Station, type Track, restingOn } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, type Plane, arc, circle, fence, plate, rivet, slot, thickened, tube } from "../mouldings";
import { stairs } from "../obstacles";
import { moulded } from "../moulded";
import { type Place, UP, around, beside, between, facing, from, lane, onShell, onwards, out, p, steps, v } from "./ball-1-lanes";

/**
 * As near as can be to the photos of the real one, and as full below its plate as above it.
 *
 * Directions around the ball are in degrees from the front: 90 is right, 180 back, 270 left.
 */
export const name = "The original";

const LIPS: Edges = [0.4, 0.4];
const usual = { width: 1.3, lips: LIPS };
/** Height of the lanes on the plate. */
const PLATE = -0.55;

const homeOne = home({ color: "purple", out: facing(0, 18), down: v(0, -1, 0), leaves: "left" });
const start: Section = { ...homeOne.sections[0]!, name: "start" };

const firstBend: Section = {
  name: "first bend",
  color: "yellow",
  steps: 3,
  stations: lane(
    [
      from(homeOne.end),
      p(-3.3, PLATE, 4.45, { heading: v(-1, 0, -0.1) }),
      p(-5.5, PLATE, 3.95, { heading: v(-0.85, 0, -0.5) }),
      p(-7, PLATE, 2.1, { heading: v(-0.3, 0, -0.95) }),
      p(-7.25, PLATE, 0, { heading: v(0, 0, -1) }),
    ],
    usual,
  ),
};

const leaning = (x: number, y: number, z: number) => ({ up: v(x, y, z) });
const wave: Section = {
  name: "wavy wall",
  color: "orange",
  steps: 6,
  stations: lane(
    [
      from(firstBend.stations.at(-1)!),
      p(-7.05, 0.05, -1.35, { ...leaning(0.2, 1, 0), lips: [0.4, 0.8] }),
      p(-6, 0.9, -2.3, { ...leaning(0.3, 1, 0.35) }),
      p(-4.3, 1.75, -2.4, { ...leaning(0.05, 1, 0.35) }),
      p(-2.4, 2.6, -2, { ...leaning(0, 1, 0.32) }),
      p(-0.5, 3.3, -2.45, { ...leaning(0, 1, 0.3) }),
      p(1.4, 3.75, -2, { ...leaning(0, 1, 0.27) }),
      p(3.3, 4.05, -2.4, { ...leaning(-0.05, 1, 0.18) }),
      p(5.3, 4.2, -1.7, { ...leaning(-0.15, 1, 0.05) }),
      p(7, 4.12, -2.05, { ...leaning(-0.25, 1, 0.05), lips: [0.35, 1.1], heading: v(0.65, 0, -0.75) }),
      p(...Object.values(around(113, 8.15, 4.07)) as [number, number, number], { ...leaning(-0.25, 1, 0.1), heading: onwards(113), lips: [0.35, 0.5] }),
    ],
    { width: 1.3, lips: [0.35, 0.9] },
  ),
};

const RAIL = { width: 0.42, lips: [0.2, 0.2] as Edges };
const railAt = (degrees: number, y: number, extra: Omit<Place, "at"> = RAIL): Place => ({
  at: around(degrees, 8.35, y),
  up: add(UP, scale(out(degrees), -0.27)),
  heading: onwards(degrees),
  ...extra,
});
const rail: Section = {
  name: "outer rail",
  color: "purple",
  steps: 5,
  stations: lane(
    [
      from(wave.stations.at(-1)!),
      railAt(121, 4.03, { width: 0.8, lips: [0.08, 0.08] }),
      ...steps(126.5, 204, 4).map((degrees) => railAt(degrees, 3.82)),
      railAt(211, 3.72, { width: 1, lips: [0.35, 0.3] }),
    ],
    RAIL,
  ),
};

const DECK = 1.3;
const tower: Section = {
  name: "lime tower",
  color: "lime",
  steps: 2,
  stations: lane(
    [
      from(rail.stations.at(-1)!),
      p(-5.9, 3.1, -5.55, { heading: v(-0.35, -0.35, 0.85), up: v(0.4, 1, -0.1), lips: [0.35, 0.8], width: 1.35 }),
      p(-5.35, 2.15, -4.5, { heading: v(0.85, -0.5, 0.25), up: v(0.4, 1, -0.2), lips: [0.35, 0.8], width: 1.35 }),
      p(-3.4, DECK, -4.75, { heading: v(1, -0.05, -0.05), width: 2 }),
    ],
    usual,
  ),
};
const deck: Section = {
  name: "deck",
  color: "lime",
  steps: 2,
  stations: lane(
    [from(tower.stations.at(-1)!), p(-2.4, DECK, -4.75, { heading: v(1, 0, 0) }), p(1.2, DECK, -4.75, { heading: v(1, 0, 0) }), { at: around(150, 5.8, DECK), heading: out(150), width: 1.5 }],
    { width: 2.45, lips: [0.5, 0.5] },
  ),
};
/** Walls across the deck from alternate sides, for the marble to wind between. */
export const BAFFLES = [{ x: -2.2, side: -1 }, { x: -0.7, side: 1 }, { x: 0.8, side: -1 }] as const;
const BAFFLE = 1.15;
const STRAP = [facing(150, 46), facing(318, 52)] as const;
const strap: Section = {
  name: "tall strap",
  color: "lime",
  steps: 7,
  stations: lane(
    [
      from(deck.stations.at(-1)!),
      { at: around(150, 6.75, DECK + 0.45), heading: add(out(150), UP), up: add(scale(out(150), -1), UP) },
      { at: around(150, 7.15, DECK + 1.5), heading: UP, up: scale(out(150), -1) },
      { at: around(150, 7.15, 4.4), heading: UP, up: scale(out(150), -1) },
      ...steps(0, 1, 4).map((t) => onShell(between(...STRAP, t), 9)),
      { at: around(318, 6.8, 5.75), up: scale(out(318), -1) },
      { at: around(318, 6.6, 4.65), heading: add(scale(out(318), -0.8), v(0, -0.6, 0)), up: add(scale(out(318), -0.6), v(0, 0.8, 0)) },
      { at: around(318, 5.4, 4.2), heading: add(scale(out(318), -1), v(0, -0.05, 0)) },
    ],
    { width: 1.3, lips: [0.45, 0.45] },
  ),
};
const DISH_ONE = around(318, 3.7, 3.7);
const dishOne: Section = {
  name: "first dish",
  color: "purple",
  steps: 1,
  stations: [{ at: DISH_ONE, heading: v(1, 0, -0.2), up: v(0.1, 1, 0.25), width: 1.5, rim: 0, lips: [0, 0] }],
  form: { kind: "dish", radius: 1.4, wall: 0.55, gaps: [{ at: 0, wide: 60 }, { at: 135, wide: 74 }] },
};
const LINKS = 3;
const chainFrom = v(DISH_ONE.x + 1.62, 3.5, DISH_ONE.z - 0.3);
const chainTo = v(2.35, 3.4, 1.75);
const chain: Section = {
  name: "chain of discs",
  color: "purple",
  steps: 1,
  stations: lane(
    steps(0, 1, LINKS * 8).map((t) => {
      const off = Math.abs(((t * LINKS + 0.5) % 1) - 0.5);
      return { at: add(chainFrom, scale(subtract(chainTo, chainFrom), t)), heading: subtract(chainTo, chainFrom), width: 2 * Math.sqrt(0.8 ** 2 - (off * 1.12) ** 2) };
    }),
    { width: 1, lips: [0.28, 0.28] },
  ),
};
const DISH_TWO = v(3.85, 2.95, 1.4);
const dishTwo: Section = {
  name: "second dish",
  color: "purple",
  steps: 1,
  stations: [{ at: DISH_TWO, heading: v(0.15, 0, 1), up: v(-0.1, 1, 0.25), width: 1.5, rim: 0, lips: [0, 0] }],
  form: { kind: "dish", radius: 1.35, wall: 0.55, gaps: [{ at: 0, wide: 70 }, { at: 95, wide: 74 }] },
};
const curl: Section = {
  name: "lime curl",
  color: "lime",
  steps: 2,
  stations: lane(
    [
      p(4.1, 2.45, 2.95, { heading: v(0.1, -0.2, 1) }),
      p(4.9, 1.95, 4.3, { heading: v(0.9, -0.25, 0.5), up: v(-0.2, 1, -0.4) }),
      p(6.3, 1.52, 4.1, { heading: v(0.7, -0.1, -0.7), up: v(-0.3, 1, 0) }),
      p(6.95, 1.35, 2.75, { heading: v(0.2, -0.1, -1) }),
    ],
    { width: 1.4, lips: [0.4, 0.9] },
  ),
};

const homeTwo = home({ color: "yellow", out: facing(80, 18), down: v(0, -1, 0), leaves: "left" });
const secondStart: Section = { ...homeTwo.sections[0]!, name: "second start" };
const toothed: Section = {
  name: "toothed lane",
  color: "yellow",
  steps: 3,
  stations: lane(
    [
      from(homeTwo.end),
      p(2.7, PLATE, 3.1, { heading: v(-1, 0, -0.05) }),
      p(1.5, PLATE, 2.8, { heading: v(-1, 0, -0.15) }),
      p(1, PLATE, 2.72, { heading: v(-1, 0, -0.15), lips: [0, 0.4] }),
      p(-1.6, PLATE, 2.35, { heading: v(-1, 0, -0.15), lips: [0, 0.4] }),
      p(-2.2, PLATE, 2.25, { heading: v(-1, 0, -0.2) }),
      p(-3.75, PLATE - 0.1, 1.3, { heading: v(-0.5, -0.05, -0.85) }),
    ],
    usual,
  ),
};

/** The orange arcs, one within and below the other: how far around their middle, from the left by way of the back. */
const EYE = v(0, 0, -0.2);
const arcAt = (radius: number, degrees: number, y: number, way: 1 | -1, extra: Omit<Place, "at"> = {}): Place => ({
  at: add(add(EYE, around(270 - degrees, radius)), v(0, y, 0)),
  heading: scale(onwards(270 - degrees), -way),
  ...extra,
});
/** Leaning towards the arcs' middle, so that the marble drops to the next one. */
const inward = (degrees: number, lean: number) => add(UP, scale(out(270 - degrees), -lean));
const arcOne: Section = {
  name: "outer arc",
  color: "orange",
  steps: 4,
  stations: lane(
    [
      from(toothed.stations.at(-1)!),
      arcAt(4.1, 0, -0.8, 1),
      ...[35, 70, 100].map((a) => arcAt(4.1, a, -0.8 - a / 300, 1)),
      arcAt(4.1, 122, -1.22, 1, { lips: [0.4, 0.2], up: inward(122, 0.12) }),
      arcAt(4.1, 136, -1.27, 1, { lips: [0.4, 0], up: inward(136, 0.3) }),
      arcAt(4.1, 150, -1.3, 1, { lips: [0.4, 0], up: inward(150, 0.4) }),
    ],
    { width: 1.35, lips: [0.4, 0.4] },
  ),
};
const arcTwo: Section = {
  name: "middle arc",
  color: "orange",
  steps: 2,
  stations: lane(
    [arcAt(2.7, 152, -2.2, -1), ...[120, 90, 62].map((a) => arcAt(2.7, a, -2.2 - (150 - a) / 350, -1)), arcAt(2.7, 42, -2.5, -1, { lips: [0.25, 0.4], up: inward(42, 0.1) }), arcAt(2.7, 24, -2.56, -1, { lips: [0, 0.4], up: inward(24, 0.3) }), arcAt(2.7, 3, -2.6, -1, { lips: [0, 0.4], up: inward(3, 0.4) })],
    { width: 1.25, lips: [0.45, 0.4] },
  ),
};
const arcThree: Section = {
  name: "inner arc",
  color: "orange",
  steps: 1,
  stations: lane(
    [arcAt(1.35, 3, -3.5, 1), ...[45, 90, 135].map((a) => arcAt(1.35, a, -3.5 - a / 700, 1)), arcAt(1.35, 180, -3.75, 1)],
    { width: 1.25, lips: [0.45, 0.4] },
  ),
};

/** The wall that stops the marble at an end of an arc, standing across the lane. */
const stop = (on: Station, side: 1 | -1, height = 0.7): Moulding => {
  const half = on.width / 2 + 0.1;
  return fence({ at: on.at, heading: scale(on.heading, side), up: on.up }, "orange", [[-half, 0], [half, 0]], height, 0.16);
};
arcOne.mouldings = [stop(arcOne.stations.at(-1)!, 1)];
arcTwo.mouldings = [stop(arcTwo.stations[0]!, -1), stop(arcTwo.stations.at(-1)!, 1)];
arcThree.mouldings = [stop(arcThree.stations[0]!, -1)];

const low = (degrees: number, up: number, extra: Omit<Place, "at"> & { level?: number } = {}) => onShell(facing(degrees, up), 9, extra);
const ring = (degrees: number, y: number, extra: Omit<Place, "at"> = {}): Place => ({ at: around(degrees, 7.9, y), heading: scale(onwards(degrees), -1), ...extra });
/** Leaning a little inwards, as a banked road does. */
const tipped = (degrees: number) => add(UP, scale(out(degrees), -0.15));
const wayOut: Section = {
  name: "way out",
  color: "yellow",
  steps: 2,
  stations: lane(
    [
      from(arcThree.stations.at(-1)!),
      p(1.4, -3.95, 1.6),
      p(1.75, -4.2, 3.7),
      p(2.95, -4.4, 5.6, { heading: v(0.75, -0.05, 0.7), up: v(-0.1, 1, -0.1), lips: [0.35, 0.7] }),
      low(40, -30, { level: 0.3, lips: [0.35, 0.8], heading: onwards(42) }),
    ],
    usual,
  ),
};
const wall: Section = {
  name: "low wall",
  color: "yellow",
  steps: 3,
  stations: lane([from(wayOut.stations.at(-1)!), low(56, -30), low(75, -29), low(94, -30)], { width: 1.3, lips: [0.45, 0.45] }),
};
const LOW = [facing(140, -56), facing(312, -42)] as const;
const under: Section = {
  name: "low strap",
  color: "lime",
  steps: 6,
  stations: lane(
    [
      from(wall.stations.at(-1)!),
      low(114, -35),
      low(130, -45),
      ...steps(0, 1, 5).map((t) => onShell(between(...LOW, t), 9)),
      low(305, -30, { lips: [0.6, 0.45] }),
      low(293, -25.5, { level: 0.2, lips: [0.75, 0.45] }),
      ring(284, -3.9, { up: add(UP, scale(out(284), -0.75)), lips: [0.95, 0.4] }),
      ring(276, -4, { up: add(UP, scale(out(276), -0.4)), lips: [0.9, 0.4] }),
      ring(267, -4, { up: tipped(267), lips: [0.75, 0.4] }),
    ],
    { width: 1.3, lips: [0.45, 0.45] },
  ),
};
const RODS = { from: 267, to: 236, y: -4 };
const rods: Section = {
  name: "twin rods",
  color: "purple",
  steps: 2,
  // Their ends reach into the lanes and down into their floors.
  stations: lane([[RODS.from + 3, -4.13], [RODS.from + 1, -4], ...steps(RODS.from - 1, RODS.to + 1, 3).map((degrees) => [degrees, -4]), [RODS.to - 1, -4], [RODS.to - 3, -4.13]].map(([degrees, y]) => ring(degrees!, y!, { up: tipped(degrees!) })), usual),
  form: { kind: "rods", apart: 0.62, radius: 0.14 },
  tucked: true,
};
const offRods: Section = { name: "way off the rods", color: "lime", steps: 1, stations: lane([ring(RODS.to, -4.04, { up: tipped(RODS.to) }), ring(RODS.to - 5, -4.04), ring(RODS.to - 11, -4.04)], usual) };
const flight = moulded(stairs({ ...offRods.stations.at(-1)!, lips: undefined, rim: 0.4 }, { side: "right", turn: 22, steps: 4, rim: 0.3, width: 1.5 }), { colors: { "off-white": "orange" } });
const last = flight.end;
/** The round cup at the end. */
const CUP = 1.1;
const finish: Section = {
  name: "finish",
  color: "purple",
  steps: 1,
  finish: true,
  stations: lane(
    [
      from(last),
      { at: beside(last, 2.2 - 1, 0, -0.4), heading: last.heading, width: 2 * CUP },
      { at: beside(last, 2.2, 0, -0.42), heading: last.heading, width: 2 * CUP },
      // On under where the marble settles, against the cup's round wall.
      { at: beside(last, 2.2 + 0.68, 0, -0.42), heading: last.heading, width: 1.3, lips: [0, 0] },
    ],
    { width: 1.6, lips: [0.8, 0.8] },
  ),
  mouldings: [
    plate({ ...last, at: beside(last, 2.2, 0, -0.44) }, "purple", [...arc(0, 0, CUP + 0.15, 0, 180)], [], 0.3),
    fence({ ...last, at: beside(last, 2.2, 0, -0.42) }, "purple", arc(0, 0, CUP + 0.075, -2, 182), 0.8, 0.15),
  ],
};

dress();

const openingFor = ({ up }: Station) => conjugate(fromUpTo(unit(up)));
const sections: Section[] = [
  start, firstBend, wave, rail, tower, deck, strap, dishOne, chain, dishTwo, curl,
  secondStart, toothed, arcOne, arcTwo, arcThree, wayOut, wall, under,
  rods, offRods, ...flight.sections, finish,
];
const stepOf = (section: Section) => 1 + sections.slice(0, sections.indexOf(section)).reduce((sum, { steps }) => sum + steps, 0);

export const ball: Track = {
  start: restingOn(homeOne.hollow),
  opening: openingFor(homeOne.hollow),
  later: [{ step: stepOf(secondStart), start: restingOn(homeTwo.hollow), opening: openingFor(homeTwo.hollow) }],
  ring: "purple",
  sections,
};

/** Everything that is no part of the way: the plate, the block at the start, the box under the deck, and what holds one part to another. */
function dress() {
  const give = (section: Section, ...mouldings: Moulding[]) => {
    section.mouldings = [...(section.mouldings ?? []), ...mouldings];
  };

  // The plate, which is little more than a rim and a few webs between its lanes.
  const level: Plane = { at: v(0, PLATE - 0.02, 0), heading: v(0, 0, -1), up: UP };
  const flat = (x: number, z: number): Flat => [x, -z];
  /** Part of a ring around the middle, between two directions. */
  const band = (inner: number, outer: number, a: number, b: number): Flat[] => [...arc(0, 0, outer, a - 90, b - 90), ...arc(0, 0, inner, b - 90, a - 90)];
  const pin = (degrees: number): Moulding =>
    plate({ at: v(0, PLATE + 0.1, 0), heading: out(degrees), up: UP }, "yellow", [[-0.42, 8.1], [0.42, 8.1], [0.42, 9.86], [-0.42, 9.86]], [], 0.6);
  give(
    firstBend,
    plate(level, "yellow", band(6.9, 8.6, -86, -16), [slot(0, 0, 7.95, 0.75, -165, -118)]),
    plate(level, "yellow", band(6.95, 8.6, 14, 62), [slot(0, 0, 7.75, 0.7, -69, -36)]),
    // From the first bend to the toothed lane.
    plate(level, "yellow", [flat(-6.6, 3.2), flat(-4.8, 4), flat(-2.6, 4.4), flat(-1.6, 2.9), flat(-3.2, 1.9), flat(-6.6, 1.2)], [circle(-3.1, -3.25, 0.62), slot(-4.5, -4.2, 1.6, 0.75, 215, 268)]),
    fence(level, "yellow", circle(-3.1, -3.25, 0.74).concat([[-2.36, -3.25]]), 0.35, 0.14),
    ...[-62, -28, 24, 52].map(pin),
    ...hoopOn(firstBend.stations[1]!),
    rivet(v(-3.4, PLATE - 0.02, 7.3), UP),
    rivet(v(3.4, PLATE - 0.02, 7.3), UP),
  );

  // On both sides of the start, its two other notches.
  const FRONT = 8.5;
  const forwards = (z: number): Plane => ({ at: v(0, PLATE, z), heading: UP, up: v(0, 0, 1) });
  give(
    start,
    ...[-1, 1].flatMap((side) => {
      const profile = (floor: number): Flat[] =>
        ([[1.62, -0.4], [3.16, -0.4], [3.16, 1.25], [2.95, 1.25], [2.9, floor + 0.1], [2.8, floor], [1.98, floor], [1.88, floor + 0.1], [1.83, 1.25], [1.62, 1.25]] as const).map(([x, y]): Flat => [side * x, y]);
      return [plate(forwards(FRONT), "yellow", profile(0.75), [], 0.35), plate(forwards(FRONT - 0.35), "yellow", profile(0.2), [], 1.15)];
    }),
  );

  // The box under the deck.
  const roof: Plane = { ...level, at: v(0, DECK - 0.02, 0) };
  const FACE = 7.45;
  const face = arc(0, 0, FACE, 172 - 90, 206 - 90);
  give(
    deck,
    plate(roof, "lime", [flat(1.3, -5.8), ...face.slice(0), flat(-3.4, -5.8)], [circle(-2.1, 6.6, 0.38)]),
    fence({ ...level, at: v(0, -1.6, 0) }, "lime", [flat(1, -5.7), ...face, flat(-3.3, -5.7)], DECK + 1.6 - 0.1, 0.24),
    tube(v(-2.1, DECK - 0.04, -6.6), UP, "lime", 0.38, 0.56, 0.42),
    fence(roof, "lime", [flat(0.6, -6.9), flat(-0.6, -6.6), flat(-1.1, -7.2)], 0.3, 0.15),
    ...BAFFLES.map(({ x, side }) => {
      const wall = -4.75 + side * 1.24;
      return fence({ ...level, at: v(0, DECK, 0) }, "purple", [flat(x, wall), flat(x, wall - side * BAFFLE)], 0.55, 0.2);
    }),
    ...lugs(strap.stations[0]!, "lime", 0.35),
  );

  // Teeth along the open edge of the lane across the plate.
  const edge = toothed.stations.slice(2, 4) as [Station, Station];
  give(toothed, teeth(edge[0], edge[1], "yellow"));

  // What the higher parts stand on.
  const leg = (x: number, z: number, from: number, to: number, color: Moulding["color"], wide = 0.7): Moulding =>
    plate({ at: v(x, 0, z + 0.12), heading: UP, up: v(0, 0, 1) }, color, [[-wide / 2, from], [wide / 2, from], [wide * 0.36, to], [-wide * 0.36, to]], [], 0.24);
  give(wave, leg(-0.7, -3.42, DECK - 0.35, 3.25, "orange"), leg(1.7, -3.2, DECK - 0.35, 3.6, "orange"));

  // Feet on the shell.
  give(rail, ...[137, 166, 192].map((degrees) => foot(around(degrees, 8.3, 3.68), out(degrees), UP, "purple", 0.36, 0.3)));
  const back = (section: Section, i: number) => {
    const { at, up, heading } = section.stations[i]!;
    return foot(add(at, scale(up, -0.24)), scale(up, -1), heading, section.color, 0.7, 0.9);
  };
  give(strap, back(strap, 5), back(strap, 7));
  give(wall, back(wall, 1), back(wall, 2), ...hoopOn(wall.stations[2]!));
  give(under, back(under, 1), back(under, 4), back(under, 6));
  give(offRods, foot(around(RODS.to - 6, 8.3, -4.2), out(RODS.to - 6), UP, "lime", 0.7, 0.26));

  // The arcs hang on each other and on the box.
  const hanger = (radius: number, degrees: number, from: number, to: number) => {
    const o = out(270 - degrees);
    return plate({ at: add(EYE, scale(o, radius + 0.1)), heading: UP, up: o }, "orange", [[-0.3, from], [0.3, from], [0.3, to], [-0.3, to]], [], 0.2);
  };
  give(arcTwo, ...[60, 105].map((a) => hanger(3.42, a, -2.35, -1.15)));
  give(arcThree, ...[60, 120].map((a) => hanger(2.06, a, -3.55, -2.6)));
}

/** A purple hoop around a lane. */
function hoopOn(on: Station): Moulding[] {
  return [tube(beside(on, -0.18, 0, 0.42), on.heading, "purple", 1.06, 1.24, 0.36)];
}
/** A lug on each side of a lane, with a rivet through it. */
function lugs(on: Station, color: Moulding["color"], along = 0): Moulding[] {
  return [1, -1].flatMap((side) => [
    plate({ ...on, at: beside(on, along, 0, 0.12) }, color, thickened([[side * 0.95, 0], [side * 1.35, 0]], 0.6), [], 0.3),
    rivet(beside(on, along, side * 1.3, 0.12), on.up, 0.2),
  ]);
}
/** A row of teeth along the left edge of a lane between two of its stations. */
function teeth(a: Station, b: Station, color: Moulding["color"]): Moulding {
  const long = Math.hypot(b.at.x - a.at.x, b.at.z - a.at.z);
  const count = Math.floor(long / 0.42);
  const x = -a.width / 2 - 0.1;
  const saw = Array.from({ length: count }, (_, i): Flat[] => [[x - 0.1, i * 0.42], [x - 0.42, i * 0.42 + 0.12], [x - 0.42, i * 0.42 + 0.26], [x - 0.1, i * 0.42 + 0.38]]).flat();
  return plate({ at: beside(a, 0, 0, -0.02), heading: subtract(b.at, a.at), up: a.up }, color, [[x + 0.06, 0], ...saw, [x + 0.06, count * 0.42]], [], 0.24);
}
/** A block from a place out to the shell. */
function foot(at: Vec3, outwards: Vec3, along: Vec3, color: Moulding["color"], wide: number, long: number): Moulding {
  const way = unit(outwards);
  const inside = Math.hypot(9.94, 0) ** 2 - (wide / 2) ** 2 - (long / 2) ** 2;
  const by = dot(at, way);
  const reach = -by + Math.sqrt(by * by - dot(at, at) + inside) - 0.02;
  return plate({ at: add(at, scale(way, reach)), heading: along, up: way }, color, [[-wide / 2, -long / 2], [wide / 2, -long / 2], [wide / 2, long / 2], [-wide / 2, long / 2]], [], reach);
}
