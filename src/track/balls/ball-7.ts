import { add, scale, subtract, unit } from "../../simulation/vector";
import { type Section, type Station, type Track, restingOn } from "../index";
import { seesaw } from "../mainstays";
import { home, moulded } from "../moulded";
import { sweep } from "../ribbon";
import { trapdoor, turnstile } from "./ball-4-machines";
import { plate } from "../mouldings";
import { DEGREE, type Knot, type Laid, UP, box, course, endOf, frame, k, v } from "./ball-7-kit";
import { type Piece, brokenFloor, bumper, combination, cup, flight, sentry, tippingPlank, turnOver } from "./ball-7-obstacles";

export const name = "The gauntlet";

/**
 * Eighteen obstacles, no two of a kind, from pole to pole.
 *
 * x is to the right, y up and z towards the player. Lanes that face the middle of the shell keep
 * 8.4 from it, so that a loose marble passes behind them.
 */
// ---- Up and over: home, the humps, the ledge and the snail under the top.

const start = home({ color: "purple", out: v(-0.16, 0.56, 0.95), down: v(0, -1, 0), leaves: "right", level: 120 });

const HUMPS = { high: 0.3, count: 3 };
/** Around the front to the right, over three rounded humps. */
const hump = (degrees: number, y: number, radius: number, crest: boolean): Knot => {
  const a = degrees * DEGREE;
  return k(radius * Math.sin(a), y + (crest ? HUMPS.high : 0), radius * Math.cos(a), { up: v(-0.3 * Math.sin(a), 1, -0.3 * Math.cos(a)), heading: v(Math.cos(a), 0.12, -Math.sin(a)) });
};
const SNAIL = { y: 7.5, first: 2.88, pitch: 1.5, width: 1.2, turns: 1.09 };
const coil = (degrees: number): Knot => {
  const a = (90 + degrees) * DEGREE;
  const r = SNAIL.first - (SNAIL.pitch * degrees) / 360;
  return k(r * Math.cos(a), SNAIL.y, -r * Math.sin(a), { heading: v(-Math.sin(a), 0, -Math.cos(a)), width: SNAIL.width, lips: [0.45, 0.45] });
};
const coils = Array.from({ length: 13 }, (_, i) => coil((i * SNAIL.turns * 360) / 12));
const upper = course(start.end, [
  {
    name: "humps", color: "yellow", steps: 3, shape: { width: 1.45, lips: [0.5, 0.5] },
    knots: [k(2.5, 1.8, 3.9, { heading: v(1, 0, 0.15) }), k(3.9, 2.05, 4.0, { heading: v(1, 0, -0.1) }), hump(58, 2.35, 6.2, true), hump(69, 2.6, 6.5, false), hump(80, 2.95, 6.7, true), hump(91, 3.25, 6.7, false)],
  },
  {
    // With a wall on one side only, first outside and then inside.
    name: "ledge", color: "lime", steps: 4, shape: { width: 1.3, lips: [0.15, 0.6] },
    knots: [
      k(6.35, 4.05, -2.1, { up: v(-0.35, 1, 0.1) }), k(5.35, 5.1, -3.6, { up: v(-0.3, 1, 0.25) }),
      k(4.0, 6.05, -4.35, { up: v(-0.2, 1, 0.2), lips: [0.3, 0.6] }), k(2.6, 7.1, -4.1, { up: v(-0.15, 1, 0.1), lips: [0.6, 0.15] }), k(1.1, 7.45, -3.25, { lips: [0.45, 0.45], width: 1.2 }),
    ],
  },
  { name: "snail", color: "orange", steps: 6, knots: coils },
]);

/** It is easiest with the marble leaning on whichever wall there is. */
const ledgeWay = sweep(upper[1]!.stations).filter((_, i) => i % 3 === 0).map(({ at, up, right, lipped }) => {
  const wall = lipped!.lips[1] - lipped!.lips[0];
  return { at: add(at, add(scale(up, 0.5), scale(right, 0.25 * wall))), up: add(up, scale(right, -0.2 * wall)) };
});

// ---- Under the snail: the tipping plank, then the pegs along the left.

const brink = endOf(upper[2]!);
const under = frame(brink);
const landing: Station = { at: add(under.place(0.35, 0), v(0, 5.5 - SNAIL.y, 0)), heading: brink.heading, up: UP, width: 1.6, rim: 0, lips: [0.75, 0.75] };
const quay = course(null, [{ name: "landing", color: "purple", steps: 1, knots: [landing, { ...landing, at: frame(landing).place(1.9, -0.05) }], mouldings: [plate({ at: frame(landing).place(0.12, 0), heading: UP, up: landing.heading }, "purple", box(1.8, 1.1, 0, 0.3), [], 0.16)] }]);
const plank = tippingPlank(endOf(quay[0]!), { plank: "yellow", blocks: "purple" });

const left = course(plank.end, [
  { name: "turn to the pegs", color: "lime", steps: 1, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [k(-6.2, 4.4, 0.5, { heading: v(-0.05, -0.3, -1), up: v(0.55, 0.8, 0), width: 2.2 })] },
  { name: "bumpers", color: "lime", steps: 2, shape: { width: 3.1, lips: [0.5, 0.5] }, knots: [k(-6.2, 4.25, 0.1, { heading: v(0, -0.1, -1), up: v(0.62, 0.78, 0) }), k(-5.95, 3.7, -3.3, { heading: v(0.15, -0.1, -1), up: v(0.55, 0.83, 0.1) })] },
  { name: "way to the cage", color: "yellow", steps: 1, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [k(-5.3, 3.2, -4.75, { heading: v(0.8, -0.3, -0.8), up: v(0.2, 0.9, 0.3) }), k(-4.0, 2.75, -5.5, { heading: v(1, -0.08, 0), up: v(0.08, 0.93, 0.36) })] },
]);

const board = left[1]!;
const [boardFrom, boardTo] = [board.stations[1]!, endOf(board)];
const boardOn = frame({ at: boardFrom.at, heading: subtract(boardTo.at, boardFrom.at), up: add(boardFrom.up, boardTo.up) });
/** Along the board and to its right: two pairs of posts to pass between, and a fat one between them to go around. */
const posts = [[0.35, 0.85, 0.25], [0.35, -0.85, 0.25], [1.95, 0, 0.4], [3.55, 0.85, 0.25], [3.55, -0.85, 0.25]] as const;
board.mouldings = posts.map(([x, z, radius]) => bumper(boardOn.place(x, 0, z), boardOn.above, "purple", radius));
const bumpersWay = [[0, 0], [0.5, 0], [1.4, 0.75], [1.95, 0.98], [2.5, 0.75], [3.4, 0], [3.9, 0]].map(([x, z]) => ({ at: boardOn.place(x!, 0.5, z), up: boardOn.above }));

// ---- Along the back through the combination, and into the bowl in the middle.

const lock = combination({ ...endOf(left[2]!), at: add(endOf(left[2]!).at, v(0, -0.04, 0)) }, { cage: "purple", walls: "orange" });

const BOWL = { at: v(-0.1, 0.75, -0.6), radius: 2.3, hole: 0.66, depth: 1.1 };
const into = course(lock.end, [
  {
    name: "way to the bowl", color: "yellow", steps: 2, shape: { width: 1.4, lips: [0.6, 0.6] },
    knots: [k(4.75, 1.9, -4.3, { heading: v(-0.1, 0, 1) }), k(3.3, 1.95, -3.2, { heading: v(-1, 0, 0) }), k(1.85, 2.15, -2.75, { heading: v(-0.35, 0, 1), width: 1.15, lips: [0.4, 0.4] }), k(1.55, 1.97, -1.75, { heading: v(-0.03, -0.24, 1), width: 1.1, lips: [0.35, 0.35] })],
  },
]);
const bowl: Section = { name: "bowl", color: "lime", steps: 1, stations: [{ at: BOWL.at, heading: v(0, 0, 1), up: UP, width: 1, rim: 0 }], form: { kind: "bowl", hole: BOWL.hole, radius: BOWL.radius, depth: BOWL.depth, turns: "right", length: 8 } };

// ---- Out to the front beneath: the sentry, and the rail below home.

const catcher = course(null, [
  {
    name: "catcher", color: "orange", steps: 1, shape: { width: 1.8, lips: [0.8, 0.8] },
    knots: [k(-0.1, -0.55, -1.95, { heading: v(0, -0.8, 0.6), up: v(0, 0.6, 0.8), width: 1.6, lips: [0.4, 0.4] }), k(-0.1, -1.15, -0.65, { heading: v(0, -0.03, 1) }), k(-0.1, -1.2, 0.4, { heading: v(0, -0.03, 1), width: 1.7 })],
  },
]);
const post = sentry(endOf(catcher[0]!), { lane: "orange", post: "purple" });
const rail = course(post.end, [
  {
    name: "rail", color: "purple", steps: 5, shape: { width: 0.62, lips: [0.15, 0.15] },
    knots: [
      k(-0.15, -1.27, 4.7, { heading: v(-0.2, 0, 1), width: 1.1, lips: [0.35, 0.35] }), k(-0.65, -1.3, 5.6, { heading: v(-0.7, 0, 1), width: 0.85, lips: [0.17, 0.17] }), k(-1.6, -1.15, 6.5, { heading: v(-1, 0, 0.45) }), k(-3.5, -1.2, 6.8, { heading: v(-1, 0, -0.45) }),
      k(-5.5, -1.3, 5.8, { heading: v(-1, 0, -0.95), up: v(0.3, 1, -0.2) }), k(-6.75, -1.5, 4.2, { heading: v(-0.4, 0, -1), up: v(0.7, 0.75, 0), width: 0.9, lips: [0.17, 0.17] }), k(-7.05, -1.6, 3.25, { heading: v(0, 0, -1), up: v(0.87, 0.5, 0), width: 1.4, lips: [0.5, 0.5] }),
    ],
  },
]);

// ---- Along the left over the broken floor, along the back on the beam, and into the turnstile on the right.

const holes = brokenFloor({ ...endOf(rail[0]!), at: add(endOf(rail[0]!).at, v(-0.03, -0.02, 0.05)) }, { floor: "yellow", frame: "orange" });
const beam = course(holes.end, [
  { name: "bend to the beam", color: "yellow", steps: 1, knots: [k(-6.2, -1.6, -5.0, { heading: v(1, 0, -1), up: v(0.45, 0.9, 0.2), lips: [0.7, 0.5] }), k(-4.0, -1.5, -5.9, { heading: v(1, 0, -0.35) })] },
  {
    name: "beam", color: "orange", steps: 3, shape: { width: 0.8, lips: [0, 0], thickness: 0.5 },
    knots: [k(-2.9, -1.5, -6.2, { heading: v(1, 0, -0.18) }), k(0, -1.5, -6.7, { heading: v(1, 0, 0), thickness: 1.9 }), k(2.9, -1.5, -6.2, { heading: v(1, 0, 0.3) }), k(4.0, -1.5, -5.75, { heading: v(1, 0, 0.6), width: 1.4, lips: [0.5, 0.5], thickness: 0.3 })],
  },
]);
const gate = turnstile({ at: v(6.45, -1.0, -0.6), up: v(-0.42, 0.9, 0), enters: v(0.1, 0, 1), leaves: v(-0.45, 0, 1), colors: { dish: "purple", arms: "lime" } });
const toGate = course(endOf(beam[1]!), [{ name: "way to the turnstile", color: "yellow", steps: 1, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [k(5.5, -1.3, -4.6, { heading: v(0.65, 0, 1), up: v(-0.2, 1, 0) }), gate.entry] }]);

// ---- The second home, and the seesaw in front.

const again = home({ color: "purple", out: v(0.68, -0.12, 0.74), down: v(0, -1, 0), leaves: "left", level: 83 });
const second: Section = { ...again.sections[0]!, name: "second home" };
const drop = course(gate.exit, [{ name: "way home", color: "lime", steps: 1, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [{ at: add(again.hollow.at, v(0.35, 1.6, -0.75)), heading: v(-0.35, -0.1, 1) }] }]);
const tilt = moulded(seesaw({ ...again.end, rim: 0.5, heading: v(-1, 0, 0.1) }), { colors: { marigold: "orange", "off-white": "purple" } });

// ---- Down the left by steps, over on to the ceiling, along the rods and round to the corkscrew.

const toSteps = course(tilt.end, [{ name: "bend to the steps", color: "lime", steps: 1, shape: { width: 1.55, lips: [0.55, 0.55] }, knots: [k(-5.35, -4.2, 3.7, { heading: v(-0.6, -0.05, -1) }), k(-5.7, -4.25, 2.5, { heading: v(0, -0.03, -1), lips: [0.42, 0.42] })] }]);
const stairs = flight({ ...endOf(toSteps[0]!), up: UP, heading: v(0.1, 0, -1), at: add(endOf(toSteps[0]!).at, v(0, -0.2, 0.2)) }, { color: "lime", turn: 5, treads: 5, long: 1.15, drop: 0.3 });
const toFlip = course(stairs.end, [{ name: "way to the turn-over", color: "yellow", steps: 1, shape: { width: 1.55, lips: [0.6, 0.6] }, knots: [k(-3.35, -5.75, -4.7, { heading: v(1, 0, -0.75) }), k(-2.2, -5.75, -5.15, { heading: v(1, 0, -0.08), width: 1.62 })] }]);
const flip = turnOver(endOf(toFlip[0]!), { floor: "yellow", ceiling: "purple" });
const DOWN = scale(UP, -1);
const onRods = course(flip.end, [{ name: "way on to the rods", color: "purple", steps: 0, shape: { width: 1.5, lips: [0.4, 0.4] }, knots: [{ at: add(flip.end.at, v(0.8, 0, 0)), up: DOWN, heading: v(1, 0, 0.05), thickness: 0.36 }] }]);
const rodsFrom = endOf(onRods[0]!);
const OFF = unit(v(-0.4, -0.85, 0.3));
const offRods: Knot = k(5.35, -3.95, -4.3, { up: OFF, heading: v(0.8, 0, 0.75), width: 1.5, lips: [0.4, 0.4] });
const [r0, r1] = [frame(rodsFrom), frame({ at: offRods.at, heading: offRods.heading!, up: OFF })];
const rods: Section = {
  name: "twin rods", color: "orange", steps: 2, tucked: true, form: { kind: "rods", apart: 0.62, radius: 0.14 },
  stations: course(null, [{ name: "", color: "orange", steps: 0, knots: [
    { at: r0.place(-0.5, -0.12), up: DOWN, heading: rodsFrom.heading }, { at: r0.place(-0.15, 0), up: DOWN, heading: rodsFrom.heading },
    { at: r1.place(0.15, 0.02), up: OFF, heading: offRods.heading! }, { at: r1.place(0.5, -0.12), up: OFF, heading: offRods.heading! },
  ] }])[0]!.stations,
};
const SCREW = { y: -3.7, z: 0.4, radius: 2.05, sinks: 2.25, turns: 0.85, from: 65 };
/** Seen from above it goes round anticlockwise, from the back. */
const screw = (share: number): Knot => {
  const a = (SCREW.from + share * SCREW.turns * 360) * DEGREE;
  const r = SCREW.radius;
  const sink = SCREW.sinks / (2 * Math.PI * r);
  return k(r * Math.cos(a) + 0.1, SCREW.y - share * SCREW.turns * SCREW.sinks, SCREW.z - r * Math.sin(a), { heading: v(-Math.sin(a), -sink, -Math.cos(a)), up: v(-0.12 * Math.cos(a), 1, 0.12 * Math.sin(a)) });
};
const lower = course(null, [
  { name: "bank", color: "lime", steps: 3, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [offRods, k(6.7, -4.15, -2.7, { up: v(-0.75, -0.75, 0.3) }), k(6.75, -4.35, -1.2, { up: v(-1, 0.25, 0) }), k(5.5, -4.15, 0.1, { up: v(-0.4, 0.9, -0.1), heading: v(-1, 0.05, 0.1) }), k(3.4, -3.85, -0.8, { heading: v(-1, 0.05, -0.5) }), screw(0)] },
  { name: "corkscrew", color: "yellow", steps: 4, shape: { width: 1.4, lips: [0.45, 0.75] }, knots: Array.from({ length: 12 }, (_, i) => screw((i + 1) / 12)) },
]);
const cork = endOf(lower[1]!);
const hatchAt = course(cork, [{ name: "way to the trapdoor", color: "yellow", steps: 0, shape: { width: 1.5, lips: [0.5, 0.5] }, knots: [k(1.0, -5.72, -1.5, { heading: v(-1, -0.03, -0.25) })] }]);
const hatch = trapdoor({ ...endOf(hatchAt[0]!), at: frame(endOf(hatchAt[0]!)).place(-0.13, -0.05), up: UP }, { box: "lime", door: "orange" });
const last = frame(hatch.end);
const runOut: Laid[] = course(hatch.end, [{ name: "under the trapdoor", color: "lime", steps: 0, shape: { width: 1.5, lips: [0.85, 0.85] }, knots: [{ at: last.place(1.6, -0.1), heading: last.ahead }], mouldings: hatch.box }]);
const finish = cup(last.place(2.6, -0.68), last.ahead, "purple");

/** For whoever plays it: the way over the pieces where the middle of the floor is not the way. */
export const ways: Record<string, Piece["way"]> = { ledge: ledgeWay, bumpers: bumpersWay, sentry: post.way, combination: lock.way, "broken floor": holes.way, "turn-over": flip.way };

export const ball: Track = {
  start: restingOn(start.hollow),
  ring: "purple",
  later: [],
  sections: [
    ...start.sections, ...upper, ...quay, ...plank.sections, ...left, ...lock.sections, ...into, bowl, ...catcher, ...post.sections, ...rail, ...holes.sections, ...beam, ...toGate, ...gate.sections, ...drop,
    second, ...tilt.sections, ...toSteps, ...stairs.sections, ...toFlip, ...flip.sections, ...onRods, rods, ...lower, ...hatchAt, ...hatch.sections, ...runOut, finish,
  ],
};
