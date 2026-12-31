import { add, dot, length, scale, subtract, unit } from "../../simulation/vector";
import { type Section, type Station, type Track, restingOn } from "../index";
import { seesaw } from "../mainstays";
import { home, moulded } from "../moulded";
import { sweep } from "../ribbon";
import { trapdoor, turnstile } from "./ball-4-machines";
import { type Moulding, circle, plate } from "../mouldings";
import { DEGREE, type Knot, type Laid, UP, bar, box, course, endOf, frame, k, peg, pegged, riveted, v } from "./ball-7-kit";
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
const SNAIL = { y: 7.5, first: 2.88, pitch: 1.5, width: 1.2, turns: 1.06 };
const coil = (degrees: number): Knot => {
  const a = (90 + degrees) * DEGREE;
  const r = SNAIL.first - (SNAIL.pitch * degrees) / 360;
  return k(r * Math.cos(a), SNAIL.y, -r * Math.sin(a), { heading: v(-Math.sin(a), 0, -Math.cos(a)), width: SNAIL.width, lips: [0.45, 0.45] });
};
const coils = Array.from({ length: 13 }, (_, i) => coil((i * SNAIL.turns * 360) / 12));
const upper = course(start.end, [
  {
    name: "humps", color: "yellow", steps: 3, shape: { width: 1.45, lips: [0.5, 0.5] },
    knots: [k(2.5, 1.8, 4.1, { heading: v(1, 0, 0.15) }), k(3.9, 2.05, 4.35, { heading: v(1, 0, -0.1) }), hump(56, 2.35, 6.4, true), hump(69, 2.6, 6.5, false), hump(80, 2.95, 6.7, true), hump(91, 3.25, 6.7, false)],
  },
  {
    // With a wall on one side only, first outside and then inside.
    name: "ledge", color: "lime", steps: 4, shape: { width: 1.3, lips: [0.22, 0.6] },
    knots: [
      k(6.35, 4.05, -2.1, { up: v(-0.35, 1, 0.1) }), k(5.35, 5.1, -3.6, { up: v(-0.3, 1, 0.25) }),
      k(4.0, 6.05, -4.35, { up: v(-0.2, 1, 0.2), lips: [0.3, 0.6] }), k(2.6, 7.1, -4.1, { up: v(-0.15, 1, 0.1), lips: [0.6, 0.22] }), k(1.1, 7.45, -3.25, { lips: [0.45, 0.45], width: 1.2 }),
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
const quay = course(null, [{ name: "landing", color: "purple", steps: 1, knots: [landing, { ...landing, at: frame(landing).place(1.4, -0.04) }], mouldings: [plate({ at: frame(landing).place(0.12, 0), heading: UP, up: landing.heading }, "purple", box(1.8, 1.1, 0, 0.3), [], 0.16)] }]);
const plank = tippingPlank(endOf(quay[0]!), { plank: "yellow", blocks: "purple" });

/** The marble rolls off the plank's end against its far wall, and goes on to the back. */
const quayside = frame(plank.end).place(0.98, 0);
const left = course(null, [
  {
    name: "corner", color: "lime", steps: 1, shape: { width: 1.7, lips: [0.8, 0] },
    knots: [
      { at: add(quayside, v(0, 0.02, 0.95)), heading: v(0, -0.03, -1) }, { at: add(quayside, v(-0.02, -0.02, -0.25)), heading: v(-0.05, -0.15, -1), up: v(0.05, 1, 0) },
      k(-6.25, 4.55, -0.35, { heading: v(0, -0.3, -1), up: v(0.55, 0.8, 0), width: 2.4, lips: [0.6, 0.7] }),
    ],
    mouldings: [plate({ at: add(quayside, v(0, 0, 0.95)), heading: UP, up: v(0, 0, -1) }, "lime", box(2, 1.1, 0, 0.27), [], 0.16)],
  },
  { name: "bumpers", color: "lime", steps: 2, shape: { width: 3.1, lips: [0.5, 0.8] }, knots: [k(-6.25, 4.32, -0.75, { heading: v(0, -0.1, -1), up: v(0.62, 0.78, 0) }), k(-5.85, 3.7, -3.75, { heading: v(0.15, -0.1, -1), up: v(0.55, 0.83, 0.1) })] },
  { name: "way to the cage", color: "yellow", steps: 1, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [k(-5.2, 3.2, -5.05, { heading: v(0.9, -0.3, -0.6), up: v(0.2, 0.9, 0.3) }), k(-4.0, 2.75, -5.5, { heading: v(1, -0.08, 0), up: v(0.08, 0.93, 0.36) })] },
]);

const board = left[1]!;
const [boardFrom, boardTo] = [board.stations[1]!, endOf(board)];
const boardOn = frame({ at: boardFrom.at, heading: subtract(boardTo.at, boardFrom.at), up: add(boardFrom.up, boardTo.up) });
/** Along the board and to its right: two pairs of posts to pass between, and a stouter one between them to go around. */
const posts = [[0.2, 1, 0.25], [0.2, -1, 0.25], [1.8, 0, 0.3], [3.45, 1, 0.25], [3.45, -1, 0.25]] as const;
const across = sweep(board.stations.slice(1));
board.mouldings = posts.map(([x, z, radius]) => {
  const along = ({ at }: { at: Station["at"] }) => Math.abs(dot(subtract(at, boardFrom.at), boardOn.ahead) - x);
  const { at, right, up } = across.reduce((a, b) => (along(b) < along(a) ? b : a));
  return bumper(add(at, scale(right, z)), up, "purple", radius);
});
const bumpersWay = [[0, 0], [0.4, 0], [1.3, 0.8], [1.8, 0.97], [2.3, 0.75], [2.75, 0.1], [3.45, 0], [3.9, 0]].map(([x, z]) => ({ at: boardOn.place(x!, 0.5, z), up: boardOn.above }));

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
      k(-5.5, -1.3, 5.8, { heading: v(-1, 0, -0.95), up: v(0.3, 1, -0.2) }), k(-6.75, -1.5, 4.2, { heading: v(-0.4, 0, -1), up: v(0.7, 0.75, 0), width: 1.0, lips: [0.17, 0.17] }), k(-7.05, -1.6, 3.25, { heading: v(0, 0, -1), up: v(0.87, 0.5, 0), width: 1.4, lips: [0.5, 0.5] }),
    ],
  },
]);

// ---- Along the left over the broken floor, along the back on the beam, and into the turnstile on the right.

const holes = brokenFloor({ ...endOf(rail[0]!), at: add(endOf(rail[0]!).at, v(-0.03, -0.02, 0.05)) }, { floor: "yellow", frame: "orange" });
const beam = course(holes.end, [
  { name: "bend to the beam", color: "yellow", steps: 1, knots: [k(-6.1, -1.6, -5.2, { heading: v(1, 0, -1), up: v(0.45, 0.9, 0.2), lips: [0.7, 0.5] }), k(-4.0, -1.5, -5.9, { heading: v(1, 0, -0.35) })] },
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
const low = moulded(seesaw({ ...again.end, rim: 0.5, heading: v(-1, 0, 0.1) }), { colors: { marigold: "orange", "off-white": "purple" } });

// ---- Down the left by steps, over on to the ceiling, along the rods and round to the corkscrew.

const toSteps = course(low.end, [{ name: "bend to the steps", color: "lime", steps: 1, shape: { width: 1.55, lips: [0.55, 0.55] }, knots: [k(-5.35, -4.2, 3.7, { heading: v(-0.6, -0.05, -1) }), k(-5.7, -4.25, 2.5, { heading: v(0, -0.03, -1), lips: [0.42, 0.42] })] }]);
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
const SCREW = { y: -3.7, z: 0.55, radius: 2.05, sinks: 2.25, turns: 0.85, from: 65 };
/** Seen from above it goes round anticlockwise, from the back. */
const screw = (share: number): Knot => {
  const a = (SCREW.from + share * SCREW.turns * 360) * DEGREE;
  const r = SCREW.radius;
  const sink = SCREW.sinks / (2 * Math.PI * r);
  return k(r * Math.cos(a) + 0.1, SCREW.y - share * SCREW.turns * SCREW.sinks, SCREW.z - r * Math.sin(a), { heading: v(-Math.sin(a), -sink, -Math.cos(a)), up: v(-0.12 * Math.cos(a), 1, 0.12 * Math.sin(a)) });
};
const lower = course(null, [
  { name: "bank", color: "lime", steps: 2, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [offRods, k(6.7, -4.15, -2.7, { up: v(-0.75, -0.75, 0.3) }), k(6.75, -4.35, -1.2, { up: v(-1, 0.25, 0) }), k(5.5, -4.15, 0.1, { up: v(-0.4, 0.9, -0.1), heading: v(-1, 0.05, 0.1) }), k(3.4, -3.85, -0.8, { heading: v(-1, 0.05, -0.5) }), screw(0)] },
  { name: "corkscrew", color: "yellow", steps: 4, shape: { width: 1.4, lips: [0.45, 0.75] }, knots: Array.from({ length: 12 }, (_, i) => screw((i + 1) / 12)) },
]);
const cork = endOf(lower[1]!);
const hatchAt = course(cork, [{ name: "way to the trapdoor", color: "yellow", steps: 0, shape: { width: 1.5, lips: [0.5, 0.5] }, knots: [k(1.0, -5.72, -1.5, { heading: v(-1, -0.03, -0.25), thickness: 0.2 })] }]);
const hatch = trapdoor({ ...endOf(hatchAt[0]!), at: frame(endOf(hatchAt[0]!)).place(-0.04, -0.05), up: UP }, { box: "lime", door: "orange" });
const last = frame(hatch.end);
const runOut: Laid[] = course(hatch.end, [{ name: "under the trapdoor", color: "lime", steps: 0, shape: { width: 1.5, lips: [0.85, 0.85] }, knots: [{ at: last.place(1.6, -0.1), heading: last.ahead }], mouldings: hatch.box }]);
const finish = cup(last.place(2.6, -0.68), last.ahead, "purple");

// ---- What holds it: pegs out to the shell, and posts from one part to the next. ----

const sections: Section[] = [
  ...start.sections, ...upper, ...quay, ...plank.sections, ...left, ...lock.sections, ...into, bowl, ...catcher, ...post.sections, ...rail, ...holes.sections, ...beam, ...toGate, ...gate.sections, ...drop,
  second, ...low.sections, ...toSteps, ...stairs.sections, ...toFlip, ...flip.sections, ...onRods, rods, ...lower, ...hatchAt, ...hatch.sections, ...runOut, finish,
];
const on = (title: string, i: number): Station => sections.find((it) => it.name === title)!.stations.at(i)!;
/** Adds to what a section has moulded on to it. */
const fit = (title: string, ...more: Moulding[]) => {
  const i = sections.findIndex((it) => it.name === title);
  sections[i] = { ...sections[i]!, mouldings: [...(sections[i]!.mouldings ?? []), ...more] };
};
/** A peg from the side of a lane, straight out to the shell. */
const beside = (station: Station, color: Section["color"], below: number): Moulding => {
  const { place, right } = frame(station);
  return peg(place(0, -below, 0.25 * Math.sign(dot(station.at, right))), color, station.up, 0.8, 0.4);
};
fit("humps", pegged(on("humps", 3), "yellow"), pegged(on("humps", 5), "yellow"), ...riveted(on("humps", -1), -0.4));
fit("ledge", pegged(on("ledge", 2), "lime"), pegged(on("ledge", 3), "lime"));
fit("snail", ...[200, 300].map((degrees) => {
  const { at } = coil(degrees - 90);
  const out = 1 + 0.72 / Math.hypot(at.x, at.z);
  return peg(v(out * at.x, SNAIL.y - 0.05, out * at.z), "orange");
}));
{
  const { place, right } = frame(landing);
  fit("landing", ...[1, -1].map((side) => plate({ at: place(0.62, 0, side * 1.02), heading: UP, up: scale(right, side) }, "purple", box(1.1, 2.0, 0, 0.8), [box(0.55, 0.55, 0, 1.2)], 0.16)));
}
fit("bumpers", peg(v(-6.78, 4.2, -0.9), "lime", v(0, 0, 1), 1), peg(v(-6.5, 3.75, -3), "lime", v(0, 0, 1), 1));
fit("combination", ...[0.6, 6.4].map((x) => peg(frame(on("combination", 0)).place(x, 0.6, -1.1), "purple", UP, 1)));
fit("bowl", bar(v(-1.0, 0.95, -2.45), v(-1.0, 2.0, -5.2), v(1, 0, 0), "purple", 0.8, 0.26));
fit("catcher", ...[1, -1].map((side) => plate({ at: v(-0.1 + side * 1.2, -1.25, -0.6), heading: UP, up: v(side, 0, 0) }, "orange", [[-0.7, -0.2], [0.7, -0.2], [0.5, 1.9], [-0.5, 1.9]], [circle(0, 0.95, 0.3)], 0.2)));
fit("rail", ...[3, 5].map((i) => beside(on("rail", i), "purple", 0.3)));
fit("broken floor 1", pegged(on("broken floor 1", 0), "orange", 1));
fit("broken floor 3", pegged(on("broken floor 3", 1), "orange", 1));
fit("beam", ...[1, 3].map((i) => beside(on("beam", i), "orange", 0.3)), peg(v(0, -2.8, -7.1), "orange", UP, 1.2, 0.6));
{
  const { place, ahead } = frame(on("turnstile", 0));
  fit("turnstile", plate({ at: place(0, -0.14), heading: ahead, up: on("turnstile", 0).up }, "lime", box(2.2, 2.2), [], 0.5), peg(place(0, -0.75), "lime", ahead, 1.6, 0.9));
}
fit("bend to the steps", pegged(low.cradle, "purple", 0.9), pegged(on("bend to the steps", 1), "lime"));
fit("flight 3", pegged(on("flight 3", 1), "lime"));
fit("turn-over", pegged(on("turn-over", 0), "yellow", 1), pegged(on("turn-over", 1), "yellow", 1));
fit("bank", ...[1, 3].map((i) => pegged(on("bank", i), "lime")));
{
  // One broad block under the front of the corkscrew, with holes through it.
  const top = on("corkscrew", 7);
  const down = unit(add(top.at, v(0, 0, 0.1)));
  const from = length(top.at) + 0.3;
  const facing = unit(subtract(v(0, 0, 1), scale(down, down.z)));
  fit("corkscrew", plate({ at: scale(facing, 0.3), heading: down, up: facing }, "yellow", [[-0.9, from], [0.9, from], [1.25, from + 0.8], [1.6, 9.2], [1.5, 9.78], [0.75, 9.86], [0, 9.89], [-0.75, 9.86], [-1.5, 9.78], [-1.6, 9.2], [-1.25, from + 0.8]], [circle(0, from + 1.1, 0.5), circle(-0.75, 8.9, 0.36), circle(0.75, 8.9, 0.36)], 0.6));
}
fit("finish cup", peg(add(on("finish cup", 0).at, v(0, -0.2, 0)), "purple", UP, 1.1));

const stepOf = (title: string) => sections.slice(0, sections.findIndex((it) => it.name === title)).reduce((sum, { steps }) => sum + steps, 1);

/** For whoever plays it: the way over the pieces where the middle of the floor is not the way. */
export const ways: Record<string, Piece["way"]> = { ledge: ledgeWay, bumpers: bumpersWay, sentry: post.way, combination: lock.way, "broken floor": holes.way, "turn-over": flip.way };

export const ball: Track = {
  start: restingOn(start.hollow),
  ring: "purple",
  later: [{ step: stepOf("second home"), start: restingOn(again.hollow) }],
  sections,
};
