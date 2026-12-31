import { type Quat, type Vec3, add, cross, fromRotationVector, multiply, scale, unit } from "../../simulation/vector";
import type { Section, Station, Track } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, arc, circle, fence, plate } from "../mouldings";
import { sweep } from "../ribbon";
import { DEGREE, LIPS, at, curl, lane, last, peg, place, strip } from "./ball-3-kit";
import { swingDoor, turnstile } from "./ball-4-machines";
import { type Cliff, type Face, HALF, apart, bank, by, cliff, drawing, facing, fenceOn, onFace, slab, spotOn, stop, turned, wayOn } from "./ball-9-cliffs";
import { arm, between, strut, pin, rivetsOn, standoff, strata, tab } from "./ball-9-holds";
import { BARRIER, barrier, ladderRungs, swayBridge } from "./ball-9-parts";

export const name = "Cliffs";

/**
 * Three tall broken cliffs, none level with another or upright: an orange one on the left, a lime
 * one on the right, and a yellow one across the back. The route is hung on both faces of each.
 *
 * Places are given from above: x to the right, y away from the player, and height.
 */
const LEFT = cliff([-3.7, 0, 0], [Math.sin(8 * DEGREE), Math.cos(8 * DEGREE), 0], [-1, 0, 0], 15);
const RIGHT = cliff([3.5, 0, 0], [-Math.sin(12 * DEGREE), Math.cos(12 * DEGREE), 0], [-1, 0, 0], 10);
const BACK = cliff([0, 4.7, 0], [Math.cos(5 * DEGREE), -Math.sin(5 * DEGREE), 0], [0, 1, 0], 10);
const leftIn = onFace(LEFT, 1);
const rightOut = onFace(RIGHT, 1);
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

const MAZE = { from: -3.45, to: 2.75, v: 3.4 };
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

const outside = ledge(LEFT, -1);
/** The lane goes up beside the maze and slants back to a crest above it, further off the cliff, from where its lower lip becomes the floor. */
const BROW = { u: 1.55, v: 7.32, lift: 1.65, slant: 35, turn: 1.15, grade: -0.36 };
const besideMaze = turned(leftIn(MAZE.to, MAZE.v - 0.85, 1, 0, { lift: OFF, ...LIPS(0.6) }), BROW.turn, 90 + BROW.slant);
const [slantU, slantV] = [-Math.sin(BROW.slant * DEGREE), Math.cos(BROW.slant * DEGREE)];
const crest = leftIn(BROW.u, BROW.v, -1, 0, { lift: BROW.lift, ...LIPS(0.6) });
const slanted = leftIn(BROW.u + 0.95, BROW.v - 0.5, slantU, slantV, { lift: BROW.lift - 0.1, climb: 0.12, ...LIPS(0.6) });
const pastCrest = leftIn(BROW.u - 0.4, BROW.v - 0.07, -1, BROW.grade, { lift: BROW.lift, ...LIPS(0.6) });
const overBrow: Section = lane("over the brow", "lime", 2, [leftIn(MAZE.to, MAZE.v - 0.85, 1, 0, { lift: OFF }), ...besideMaze, slanted, crest, pastCrest]);
/**
 * Where the marble goes from a face to a ledge along it, both lanes are there: it lies in the
 * corner between them while the ball is turned. They climb by `grade` for each centimetre.
 */
const corner = (name: string, it: Cliff, face: Face, { lift = 0, grade = 0, u, v, way }: { lift?: number; grade?: number; u: number; v: number; way: 1 | -1 }, wall: Station, ends: readonly Station[]): { wall: Section; floor: Section; way: { at: Vec3; hold: Vec3 }[] } => {
  const off = HALF + 0.02 + lift;
  const along = (on: number, extra: Parameters<typeof leftIn>[4]) => onFace(it, face)(u + way * on, v + grade * on, way, grade, { lift, ...extra });
  const low = (on: number, lips: readonly [number, number]) => ledge(it, face)(u + way * on, v - 0.78 + grade * on, off + 0.76, way, grade, { lips });
  const floor = lane(`${name} ledge`, "lime", 2, [low(0.3, [0.8, 0]), low(1.9, [0.8, 0]), low(2.5, [0.85, 0.9]), ...ends]);
  floor.mouldings = [stop({ ...floor.stations[0]!, heading: scale(floor.stations[0]!.heading, -1), width: 1.2 }, 0, 0.24, "lime")];
  return {
    wall: lane(`${name} corner`, "lime", 1, [wall, along(0, LIPS(0.6)), along(0.35, { lips: [0, 0.6] }), along(2.2, { lips: [0, 0.6] })]),
    floor,
    way: [{ at: wall.at, hold: facing(it, face) }, { at: spotOn(it, face, u + way * 1.2, v + grade * 1.2, off), hold: facing(it, face) }, { at: spotOn(it, face, u + way * 1.3, v - 0.78 + grade * 1.3, off + 0.5), hold: UP }],
  };
};
const browCorner = corner("brow", LEFT, 1, { lift: BROW.lift, grade: BROW.grade, u: BROW.u - 0.65, v: BROW.v - 0.16, way: -1 }, last(overBrow), [
  { ...ledge(LEFT, 1)(-2.3, 4.95, 0.25, -1, 0, LIPS(0.8)), heading: unit(wayOn(LEFT, 1, -1, -0.55, -1.2)) },
  outside(-3.2, 4.1, 1.1, -1, -0.6, LIPS(0.8)),
]);
const upper: Section = lane("upper ledge", "yellow", 1, [last(browCorner.floor), outside(-4.1, 3.3, 1.15, -1, 0, LIPS(0.8))]);
const TREAD = { long: 1.45, drop: 0.62, count: 5, from: -5.2, v: 1.5 };
const stairs: Section[] = Array.from({ length: TREAD.count }, (_, i): Section => {
  const [from, v] = [TREAD.from + i * TREAD.long, TREAD.v - i * TREAD.drop];
  const shape = { width: 1.5, lips: [1.1, 0.7] as const, thickness: TREAD.drop + 0.04 };
  return lane(`stair ${i + 1}`, "orange", i % 2 ? 0 : 1, [outside(from - (i ? 0.3 : 0), v, 1.15, 1, 0, shape), outside(from + TREAD.long, v, 1.15, 1, 0, shape)], { tucked: i > 0 });
});
stairs[0]!.mouldings = [stop({ ...stairs[0]!.stations[0]!, heading: scale(stairs[0]!.stations[0]!.heading, -1) }, 0, 2.6, "orange")];
/** A handrail on the open side of them. */
const rail = (u: number, above: number) => spotOn(LEFT, -1, u, TREAD.v - ((u - TREAD.from) / TREAD.long - 0.5) * TREAD.drop + above, 2.02);
stairs[1]!.mouldings = [
  strut(rail(TREAD.from - 0.1, 1.3), rail(TREAD.from + 5 * TREAD.long, 1.3), facing(LEFT, -1), "purple", 0.36, 0.22),
  ...[0.7, 2.2, 3.7, 4.8].map((i) => strut(rail(TREAD.from + i * TREAD.long, 0.2), rail(TREAD.from + i * TREAD.long, 1.35), facing(LEFT, -1), "purple", 0.36, 0.2)),
];

// ---- Around the corner to the back of the yellow cliff.

const WALK = { from: 3.45, v: -3.4, off: 1.5, width: 2.35 };
const wide = { width: WALK.width, lips: [0.6, 0.6] as const };
/** Where walls stand across it. */
const BAFFLES = [1.3, -0.1, -1.5];
const chicane: Section = lane("chicane", "yellow", 3, [outside(WALK.from, WALK.v, WALK.off, -1, 0, wide), outside(-1.7, WALK.v - 0.08, WALK.off, -1, 0, wide), outside(-2.7, WALK.v - 0.12, 1.15, -1, 0, { lips: [0.8, 0.8] })]);
chicane.mouldings = [
  stop({ ...chicane.stations[0]!, heading: scale(chicane.stations[0]!.heading, -1) }, 0, 2.9, "yellow"),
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
  behind(-2.3, LOW - 0.1, 0.9, 1, 0, OPEN),
  behind(-1.6, LOW - 0.1, 1.1, 1, 0, { width: 1.3, lips: [0.5, 0.9] }),
]);
narrow.mouldings = [stop({ ...narrow.stations[0]!, heading: scale(narrow.stations[0]!.heading, -1) }, 0, 1.2, "purple")];

const PITS = { from: [0.6, -2.56] as Flat, to: [-4, 0.2] as Flat };
const pitWay = unit({ x: PITS.to[0] - PITS.from[0], y: PITS.to[1] - PITS.from[1], z: 0 });
/** So far along the pits, and to the side that is up. */
const onPits = (on: number, aside: number): Flat => [PITS.from[0] + pitWay.x * on + pitWay.y * aside, PITS.from[1] + pitWay.y * on - pitWay.x * aside];
/** Where the holes are, on alternate sides. */
export const HOLES = [[1.0, 1], [2.6, -1], [4.2, 1]] as const;
const underneath = backOut(0.16, -4.9, 1, 0, { width: 1.3, ...LIPS(0.6) });
const on2: Section = lane("on to the yellow cliff", "lime", 1, [
  ...bank(last(narrow), underneath), ...turned(underneath, 1.2, Math.atan2(pitWay.y, -pitWay.x) / DEGREE - 180),
  backOut(...PITS.from, pitWay.x, pitWay.y, LIPS(0.6)),
]);
const pits: Section = lane("pits", "orange", 3, [
  last(on2),
  ...HOLES.map(([on, side]) => backOut(...onPits(on, side * -0.75), pitWay.x, pitWay.y, { width: 1.5, ...LIPS(0) })),
  backOut(...PITS.to, pitWay.x, pitWay.y, LIPS(0.6)),
]);
const DOOR = { u: -0.6, v: 4.1 };
const across: Section = lane("across the yellow cliff", "lime", 4, [
  last(pits),
  backOut(-4.5, 1.15, 0.15, 1, LIPS(0.6)),
  backOut(-3.0, 2.75, 1, 0.5, LIPS(0.6)),
  backOut(DOOR.u, DOOR.v, 1, 0.55, LIPS(0.5)),
  backOut(1.2, 5.28, 1, 0.3, LIPS(0.6)),
]);
const door = swingDoor(across.stations[3]!, { portal: "purple", door: "orange" });
across.flaps = [door.door];
across.mouldings = [door.portal];

// ---- Over the top of it and across the swaying bridge.

const BRIDGE = { x: 1.6, from: 2.0, to: -1.7, height: 6.25, climb: 0.04 };
const CLIMB = 0.19;
const topCorner = corner("top", BACK, -1, { grade: CLIMB, u: 1.5, v: 5.35, way: 1 }, last(across), [
  at([5.0, 4.8, 5.3], [0, -1, CLIMB], [0, 0, 1], LIPS(0.8)),
  at([3.4, 3.4, 5.82], [-1, -0.2, CLIMB], [0, 0, 1], LIPS(0.8)),
  at([BRIDGE.x, BRIDGE.from, BRIDGE.height + 0.05], [0, -1, 0.1], [0, 0, 1], LIPS(0.6)),
]);
const sway = swayBridge(at([BRIDGE.x, BRIDGE.from, BRIDGE.height], [0, -1, BRIDGE.climb], [0, BRIDGE.climb, 1]), BRIDGE.from - BRIDGE.to, { bridge: "purple", posts: "lime" });
const RAIL = { width: 0.55, ...LIPS(0.32) };
const thinRail: Section = lane("thin rail", "orange", 4, [
  at([BRIDGE.x, BRIDGE.to, BRIDGE.height + 0.06], [0, -1, 0], [0, 0, 1], LIPS(0.6)),
  at([1.75, -2.8, 6.3], [0.3, -1, -0.05], [0, 0, 1], LIPS(0.5)),
  at([2.8, -4.0, 6.15], [0.85, -0.6, -0.15], [0, 0, 1], { width: 1.1, ...LIPS(0.4) }),
  at([4.3, -4.4, 5.75], [1, 0.2, -0.28], [0, 0, 1], RAIL),
  at([5.75, -3.3, 5.15], [0.5, 0.85, -0.36], [0, 0, 1], RAIL),
  at([6.6, -1.7, 4.45], [0.25, 1, -0.4], [0, 0, 1], RAIL),
  // Its lips stay low until it is wide enough, or the marble would wedge between them.
  at([6.87, -0.7, 4.03], [0.18, 1, -0.4], [0, 0, 1], { width: 1.3, ...LIPS(0.2) }),
  at([7.0, 0.5, 3.55], [0.02, 1, -0.33], [0, 0, 1], LIPS(0.6)),
  at([6.9, 2.4, 3.1], [-0.05, 1, -0.1], [0, 0, 1], LIPS(0.8)),
]);
/** At its end a shaft with windows, down to the second home. */
const SHAFT = { half: 0.86, long: 1.6, deep: 4.3 };
thinRail.mouldings = (() => {
  const end = last(thinRail);
  const ahead = unit({ ...end.heading, y: 0 });
  const right = unit(cross(ahead, UP));
  const level = { ...end, heading: ahead, up: UP };
  const window = (middle: number, low: number, high: number): Flat[] => strip([[middle, low], [middle, high]], 0.7);
  const { half, long, deep } = SHAFT;
  const side = (x: number) => plate({ at: by(level, 0, x + 0.09, 0), heading: UP, up: right }, "orange", [[0.1, 0.75], [-long - 0.09, 0.75], [-long - 0.09, -deep], [0.14, -deep], [0.14, -0.25], [0.1, -0.25]], [window(-long / 2, -deep + 0.8, -2.5), window(-long / 2, -1.6, -0.3)], 0.18);
  const across = (on: number, high: number) => plate({ at: by(level, on, 0, 0), heading: UP, up: ahead }, "orange", [[-half - 0.08, -deep], [half + 0.08, -deep], [half + 0.08, high], [-half - 0.08, high]], [window(0, -deep + 0.8, -2.5), window(0, -1.6, -0.6)], 0.18);
  return [side(-half), side(half), across(long, 0.95), across(0.02, -0.22)];
})();

// ---- The outside of the right cliff: past the barrier, up between the pegs and through the keyhole.

const [SECOND, SECOND_UP] = [24, -8];
const again = home({ color: "purple", out: out(SECOND, SECOND_UP), down: DOWN, leaves: "left", level: 90 + SECOND_UP });
const homeTwo: Section = { ...again.sections[0]!, name: "second home" };
const gateFrom = rightOut(-1.25, -3.2, -1, -0.02, { lift: 0.2, ...LIPS(0.6) });
const on3: Section = lane("on to the lime cliff", "yellow", 1, bank(last(homeTwo), gateFrom));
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
  const level = (top + bottom) / 2;
  const middle = (CHIMNEY.left + CHIMNEY.right) / 2;
  const half = (CHIMNEY.right - CHIMNEY.left) / 2 + 0.1;
  const { plane, flat } = drawing(RIGHT, -1, front + 0.18);
  const side = (u: number): Moulding => plate({ at: spotOn(RIGHT, -1, u + 0.09, level, HALF - 0.02), heading: RIGHT.v, up: RIGHT.u }, "orange", box(0, front + 0.1 - HALF, bottom + 1.55 - level, top - level), [], 0.18);
  return [
    side(CHIMNEY.left - 0.1), side(CHIMNEY.right + 0.1),
    // A rib down its front keeps a marble that comes in on the front over the first ledge.
    strut(spotOn(RIGHT, -1, CHIMNEY.left + 1.1, top, front - 0.14), spotOn(RIGHT, -1, CHIMNEY.left + 1.1, CHIMNEY.top - 0.35, front - 0.14), facing(RIGHT, 1), "orange", 0.2, 0.42),
    plate(plane, "orange", flat(box(middle - half, middle + half, bottom + 1.55, top)), [-0.85, 0, 0.85].map((aside) => flat(slot(middle + aside, bottom + 1.9, top - 0.45))), 0.18),
  ];
};
const box = (left: number, right: number, low: number, high: number): Flat[] => [[left, low], [right, low], [right, high], [left, high]];
const slot = (u: number, low: number, high: number): Flat[] => strip([[u, low], [u, high]], 0.6);
chimney[0]!.mouldings = shaft();
/** The top of its front is track: there the marble lies while the ball is turned upright, above the first ledge. */
const intoChimney = (u: number, v: number): Station => ({ at: spotOn(RIGHT, -1, u, v, CAN.floor - 0.02), heading: wayOn(RIGHT, -1, 0, -1), up: facing(RIGHT, 1), width: 1.4, rim: 0, lips: [0.1, 0.1], thickness: 0.16 });
const keyCorner: Section = lane("keyhole corner", "yellow", 0, [intoChimney(-0.85, 3.08), intoChimney(-0.68, 2.5), intoChimney(-0.68, 1.85)]);
const RODS = { kind: "rods", apart: 0.8, radius: 0.15 } as const;
const chimneyFoot: Section = lane("chimney foot", "yellow", 2, [
  inside(0, -4.7, 1.05, -1, -0.17, LIPS(0.8)),
  inside(-1.6, -5.02, 1.05, -1, -0.23, LIPS(0.7)),
  // High on the outside of the bend, for a marble that comes fast out of the chimney.
  at([3.1, -2.8, -5.53], [-0.75, -0.65, -0.29], [0, 0, 1], { lips: [1.05, 0.6] }),
  at([1.8, -3.15, -6.0], [-1, 0.15, -0.35], [0, 0, 1], { lips: [1.05, 0.6] }),
  at([0.72, -2.65, -6.47], [-0.75, 0.9, -0.5], [0, 0, 1], { width: 1.3, lips: [1.05, 0.5] }),
]);
const COLUMN = { u: 1, from: -5.7 };
const curlUp = into(backIn(COLUMN.u, COLUMN.from, 0, 1, LIPS(0.6)), 1.7, 86);
const rodWay = [
  at([0.8, -2.75, -6.44], [-0.75, 0.9, -0.5], [0, 0, 1]),
  at([0.3, -1.9, -6.92], [-0.4, 1, -0.4], [0, 0, 1]),
  at([0.55, -0.1, -7.52], [0.25, 1, 0], [0, 0, 1]),
  { ...curlUp[0]!, at: add(curlUp[0]!.at, scale(curlUp[0]!.heading, 0.15)) },
];
const rods: Section = lane("twin rods", "purple", 2, rodWay, { form: RODS, tucked: true });
/** A rail on either side of them, from the lips before them to the lips behind them, for a marble that comes fast. */
rods.mouldings = (() => {
  const along = sweep(rods.stations).map((it) => ({ ...it, width: 0, rim: 0 })).filter((_, i, all) => i % 3 === 0 || i === all.length - 1);
  const posts = [0.3, 0.55, 0.8].map((share) => along[Math.round(share * (along.length - 1))]!);
  return [-1, 1].flatMap((side) => {
    const railAt = (it: Station) => by(it, 0, side * 0.8, 0.72);
    const out = (it: Station) => scale(cross(unit(it.heading), unit(it.up)), side);
    return [
      ...along.slice(1).map((it, i) => strut(railAt(along[i]!), by({ ...it, at: railAt(it) }, 0.04, 0, 0), out(it), "purple", 0.34, 0.18)),
      ...posts.map((it) => strut(by(it, 0, side * 0.42, -0.08), by(it, 0, side * 0.78, 0.72), out(it), "purple", 0.26, 0.16)),
    ];
  });
})();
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
const CUP = { width: 1.7, ...LIPS(1.1) };
const finish: Section = lane("finish", "purple", 1, [cupFrom, { ...cupFrom, at: by(cupFrom, 0.8, 0, -0.1), ...CUP }, { ...cupFrom, at: by(cupFrom, 2.6, 0, -0.1), ...CUP }], { finish: true });
/** A roof over it, or a marble that falls from above might land in it. */
const hood = plate({ at: by(cupFrom, 0.75, 0, 1.45), heading: cupFrom.heading, up: cupFrom.up }, "purple", box(-1.06, 1.06, 0, 2), [slot(-0.45, 0.45, 1.55), slot(0.45, 0.45, 1.55)], 0.2);
const hoodSides = [-1, 1].map((side) => plate({ at: by(cupFrom, 0.75, side * 0.97 + 0.09, 0), heading: cupFrom.up, up: unit(cross(cupFrom.heading, cupFrom.up)) }, "purple", [[-2, 0.2], [0, 0.2], [0, 1.4], [-2, 1.4]], [], 0.18));
/** Straps over the lane to it, for the same reason. */
const straps = offBack.map((it) => plate({ at: by(it, 0.05, 0, 0), heading: it.up, up: it.heading }, "purple", [[-1.02, 0.1], [-0.84, 0.1], [-0.84, 1.2], [-0.6, 1.4], [0.6, 1.4], [0.84, 1.2], [0.84, 0.1], [1.02, 0.1], [1.02, 1.3], [0.7, 1.6], [-0.7, 1.6], [-1.02, 1.3]], [], 0.22));
finish.mouldings = [...straps, stop(last(finish), 0, 1.4, "purple"), hood, ...hoodSides];
const offCliff: Section = lane("off the yellow cliff", "lime", 2, [mill.exit, drop, ...offBack]);

// ---- The cliffs.

const pitHoles = HOLES.map(([on, side]) => circle(...onPits(on, side * 0.95), 0.72));
const slots = (it: readonly (readonly [u: number, v: number, du: number, dv: number])[], wide = 0.6): Flat[][] => it.map(([u, v, du, dv]) => strip([[u, v], [u + du, v + dv]], wide));
const cliffs: Moulding[] = [
  slab(LEFT, "orange", broken([[-7.6, -3.6], [-5.6, -6], [-3, -7.4], [-0.8, -8], [-0.5, -5.9], [2.4, -5.6], [2.2, -3.9], [3.9, -3.75], [3.9, -0.3], [2.8, 0.2], [4.6, 1.2], [5.2, 3], [4.6, 4.6], [2.9, 4.8], [2.6, 6.5], [1.1, 6.7], [0.7, 5], [-0.4, 4.4], [-2.4, 3.9], [-4.6, 3.6], [-6, 5], [-5.9, 1.6], [-7.2, -0.6]]), [
    ...slots([[-2.6, -5.4, 1.5, -0.3], [-2.4, 0.9, 2.6, 0.3], [-2.2, -0.9, 3, 0.35], [-3.2, -2.4, 1.6, 0.2], [0.2, -2.3, 1, 0.2]]),
  ]),
  slab(RIGHT, "lime", broken([[-5.2, -6], [-3, -5.6], [-1, -8], [2.2, -7.2], [2.6, -3.4], [3.2, 0], [2.6, 3], [2.4, 4.4], [1.2, 5.2], [-1, 5.5], [-2.6, 5.2], [-3, 6.4], [-4.6, 5.3], [-6.4, 3.6], [-6.9, 0], [-6.6, -2.6]]), [
    [...arc(KEY[0], KEY[1], 0.75, -65, 245), [KEY[0] - 0.32, KEY[1] - 1.05], [KEY[0] + 0.32, KEY[1] - 1.05]].map(([u, v]): Flat => [u!, v!]),
    // The chimney shows through these.
    ...slots([[-2.1, -0.9, 0, 2.6], [-1.25, -1.5, 0, 2.8], [-0.4, -0.9, 0, 2.6], [1.1, -5.6, 0.2, 2], [0.9, 1.4, 0.8, 3.6], [-0.4, -6.2, 0.3, 1]]),
  ]),
  slab(BACK, "yellow", broken([[-1.3, -5.6], [-0.6, -7.5], [2.6, -7], [4.4, -5.6], [5.4, -3.4], [5, -1.8], [6.8, -0.6], [6.6, 2.4], [5, 3], [4.6, 4], [4, 3.9], [3.5, 4.2], [3.3, 5.7], [0.4, 5.9], [-0.6, 5.4], [-1.6, 5.2], [-2.6, 5.6], [-5, 4], [-5.2, 2.4], [-6.4, 1.6], [-6, -0.8], [-4.8, -1.4], [-4.7, -3.4], [-1.3, -3.6]]), [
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
const holds: Moulding[] = [
  // The board of the maze, the ladder to it and the lane beside it stand off the cliff.
  ...[[-3, 2.4], [-3, 4.4], [0, 3.4], [2.3, 2.4], [2.3, 4.4], [3.9, 3.6]].map(([u, v]) => standoff(LEFT, 1, u!, v!, OFF - 0.02, "orange")),
  standoff(LEFT, 1, LADDER.u, 1.2, OFF - 0.02, "orange"), standoff(LEFT, 1, 2.6, 5.9, OFF + 0.25, "orange"),
  // The crest stands on the cliff's highest tooth.
  strut(spotOn(LEFT, 1, 1.8, 6.3, HALF - 0.06), spotOn(LEFT, 1, 1.6, 7.1, BROW.lift - 0.02), LEFT.v, "orange", 0.6, 0.4),
  arm(LEFT, -1, -3.7, 3.3, 1.2, "yellow"), ...[-4.4, -1.6, 1.3].map((u) => arm(LEFT, -1, u, TREAD.v - TREAD.drop * Math.floor((u - TREAD.from) / TREAD.long), 1.2, "orange", 0.6)),
  ...[2.6, -0.8, -2.2].map((u) => arm(LEFT, -1, u, WALK.v - 0.05, 1.4, "yellow", 0.3)),
  ...[-3.4, -0.6, 1.6].map((u) => arm(LEFT, -1, u, LOW - 0.05, 1.1, "purple", 0.3)), arm(BACK, -1, -2, LOW - 0.1, 1.1, "purple", 0.3),
  between([4.9, 5.35, 3.6], [4.95, 4.9, 4.7], [1, 0, 0], "yellow"),
  between([2.7, 0.9, 4.7], [2.75, 2.2, 6.0], [1, 0, 0], "lime", 0.5), between([2.65, -2.85, 4.6], [1.8, -2.85, 5.95], [0, 1, 0], "lime"),
  pin(place([5.75, -3.3, 5.0]), "orange"), pin(place([7.0, 0, 3.55]), "orange"),
  arm(RIGHT, -1, -0.8, -4.86, 1.1, "yellow", 0.3),
  between([-1.1, 4.4, -1.0], [-1.1, 2.4, -1.1], [0, 0, 1], "purple"),
  tab(LEFT, -78, 6.2, "orange"), tab(LEFT, 158, 6.8, "orange"), tab(RIGHT, -104, 6.6, "lime"), between([2.95, 3.0, 0.4], [3.0, 4.7, 0.4], [0, 0, 1], "lime", 0.9),
  tab(RIGHT, 150, 6.6, "lime"), tab(BACK, -68, 6.8, "yellow"), tab(BACK, 12, 6, "yellow"), tab(BACK, 176, 5.6, "yellow"),
  ...strata(BACK, -1, "yellow", [[[1.6, -5.6], [3.6, -4.6]], [[2.6, 2.6], [4.4, 3.1]], [[-3.6, -2.4], [-2.4, -3.1]]]),
  ...strata(RIGHT, 1, "lime", [[[-3.6, -5.2], [-1.2, -6.4]], [[-2.4, -4.8], [0.4, -5.9]], [[-2.8, 2.9], [-3.4, -0.6]], [[2.0, -2], [2.4, 1.2]]]),
  ...strata(LEFT, -1, "orange", [[[1.4, 2.6], [4, 3.2]], [[-0.4, 1.9], [2.2, 2.2]], [[-6.6, -2.2], [-5.6, -4.4]]]),
  ...strata(RIGHT, -1, "lime", [[[-5.8, -2], [-3.4, -3]], [[-5.8, -0.4], [-3.4, -1]], [[-5.6, 1.4], [-3.4, 1.2]]]),
  ...rivetsOn(LEFT, -1, [[-6.4, 0], [4.5, 2.2]]), ...rivetsOn(RIGHT, 1, [[2.3, 3.6], [1.2, -6.6]]), ...rivetsOn(BACK, 1, [[5.8, 1.6], [4.6, -3]]), ...rivetsOn(BACK, -1, [[6, 0.4], [1.8, -6.4]]),
];
maze.mouldings = [...maze.mouldings, ...cliffs, ...holds];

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
    "brow corner": browCorner.way,
    "top corner": topCorner.way,
    maze: board(LEFT, 1, [[MAZE.from, low], [-2.75, low], [-2.7, high - 0.1], [-2, high], [2.0, high], [2.05, low + 0.1], [MAZE.to, low]], OFF),
    chicane: [onChicane(WALK.from - 0.6, 0), ...BAFFLES.map((u, i) => onChicane(u, i % 2 ? 0.6 : -0.6)), onChicane(-2.6, 0.35)],
    "way to the keyhole": board(RIGHT, 1, [[TURN.u, PEGS.to], [TURN.u + 0.3, KEY[1] - 0.6], [TURN.u + 1.3, KEY[1]], KEY]),
    keyhole: [[0, 2, 0], [1.05, 2, 0]].map(([down, off]) => ({ at: spotOn(RIGHT, -1, KEY[0], KEY[1] - down!, off!), hold: facing(RIGHT, 1) })),
    pegs: board(RIGHT, 1, [[TURN.u, PEGS.from], ...pegsAt.map(([u, v]): Flat => [2 * TURN.u - u, v]), [TURN.u, PEGS.to]]),
    barrier: [tipped(0.1, 0, 0), tipped(0.6, 0.2, -50), tipped(BARRIER.at + 0.9, 0.3, -50), tipped(BARRIER.long, 0, 0)],
    turnstile: [-60, -30, 0, -20, -60, -90, -120].slice(4).map(onWheel),
  };
})();

const sections: Section[] = [
  start.sections[0]!, foot, ladder, mazeIn, maze, overBrow, browCorner.wall, browCorner.floor, upper, ...stairs, chicane, narrow, on2, pits, across, topCorner.wall, topCorner.floor, ...sway.sections, thinRail,
  homeTwo, on3, ...gate.sections, upTurn, pegLane, toKey, can, keyCorner, ...chimney, chimneyFoot, rods, upBack, beam, toMill, ...mill.sections, offCliff, finish,
];
const stepOf = (section: Section) => 1 + sections.slice(0, sections.indexOf(section)).reduce((sum, { steps }) => sum + steps, 0);

export const ball: Track = {
  start: waiting(start),
  opening: heldAt(HOME, -20),
  later: [{ step: stepOf(homeTwo), start: waiting(again), opening: heldAt(SECOND, -80) }],
  ring: "purple",
  sections,
};
