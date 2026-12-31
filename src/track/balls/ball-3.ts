import { type Quat, type Vec3, add, cross, fromRotationVector, multiply, rotate, scale, unit } from "../../simulation/vector";
import type { Section, Station, Track } from "../index";
import { home } from "../moulded";
import { type Flat, arc, circle, fence, plate, tube } from "../mouldings";
import {
  DEGREE, HALF, LIPS, type Three, across, alongside, at, bar, beneath, curl, floorOf, lane, last, level, onFront, onLeft, onTop, onwards, pane, peg, place, ring, rivets, strip,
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
const start = home({ color: "purple", out: out(HOME, HOME_UP), down: DOWN, leaves: "left", level: 90 - HOME_UP });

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
const upFront = onTop(-7.05, -1.6, 0, 1, LIPS(0.5));
const firstWall: Section = lane("first wall", "yellow", 1, [last(pegLane), onTop(-6.95, -2.6, -0.15, 1, LIPS(0.5)), upFront, ...curl(upFront, 1.45, 90)]);

const rimAt = (degrees: number, extra = {}): Station => {
  // It waves in and out along the top.
  const [x, h] = around(degrees, RIM + 0.12 - 0.22 * Math.cos((degrees - 90) * 8 * DEGREE) * (Math.abs(degrees - 90) < 50 ? -1 : 0) - 0.12);
  return onFront(x, h, Math.sin(degrees * DEGREE), -Math.cos(degrees * DEGREE), { ...LIPS(0.5, 0.4), ...extra });
};
const overTop: Section = lane("over the top", "lime", 5, [last(firstWall), ...[160, 135, 112, 90, 68, 45, 23].map((d) => rimAt(d)), onFront(6.05, 1.35, -1, 0, LIPS(0.6, 0.5))], {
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
  [[2.15, LOW], [2.15, HIGH - 1.5], [2.6, HIGH - 1.5]],
  [[0.65, HIGH], [0.65, LOW + 1.5]],
  [[-0.85, LOW], [-0.85, HIGH - 1.5]],
  [[-2.35, HIGH], [-2.35, LOW + 1.5], [-2.8, LOW + 1.5]],
];
const maze: Section = lane("maze on the wall", "lime", 4, [
  last(overTop),
  onFront(4.75, 2.3, -1, 0.1, LIPS(0.5)),
  onFront(3.75, MIDDLE, -1, 0, WIDE),
  onFront(-3.3, MIDDLE, -1, 0, WIDE),
  onFront(-4.3, 2.3, -1, 0, LIPS(0.6)),
], { mouldings: FENCES.map((path) => fence(wall, "purple", path, 0.75, 0.18)) });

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
const offCan = at([KEYHOLE[0], CAN.floor + 0.02, 1.35], [0, 0, -1], [0, -1, 0], LIPS(0.5));
const slope = -48;
const tipped = curl(at([-5.15, CAN.floor + 0.02, 0.5], [-0.1, 0, -1], [0, -1, 0], LIPS(0.6)), 1.6, slope);
const landing = at([-6.3, 3.05, -4.5], [0, -1, 0], [0, 0, 1], LIPS(0.6));
const strapDown: Section = lane("strap down", "lime", 2, [
  offCan,
  at([-5.15, CAN.floor + 0.02, 0.5], [-0.1, 0, -1], [0, -1, 0], LIPS(0.6)),
  ...tipped,
  ...[...curl({ ...landing, at: place([-6.3, 3.7, -4.5]), heading: place([0, 1, 0]) }, 1.35, 125, LIPS(0.8))].reverse().map((s) => ({ ...s, heading: scale(s.heading, -1) })),
  { ...landing, at: place([-6.3, 3.7, -4.5]) },
  landing,
]);

const [SECOND, SECOND_UP] = [165, -22.97];
const again = home({ color: "purple", out: out(SECOND, SECOND_UP), down: DOWN, leaves: "left", level: 90 - SECOND_UP });
const homeTwo: Section = {
  ...again.sections[0]!,
  name: "second home",
  // Its far edge stands higher, to stop a marble that drops in from the strap.
  stations: again.sections[0]!.stations.map((station, i) => (i === 2 ? { ...station, lips: [0.6, 0.95] as const } : station)),
};
const CLIMB = 4;
const upBack = at([-1.65, CLIMB, -5.25], [1, 0, 0], [0, 0, 1], LIPS(0.6));
const secondWall: Section = lane("second wall", "orange", 2, [last(homeTwo), upBack, ...curl(upBack, 1.5, 90), onLeft(CLIMB, -3.2, 0, 1)]);
const RAIL = { width: 0.42, ...LIPS(0.2) };
const above = (y: number, h: number, dy: number, lift: number, extra = {}): Station => at([-0.15 - lift, y, h], [0, dy, 1], [-1, 0, 0], extra);
const rail: Section = lane("thin rail", "purple", 2, [
  last(secondWall),
  above(CLIMB, -2.5, 0, 0.12, { width: 1.1, ...LIPS(0.18) }),
  above(CLIMB, -1.9, 0, 0.3, RAIL),
  above(CLIMB + 0.35, 0, 0, 0.35, RAIL),
  above(CLIMB, 2, 0, 0.3, RAIL),
  above(CLIMB, 2.6, 0, 0.12, { width: 1.1, ...LIPS(0.18) }),
  above(CLIMB, 3.3, 0, 0.02, { width: 1.5, ...LIPS(0.5) }),
]);

// ---- Over the top of the upright plate into room three, the small one at the back right.

const HIGHLIP = LIPS(0.6);
const shoulder = at([-0.95, 3.9, 5.5], [0, 0, 1], [-1, 0, 0], HIGHLIP);
const arch: Section = lane("arch", "lime", 4, [
  last(rail),
  shoulder,
  ...curl(shoulder, 2, -180, HIGHLIP).map((s, i, all) => ({ ...s, at: add(s.at, place([0, (0.7 * (i + 1)) / all.length, 0])) })),
]);
const down = last(arch);
const floorFrom = at([down.at.x, 4.6, 2.05], [0, 0, -1], [1, 0, 0], HIGHLIP);
const strapIn: Section = lane("strap to the floor", "lime", 1, [down, floorFrom, ...curl(floorFrom, 1.9, 90)]);
const HOLE: Flat = [6.45, 1.75];
const backFloor: Section = lane("back floor", "yellow", 2, [
  last(strapIn),
  onTop(6.3, 4.1, 0.75, -0.65, LIPS(0.6, 0.4)),
  onTop(6.85, 3.1, 0, -1, LIPS(0.6, 0.4)),
  onTop(6.55, 2.55, -0.1, -1, LIPS(0.6, 0.6)),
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
const LADDER: readonly Three[] = [[3.75, -0.75, -5.05], [5, -2.4, -6.4]];
const offRods: Section = lane("way off the rods", "orange", 1, [at([1.67, 1.9, -3.99], [0.45, -0.85, -0.12], UP, LIPS(0.5)), at([2.7, 0.35, -4.2], [0.6, -0.8, -0.1], UP, LIPS(0.5))]);
const discs: Section[] = LADDER.map((where, i) => ({
  name: `disc ${i + 1}`,
  color: "purple",
  steps: 1,
  stations: [at(where, i === 0 ? [1.25, -1.65, 0] : [-1, -0.75, 0], UP)],
  form: { kind: "dish", radius: 1.25, wall: 0.65, gaps: [{ at: 0, wide: 76 }] },
}));
const DOOR = { y: -2.4, floor: -7.45 };
const bottom: Section = lane("beneath", "yellow", 3, [
  at([4.35, -2.9, -6.42], [-1, -0.75, 0], UP, LIPS(0.5)),
  at([3.1, -3.45, -6.6], [-1, -0.05, -0.2], UP, LIPS(0.5)),
  at([1.4, -2.85, -7.2], [-1, 0.4, -0.25], UP, LIPS(0.5)),
  at([0, DOOR.y, DOOR.floor], [-1, 0.15, -0.1], UP, LIPS(0.5)),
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
    bars: [[HUNG, 1.2, 0.27].map((height) => at([0.1, DOOR.y, DOOR.floor + height], [0, 0, -1], [1, 0, 0], { width: 0.95, thickness: 0.2, lips: [0.05, 0.05] }))],
  },
];

// ---- Room five, the small one at the front left below: up the wall across, along the ceiling, and on to the last wall.

const upLow = at([-5.7, -1.65, -4.9], [0, 1, 0], UP, LIPS(0.6));
const snake: Section = lane("snake", "yellow", 3, [
  last(bottom),
  at([-1.7, -1.75, -7.75], [-1, -0.1, 0], UP, LIPS(0.5)),
  at([-3.5, -2.9, -7], [-0.8, -0.6, 0.35], UP, LIPS(0.5)),
  at([-5.1, -3.5, -5.8], [-0.8, 0.1, 0.45], UP, LIPS(0.5, 0.6)),
  upLow,
]);
const thirdWall: Section = lane("third wall", "lime", 1, [last(snake), ...curl(upLow, 1.5, 90, LIPS(0.6)), onFront(-5.7, -1.65, 0, 1, LIPS(0.6))]);
const ceilingFrom = curl(last(thirdWall), 1.5, 90, LIPS(0.6));
const ceiling: Section = lane("ceiling", "yellow", 2, [
  last(thirdWall),
  ...ceilingFrom,
  beneath(-5.2, -3.2, 0.45, -0.9, LIPS(0.5)),
  beneath(-3.4, -4.6, 1, 0, LIPS(0.5)),
  beneath(-1.65, -4.6, 1, 0, LIPS(0.6)),
  ...curl(beneath(-1.65, -4.6, 1, 0, LIPS(0.6)), 1.5, 90, LIPS(0.6)),
  onLeft(-4.6, -2.3, 0, -1, LIPS(0.6)),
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

// ---- The plates.

const levelPlate = plate(level(), "yellow", [...arc(0, 0, PLATE, -180, 90), [0, 0]], [
  ring(circle(HOLE[0], HOLE[1], 0.85)).concat(),
  // Behind home, and where the front floor is bare.
  strip(arc(0, 0, 6.7, -38, -12), 1.7),
  pane(3.5, -1.7, 3.6, 1.7),
  strip(arc(0, 0, 7.35, -118, -98), 1),
  pane(-2.7, -1.55, 4.4, 1.5),
  pane(2, 2.4, 2.6, 2.6),
  strip(arc(0, 0, 7.1, 62, 80), 1.3),
]);
const acrossPlate = plate(across(), "lime", [...arc(0, 0, PLATE, 0, 270), [0, 0]], [
  [...arc(KEYHOLE[0], KEYHOLE[1], 0.75, -65, 245), [KEYHOLE[0] - 0.32, KEYHOLE[1] - 1.05], [KEYHOLE[0] + 0.32, KEYHOLE[1] - 1.05]],
  pane(-1.9, -2, 2.6, 2.6),
  pane(-2.4, -5, 2.4, 1.9),
  strip([[-1.6, 5.95], [1.6, 5.95]], 0.8),
]);
const standing: Flat[] = [...arc(0, 0, PLATE, -180, 0), ...arc(0, 0, PLATE, 0, 48), [5.65, 6.9], [2.6, 6.9], ...arc(0, 0, 7.4, 69, 90), [0, 0]];
const alongPlate = plate(alongside(), "orange", standing.filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1]) > 1e-3), [
  // The rail runs across these two.
  pane(CLIMB + 0.1, 1.45, 2.6, 2.2),
  pane(CLIMB + 0.1, -1.4, 2.6, 2.1),
  pane(1.3, -3.4, 1.6, 3.2),
  pane(1.4, 3.4, 1.5, 3.4),
  // For the cup and the doorway.
  pane(SUNK.y, (SUNK.from + SUNK.to) / 2, 2, SUNK.from - SUNK.to + 0.2, 0.1),
  pane(DOOR.y, DOOR.floor + 1.1, 2.4, 2.5, 0.3),
  pane(-1.8, -2.6, 1.8, 3),
]);
/** Square pins that hold the level plate in the ring. */
const pins = [-160, -100, -25, 40].map((degrees) => {
  const [c, s] = around(degrees, 1);
  return bar([8.1 * c, 8.1 * s, 0], [9.98 * c, 9.98 * s, 0], [0, 0, 1], "yellow", 0.8, 0.45);
});
maze.mouldings = [...maze.mouldings!, levelPlate, acrossPlate, alongPlate, ...pins];

/** Held with home towards the player and a little down, so that the walls behind it stand up. */
function opening(): Quat {
  const [sin, cos] = [Math.sin(HOME * DEGREE), Math.cos(HOME * DEGREE)];
  const tilt = fromRotationVector(scale(place([-sin, cos, 0]), 24 * DEGREE));
  return multiply(fromRotationVector({ x: 0, y: -25 * DEGREE, z: 0 }), tilt);
}
const waiting = ({ hollow }: { hollow: Station }, by = 0.55) => add(hollow.at, scale(unit(hollow.up), by));

export const ball: Track = {
  start: waiting(start),
  opening: opening(),
  later: [{ step: 20, start: waiting(again) }],
  ring: "purple",
  sections: [
    start.sections[0]!, pegLane, firstWall, overTop, maze,
    can, strapDown, homeTwo, secondWall, rail,
    arch, strapIn, backFloor,
    cup, sweepIn, rods, offRods, ...discs, bottom,
    snake, thirdWall, ceiling, finish,
  ],
};
void rivets; void cross; void rotate; void floorOf; void onwards;
