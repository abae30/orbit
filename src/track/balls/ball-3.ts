import { type Quat, type Vec3, add, fromRotationVector, multiply, scale, unit } from "../../simulation/vector";
import type { Section, Station, Track } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, arc, circle, fence, plate, tube } from "../mouldings";
import {
  DEGREE, HALF, LIPS, type Three, across, alongside, at, bar, beneath, curl, lane, last, level, onFront, onLeft, onTop, pane, peg, place, ring, rivets, strip,
} from "./ball-3-kit";

export const name = "Crossed plates";

/**
 * Three plates at right angles through the middle of the shell: a level yellow one, a lime one
 * that stands across and an orange one that stands from front to back. Each lacks a quarter, so
 * they part the shell into three tall rooms and two small ones. The route goes through all five,
 * and in each of them another wall becomes the floor.
 *
 * Places are given from above: x to the right, y away from the player, and height.
 */
const PLATE = 8.45;
/** How far out the lane runs around the rim of a plate. */
const RIM = 7.5;
const around = (degrees: number, radius: number): Flat => [radius * Math.cos(degrees * DEGREE), radius * Math.sin(degrees * DEGREE)];

// ---- Room one, at the front above the level plate: from home along the floor and up the wall across.

const out = (azimuth: number, up: number): Vec3 => place([Math.cos(azimuth * DEGREE) * Math.cos(up * DEGREE), Math.sin(azimuth * DEGREE) * Math.cos(up * DEGREE), Math.sin(up * DEGREE)]);
const DOWN: Vec3 = { x: 0, y: -1, z: 0 };
const [HOME, HOME_UP] = [-50, 22.6];
const start = home({ color: "purple", out: out(HOME, HOME_UP), down: DOWN, leaves: "left", level: 90 + HOME_UP });

const PEGS: readonly Flat[] = [[0, 0.95], [0, -0.95], [1.3, 0], [2.6, 0.95], [2.6, -0.95], [3.9, 0]];
const BOARD = { width: 3.4, ...LIPS(0.5) };
const pegsFrom = onTop(-0.9, -4.55, -1, 0, BOARD);
const pegLane: Section = lane("pegs", "yellow", 3, [
  start.end,
  onTop(0.4, -4.3, -1, -0.1, { width: 1.6, ...LIPS(0.5) }),
  pegsFrom,
  onTop(-4.6, -4.55, -1, 0, BOARD),
  onTop(-5.9, -3.95, -0.8, 0.6, { width: 1.6, ...LIPS(0.5) }),
], {
  mouldings: PEGS.map(([on, aside]) => peg(place([-0.9 - on, -4.55 + aside, 0.15]), place([0, 0, 1]), "purple")),
});
const upFront = onTop(-7.05, -2.05, 0, 1, LIPS(0.5));
const firstWall: Section = lane("first wall", "yellow", 1, [last(pegLane), upFront, ...curl(upFront, 1.9, 90)]);

const rimAt = (degrees: number, extra = {}): Station => {
  // It waves in and out along the top.
  const [x, h] = around(degrees, RIM + 0.12 - 0.22 * Math.cos((degrees - 90) * 8 * DEGREE) * (Math.abs(degrees - 90) < 50 ? -1 : 0) - 0.12);
  return onFront(x, h, Math.sin(degrees * DEGREE), -Math.cos(degrees * DEGREE), { ...LIPS(0.5, 0.4), ...extra });
};
const overTop: Section = lane("over the top", "lime", 5, [last(firstWall), ...[160, 135, 112, 90, 68, 45].map((d) => rimAt(d)),
  onFront(7.2, 2.35, 0, -1, LIPS(0.6, 0.5)), onFront(6.88, 1.55, -0.71, -0.71, LIPS(0.6, 0.4)), onFront(6.1, 1.22, -1, 0, LIPS(0.6, 0.4)),
  // A hair higher than the board that it leads on to.
  { ...onFront(4.85, 1.8, -0.9, 0.45, LIPS(0.5)), at: place([4.85, -0.16, 1.8]) }, { ...onFront(3.55, 2.3, -1, 0, LIPS(0.5)), at: place([3.55, -0.16, 2.3]) }], {
  mouldings: [118, 62].map((d) => {
    const [x, h] = around(d, RIM);
    return tube(place([x - 0.2 * Math.sin(d * DEGREE), -0.55, h + 0.2 * Math.cos(d * DEGREE)]), place([Math.sin(d * DEGREE), 0, -Math.cos(d * DEGREE)]), "purple", 1.02, 1.2, 0.45);
  }),
});

const MIDDLE = 3.35;
const WIDE = { width: 3.6, ...LIPS(0.5) };
const wall = across(0.15);
const [LOW, HIGH] = [MIDDLE - 1.85, MIDDLE + 1.85];
/** Where the fences stand, and which side they grow from. */
const FENCES: readonly (readonly Flat[])[] = [
  [[3.68, HIGH], [3.68, 3.15]],
  [[-3.68, HIGH], [-3.68, 3.15]],
  [[2.3, LOW], [2.05, HIGH - 1.5]],
  [[0.6, HIGH], [0.8, LOW + 1.5]],
  [[-0.7, LOW], [-0.95, HIGH - 1.5]],
  [[-2.4, HIGH], [-2.2, LOW + 1.5]],
];
const maze: Section = lane("maze on the wall", "orange", 4, [
  onFront(3.7, MIDDLE, -1, 0, WIDE),
  onFront(-3.7, MIDDLE, -1, 0, WIDE),
], { mouldings: FENCES.map((path) => fence(wall, "purple", path, 0.75, 0.18)) });

const wayOut: Section = lane("way to the keyhole", "orange", 0, [
  { ...onFront(-3.55, 2.3, -1, 0, LIPS(0.6)), at: place([-3.55, -0.14, 2.3]) },
  { ...onFront(-4.35, 2.3, -1, 0, LIPS(0.6)), at: place([-4.35, -0.14, 2.3]) },
]);

// ---- Room two, at the back left and as tall as the shell: through the keyhole, down to the second home, and up again.

const KEYHOLE: Flat = [-5.05, 2.3];
const CAN = { floor: 2, radius: 1.3 };
const can: Section = {
  name: "keyhole",
  color: "purple",
  steps: 1,
  stations: [at([KEYHOLE[0], CAN.floor, KEYHOLE[1]], [0, 0, -1], [0, -1, 0])],
  form: { kind: "dish", radius: CAN.radius, wall: CAN.floor - HALF + 0.02, gaps: [{ at: 0, wide: 76 }] },
  mouldings: [
    // Around the front of the keyhole, so that nothing rolls past it.
    fence(wall, "purple", arc(KEYHOLE[0], KEYHOLE[1], 0.98, 52, 308), 0.85, 0.18),
  ],
};
const inPlane = (y: number, h: number, dy: number, dh: number, upY: number, upH: number, extra = LIPS(0.6)) => at([KEYHOLE[0], y, h], [0, dy, dh], [0, upY, upH], extra);
const offCan = inPlane(CAN.floor + 0.02, 1.35, 0, -1, -1, 0, LIPS(0.5));
const bendsBack = inPlane(CAN.floor + 0.02, 0.9, 0, -1, -1, 0);
const landing = inPlane(3.4, -4.5, 1, 0, 0, 1);
const strapDown: Section = lane("strap down", "lime", 2, [
  offCan,
  bendsBack,
  ...curl(bendsBack, 1.6, -60),
  // Drawn from its end backwards.
  ...curl(landing, 1.7, 150, LIPS(0.8)).reverse().map((s) => ({ ...s, heading: scale(s.heading, -1) })),
  { ...landing, heading: scale(landing.heading, -1) },
  inPlane(2.85, -4.5, -1, 0, 0, 1),
]);

const [SECOND, SECOND_UP] = [165, -22.97];
const again = home({ color: "purple", out: out(SECOND, SECOND_UP), down: DOWN, leaves: "left", level: 90 + SECOND_UP });
const homeTwo: Section = {
  ...again.sections[0]!,
  name: "second home",
  // Its far edge stands higher, to stop a marble that drops in from the strap.
  stations: again.sections[0]!.stations.map((station, i) => (i >= 2 ? { ...station, lips: [0.6, 0.95] as const } : station)),
};
const CLIMB = 4;
const upBack = at([-2.05, CLIMB - 0.1, -5.25], [1, 0, 0], [0, 0, 1], LIPS(0.6));
const secondWall: Section = lane("second wall", "orange", 2, [last(homeTwo), upBack, ...curl(upBack, 1.9, 90)]);
const RAIL = { width: 0.42, ...LIPS(0.2) };
const above = (y: number, h: number, dy: number, lift: number, extra = {}): Station => at([-0.15 - lift, y, h], [0, dy, 1], [-1, 0, 0], extra);
const rail: Section = lane("thin rail", "purple", 2, [
  last(secondWall),
  above(CLIMB, -2.2, 0, 0.1, { width: 0.95, ...LIPS(0.12) }),
  above(CLIMB, -1.2, 0, 0.2, { ...RAIL, ...LIPS(0.12) }),
  above(CLIMB + 0.3, 0.3, 0, 0.35, RAIL),
  { ...above(CLIMB, 1.7, 0, 0.55, { ...RAIL, ...LIPS(0.12) }), heading: unit(place([-0.15, 0, 1])) },
  above(CLIMB, 2.7, 0, 0.7, { width: 0.95, ...LIPS(0.15) }),
]);

// ---- Over the top of the upright plate into room three, the small one at the back right.

/** It lies on its side, facing the back, so that nothing hurries the marble as it goes over. */
const ARCH = { x: 0.6, y: 3.45, h: 5.4, radius: 2 };
const archAt = (degrees: number): Station => {
  const [x, h] = around(degrees, ARCH.radius);
  return at([ARCH.x + x, ARCH.y, ARCH.h + h], [Math.sin(degrees * DEGREE), 0, -Math.cos(degrees * DEGREE)], [0, 1, 0], LIPS(0.6));
};
/** On its way up the strap rolls a quarter over, about the line that the marble follows. */
const rollingOver = (h: number): Station => {
  const share = (h - 3.2) / 1.8;
  const turned = 90 * share * share * (3 - 2 * share) * DEGREE;
  const [x, y] = [-1.36, 3.95];
  const facing: Three = [-Math.cos(turned), Math.sin(turned), 0];
  const swing = 0.5 * 6 * share * (1 - share) * (Math.PI / 2 / 1.8);
  return at([x - 0.5 * facing[0], y - 0.5 * facing[1], h], [-swing * Math.sin(turned), -swing * Math.cos(turned), 1], facing, LIPS(0.6));
};
const arch: Section = lane("arch", "lime", 4, [
  last(rail),
  ...[3.2, 3.5, 3.9, 4.3, 4.7, 5].map(rollingOver),
  ...[180, 140, 90, 40, 0].map(archAt),
]);
const floorFrom = at([3.8, 3.15, 2.05], [0, 0, -1], [0, 1, 0], LIPS(0.6));
const strapIn: Section = lane("strap to the floor", "lime", 1, [last(arch), floorFrom, ...curl(floorFrom, 1.9, 90)]);
const HOLE: Flat = [6.45, 1.75];
const backFloor: Section = lane("back floor", "yellow", 2, [
  last(strapIn),
  onTop(4.95, 5.75, 0.95, -0.35, LIPS(0.7, 0.4)),
  onTop(6.35, 4.2, 0.4, -0.9, LIPS(0.6, 0.4)),
  onTop(6.5, 2.6, 0, -1, LIPS(0.6, 0.6)),
]);

// ---- Room four, at the right below the level plate and open from back to front.

const cup: Section = {
  name: "drop",
  color: "purple",
  steps: 1,
  stations: [at([HOLE[0], HOLE[1], -1.8], [-1, 0.75, 0], [0, 0, 1])],
  form: { kind: "dish", radius: 1.3, wall: 1.8 - HALF + 0.02, gaps: [{ at: 0, wide: 76 }] },
  mouldings: [fence(level(0.15), "purple", arc(HOLE[0], HOLE[1], 0.98, -218, 38), 0.8, 0.18)],
};
const RODS = { kind: "rods", apart: 0.8, radius: 0.15 } as const;
const UP: Three = [0, 0, 1];
const offCup = at([5.75, 2.3, -1.83], [-1, 0.75, 0], UP, LIPS(0.5));
const sweepIn: Section = lane("way on to the rods", "orange", 1, [offCup, at([4.75, 3.2, -1.95], [-0.8, 0.8, -0.15], UP, LIPS(0.5))]);
const rodStations = [
  at([4.95, 3.02, -1.93], [-0.8, 0.8, -0.15], UP),
  at([3.4, 5.1, -2.75], [-0.75, 0.65, -0.3], UP),
  at([1.75, 5.2, -3.4], [-0.75, -0.6, -0.22], UP),
  at([1.3, 3.5, -3.75], [0.05, -1, -0.18], UP),
  at([1.75, 1.75, -4], [0.45, -0.85, -0.12], UP),
];
const rods: Section = lane("twin rods", "purple", 2, rodStations, { form: RODS, tucked: true });
const LADDER: readonly Three[] = [[4, 0.1, -5.05], [4.7, -2, -6.4]];
const offRods: Section = lane("way off the rods", "orange", 1, [at([1.67, 1.9, -3.99], [0.45, -0.85, -0.12], UP, LIPS(0.5)), at([2.6, 0.45, -4.2], [1, -0.25, -0.05], UP, LIPS(0.6))]);
const discs: Section[] = LADDER.map((where, i) => ({
  name: `disc ${i + 1}`,
  color: "purple",
  steps: 1,
  stations: [at(where, i === 0 ? [0.7, -2.1, 0] : [-1, -0.5, 0], UP)],
  form: { kind: "dish", radius: 1.25, wall: 0.95, gaps: [{ at: 0, wide: 76 }] },
}));
const DOOR = { y: -2.4, floor: -7.45 };
const bottom: Section = lane("beneath", "yellow", 3, [
  at([3.85, -2.43, -6.42], [-1, -0.5, 0], UP, LIPS(0.5)),
  at([2.8, -2.85, -6.6], [-1, -0.1, -0.25], UP, LIPS(0.5)),
  at([1.35, DOOR.y - 0.03, -7.2], [-1, 0.06, -0.25], UP, LIPS(0.5)),
  at([0, DOOR.y, DOOR.floor], [-1, 0, -0.12], UP, LIPS(0.5)),
  at([-1, DOOR.y + 0.03, -7.57], [-1, 0.08, -0.1], UP, LIPS(0.5)),
]);
/** Hangs in the doorway from its upper edge. */
const HUNG = 1.85;
bottom.flaps = [
  {
    color: "purple",
    at: place([0, DOOR.y, DOOR.floor + HUNG]),
    axis: place([0, 1, 0]),
    limits: [-82 * DEGREE, 82 * DEGREE],
    drag: 3,
    axle: { from: 0.5, to: 1.16, light: true },
    bars: [[HUNG, 1.2, 0.27].map((height) => at([0.1, DOOR.y, DOOR.floor + height], [0, 0, -1], [1, 0, 0], { width: 0.8, thickness: 0.2, lips: [0.05, 0.05] }))],
  },
];

// ---- Room five, the small one at the front left below: up the wall across, along the ceiling, and on to the last wall.

const upLow = at([-5.7, -2, -5.15], [0, 1, 0], UP, LIPS(0.6));
const snake: Section = lane("snake", "yellow", 3, [
  last(bottom),
  at([-2.1, -2.2, -7.6], [-1, 0, 0.1], UP, LIPS(0.5)),
  at([-3.5, -2.9, -7], [-0.8, -0.6, 0.35], UP, LIPS(0.5)),
  at([-5.1, -3.6, -5.7], [-0.8, 0.15, 0.3], UP, LIPS(0.5, 0.6)),
  upLow,
]);
const thirdWall: Section = lane("third wall", "lime", 1, [last(snake), ...curl(upLow, 1.85, 90, LIPS(0.6)), onFront(-5.7, -1.85, 0, 1, LIPS(0.6))]);
const ceilingFrom = curl(last(thirdWall), 1.7, 90, LIPS(0.6));
const ceiling: Section = lane("ceiling", "yellow", 2, [
  last(thirdWall),
  ...ceilingFrom,
  beneath(-5.2, -3.2, 0.45, -0.9, LIPS(0.5)),
  beneath(-3.4, -4.6, 1, 0, LIPS(0.5)),
  beneath(-1.85, -4.6, 1, 0, LIPS(0.6)),
  ...curl(beneath(-1.85, -4.6, 1, 0, LIPS(0.6)), 1.7, 90, LIPS(0.6)),
  onLeft(-4.6, -2.35, 0, -1, LIPS(0.6)),
]);
/** The last cup is sunk into the upright plate, and shows as a box on its other side. */
const SUNK = { x: 0.45, from: -2.35, to: -4.3, y: -4.6 };
const CUP = { width: 1.7, ...LIPS(0.75) };
const inCup = (h: number): Station => at([SUNK.x, SUNK.y, h], [0, 0, -1], [-1, 0, 0], CUP);
const finish: Section = lane("finish", "purple", 1, [inCup(SUNK.from), inCup(SUNK.to)], {
  finish: true,
  mouldings: [
    bar([SUNK.x + 0.2, SUNK.y, SUNK.to - 0.05], [-0.65, SUNK.y, SUNK.to - 0.05], [0, 0, 1], "purple", 2, 0.18),
    bar([SUNK.x + 0.2, SUNK.y, SUNK.from + 0.05], [-0.1, SUNK.y, SUNK.from + 0.05], [0, 0, 1], "purple", 2, 0.18),
  ],
});

// ---- The plates. Slots shaped like parts of rings let one see through them.

const slits = (radii: readonly number[], from: number, to: number, wide = 0.55): Flat[][] => radii.map((radius) => strip(arc(0, 0, radius, from, to), wide));
const levelPlate = plate(level(), "yellow", [...arc(0, 0, PLATE, -180, 90), [0, 0]], [
  ring(circle(HOLE[0], HOLE[1], 0.85)),
  // Behind home, and where the front floor is bare.
  ...slits([5, 6, 7, 7.9], -29, -9),
  pane(2.9, -1.75, 2.2, 1.5),
  ...slits([6.95, 7.85], -112, -72, 0.5),
  pane(-2.7, -1.4, 4.4, 1.3),
  ...slits([2.2, 3.3, 4.4], 22, 68, 0.65),
  ...slits([7.9], 48, 82, 0.4),
]);
const acrossPlate = plate(across(), "lime", [...arc(0, 0, PLATE, 0, 270), [0, 0]], [
  [...arc(KEYHOLE[0], KEYHOLE[1], 0.75, -65, 245), [KEYHOLE[0] - 0.32, KEYHOLE[1] - 1.05], [KEYHOLE[0] + 0.32, KEYHOLE[1] - 1.05]],
  // The maze shows through these from behind.
  pane(2.35, 3.4, 2.3, 2.6),
  pane(-1.6, 3.4, 2.3, 2.6),
  strip([[-1.8, 5.75], [1.8, 5.75]], 0.55),
  ...slits([2.1, 3.2, 4.3], -162, -108, 0.65),
  ...slits([5.7, 6.7, 7.7], -128, -104, 0.6),
]);
const standing: Flat[] = [...arc(0, 0, PLATE, -180, 46.5), [5.8, 6.15], [3, 6.15], [3, 6.85], ...arc(0, 0, 7.4, 69, 90), [0, 0]];
const alongPlate = plate(alongside(), "orange", standing, [
  // The rail runs across these two.
  pane(CLIMB + 0.05, 1.35, 2.3, 2),
  pane(CLIMB + 0.05, -1.3, 2.3, 1.9),
  ...slits([6.4, 7.5], 8, 34),
  ...slits([6.4, 7.5], -40, -8),
  pane(1.35, 2.6, 1.4, 4),
  ...slits([2.3, 3.3], -76, -48),
  // For the cup and the doorway.
  pane(SUNK.y, (SUNK.from + SUNK.to) / 2, 2, SUNK.from - SUNK.to + 0.2, 0.1),
  pane(DOOR.y, DOOR.floor + 1.1, 2.4, 2.5, 0.3),
  ...slits([2.2, 3.3], -168, -112, 0.6),
  ...slits([6.6, 7.6], -171, -156, 0.5),
]);

// ---- What holds things: a tall lime side to the ladder of discs, arms and rivets.

const run = Math.hypot(LADDER[1]![0] - LADDER[0]![0], LADDER[1]![1] - LADDER[0]![1]);
const along: Flat = [(LADDER[1]![0] - LADDER[0]![0]) / run, (LADDER[1]![1] - LADDER[0]![1]) / run];
const sidePlane = { at: place([LADDER[0]![0] - along[1] * 1.45, LADDER[0]![1] + along[0] * 1.45, 0]), heading: place([0, 0, 1]), up: place([-along[1], along[0], 0]) };
const [stepOne, stepTwo] = [LADDER[0]![2] - 0.2, LADDER[1]![2] - 0.2];
/** Its own right is against the way that the discs go. */
const side = plate(sidePlane, "lime", [[0.8, 0], [0.95, stepOne + 1.1], [0.8, stepOne], [-0.75, stepOne], [-1.35, stepTwo], [-run - 0.7, stepTwo], [-run - 0.9, stepTwo + 1.1], [-run + 0.1, stepOne + 1.2], [-1.6, 0]], [
  strip([[-0.1, -0.9], [-0.35, -1.9]], 0.8),
  strip([[-0.5, -2.9], [-0.75, -3.7]], 0.8),
], 0.28);
const holds: Moulding[] = [
  side,
  // The strap down and the second home, from the plate across.
  bar([-6.1, 0.1, -2.6], [-6.1, 4.95, -2.6], [1, 0, 0], "lime", 0.7, 0.28),
  bar([-5.6, 0.1, -5.35], [-5.6, 1, -5.35], [0, 0, 1], "purple", 1.6, 0.4),
  // The end of the rods, from the plate alongside.
  bar([0.1, 1.75, -4.25], [1.9, 1.75, -4.25], [0, 0, 1], "orange", 0.7, 0.28),
  // Ribs on the back of the plate across.
  ...[5.05, 5.75, 6.45].map((radius) => fence({ ...across(-HALF), heading: place([0, 0, 1]), up: place([0, 1, 0]) }, "lime", arc(0, 0, radius, 98, 150), 0.32, 0.2)),
  ...rivets([-6.1, 0.15, 0.6], [0, 0, 1], [0, 1, 0]),
  ...rivets([1.2, -0.13, 6.05], [1, 0, 0], [0, -1, 0], 0.7),
  ...rivets([-1.2, -0.13, 6.05], [1, 0, 0], [0, -1, 0], 0.7),
  ...rivets([-0.13, 5.35, -2.8], [0, 0, 1], [-1, 0, 0]),
  ...rivets([-0.13, 5.35, 2.9], [0, 0, 1], [-1, 0, 0]),
  ...rivets([0.13, 5.35, -2.8], [0, 0, 1], [1, 0, 0]),
  ...rivets([0.13, 5.35, 2.9], [0, 0, 1], [1, 0, 0]),
  ...rivets([0.13, -5.9, -2.2], [0, 0, 1], [1, 0, 0]),
  ...rivets([1.1, -6.3, 0.13], [1, 0, 0], [0, 0, 1]),
];
/** Square pins that hold the level plate in the ring. */
const pins = [-160, -100, -25, 40].map((degrees) => {
  const [c, s] = around(degrees, 1);
  return bar([8.1 * c, 8.1 * s, 0], [9.98 * c, 9.98 * s, 0], [0, 0, 1], "yellow", 0.8, 0.45);
});
maze.mouldings = [...maze.mouldings!, levelPlate, acrossPlate, alongPlate, ...pins, ...holds];

/** Degrees that a home is held down by when play begins there. */
const TIP = 24;
/** Held with a home towards the player and a little down, so that what is behind it stands up. */
function heldAt(azimuth: number, turned: number): Quat {
  const [sin, cos] = [Math.sin(azimuth * DEGREE), Math.cos(azimuth * DEGREE)];
  const tilt = fromRotationVector(scale(place([-sin, cos, 0]), TIP * DEGREE));
  return multiply(fromRotationVector({ x: 0, y: turned * DEGREE, z: 0 }), tilt);
}
/** Where the marble then lies: a little back up the curve by which the home leaves the shell. */
function waiting({ hollow }: { hollow: Station }): Vec3 {
  const [up, back] = [unit(hollow.up), scale(unit(hollow.heading), -1)];
  const middle = add(hollow.at, scale(up, 2.6));
  return add(middle, scale(add(scale(up, -Math.cos(TIP * DEGREE)), scale(back, Math.sin(TIP * DEGREE))), 2.08));
}

export const ball: Track = {
  start: waiting(start),
  opening: heldAt(HOME, -25),
  later: [{ step: 18, start: waiting(again), opening: heldAt(SECOND, 120) }],
  ring: "purple",
  sections: [
    start.sections[0]!, pegLane, firstWall, overTop, maze, wayOut,
    can, strapDown, homeTwo, secondWall, rail,
    arch, strapIn, backFloor,
    cup, sweepIn, rods, offRods, ...discs, bottom,
    snake, thirdWall, ceiling, finish,
  ],
};
