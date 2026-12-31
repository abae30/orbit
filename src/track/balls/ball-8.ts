import { type Quat, type Vec3, add, cross, dot, fromRotationVector, multiply, scale, subtract, unit } from "../../simulation/vector";
import type { Flap, Section, Station, Track } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, circle, plate, rivet, tube } from "../mouldings";
import { turnedSolid } from "../shapes";
import { frame, swingDoor } from "./ball-4-machines";
import { DEGREE, type Knot, type Made, type Part, UP, along, course, curl, facingIn, hoop, strut, towards, vec, wallOn } from "./ball-8-kit";

export const name = "The nest";

/**
 * A ball within a ball: a cage of hoops about the middle, and four turns of track. From home in
 * front a level ledge goes about the outside of the nest to the right, stands up on edge and
 * goes over the top of it. From the second home the marble goes in by the gate, round a snail
 * and down a funnel, and out over a hammock. Then it goes about the bottom of the shell, through
 * the lantern by turning the ball right over, and up on to the crown, a level ring at the top.
 *
 * No lane curves away beneath the marble for long: that would run from under it faster than
 * hands can follow. They lie flat, or face what they go around.
 *
 * Directions are in degrees as seen from above: 0 is right, 90 behind, 180 left, 270 in front.
 */
const DOWN = vec(0, -1, 0);
/** From the middle to the middle of the ledges, and to the outside of the nest's hoops. */
const LEDGE = 6.02;
const NEST = 5.02;
const SHELL = 8.45;

const level = (around: number, radius: number, y: number, shape: object = {}): Knot => ({ at: add(scale(towards(0, around), radius), vec(0, y, 0)), up: UP, ...shape });
/** Which way directions grow there. */
const onwards = (around: number) => towards(0, around + 90);
/** A home whose last stretch goes on straight inwards. */
function homeAt(name: string, around: number, up: number, ends: Knot) {
  const made = home({ color: "purple", out: towards(up, around), down: DOWN, leaves: "right", level: 90 + up });
  const [mouth, throat, hollow] = made.sections[0]!.stations as [Station, Station, Station, Station];
  const [on] = course([{ name, color: "purple", steps: 1, knots: [ends] }], hollow as Knot);
  return { made, section: { ...made.sections[0]!, name, stations: [mouth, throat, hollow, on!.stations[1]!] } as Section };
}

// ---- From home about the outside of the nest.

const FRONT = 270;
const SHELF = -1.2;
const HOME = { ...level(FRONT, 7.05, SHELF, { width: 1.7, lips: [0.6, 0.6] }), heading: scale(towards(0, FRONT), -1) };
const one = homeAt("home", FRONT, 10.9, HOME);

/** The ledge stands up on edge here, and goes over the top and down across from here. */
const RISES = 8;
const orbitWay = scale(onwards(RISES), -1);
const orbit = (degrees: number, shape: object = {}): Knot => {
  // Over the top it arches up to near the shell.
  const arch = 1.65 * Math.cos(Math.min(90, (Math.abs(degrees - 92) / 48) * 90) * DEGREE) ** 2;
  return { at: add(scale(towards(0, RISES), LEDGE * Math.cos(degrees * DEGREE)), scale(UP, LEDGE * Math.sin(degrees * DEGREE) + arch)), up: orbitWay, ...shape };
};
const BEND = 1.5;
const upFrom = { at: add(add(scale(towards(0, RISES), LEDGE), scale(orbitWay, BEND)), vec(0, SHELF, 0)), up: UP, heading: scale(orbitWay, -1) };
/** Where the ledge lies level again, over the way in to the nest. */
const OVER = 0.15;
const DROPS = 5.95;
const downFrom = { at: add(scale(towards(0, RISES), -DROPS), vec(0, OVER + BEND, 0)), up: orbitWay, heading: DOWN };

const outside: Part[] = [
  {
    name: "pegs", color: "yellow", steps: 3, shape: { width: 2.4, lips: [0.5, 0.5] },
    knots: [
      { ...HOME, at: vec(0.36, SHELF, 6.18), heading: vec(1, 0, -1), width: 1.45 }, { ...HOME, at: vec(1.25, SHELF, 5.85), heading: vec(1, 0, -0.05), width: 1.6 },
      level(290, 6.25, SHELF), level(300, 6.35, SHELF), level(312, 6.35, SHELF), level(321, 6.15, SHELF, { width: 1.5 }),
    ],
  },
  { name: "fork", color: "lime", steps: 2, shape: { lips: [0.5, 0.5] }, knots: [level(329, 6.25, SHELF, { width: 2.8 }), level(340, 6.35, SHELF, { width: 2.8 }), { ...upFrom, lips: [0.6, 0.6] }] },
  {
    name: "ledge", color: "orange", steps: 3, shape: { width: 1.4 },
    knots: [...curl(upFrom, BEND, 90, { lips: [0.6, 0.6] }), orbit(12, { lips: [0.6, 0] }), orbit(22, { lips: [0, 0.6] }), orbit(33, { lips: [0.6, 0] }), orbit(43, { lips: [0, 0.6] }), orbit(50, { lips: [0.5, 0.5] })],
  },
  { name: "nest rods", color: "purple", steps: 2, knots: [], form: { kind: "rods", apart: 0.8, radius: 0.15 }, tucked: true },
  { name: "bare beam", color: "yellow", steps: 1, apart: true, shape: { width: 0.95, lips: [0, 0] }, knots: [orbit(80, { width: 1.4, lips: [0.4, 0.4] }), orbit(87), orbit(97), orbit(106, { width: 1.4, lips: [0.4, 0.4] })] },
  {
    name: "gates", color: "orange", steps: 2, shape: { width: 2.3, lips: [0.5, 0.5] },
    knots: [orbit(113), orbit(125), orbit(138), orbit(147, { width: 1.4 })],
  },
  {
    name: "chute", color: "lime", steps: 2, shape: { width: 1.5, lips: [0.6, 0.6] },
    knots: [downFrom, ...curl(downFrom, BEND, 90), { at: add(add(scale(towards(0, RISES), -DROPS), vec(0, OVER, 0)), scale(orbitWay, 2.15)), up: UP, heading: orbitWay }],
  },
];

// ---- The second home, on the left, and in through the gate.

const LEFT = RISES + 180 + 27;
const GATE = -1.6;
/** Inside, places are told from the gate: so far on, to the right and up. */
const inwards = scale(towards(0, LEFT), -1);
const sideways = cross(inwards, UP);
const spot = (x: number, y: number, z: number) => add(add(scale(inwards, x), scale(sideways, z)), vec(0, y, 0));
const way = (x: number, y: number, z: number) => spot(x, y, z);
const within = (x: number, y: number, z: number, up = UP, shape: object = {}): Knot => ({ at: spot(x, y, z), up: unit(way(up.x, up.y, up.z)), ...shape });
const INNER = { ...within(-6.2, GATE, 0, UP, { width: 1.8, lips: [0.8, 0.8] }), heading: inwards };
const two = homeAt("second home", LEFT, 7.7, INNER);

/** A snail inside the nest: the lane goes up and over inside itself, about a middle, in an upright plane. */
const SNAIL = { x: 0.75, y: 1.45, z: 1.45, from: 3.05, to: 1.05 };
const snailAt = (degrees: number): Knot => {
  const a = degrees * DEGREE;
  const radius = SNAIL.from + (SNAIL.to - SNAIL.from) * (degrees / 360);
  return within(SNAIL.x + radius * Math.sin(a), SNAIL.y - radius * Math.cos(a), SNAIL.z, vec(-Math.sin(a), Math.cos(a), 0));
};
const FUNNEL = { y: -1.12, z: -2.35, hole: 0.66, radius: 2, depth: 1 };
const CATCH = -3.1;
const inside: Part[] = [
  { name: "gate", color: "yellow", steps: 2, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [within(-5, GATE, 0), within(-3.7, GATE, 0), within(-2.7, GATE, 0.1), within(-1, GATE, 1.15)] },
  { name: "snail", color: "orange", steps: 5, shape: { width: 1.35, lips: [0.5, 0.5] }, knots: [0, 36, 72, 108, 144, 180, 216, 252, 288, 322].map(snailAt) },
  { name: "way to the funnel", color: "yellow", steps: 1, shape: { width: 1.2, lips: [0.5, 0.5] }, knots: [{ ...within(0.7, 0.42, 1.0), heading: way(0.75, -0.25, -0.7) }, { ...within(1.35, -0.12, -1.15, vec(0, 1, -0.25)), heading: way(0, -0.25, -1) }] },
  { name: "funnel", color: "purple", steps: 1, knots: [], form: { kind: "bowl", hole: FUNNEL.hole, radius: FUNNEL.radius, depth: FUNNEL.depth, turns: "left", length: 5 } },
  {
    name: "catch", color: "yellow", steps: 1, apart: true, shape: { width: 1.5, lips: [0.6, 0.6] },
    knots: [{ ...within(0, CATCH + 0.62, FUNNEL.z + 1.25, vec(0, 0.6, -0.8)), heading: way(0, -0.8, -0.6) }, within(0, CATCH, FUNNEL.z, UP, { width: 1.8 }), { ...within(0, CATCH - 0.05, -3.25), heading: way(0, 0, -1) }],
  },
];

// ---- Out by the hammock and about the bottom of the shell.

const HAMMOCK = { from: -3.37, to: -5.41, y: CATCH - 0.13, hung: 1.54 };
/** A place on the stairs, its floor level but for leaning in a little. */
const tread = (around: number, y: number, radius: number, shape: object, lean = 0.12): Knot => {
  const out = towards(0, around);
  return { at: add(scale(out, radius), vec(0, y, 0)), up: unit(add(UP, scale(out, -lean))), heading: add(onwards(around), vec(0, -0.03, 0)), ...shape };
};
/** Out by the hammock, the way goes on around from here. */
const OUT = LEFT - 90;
/** Each stair ends a little over the start of the next one down. */
const stairs = [0, 1, 2].map((i): Part => {
  const [from, wide, narrow] = [OUT + 24 + 22 * i, { width: 1.75 }, { width: 1.4 }];
  const [y, radius] = [-3.98 - 0.42 * i, 6.35 - 0.1 * i];
  return { name: `stair ${i + 1}`, color: "orange", steps: 1, apart: true, shape: { lips: [0.6, 0.6] }, knots: [tread(from, y, radius, wide), tread(from + 11, y - 0.02, radius, i < 2 ? { width: 1.6 } : wide, i < 2 ? 0.12 : 0.28), tread(from + 24.5, y - 0.05, radius - 0.03, i < 2 ? narrow : wide, i < 2 ? 0.12 : 0.6)] };
});
const LOW = OUT + 100;
const LANTERN = { up: -4, around: 111, radius: 1.15, foot: 5.7 };
const SLIDES = [{ at: 90, wide: 62 }, { at: 270, wide: 62 }];
const lanternOut = towards(LANTERN.up, LANTERN.around);

// ---- The crown.

const CROWN = { y: 5.6, radius: 5.65 };
const crown = (around: number, shape: object = {}): Knot => level(around, CROWN.radius, CROWN.y, shape);
/** On the upright wall that leads up from the lantern: aside from its middle and how high, and how far it has rolled over to lie level. */
const lift = (aside: number, y: number, rolled: number, heading: [number, number], further = 0): Knot => {
  const side = towards(0, LANTERN.around - 90);
  const rise = unit(cross(side, lanternOut));
  const a = rolled * DEGREE;
  return {
    at: add(scale(lanternOut, LANTERN.foot - 0.03 + further), add(scale(side, aside), scale(rise, y + 0.39))),
    up: add(scale(lanternOut, Math.cos(a)), scale(rise, Math.sin(a))), heading: add(scale(side, heading[0]), scale(rise, heading[1])),
  };
};
const outer: Part[] = [
  { name: "hammock", color: "lime", steps: 1, apart: true, shape: { width: 1.4, lips: [0.5, 0.5] }, knots: [within(0, HAMMOCK.y, HAMMOCK.from), within(0, HAMMOCK.y, HAMMOCK.to)] },
  {
    name: "way out", color: "yellow", steps: 2, apart: true, shape: { width: 1.5, lips: [0.6, 0.6] },
    knots: [{ ...within(0, HAMMOCK.y - 0.1, -5.62), heading: way(0, 0, -1) }, { ...within(-0.36, -3.38, -6.5), heading: way(-1, -0.03, -1) }, { ...within(-1.25, -3.43, -6.85), heading: way(-1, -0.03, 0.05) }, tread(OUT + 26, -3.53, 6.4, { width: 1.4 })],
  },
  ...stairs,
  {
    name: "thin rail", color: "purple", steps: 4, shape: { width: 0.5, lips: [0.15, 0.15] },
    knots: [facingIn(-39, LOW + 5, 8.1, { width: 1.5, lips: [0.6, 0.6] }), facingIn(-46, LOW + 20, SHELL, { width: 1.1, lips: [0.3, 0.3] }), facingIn(-56, LOW + 34, SHELL, { width: 0.6, lips: [0.16, 0.16] }), facingIn(-63.5, LOW + 50, SHELL), facingIn(-57, LOW + 66, SHELL, { width: 0.6, lips: [0.16, 0.16] }), facingIn(-48, LOW + 80, SHELL, { width: 1.1, lips: [0.3, 0.3] })],
  },
  {
    name: "switchbacks", color: "orange", steps: 4, shape: { width: 1.35, lips: [0.6, 0.6] },
    knots: [[-45, 90], [-38, 98.5], [-28.5, 101], [-22.5, 111], [-28.5, 121], [-41, 124], [-49, 135], [-46, 146]].map(([up, on]) => facingIn(up!, LOW + on!, SHELL)),
  },
  { name: "garden gates", color: "lime", steps: 3, shape: { width: 1.5, lips: [0.5, 0.5] }, knots: [[-40, 158], [-38, 171], [-37, 185], [-37, 198]].map(([up, on]) => facingIn(up!, LOW + on!, SHELL)) },
  { name: "lantern lane", color: "yellow", steps: 2, shape: { lips: [0.5, 0.5] }, knots: [facingIn(-37, LANTERN.around - 11, SHELL), facingIn(-25, LANTERN.around - 1, SHELL), facingIn(-12, LANTERN.around, SHELL - 0.02, { width: 1.3 })] },
  { name: "lantern", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: LANTERN.radius, wall: 0.5, gaps: [{ at: 180, wide: 80 }, ...SLIDES] } },
  // On its side, the marble slides from end to end along either of these.
  ...["lantern's right", "lantern's left"].map((name): Part => ({ name, color: "lime", steps: 0, knots: [] })),
  { name: "lantern's other end", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: LANTERN.radius, wall: 0.5, gaps: [{ at: 0, wide: 80 }, ...SLIDES] } },
  {
    name: "lift", color: "lime", steps: 3, apart: true, shape: { width: 1.4, lips: [0.65, 0.65] },
    knots: [lift(0, 0.72, 0, [0, 1]), lift(0, 1.9, 0, [0, 1]), lift(0.25, 3.0, 14, [0.35, 1], -0.03), lift(0.95, 4.1, 32, [0.75, 0.8], -0.06), lift(2.0, 4.95, 52, [0.95, 0.5], -0.12), { ...level(82, 5.86, 5.42), up: add(UP, scale(towards(0, 82), 0.42)) }, crown(66)],
  },
  { name: "wavy wall", color: "orange", steps: 3, knots: [54, 42, 29, 16, 3].map((on, i) => crown(on, { lips: i % 2 ? [0.6, 1] : [1, 0.6] })) },
  { name: "tunnel", color: "lime", steps: 3, shape: { lips: [0.6, 0.6] }, knots: [crown(-10), crown(-24), crown(-38), crown(-49)] },
  { name: "roundabout", color: "yellow", steps: 1, knots: [], form: { kind: "dish", radius: 1.95, wall: 0.6, gaps: [{ at: 0, wide: 48 }, { at: 180, wide: 48 }] } },
  { name: "step down", color: "orange", steps: 1, apart: true, knots: [level(-90, 5.5, CROWN.y - 0.05), level(-99, 5.65, CROWN.y - 0.08), level(-107, 5.7, CROWN.y - 0.1)] },
  { name: "far rods", color: "purple", steps: 2, knots: [], form: { kind: "rods", apart: 0.8, radius: 0.15 }, tucked: true },
  { name: "last lane", color: "yellow", steps: 2, apart: true, shape: { width: 1.5, lips: [0.8, 0.8] }, knots: [level(-150, 5.65, CROWN.y - 0.25), level(-168, 5.65, CROWN.y - 0.3), level(-190, 5.65, CROWN.y - 0.35)] },
  { name: "finish", color: "lime", steps: 1, finish: true, shape: { width: 1.5, lips: [0.8, 0.8] }, knots: [level(-206, 5.65, CROWN.y - 0.42), level(-226, 5.65, CROWN.y - 0.46)] },
];

const sections: Made[] = [
  { ...one.section, stations: [...one.section.stations] },
  ...course(outside, HOME),
  { ...two.section, stations: [...two.section.stations] },
  ...course(inside, INNER),
  ...course(outer),
];
const named = (title: string) => sections.find(({ name }) => name === title)!;
const plain = { width: 1.4, rim: 0, lips: [0.4, 0.4] } as const;
{
  const rodsBetween = (title: string, before: string, after: string, middle: Knot[]) => {
    const [from, to] = [{ ...named(before).stations.at(-1)!, rolling: undefined }, { ...named(after).stations[0]!, rolling: undefined }];
    const near = (it: Station, on: number, above: number) => add(it.at, add(scale(it.heading, on), scale(it.up, above)));
    named(title).stations = course([{ name: title, color: "purple", steps: 1, knots: [{ ...from, at: near(from, -0.5, -0.1) }, { ...from, at: near(from, -0.1, 0) }, ...middle, { ...to, at: near(to, 0.15, 0.12) }, { ...to, at: near(to, 0.5, 0) }] as Knot[] }])[0]!.stations;
  };
  rodsBetween("nest rods", "ledge", "bare beam", [orbit(60), orbit(70)]);
  rodsBetween("far rods", "step down", "last lane", [level(-121, 5.65, CROWN.y - 0.1), level(-136, 5.65, CROWN.y - 0.1)]);
}
named("funnel").stations = [{ at: spot(0, FUNNEL.y, FUNNEL.z), heading: way(0, 0, -1), up: UP, ...plain }];
const enters = named("lantern lane").stations.at(-1)!.heading;
named("lantern").stations = [{ at: scale(lanternOut, SHELL), heading: enters, up: scale(lanternOut, -1), ...plain }];
const leaves = named("lift").stations[0]!.heading;
named("lantern's other end").stations = [{ at: scale(lanternOut, LANTERN.foot), heading: leaves, up: lanternOut, ...plain }];
[1, -1].forEach((sign, i) => {
  const aside = scale(unit(cross(leaves, lanternOut)), sign);
  const place = (far: number): Station => ({ at: add(scale(lanternOut, far), scale(aside, LANTERN.radius + 0.02)), heading: scale(lanternOut, -1), up: scale(aside, -1), ...plain, width: 1.25, lips: [0.25, 0.25] });
  named(["lantern's right", "lantern's left"][i]!).stations = [place(SHELL - 0.02), place(LANTERN.foot + 0.02)];
});
named("roundabout").stations = [{ at: add(scale(towards(0, -70), 4.95), vec(0, CROWN.y - 0.02, 0)), heading: scale(onwards(-70), -1), up: UP, ...plain }];

// ---- What stands on the lanes.

/** A round peg with a domed head, through a floor so that it shows beneath. */
const peg = (foot: Vec3, up: Vec3, color: Moulding["color"], radius = 0.2, height = 0.85): Moulding => ({
  color,
  shape: turnedSolid(foot, up, [[-0.34, 0], [-0.34, radius], [height - radius * 0.8, radius], [height - radius * 0.35, radius * 0.82], [height - radius * 0.08, radius * 0.45], [height, 0]], 18),
});
/** A hoop around a lane, so far along it. */
const around = (title: string, far: number, color: Moulding["color"], inner = 1.02, long = 0.45, high = 0.42): Moulding => {
  const line = along(named(title).stations);
  const { heading } = line.ringAt(far);
  return tube(add(line.spot(far, 0, high), scale(heading, -long / 2)), heading, color, inner, inner + 0.17, long, 40);
};
const stationAt = (title: string, far: number): Station => {
  const { at, heading, up } = along(named(title).stations).ringAt(far);
  return { at, heading, up, ...plain };
};

/** How far along each peg stands, and how far to the right of the middle. */
export const PEGS = [[2.4, 0.38], [3.95, -0.38], [5.5, 0.38]] as const;
const pegLane = along(named("pegs").stations);
const pegs = PEGS.map(([far, right]) => peg(pegLane.spot(far, right), pegLane.ringAt(far).up, "purple"));
/** The left way ends at a wall. */
const forked = wallOn(named("fork").stations, "orange", [[0.9, 0], [2.1, 0], [3.0, -1.4]], 0.75);
const gates = ([[1.35, -1.15, 0.0], [2.9, 1.15, 0.0]] as const).map(([far, from, to]) => wallOn(named("gates").stations, "purple", [[far, from], [far, to]], 0.75));

const door = swingDoor(stationAt("gate", 2.4), { portal: "purple", door: "lime" });
named("gate").flaps = [door.door];
/** Beneath the lane, from one foot of the door's portal to the other. */
const sill = (() => {
  const { place, above } = frame(stationAt("gate", 2.4));
  return strut("purple", place(0, -0.2, -1.2), place(0, -0.2, 1.2), above, 0.3, 0.2);
})();

{
  const middle = (HAMMOCK.from + HAMMOCK.to) / 2;
  const slung = (z: number): Station[] =>
    [[-0.93, 0.35, 0, 1], [-0.93, 0.95, 0, 1], [-0.5, HAMMOCK.hung + 0.07, 0.8, 0.45], [0, HAMMOCK.hung + 0.13, 1, 0], [0.5, HAMMOCK.hung + 0.07, 0.8, -0.45], [0.93, 0.95, 0, -1], [0.93, 0.35, 0, -1]].map(([x, y, dx, dy]) => ({
      at: spot(x!, HAMMOCK.y + y!, z), heading: way(dx!, dy!, 0), up: way(-dy!, dx!, 0), width: 0.3, rim: 0, thickness: 0.16,
    }));
  named("hammock").hinge = {
    at: spot(0, HAMMOCK.y + HAMMOCK.hung, middle), axis: way(0, 0, 1), limits: [-19 * DEGREE, 19 * DEGREE], drag: 4,
    axle: { from: 0.72, to: 1.34, light: true }, bars: [slung(HAMMOCK.from - 0.4), slung(HAMMOCK.to + 0.4)],
  };
}

/** A gate that hangs by its side from a post beside the lane, and opens ahead only. */
function gardenGate(on: Station, side: 1 | -1): { flap: Flap; post: Moulding[] } {
  const { place, ahead, above, right } = frame(on);
  const aside = 1.2;
  const reach = aside + 0.2;
  const leaf = (x: number): Station => ({ at: place(0.08, 1.02, side * (aside - x)), heading: scale(right, -side), up: ahead, width: 0.5, rim: 0, thickness: 0.16 });
  return {
    flap: {
      color: "orange", at: place(0, 0.98, side * aside), axis: scale(above, -side), limits: [0, 64 * DEGREE], drag: 3,
      axle: { from: 0.12, to: 0.62, light: true },
      bars: [[leaf(-0.15), leaf(reach)]],
    },
    post: [strut("purple", place(0, -0.15, side * 0.8), place(0, -0.15, side * (aside + 0.5)), above, 0.6, 0.3), strut("purple", place(0, -0.2, side * (aside + 0.48)), place(0, 1.86, side * (aside + 0.48)), scale(right, -side), 0.5, 0.2), strut("purple", place(0, 1.76, side * (aside + 0.56)), place(0, 1.76, side * (aside - 0.25)), above, 0.5, 0.2)],
  };
}
const garden = ([[1.6, 1], [3.7, -1]] as const).map(([far, side]) => gardenGate(stationAt("garden gates", far), side));
named("garden gates").flaps = garden.map(({ flap }) => flap);

/** Between the lantern's two ends stand bars, with a ring about them halfway. Over the ways in and out they are half as long. */
const lantern: Moulding[] = [];
{
  const [top, bottom] = [scale(lanternOut, SHELL), scale(lanternOut, LANTERN.foot)];
  const middle = scale(lanternOut, LANTERN.foot + 1.35);
  const wall = LANTERN.radius + 0.1;
  const square = (way: Vec3) => unit(subtract(way, scale(lanternOut, dot(way, lanternOut))));
  const [doorIn, doorOut] = [square(scale(enters, -1)), square(leaves)];
  const across = cross(lanternOut, doorOut);
  lantern.push(tube(add(middle, scale(lanternOut, -0.1)), lanternOut, "purple", LANTERN.radius + 0.09, LANTERN.radius + 0.26, 0.2, 48));
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) * 36) * DEGREE;
    if (Math.abs(Math.sin(a)) > 0.9) continue;
    const out = add(scale(doorOut, Math.cos(a)), scale(across, Math.sin(a)));
    const clear = (way: Vec3) => dot(out, way) < 0.62;
    const post = (from: Vec3, to: Vec3) => strut("yellow", add(from, scale(out, wall)), add(to, scale(out, wall)), out, 0.22, 0.16);
    if (clear(doorIn) && clear(doorOut)) lantern.push(post(top, bottom));
    else lantern.push(clear(doorIn) ? post(top, middle) : post(middle, bottom));
  }
}

const roundabout: Moulding[] = [];
{
  const { at, up, heading } = named("roundabout").stations[0]!;
  const ahead = unit(subtract(heading, scale(up, dot(heading, up))));
  const right = cross(ahead, up);
  roundabout.push(tube(at, up, "purple", 0.45, 0.72, 0.8, 40), rivet(at, up, 0.3));
  // The short way about is closed off.
  roundabout.push(strut("purple", add(at, add(scale(right, 0.65), scale(up, 0.35))), add(at, add(scale(right, 2.05), scale(up, 0.35))), up, 0.18, 0.75));
}
const tunnel = [0.6, 1.5, 2.4, 3.3, 4.2].map((far, i) => around("tunnel", far, i % 2 ? "yellow" : "purple", 1.02, 0.32));
const stop = (() => {
  const { place, above, ahead } = frame(named("finish").stations.at(-1)!);
  return plate({ at: place(0.02, 0.9), heading: ahead, up: above }, "lime", [[-0.9, -0.1], [0.9, -0.1], [0.9, 0.1], [-0.9, 0.1]], [], 1.2);
})();

// ---- The nest itself.

/** Hoops all about the nest, and between them arcs that part of it is latticed with. */
const lattice = (color: Moulding["color"], from: number, to: number, offs: readonly number[], wide = 0.5): Moulding[] =>
  offs.map((off) => hoop(color, UP, NEST - 0.2, wide, { off, high: 0.17, from, to, start: towards(0, 0) }));
const nest: Moulding[] = [
  hoop("purple", UP, NEST - 0.22, 0.8),
  ...[RISES, 68, 158].map((on) => hoop("purple", onwards(on), NEST - 0.22, 0.75)),
  ...[3.6, -4.1].map((off) => hoop("purple", UP, NEST - 0.22, 0.7, { off })),
];

/** A flat bracket that stands out from the nest, drawn by how far from the upright axis and how high, with a hole through it. */
const bracket = (around: number, color: Moulding["color"], outline: readonly Flat[], holes: readonly (readonly Flat[])[] = [], thick = 0.3): Moulding => {
  const side = onwards(around);
  // Seen with its right pointing outwards.
  const face = scale(side, -1);
  return plate({ at: scale(face, thick / 2), heading: UP, up: face }, color, outline, holes, thick);
};
const under = (y: number, from: number, to: number): Flat[] => [[4.55, y - 1.35], [4.75, y - 0.6], [from, y - 0.25], [to, y - 0.25], [to, y - 0.5], [5.4, y - 1.5]];
const brackets: Moulding[] = [
  ...[293, 308].map((on) => bracket(on, "yellow", under(SHELF, 5.4, 7.3))),
  // Up to the crown.
  ...[70, 42, -20, -42, -125, -205].map((on, i) => bracket(on, i % 2 ? "lime" : "orange", [[3.1, 3.45], [3.6, 3.3], [6.35, 4.95], [6.35, 5.35], [5.0, 5.35]], [circle(4.75, 4.72, 0.3)])),
];
/** Two fins crossed beneath the nest hold it to the shell. */
const FIN: Flat[] = [[-1.4, -4.6], [1.4, -4.6], [1.1, -6.2], [2.2, -9.0], [2.1, -9.72], [0, -9.94], [-2.1, -9.72], [-2.2, -9.0], [-1.1, -6.2]];
const fins = [30, 120].map((on) => bracket(on, "lime", FIN, on === 30 ? [circle(0, -8.2, 0.42), circle(0, -5.6, 0.42)] : [], 0.34));
/** A square pin from behind a lane out to the shell. */
const pin = (from: Vec3, color: Moulding["color"], wide = 0.8): Moulding => {
  const out = unit(from);
  const side = Math.abs(out.y) > 0.9 ? vec(0, 0, 1) : UP;
  return plate({ at: scale(out, 9.97), heading: side, up: out }, color, [[-wide / 2, -0.28], [wide / 2, -0.28], [wide / 2, 0.28], [-wide / 2, 0.28]], [], 9.97 - Math.hypot(from.x, from.y, from.z));
};
const pinned = (title: string, share: number, color: Moulding["color"]): Moulding => {
  const line = along(named(title).stations);
  return pin(line.spot(line.long * share, 0, -0.2), color);
};
/** The ledge over the nest is held to the hoop beneath it, from behind its floor. */
const struts = [16, 34, 46, 84, 100, 124, 142].map((on, i) => {
  const { at } = orbit(on);
  const back = scale(orbitWay, -0.2);
  return strut(i % 2 ? "lime" : "purple", add(scale(unit(at), NEST - 0.15), back), add(at, back), orbitWay, 0.55, 0.24);
});
nest.push(
  ...struts,
  ...lattice("yellow", 68, 158, [2.4, 1.3]),
  ...lattice("orange", RISES, 68, [2.4, 1.3, -1.3, -2.4]),
  ...lattice("yellow", RISES + 180, 248, [2.55]),
  ...brackets,
  ...fins,
);
const dressing: Record<string, Moulding[]> = {
  pegs: [...nest, ...pegs],
  fork: [forked],
  gates,
  "thin rail": [pinned("thin rail", 0.45, "yellow")],
  switchbacks: [pinned("switchbacks", 0.06, "orange"), pinned("switchbacks", 0.93, "orange")],
  gate: [door.portal, sill],
  catch: [strut("yellow", spot(0, CATCH - 0.1, -2.45), spot(0, CATCH - 1.1, -2.5), sideways, 0.6, 0.6), around("catch", 2.05, "purple", 1.05, 0.36, 0.46)],
  "way out": [around("way out", 0.66, "purple", 1.05, 0.36, 0.56)],
  "garden gates": [...garden.flatMap(({ post }) => post), pinned("garden gates", 0.55, "lime")],
  "lantern lane": [pinned("lantern lane", 0.35, "yellow")],
  "stair 3": [pinned("stair 3", 0.6, "orange")],
  lantern,
  roundabout,
  tunnel,
  finish: [stop],
};
for (const [title, mouldings] of Object.entries(dressing)) named(title).mouldings = mouldings;

const TIP = 20;
function heldAt(around: number, turned: number): Quat {
  const [sin, cos] = [Math.sin(around * DEGREE), Math.cos(around * DEGREE)];
  return multiply(fromRotationVector(vec(0, turned * DEGREE, 0)), fromRotationVector(scale(vec(-sin, 0, -cos), TIP * DEGREE)));
}
function waiting({ hollow }: { hollow: Station }): Vec3 {
  const [up, back] = [unit(hollow.up), scale(unit(hollow.heading), -1)];
  return add(add(hollow.at, scale(up, 2.6)), scale(add(scale(up, -Math.cos(TIP * DEGREE)), scale(back, Math.sin(TIP * DEGREE))), 2.08));
}

const total = (until: string) => sections.slice(0, sections.findIndex(({ name }) => name === until)).reduce((sum, { steps }) => sum + steps, 0);
export const ball: Track = {
  start: waiting(one.made),
  opening: heldAt(FRONT, -20),
  later: [{ step: total("second home") + 1, start: waiting(two.made), opening: heldAt(LEFT, 30) }],
  ring: "purple",
  sections,
};
