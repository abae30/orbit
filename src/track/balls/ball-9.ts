import { type Quat, type Vec3, add, cross, dot, fromRotationVector, length, multiply, scale, subtract, unit } from "../../simulation/vector";
import type { Section, Station, Track, TrackColor } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, arc, circle, fence, plate } from "../mouldings";
import { DEGREE, LIPS, type Three, at, bar, curl, flat, lane, last, pane, peg, place, strip } from "./ball-3-kit";
import { swingDoor, turnstile } from "./ball-4-machines";
import { type Cliff, type Face, HALF, apart, by, cliff, drawing, facing, fenceOn, onFace, slab, spotOn, stop, turned, wayOn } from "./ball-9-cliffs";
import { BARRIER, barrier, ladderRungs, swayBridge } from "./ball-9-parts";

export const name = "Cliffs";

/**
 * Three tall broken cliffs, none level with another or upright: an orange one on the left, a lime
 * one on the right, and a yellow one across the back. The route is hung on both faces of each.
 *
 * Places are given from above: x to the right, y away from the player, and height.
 */
const LEFT = cliff([-3.3, 0, 0], [Math.sin(8 * DEGREE), Math.cos(8 * DEGREE), 0], [-1, 0, 0], 15);
const RIGHT = cliff([3.5, 0, 0], [-Math.sin(12 * DEGREE), Math.cos(12 * DEGREE), 0], [-1, 0, 0], 10);
const BACK = cliff([0, 4.7, 0], [Math.cos(5 * DEGREE), -Math.sin(5 * DEGREE), 0], [0, 1, 0], 10);
const [leftIn, leftOut] = [onFace(LEFT, 1), onFace(LEFT, -1)];
const [rightOut, rightIn] = [onFace(RIGHT, 1), onFace(RIGHT, -1)];
const [backIn, backOut] = [onFace(BACK, 1), onFace(BACK, -1)];
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const DOWN: Vec3 = { x: 0, y: -1, z: 0 };

const flipped = (stations: readonly Station[]): Station[] => stations.map((it) => ({ ...it, heading: scale(it.heading, -1) }));
const swapped = <T extends Station>(it: T): T => ({ ...it, lips: it.lips && [it.lips[1], it.lips[0]] });
/** The bend by which a floor comes up into a wall, ending at `end`. */
const into = (end: Station, radius: number, degrees: number): Station[] => {
  const back = curl({ ...swapped(end), heading: scale(end.heading, -1) }, radius, degrees);
  return [...flipped(back.map(swapped)).reverse(), end];
};
/** A level ledge that sticks out of a face, by the middle of its floor. */
const ledge = (it: Cliff, face: Face) => (u: number, v: number, off: number, du: number, dv: number, extra: Parameters<typeof at>[3] = {}): Station => ({
  at: spotOn(it, face, u, v, off), heading: unit(wayOn(it, face, du, dv)), up: UP, width: 1.5, rim: 0, lips: [0.5, 0.5], thickness: 0.2, ...extra,
});

const out = (azimuth: number, up: number): Vec3 => place([Math.cos(azimuth * DEGREE) * Math.cos(up * DEGREE), Math.sin(azimuth * DEGREE) * Math.cos(up * DEGREE), Math.sin(up * DEGREE)]);

// ---- The inside of the left cliff: up the ladder and through the maze.

const [HOME, HOME_UP] = [-70, -14];
const start = home({ color: "purple", out: out(HOME, HOME_UP), down: DOWN, leaves: "left", level: 90 + HOME_UP });
const LADDER = { u: -4.6, from: -2.6, to: 1.6 };
const foot: Section = lane("foot of the cliff", "yellow", 1, [start.end, ...into(leftIn(LADDER.u, LADDER.from, 0, 1), 1.9, 75)]);
/** The ladder leans out, on to a board that stands this far off the cliff. */
const OFF = 1.05;
const ladder: Section = lane("ladder", "lime", 3, [
  last(foot), leftIn(LADDER.u, LADDER.from + 0.6, 0, 1, { lift: 0.08, climb: 0.27 }), leftIn(LADDER.u, LADDER.to - 0.6, 0, 1, { lift: OFF - 0.08, climb: 0.27 }), leftIn(LADDER.u, LADDER.to, 0, 1, { lift: OFF }),
]);
ladder.mouldings = ladderRungs(ladder.stations[1]!, apart(ladder.stations[1]!.at, ladder.stations[2]!.at) + 0.3, "purple");

const MAZE = { from: -3.45, to: 2.75, v: 3.6 };
const BOARD = { width: 3.3, lift: OFF, ...LIPS(0.5) };
const mazeIn: Section = lane("way into the maze", "yellow", 0, [last(ladder), ...turned(last(ladder), MAZE.v - 0.85 - LADDER.to, -90)]);
const maze: Section = lane("maze", "yellow", 4, [leftIn(MAZE.from, MAZE.v, 1, 0, BOARD), leftIn(MAZE.to, MAZE.v, 1, 0, BOARD)]);
const WALLS: readonly (readonly Flat[])[] = [
  [[MAZE.from, MAZE.v + 1.7], [MAZE.from, MAZE.v]],
  [[-2, MAZE.v], [1.3, MAZE.v], [1.3, MAZE.v - 1.7]],
  [[MAZE.to, MAZE.v + 1.7], [MAZE.to, MAZE.v]],
];
maze.mouldings = WALLS.map((path) => fenceOn(LEFT, 1, "purple", path, 0.75, 0.18, HALF + 0.02 + OFF));

// ---- Over its brow, and down the ledges on its outside.

const BROW = 1.2;
const toBrow = turned(leftIn(MAZE.to, MAZE.v - 0.85, 1, 0, { lift: OFF, ...LIPS(0.6) }), 1.15, 90);
const brow = by(last({ stations: toBrow }), 0.75, 0, 0);
const overBrow: Section = lane("over the brow", "lime", 3, [
  leftIn(MAZE.to, MAZE.v - 0.85, 1, 0, { lift: OFF }),
  ...toBrow,
  { ...last({ stations: toBrow }), at: brow },
  ...curl({ ...last({ stations: toBrow }), at: brow }, BROW, -180),
  leftOut(2.6, 2.9, -1, -0.1, { lift: 0.5, ...LIPS(0.6) }),
]);
const outside = ledge(LEFT, -1);
const upper: Section = lane("upper ledge", "yellow", 2, [last(overBrow), outside(0.6, 2.2, 1.15, -1, -0.03, LIPS(0.6)), outside(-4.1, 2.0, 1.15, -1, -0.05, LIPS(0.6))]);
const TREAD = { long: 1.55, drop: 0.36, count: 5, from: -5.7, v: 0.35 };
const stairs: Section[] = Array.from({ length: TREAD.count }, (_, i): Section => {
  const [from, v] = [TREAD.from + i * TREAD.long, TREAD.v - i * TREAD.drop];
  const shape = { width: 1.5, lips: [0.9, 0.7] as const, thickness: TREAD.drop + 0.04 };
  return lane(`stair ${i + 1}`, "orange", i % 2 ? 0 : 1, [outside(from - (i ? 0.3 : 0), v, 1.15, 1, 0, shape), outside(from + TREAD.long, v, 1.15, 1, 0, shape)], { tucked: i > 0 });
});
stairs[0]!.mouldings = [stop({ ...stairs[0]!.stations[0]!, heading: scale(stairs[0]!.stations[0]!.heading, -1) }, 0, 1.1, "orange")];

// ---- Around the corner to the back of the yellow cliff.

const WALK = { from: 3.45, v: -3.4, off: 1.5, width: 2.35 };
const wide = { width: WALK.width, lips: [0.6, 0.6] as const };
/** Where walls stand across it. */
const BAFFLES = [1.3, -0.1, -1.5];
const chicane: Section = lane("chicane", "yellow", 3, [outside(WALK.from, WALK.v, WALK.off, -1, 0, wide), outside(-1.7, WALK.v - 0.08, WALK.off, -1, 0, wide), outside(-2.7, WALK.v - 0.12, 1.15, -1, 0, { lips: [0.8, 0.8] })]);
chicane.mouldings = [
  stop({ ...chicane.stations[0]!, heading: scale(chicane.stations[0]!.heading, -1) }, 0, 1.2, "yellow"),
  // Walls across it from either side, for the marble to wind between.
  ...BAFFLES.map((u, i) => {
    const side = i % 2 ? -1 : 1;
    const wall = WALK.width / 2 + 0.06;
    return fence({ at: spotOn(LEFT, -1, u, WALK.v - 0.05, WALK.off), heading: LEFT.u, up: UP }, "purple", [[side * wall, 0], [side * (wall - 1.12), 0]], 0.65, 0.18);
  }),
];

const OPEN = { width: 1, lips: [0, 0.95] as const };
const behind = ledge(BACK, -1);
const LOW = -5;
const narrow: Section = lane("open ledge", "purple", 5, [
  outside(-4.3, LOW, 1.15, 1, 0, { width: 1.6, lips: [1, 0.95] }),
  outside(-2.6, LOW, 1.15, 1, 0, { lips: [0.7, 0.95] }),
  outside(-1.4, LOW, 0.9, 1, 0, OPEN),
  outside(2.6, LOW - 0.1, 0.9, 1, 0, OPEN),
  behind(-1.5, LOW - 0.1, 0.9, 1, 0, OPEN),
  behind(-0.75, LOW - 0.1, 1.1, 1, 0, { width: 1.3, lips: [0.5, 0.9] }),
]);
narrow.mouldings = [stop({ ...narrow.stations[0]!, heading: scale(narrow.stations[0]!.heading, -1) }, 0, 1.2, "purple")];

const PITS = { from: [0, -2.7] as Flat, to: [-4, 0.2] as Flat };
const pitWay = unit({ x: PITS.to[0] - PITS.from[0], y: PITS.to[1] - PITS.from[1], z: 0 });
/** So far along the pits, and to the side that is up. */
const onPits = (on: number, aside: number): Flat => [PITS.from[0] + pitWay.x * on + pitWay.y * aside, PITS.from[1] + pitWay.y * on - pitWay.x * aside];
/** Where the holes are, on alternate sides. */
export const HOLES = [[0.95, 1], [2.6, -1], [4.2, 1]] as const;
const on2: Section = lane("on to the yellow cliff", "lime", 1, [
  last(narrow), backOut(0.35, -4.7, 1, 0, { width: 1.3, ...LIPS(0.6) }), ...turned(backOut(0.35, -4.7, 1, 0, { width: 1.3, ...LIPS(0.6) }), 1.02, Math.atan2(pitWay.y, -pitWay.x) / DEGREE - 180),
  backOut(...PITS.from, pitWay.x, pitWay.y, LIPS(0.6)),
]);
const pits: Section = lane("pits", "orange", 3, [
  last(on2),
  ...HOLES.map(([on, side]) => backOut(...onPits(on, side * -0.75), pitWay.x, pitWay.y, { width: 1.5, ...LIPS(0) })),
  backOut(...PITS.to, pitWay.x, pitWay.y, LIPS(0.6)),
]);
const DOOR = { u: 0.2, v: 3.5 };
const across: Section = lane("across the yellow cliff", "lime", 4, [
  last(pits),
  backOut(-4.5, 1.15, 0.15, 1, LIPS(0.6)),
  backOut(-3.0, 2.45, 1, 0.4, LIPS(0.6)),
  backOut(DOOR.u, DOOR.v, 1, 0.12, LIPS(0.6)),
  backOut(2.0, 3.72, 1, 0.12, LIPS(0.6)),
]);
const door = swingDoor(across.stations[3]!, { portal: "purple", door: "orange" });
across.flaps = [door.door];
across.mouldings = [door.portal];

// ---- Over the top of it and across the swaying bridge.

const BRIDGE = { x: 1.0, from: 2.4, to: -1.5, height: 7.55 };
const upwards = turned(backOut(2.0, 3.72, 1, 0.12, LIPS(0.7)), 1.1, Math.atan(0.12) / DEGREE - 90);
const upAndOver = [...upwards, ...curl(last({ stations: upwards }), 2, -72)];
const overTop: Section = lane("over the top", "lime", 3, [
  last(across),
  ...upAndOver,
  at([BRIDGE.x, BRIDGE.from, BRIDGE.height + 0.05], [0, -1, 0], [0, 0, 1], LIPS(0.6)),
]);
const sway = swayBridge(at([BRIDGE.x, BRIDGE.from, BRIDGE.height], [0, -1, 0], [0, 0, 1]), BRIDGE.from - BRIDGE.to, { bridge: "purple", posts: "lime" });
const RAIL = { width: 0.42, ...LIPS(0.2) };
const thinRail: Section = lane("thin rail", "orange", 4, [
  at([BRIDGE.x, BRIDGE.to, BRIDGE.height - 0.08], [0, -1, 0], [0, 0, 1], LIPS(0.6)),
  at([1.15, -2.6, 7.35], [0.3, -1, -0.2], [0, 0, 1], { width: 1.1, ...LIPS(0.3) }),
  at([2.0, -3.9, 6.6], [0.75, -0.65, -0.35], [0, 0, 1], RAIL),
  at([4.2, -4.7, 5.6], [1, 0.1, -0.35], [0, 0, 1], RAIL),
  at([6.0, -3.4, 4.9], [0.55, 0.8, -0.35], [0, 0, 1], RAIL),
  at([6.9, -1.7, 3.8], [0.2, 1, -0.7], [0, 0, 1], { width: 1.1, ...LIPS(0.3) }),
  at([7.3, 0, 2.1], [0.1, 1, -0.6], [0, 0, 1], LIPS(0.7)),
]);

// ---- The outside of the right cliff: past the barrier, up between the pegs and through the keyhole.

const [SECOND, SECOND_UP] = [18, 4];
const again = home({ color: "purple", out: out(SECOND, SECOND_UP), down: DOWN, leaves: "left", level: 90 + SECOND_UP });
const homeTwo: Section = { ...again.sections[0]!, name: "second home" };
const sideways = ledge(RIGHT, 1);
const on3: Section = lane("on to the lime cliff", "yellow", 1, [last(homeTwo), rightOut(-1.25, -3.2, -1, -0.02, { lift: 0.2, ...LIPS(0.6) })]);
const gateFrom = rightOut(-1.25, -3.2, -1, -0.02, { lift: 0.2, ...LIPS(0.6) });
const gate = barrier(gateFrom, { lane: "yellow", bar: "purple" });
const TURN = { u: -5.35 };
const PEGS = { from: -1.75, to: 2.7, width: 2.6 };
const upTurn: Section = lane("bend", "yellow", 1, [gate.end, rightOut(TURN.u, PEGS.from, 0, 1, { lift: 0.1, width: 1.7, ...LIPS(0.6) })]);
const WIDE = { width: PEGS.width, ...LIPS(0.5) };
const pegLane: Section = lane("pegs", "orange", 3, [
  last(upTurn),
  rightOut(TURN.u, PEGS.from + 0.7, 0, 1, WIDE),
  rightOut(TURN.u, PEGS.to, 0, 1, WIDE),
]);
const KEY: Flat = [-1.1, 4.4];
const toKey: Section = lane("way to the keyhole", "orange", 2, [last(pegLane), rightOut(TURN.u + 1.9, KEY[1], 1, 0, LIPS(0.6)), rightOut(KEY[0] - 0.7, KEY[1], 1, 0, LIPS(0.6))]);
const pegsAt: readonly Flat[] = [[-0.62, 0], [0.62, 1], [-0.62, 2], [0.62, 3]].map(([aside, on]) => [TURN.u + aside!, PEGS.from + 1.0 + on! * 0.95]);
pegLane.mouldings = pegsAt.map(([u, v]) => peg(spotOn(RIGHT, 1, u, v), facing(RIGHT, 1), "purple"));

// ---- Its inside: down the chimney.

const CAN = { floor: 2, radius: 1.3 };
const can: Section = {
  name: "keyhole", color: "purple", steps: 1,
  stations: [{ at: spotOn(RIGHT, -1, KEY[0], KEY[1], CAN.floor), heading: wayOn(RIGHT, -1, 0, -1), up: facing(RIGHT, 1), width: 1.5, rim: 0, lips: [0, 0] }],
  form: { kind: "dish", radius: CAN.radius, wall: CAN.floor - HALF + 0.02, gaps: [{ at: 0, wide: 76 }] },
  mouldings: [fenceOn(RIGHT, 1, "purple", arc(KEY[0], KEY[1], 0.98, -142, 142), 0.85)],
};
const CHIMNEY = { left: -2.6, right: 0.1, top: 1.75, apart: 1.5, deep: 1.05, slope: 0.25 };
const chimney: Section[] = [0, 1, 2, 3].map((i): Section => {
  const v = CHIMNEY.top - i * CHIMNEY.apart;
  const right = i % 2 === 1;
  const [from, way] = right ? [CHIMNEY.left, 1] : [CHIMNEY.right, -1];
  const spot = (on: number): Station => ({
    at: spotOn(RIGHT, -1, from + way * on, v - on * CHIMNEY.slope, CHIMNEY.deep), heading: wayOn(RIGHT, -1, way, -CHIMNEY.slope), up: RIGHT.v, width: 1.5, rim: 0, lips: [0.1, 0.1], thickness: 0.2,
  });
  return { name: `chimney ${i + 1}`, color: "yellow", steps: 1, stations: [spot(0.05), spot(1.5)] };
});

// ---- Over the rods to the inside of the yellow cliff, around the turnstile and out to the cup.

const inside = ledge(RIGHT, -1);
/** Its two sides and its front, which has windows too narrow for the marble. */
const shaft = (): Moulding[] => {
  const [top, bottom, front] = [KEY[1] - 1.45, -4.9, CAN.floor];
  const long = top - bottom;
  const level = (top + bottom) / 2;
  const middle = (CHIMNEY.left + CHIMNEY.right) / 2;
  const half = (CHIMNEY.right - CHIMNEY.left) / 2 + 0.1;
  const { plane, flat } = drawing(RIGHT, -1, front + 0.18);
  const side = (u: number): Moulding => plate({ at: spotOn(RIGHT, -1, u + 0.09, level, HALF - 0.02), heading: RIGHT.v, up: RIGHT.u }, "orange", box(0, front + 0.1 - HALF, bottom + 1.55 - level, top - level), [], 0.18);
  return [
    side(CHIMNEY.left - 0.1), side(CHIMNEY.right + 0.1),
    plate(plane, "orange", flat(box(middle - half, middle + half, bottom + 1.55, top)), [-0.85, 0, 0.85].map((aside) => flat(slot(middle + aside, bottom + 1.9, top - 0.45))), 0.18),
  ].slice(0, long > 0 ? 3 : 0);
};
const box = (left: number, right: number, low: number, high: number): Flat[] => [[left, low], [right, low], [right, high], [left, high]];
const slot = (u: number, low: number, high: number): Flat[] => strip([[u, low], [u, high]], 0.6);
chimney[0]!.mouldings = shaft();
const RODS = { kind: "rods", apart: 0.8, radius: 0.15 } as const;
const chimneyFoot: Section = lane("chimney foot", "yellow", 1, [
  inside(0, -4.7, 1.05, -1, -0.08, LIPS(0.8)),
  inside(-1.6, -4.85, 1.05, -1, -0.1, LIPS(0.7)),
  at([3.1, -2.8, -5.15], [-0.6, -0.8, -0.2], [0, 0, 1], LIPS(0.6)),
]);
const COLUMN = { u: 1, from: -5 };
const curlUp = into(backIn(COLUMN.u, COLUMN.from, 0, 1, LIPS(0.6)), 1.7, 100);
const rodWay = [
  at([3.2, -2.7, -5.13], [-0.6, -0.8, -0.2], [0, 0, 1]),
  at([1.8, -3.1, -6.0], [-1, 0.2, -0.6], [0, 0, 1]),
  at([0.3, -1.9, -7.2], [-0.4, 1, -0.5], [0, 0, 1]),
  at([0.5, -0.2, -7.4], [0.25, 1, 0.3], [0, 0, 1]),
  { ...curlUp[0]!, at: add(curlUp[0]!.at, scale(curlUp[0]!.heading, 0.15)) },
];
const rods: Section = lane("twin rods", "purple", 3, rodWay, { form: RODS, tucked: true });
const upBack: Section = lane("up the yellow cliff", "lime", 1, curlUp);
const beam: Section = lane("plank", "lime", 3, [
  last(upBack),
  backIn(COLUMN.u, -3.6, 0, 1, { width: 1, ...LIPS(0) }),
  backIn(COLUMN.u, -1.2, 0, 1, { width: 1, ...LIPS(0) }),
  backIn(COLUMN.u, 0, 0, 1, LIPS(0.6)),
]);
const WHEEL: Flat = [0.15, 3.1];
const mill = turnstile({
  at: spotOn(BACK, 1, ...WHEEL, HALF + 0.17), up: facing(BACK, 1),
  enters: wayOn(BACK, 1, -0.45, 0.9), leaves: wayOn(BACK, 1, -0.45, -0.9), colors: { dish: "purple", arms: "orange" },
});
const toMill: Section = lane("way to the turnstile", "lime", 0, [last(beam), mill.entry]);
const DROP = { u: -0.95, v: 0.45 };
const drop = backIn(DROP.u, DROP.v, 0, -1, LIPS(0.6));
const offBack = curl(drop, 1.7, 80);
const cupFrom = offBack.at(-1)!;
const CUP = { width: 1.7, ...LIPS(0.8) };
const finish: Section = lane("finish", "purple", 1, [cupFrom, { ...cupFrom, at: by(cupFrom, 0.8, 0, -0.1), ...CUP }, { ...cupFrom, at: by(cupFrom, 2.6, 0, -0.1), ...CUP }], { finish: true });
finish.mouldings = [stop(last(finish), 0, 0.85, "purple")];
const offCliff: Section = lane("off the yellow cliff", "lime", 2, [mill.exit, drop, ...offBack]);

// ---- The cliffs.

const pitHoles = HOLES.map(([on, side]) => circle(...onPits(on, side * 0.95), 0.72));
const slots = (it: readonly (readonly [u: number, v: number, du: number, dv: number])[], wide = 0.6): Flat[][] => it.map(([u, v, du, dv]) => strip([[u, v], [u + du, v + dv]], wide));
const cliffs: Moulding[] = [
  slab(LEFT, "orange", broken([[-7.6, -3.6], [-5.6, -6], [-3, -7.4], [-0.8, -8], [-0.5, -5.9], [2.4, -5.6], [2, -3], [2.7, -1], [2.8, 0.6], [4.6, 1.2], [5.2, 3], [5, 4.4], [3, 4.6], [2.9, 5.6], [1.2, 5.6], [0.2, 7], [-1.4, 5.7], [-3, 6.2], [-6, 5], [-5.9, 1.6], [-7.2, -0.6]]), [
    ...slots([[-2.6, -5.4, 1.5, -0.3], [-2.4, 0.9, 2.6, 0.3], [-2.2, -0.9, 3, 0.35], [-3.2, -2.4, 1.6, 0.2], [0.2, -2.3, 1, 0.2]]),
  ]),
  slab(RIGHT, "lime", broken([[-5.2, -6], [-3, -5.6], [-1, -8], [2.2, -7.2], [2.6, -3.4], [3.2, 0], [2.6, 3], [2.8, 5.6], [0.6, 7.4], [-1, 6.2], [-2.6, 6.4], [-4.6, 5.3], [-6.4, 3.6], [-6.9, 0], [-6.6, -2.6]]), [
    [...arc(KEY[0], KEY[1], 0.75, -65, 245), [KEY[0] - 0.32, KEY[1] - 1.05], [KEY[0] + 0.32, KEY[1] - 1.05]].map(([u, v]): Flat => [u!, v!]),
    // The chimney shows through these.
    ...slots([[-2.1, -0.9, 0, 2.6], [-1.25, -1.5, 0, 2.8], [-0.4, -0.9, 0, 2.6], [1.1, -5.6, 0.2, 2], [0.9, 1.4, 0.8, 3.6], [-0.4, -6.2, 0.3, 1]]),
  ]),
  slab(BACK, "yellow", broken([[-1.3, -5.6], [-0.6, -7.5], [2.6, -7], [4.4, -5.6], [5.4, -3.4], [5, -1.8], [6.8, -0.6], [6.6, 2.4], [5, 3], [4.6, 4.2], [1.9, 4.1], [1.6, 5.3], [0, 5.6], [-1.6, 5.2], [-2.6, 5.6], [-5, 4], [-5.2, 2.4], [-6.4, 1.6], [-6, -0.8], [-4.8, -1.4], [-4.7, -3.4], [-1.3, -3.6]]), [
    ...pitHoles, ...slots([[2.6, -3.6, 1.4, 0.9], [2.4, -2, 1.6, 1], [2.6, -0.4, 2, 1.2], [3.1, 1.2, 2, 1], [-1.5, 1.9, 0.02, 0.02]]),
  ]),
];
/** Steps along its longer edges, as rock breaks. */
function broken(outline: readonly Flat[]): Flat[] {
  return outline.flatMap((from, i): Flat[] => {
    const to = outline[(i + 1) % outline.length]!;
    const [du, dv] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(du, dv);
    if (long < 1.7) return [from];
    const deep = 0.26 / long;
    // Anticlockwise, so that the plastic is on the left.
    const spot = (share: number, inwards: number): Flat => [from[0] + du * share - dv * deep * inwards, from[1] + dv * share + du * deep * inwards];
    const [a, b] = i % 2 ? [0.3, 0.62] : [0.42, 0.75];
    return [from, spot(a, 0), spot(a + 0.03, 1), spot(b, 1), spot(b + 0.03, 0)];
  });
}
maze.mouldings = [...maze.mouldings, ...cliffs];

const TIP = 24;
function heldAt(azimuth: number, turned: number): Quat {
  const [sin, cos] = [Math.sin(azimuth * DEGREE), Math.cos(azimuth * DEGREE)];
  return multiply(fromRotationVector({ x: 0, y: turned * DEGREE, z: 0 }), fromRotationVector(scale(place([-sin, cos, 0]), TIP * DEGREE)));
}
/** Where the marble then lies: a little back up the curve by which the home leaves the shell. */
function waiting({ hollow }: { hollow: Station }): Vec3 {
  const [up, back] = [unit(hollow.up), scale(unit(hollow.heading), -1)];
  return add(add(hollow.at, scale(up, 2.6)), scale(add(scale(up, -Math.cos(TIP * DEGREE)), scale(back, Math.sin(TIP * DEGREE))), 2.08));
}

/** Where the marble goes on the boards that are more than a lane, and which way is held up there. For scripted players. */
export const WAYS: Record<string, readonly { at: Vec3; hold: Vec3 }[]> = (() => {
  const board = (it: Cliff, face: Face, points: readonly Flat[], lift = 0) => points.map(([u, v]) => ({ at: spotOn(it, face, u, v, HALF + 0.02 + lift), hold: facing(it, face) }));
  const [low, high] = [MAZE.v - 0.85, MAZE.v + 0.85];
  const onChicane = (u: number, aside: number) => ({ at: add(spotOn(LEFT, -1, u, WALK.v - 0.05, WALK.off), scale(facing(LEFT, -1), -aside)), hold: UP });
  const right = unit(cross(unit(gateFrom.heading), unit(gateFrom.up)));
  const tipped = (on: number, aside: number, degrees: number) => ({
    at: by(gateFrom, on, aside, 0), hold: add(scale(unit(gateFrom.up), Math.cos(degrees * DEGREE)), scale(right, Math.sin(degrees * DEGREE))),
  });
  const onWheel = (degrees: number) => ({ at: spotOn(BACK, 1, WHEEL[0] + 1.35 * Math.cos(degrees * DEGREE), WHEEL[1] + 1.35 * Math.sin(degrees * DEGREE), HALF + 0.17), hold: facing(BACK, 1) });
  return {
    maze: board(LEFT, 1, [[MAZE.from, low], [-2.75, low], [-2.7, high - 0.1], [-2, high], [2.0, high], [2.05, low + 0.1], [MAZE.to, low]], OFF),
    chicane: [onChicane(WALK.from - 0.6, 0), ...BAFFLES.map((u, i) => onChicane(u, i % 2 ? 0.6 : -0.6)), onChicane(-2.6, 0.35)],
    "way to the keyhole": board(RIGHT, 1, [[TURN.u, PEGS.to], [TURN.u + 0.3, KEY[1] - 0.6], [TURN.u + 1.3, KEY[1]], KEY]),
    pegs: board(RIGHT, 1, [[TURN.u, PEGS.from], ...pegsAt.map(([u, v]): Flat => [2 * TURN.u - u, v]), [TURN.u, PEGS.to]]),
    barrier: [tipped(0.1, 0, 0), tipped(0.6, -0.2, 45), tipped(BARRIER.at + 0.9, -0.3, 45), tipped(BARRIER.long, 0, 0)],
    turnstile: [-60, -30, 0, -20, -60, -90, -120].slice(4).map(onWheel),
  };
})();

const sections: Section[] = [
  start.sections[0]!, foot, ladder, mazeIn, maze, overBrow, upper, ...stairs, chicane, narrow, on2, pits, across, overTop, ...sway.sections, thinRail,
  homeTwo, on3, ...gate.sections, upTurn, pegLane, toKey, can, ...chimney, chimneyFoot, rods, upBack, beam, toMill, ...mill.sections, offCliff, finish,
];
const stepOf = (section: Section) => 1 + sections.slice(0, sections.indexOf(section)).reduce((sum, { steps }) => sum + steps, 0);

export const ball: Track = {
  start: waiting(start),
  opening: heldAt(HOME, -20),
  later: [{ step: stepOf(homeTwo), start: waiting(again), opening: heldAt(SECOND, -80) }],
  ring: "purple",
  sections,
};
