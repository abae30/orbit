import type { Vec3 } from "../../simulation/vector";
import { fromRotationVector } from "../../simulation/vector";
import { type Section, type Station, type Support, type Track, restingOn } from "../index";
import { type Flat, type Moulding, type Plane, arc, circle, fence, plate, rivet, thickened, tube } from "../mouldings";
import { sweep } from "../ribbon";

export const name = "The photo";

/**
 * Laid out on a plan of the yellow plate, seen from above: x to the right and f to the back,
 * with the start block at the front. Heights are from the floor of the lanes on the plate.
 *
 * The route is in three runs, each of which passes a notch of the start block:
 * 1. left along the rim, up the orange channel, over the back, down at the right and in;
 * 2. through the hoop, up a lime wall into the left dish, down on the toothed lane, up the
 *    other lime wall into the right dish and down its strap;
 * 3. right along the rim to the back and down the orange rings to the finish.
 */
const at = (x: number, f: number, y = 0): Vec3 => ({ x, y, z: -f });
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const level: Plane = { at: at(0, 0), heading: at(0, 1), up: UP };
const PLATE = -0.02;
const onPlate: Plane = { ...level, at: at(0, 0, PLATE) };

type Triple = readonly [x: number, f: number, y?: number];
const spot = (where: Triple, heading: Triple, extra: Partial<Station> = {}): Station => ({
  at: at(...where),
  heading: at(...heading),
  up: UP,
  width: 1.5,
  rim: 0,
  lips: [0.35, 0.35],
  ...extra,
});

const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** On a circle around the middle of the plate, going round it. Degrees are anticlockwise from the right. */
const round = (degrees: number, r: number, y: number, way: 1 | -1, climb = 0, extra: Partial<Station> = {}): Station => {
  const [c, s] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  return spot([r * c, r * s, y], [-s * way, c * way, climb], extra);
};

/** Middle of the lanes along the rim. */
const RIM = 7.65;
/** From one notch of the start block to the next. */
const NOTCH = 1.8;

// --- First run ---

const rimLeft: Section = {
  name: "left rim",
  color: "yellow",
  steps: 3,
  stations: [
    spot([-NOTCH, -8.45], [0, 1]),
    spot([-NOTCH, -7.2], [0, 1]),
    spot([-3.1, -6.2], [-1, 0.05]),
    round(222, RIM, 0, -1),
    round(200, RIM, 0, -1),
    round(183, RIM, 0, -1),
  ],
};
const channel = (left: number, right: number): Partial<Station> => ({ lips: [left, right], width: 1.45 });
const orange: Section = {
  name: "orange channel",
  color: "orange",
  steps: 7,
  stations: [
    round(183, RIM, 0, -1, 0, channel(0.35, 0.35)),
    round(168, RIM, 0.45, -1, 0.35, channel(0.9, 0.7)),
    round(147, 7.5, 1.7, -1, 0.4, channel(1, 0.7)),
    round(127, 7.55, 2.72, -1, 0.2, channel(1, 0.7)),
    // Its wavy stretch across the back.
    round(112, 6.85, 2.95, -1, 0, channel(1, 0.7)),
    round(99, 7.55, 3, -1, 0, channel(1, 0.7)),
    round(86, 6.85, 3, -1, 0, channel(1, 0.7)),
    round(73, 7.5, 2.95, -1, 0, channel(1, 0.7)),
    round(58, 6.95, 2.8, -1, -0.12, channel(1, 0.7)),
    round(28, 5.95, 1.6, -1, -0.32, channel(1, 0.7)),
    round(4, 5.8, 0.65, -1, -0.32, channel(0.8, 0.6)),
    round(-17, 5.8, 0, -1, 0, channel(0.4, 0.4)),
  ],
};
const inwards: Section = {
  name: "way in",
  color: "yellow",
  steps: 2,
  stations: [
    orange.stations.at(-1)!,
    round(-30, 5.75, 0, -1, 0, { lips: [0.4, 0.4] }),
    spot([3.2, -3.5], [-1, 0], { lips: [0.4, 0.4] }),
    spot([1.6, -3.37, 0.02], [-1, 0], { lips: [0.4, 0.4] }),
    // It meets the lane from the second notch squarely, from the side.
    spot([0.23, -3.62, 0.06], [-0.817, -0.576], { lips: [0.4, 0.4] }),
  ],
};

// --- Second run ---

/** Towards the two lime walls, which face the player as much as each other. */
const LEFTWARD = [-0.85, 0.527] as const;
const RIGHTWARD = [0.85, 0.527] as const;

const startTwo: Section = {
  name: "purple start",
  color: "purple",
  steps: 1,
  stations: [
    spot([0, -8.45], [0, 1], { lips: [0.35, 0.35] }),
    spot([0, -6.6], [0, 1], { lips: [0.4, 0.4] }),
    spot([-0.05, -5.1], [-0.05, 1], { lips: [0.4, 0] }),
    spot([-1.25, -3.55], [-1, 0], { lips: [0.4, 0] }),
  ],
};
const hoopLane: Section = {
  name: "hoop lane",
  color: "yellow",
  steps: 1,
  stations: [
    startTwo.stations.at(-1)!,
    spot([-1.55, -3.55], [-1, 0.02], { lips: [0.4, 0.4] }),
    spot([-2.75, -3.3], [LEFTWARD[0], LEFTWARD[1]], { lips: [0.4, 0.4] }),
  ],
};

/** A lime band that curls up from a lane into a wall, on which the way goes on to one side and ends above a dish. */
function wallTo([hx, hf]: readonly [number, number], from: Station, side: 1 | -1, rise: number) {
  const facing = at(-hx, -hf);
  const [x, f] = [from.at.x, -from.at.z];
  // Along the wall, level.
  const [tx, tf] = [hf * side, -hx * side];
  const R = 1.5;
  const [wx, wf] = [x + hx * R, f + hf * R];
  const lips = { lips: [0.4, 0.4] as const, up: facing };
  const top = R + rise + 1.1;
  const stations = [
    from,
    spot([x + hx * R * 0.707, f + hf * R * 0.707, R * 0.293], [hx, hf, 1], { ...lips, up: at(-hx, -hf, 1) }),
    spot([wx, wf, R], [0, 0, 1], lips),
    ...(rise > 0 ? [spot([wx, wf, R + rise], [0, 0, 1], lips)] : []),
    spot([wx + tx * 1.1, wf + tf * 1.1, top], [tx, tf, 0], lips),
    spot([wx + tx * 1.45, wf + tf * 1.45, top], [tx, tf, 0], lips),
  ];
  const reach = 1.45 + 1.2;
  /** The middle of the dish's floor, lower than the band as the marble then feels it. */
  const dish: Triple = [wx + tx * reach + hx * 0.62, wf + tf * reach + hf * 0.62, top];
  return { stations, dish, facing, along: [tx, tf] as const };
}

const left = wallTo(LEFTWARD, hoopLane.stations.at(-1)!, 1, 0);
const leftWall: Section = { name: "left wall", color: "lime", steps: 1, stations: left.stations };
const leftDish: Section = {
  name: "left dish",
  color: "purple",
  steps: 1,
  stations: [spot(left.dish, [0, 0, -1], { up: left.facing })],
  form: { kind: "dish", radius: 1.35, wall: 0.5, gaps: [{ at: 0, wide: 84 }] },
};
/** Down out of the left dish: its floor, a wall, bends back into a floor. */
const [cx, cf, cy] = left.dish as [number, number, number];
const [bx, bf] = [cx + LEFTWARD[0] * 0.05, cf + LEFTWARD[1] * 0.05];
const BEND = cy - 1.52;
const chute: Section = {
  name: "left chute",
  color: "lime",
  steps: 1,
  stations: [
    spot([bx, bf, BEND], [0, 0, -1], { up: left.facing, lips: [0.4, 0.4] }),
    spot([bx - LEFTWARD[0] * BEND * 0.293, bf - LEFTWARD[1] * BEND * 0.293, BEND * 0.293], [-LEFTWARD[0], -LEFTWARD[1], -1], { up: at(-LEFTWARD[0], -LEFTWARD[1], 1), lips: [0.4, 0.4] }),
    spot([bx - LEFTWARD[0] * BEND, bf - LEFTWARD[1] * BEND], [-LEFTWARD[0], -LEFTWARD[1]], { lips: [0.4, 0.4] }),
  ],
};
const toothed: Section = {
  name: "toothed lane",
  color: "yellow",
  steps: 2,
  stations: [
    chute.stations.at(-1)!,
    spot([-0.9, -1.05], [1, 0], { lips: [0.25, 0.4] }),
    spot([1.3, -1.05], [1, 0], { lips: [0.25, 0.4] }),
    spot([2, -0.85], [RIGHTWARD[0], RIGHTWARD[1]], { lips: [0.4, 0.4] }),
  ],
};
const right = wallTo(RIGHTWARD, toothed.stations.at(-1)!, 1, 0.9);
const rightWall: Section = { name: "right wall", color: "lime", steps: 1, stations: right.stations };
/** Out of the right dish: onwards along the wall and down. */
const [ox, of, oy] = [right.along[0] * 0.75, right.along[1] * 0.75, -0.66] as const;
const rightDish: Section = {
  name: "right dish",
  color: "purple",
  steps: 1,
  stations: [spot(right.dish, [ox, of, oy], { up: right.facing })],
  form: { kind: "dish", radius: 1.35, wall: 0.5, gaps: [{ at: 0, wide: 104 }] },
};
const [dx, df, dy] = right.dish as [number, number, number];
const strap: Section = {
  name: "strap",
  color: "lime",
  steps: 1,
  stations: [
    spot([dx + ox * 1.52 + RIGHTWARD[0] * 0.08, df + of * 1.52 + RIGHTWARD[1] * 0.08, dy + oy * 1.52], [ox, of, oy], { up: right.facing, lips: [0.5, 0.25], width: 1.7 }),
    spot([5.75, -4.3, 1.78], [-0.25, -1, -0.15], { lips: [1, 0.4], width: 1.6 }),
    spot([4.55, -5.35, 1.58], [-0.9, -0.45, -0.1], { lips: [0.9, 0.4] }),
  ],
};

// --- Third run ---

const startThree: Section = {
  name: "third start",
  color: "yellow",
  steps: 1,
  stations: [
    spot([NOTCH, -8.45], [0, 1]),
    spot([NOTCH, -7.2], [0, 1]),
    spot([3.1, -6.2], [1, 0.05]),
    round(-46, RIM, 0, 1, 0, { lips: [0.35, 0.8] }),
    round(-30, RIM, 0, 1, 0, { lips: [0.35, 0.8] }),
  ],
};
/** Middle of the orange rings. */
const RINGS = [0, 4.3] as const;
const ringRadius = (turns: number) => 2.65 - 0.62 * turns;
/** How far they go down in each turn: enough for the marble to pass under the one above. */
const PITCH = 2.05;
const ringHeight = (turns: number) => -PITCH * Math.max(0, turns - 0.16);
const ringSpot = (turns: number, extra: Partial<Station> = {}): Station => {
  const a = radians(90 + 360 * turns);
  const r = ringRadius(turns);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const drop = turns < 0.14 ? 0 : -PITCH / (2 * Math.PI * r);
  return spot([RINGS[0] + r * c, RINGS[1] + r * s, ringHeight(turns)], [-s, c, drop], { width: 1.3, lips: [0.3, 0.5], ...extra });
};
const rimRight: Section = {
  name: "right rim",
  color: "yellow",
  steps: 5,
  stations: [
    startThree.stations.at(-1)!,
    round(-15, RIM, 0, 1),
    round(0, RIM, 0, 1),
    round(20, RIM, 0, 1),
    round(38, RIM - 0.05, 0, 1),
    spot([3, 6.75], [-1, 0.28]),
    ringSpot(0),
  ],
};
const TURNS = 2.5;
const rings: Section = {
  name: "orange rings",
  color: "orange",
  steps: 8,
  stations: Array.from({ length: Math.round(TURNS * 8) + 1 }, (_, i) => ringSpot(i / 8)),
};
const last = rings.stations.at(-1)!;
/** A round cup at the end of the last ring, which leaves it straight on. */
const CUP = 1.1;
const [ex, ef, ey] = [last.at.x + 2.2, -last.at.z, last.at.y - 0.42] as const;
const finish: Section = {
  name: "finish",
  color: "purple",
  steps: 1,
  finish: true,
  stations: [
    last,
    spot([ex - 1, ef, ey + 0.02], [1, 0, -0.06], { width: 2 * CUP, lips: [0.7, 0.7] }),
    spot([ex, ef, ey], [1, 0, 0], { width: 2 * CUP, lips: [0.7, 0.7] }),
    // On under where the marble settles, against the cup's round wall.
    spot([ex + 0.68, ef, ey], [1, 0, 0], { width: 1.3, lips: [0, 0] }),
  ],
  mouldings: [
    plate({ ...level, at: at(ex, ef, ey - 0.02) }, "purple", [...arc(0, 0, CUP + 0.15, -90, 90)], [], 0.3),
    fence({ ...level, at: at(ex, ef, ey) }, "purple", arc(0, 0, CUP + 0.075, -92, 92), 0.7, 0.15),
  ],
};

// --- The plate and what stands on it ---

/** The room for the orange rings, a little wider than they are, and in front of them the slot along the toothed lane. */
const wellEdge = (from: number, to: number): Flat[] =>
  Array.from({ length: 17 }, (_, i): Flat => {
    const turns = from + ((to - from) * i) / 16;
    const [a, r] = [radians(90 + 360 * turns), ringRadius(turns) + 0.95];
    return [RINGS[0] + r * Math.cos(a), RINGS[1] + r * Math.sin(a)];
  });
const well: Flat[] = [...wellEdge(0.1, 0.38), [-1.7, 0.02], [1.5, 0.02], ...wellEdge(0.62, 0.9), ...arc(...RINGS, 1.75, 58, 122)];
/** Openings on both sides of the rings, bounded by a circle around the plate's middle and one around theirs. */
const besideLeft: Flat[] = [...arc(0, 0, 6.3, 131, 171), ...arc(...RINGS, 3.95, 230, 172)];
const besideRight: Flat[] = [...arc(0, 0, 4.75, 6, 32), ...arc(...RINGS, 3.95, 333, 300)];
/** Part of a wide ring around the plate's middle. */
const sector = (inner: number, outer: number, from: number, to: number): Flat[] => [...arc(0, 0, outer, from, to), ...arc(0, 0, inner, to, from)];
/** The outline of a drop: a round end, and a tail that runs out to a point. */
function teardrop(x: number, f: number, r: number, [tx, tf]: Flat): Flat[] {
  const tail = Math.atan2(tf - f, tx - x) * (180 / Math.PI);
  return [[tx, tf], ...arc(x, f, r, tail + 78, tail + 282)];
}
/** A drop-shaped island: a hole with a thin wall around it. */
const drops = [
  { hole: teardrop(-1.62, -4.95, 0.3, [-3.7, -4.75]), wall: teardrop(-1.62, -4.95, 0.42, [-4, -4.74]) },
  { hole: teardrop(1.7, -4.95, 0.3, [3.7, -4.75]), wall: teardrop(1.7, -4.95, 0.42, [4, -4.74]) },
];

const holes = [
  well,
  besideLeft,
  besideRight,
  sector(6.65, 7.95, 131, 171),
  sector(5.1, 6.45, 188, 213),
  thickened([[-1.5, -2.3], [2.9, -2.3]], 0.42),
  ...drops.map(({ hole }) => hole),
];
const basePlate = plate(onPlate, "yellow", arc(0, 0, 8.7, 0, 360, 120).slice(0, -1), holes);
const dropWalls = drops.map(({ wall }) => fence(onPlate, "yellow", [...wall, wall[0]!], 0.35, 0.14));

const pins = [28, 152, 207, 333].map((degrees): Moulding => {
  const out = at(Math.cos(radians(degrees)), Math.sin(radians(degrees)));
  return plate({ at: at(0, 0, 0.2), heading: out, up: UP }, "yellow", [[-0.42, 8.5], [0.42, 8.5], [0.42, 9.93], [-0.42, 9.93]], [], 0.7);
});

/** The teeth along the slot. */
const teeth = plate(
  { ...level, at: at(0, 0, 0.22) },
  "yellow",
  [[-1.3, -0.24], [1.3, -0.24], ...Array.from({ length: 7 }, (_, i): Flat[] => [[1.3 - i * 0.4, -0.1], [1.1 - i * 0.4, 0.08]]).flat().slice(0, -1)],
  [],
  0.4,
);

// The start block: three troughs side by side, with their numbers on the front.
const FRONT = -8.86;
const forwards: Plane = { at: at(0, FRONT), heading: UP, up: at(0, -1) };
const troughs = ([[-NOTCH, "yellow"], [0, "purple"], [NOTCH, "yellow"]] as const).flatMap(([x, color]): Moulding[] => {
  const half = x === 0 ? 0.89 : 0.9;
  const [from, to] = [x - half, x + half];
  const profile = (floor: number, top: number, wide: number): Flat[] => [
    [from, -1.05], [to, -1.05], [to, top], [x + wide + 0.08, top], [x + wide, top - 0.12],
    [x + wide, floor + 0.12], [x + wide - 0.12, floor], [x - wide + 0.12, floor], [x - wide, floor + 0.12],
    [x - wide, top - 0.12], [x - wide - 0.08, top], [from, top],
  ];
  return [
    // The front wall dips in the middle; behind it are the sides, with the lane between them.
    plate(forwards, color, profile(0.42, 0.95, 0.5), [], 0.36),
    plate({ ...forwards, at: at(0, FRONT + 0.36) }, color, profile(-0.06, 0.95, 0.69), [], 1.3),
  ];
});
const NUMBERS: Record<string, Flat[][]> = {
  1: [[[-0.09, 0.11], [0.03, 0.2], [0.03, -0.2]]],
  2: [[[-0.12, 0.1], [-0.06, 0.19], [0.05, 0.19], [0.12, 0.1], [0.09, 0], [-0.13, -0.2], [0.14, -0.2]]],
  3: [[[-0.12, 0.19], [0.12, 0.19], [0, 0.03], [0.1, -0.02], [0.13, -0.11], [0.06, -0.2], [-0.05, -0.21], [-0.13, -0.15]]],
  S: [[[0.13, 0.15], [0.05, 0.2], [-0.07, 0.19], [-0.13, 0.11], [-0.06, 0.02], [0.07, -0.02], [0.13, -0.11], [0.06, -0.19], [-0.06, -0.2], [-0.14, -0.15]]],
  T: [[[-0.16, 0.2], [0.16, 0.2]], [[0, 0.2], [0, -0.2]]],
  A: [[[-0.16, -0.2], [0, 0.2], [0.16, -0.2]], [[-0.09, -0.07], [0.09, -0.07]]],
  R: [[[-0.12, -0.2], [-0.12, 0.2], [0.07, 0.2], [0.13, 0.1], [0.06, 0], [-0.1, 0]], [[0, 0], [0.13, -0.2]]],
};
const print = (sign: string, x: number, y: number, color: Moulding["color"], size = 1): Moulding[] =>
  NUMBERS[sign]!.map((path) =>
    plate({ ...forwards, at: at(0, FRONT - 0.03) }, color, thickened(path.map(([a, b]): Flat => [x + a * size, y + b * size]), 0.075 * size), [], 0.08),
  );
const badge = (sign: string, x: number, color: Moulding["color"]): Moulding[] => [
  plate({ ...forwards, at: at(0, FRONT - 0.03) }, color, circle(x, 0.02, 0.35), [circle(x, 0.02, 0.29)], 0.08),
  ...print(sign, x, 0.02, color),
];
const block: Moulding[] = [
  ...troughs,
  ...badge("1", -NOTCH, "purple"),
  ...badge("2", 0, "yellow"),
  ...badge("3", NOTCH, "purple"),
  ...[..."START"].flatMap((letter, i) => print(letter, (i - 2) * 0.5, -0.62, i > 0 && i < 4 ? "yellow" : "purple")),
];

/** The lips of the lane from the second notch on the side where the way in meets it, which leave room for that. */
const bend = sweep(startTwo.stations.slice(2)).map(({ at, right }): Flat => [at.x + right.x * 0.83, -at.z - right.z * 0.83]);
const besideMouth = [bend.slice(0, Math.round(bend.length * 0.2)), bend.slice(Math.round(bend.length * 0.84))].map((edge, i) =>
  fence(onPlate, "purple", i === 0 ? [[bend[0]![0], bend[0]![1] - 0.9], ...edge] : [...edge, [-1.6, -2.72]], 0.4, 0.15),
);

/** A lug beside a lane, with a rivet through it. */
const lug = (x: number, f: number, along: Flat, color: Moulding["color"], y = 0.05): Moulding[] => [
  plate({ ...level, at: at(0, 0, y) }, color, thickened([[x - along[0] * 0.3, f - along[1] * 0.3], [x + along[0] * 0.3, f + along[1] * 0.3]], 0.56), [], 0.25),
  rivet(at(x, f, y), UP, 0.19),
];
/** A pair of them, one on each side of a lane that starts at a station. */
const lugs = ({ at: { x, z }, heading }: Station, color: Moulding["color"], out = 1.1): Moulding[] => {
  const size = Math.hypot(heading.x, heading.z);
  const [ax, af] = [-heading.z / size, -heading.x / size];
  return [1, -1].flatMap((side) => lug(x + ax * out * side, -z + af * out * side, [ax, af], color));
};
const hoop = tube(at(-1.57, -3.5, 0.82), at(-1, 0.05), "purple", 1.1, 1.27, 0.35);

/** Posts that hold the orange channel at its outer wall. */
const posts = [126, 73].map((degrees): Support => {
  const [c, s] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  const r = degrees === 126 ? 8.5 : 8.45;
  const post = (y: number) => spot([r * c, r * s, y], [0, 0, 1], { up: at(c, s), width: 0.5, thickness: 0.2 });
  return { stations: [post(-0.2), post(3.1)].map(({ lips: _, ...rest }) => rest), color: "orange" };
});
/** Ribs down the outside of the rings, which hang by them from the plate. */
const ribs = [0.25, 0.75].map((turns): Support => {
  const a = radians(90 + 360 * turns);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const point = (t: number) => {
    const r = ringRadius(t) + 0.92;
    return spot([RINGS[0] + r * c, RINGS[1] + r * s, ringHeight(t) - 0.1], [-0.62 * c, -0.62 * s, -PITCH], { up: at(c, s, -0.37), width: 0.45, thickness: 0.18 });
  };
  return { stations: [point(turns - 0.02), point(turns + 1), point(turns + 2 - (turns > 0.5 ? 0.98 : 0) + 0.03)].map(({ lips: _, ...rest }) => rest), color: "orange" };
});

const notchRest = (section: Section): Vec3 => restingOn({ ...section.stations[0]!, at: { ...section.stations[0]!.at, z: 7.99 } });
const opening = fromRotationVector({ x: radians(35), y: 0, z: 0 });
const route: Section[] = [
  { ...rimLeft, mouldings: [basePlate, ...dropWalls, ...pins, ...block, ...[-3.55, 3.55].map((x) => rivet(at(x, -7.6, PLATE), UP))] },
  { ...orange, supports: posts },
  inwards,
  startTwo,
  { ...hoopLane, mouldings: [hoop, ...besideMouth] },
  { ...leftWall, mouldings: lugs(leftWall.stations[0]!, "lime") },
  leftDish,
  chute,
  { ...toothed, mouldings: [teeth] },
  { ...rightWall, mouldings: lugs(rightWall.stations[0]!, "lime") },
  rightDish,
  strap,
  startThree,
  rimRight,
  { ...rings, supports: ribs },
  finish,
];
const stepOf = (name: string) => 1 + route.slice(0, route.findIndex((section) => section.name === name)).reduce((sum, { steps }) => sum + steps, 0);

export const ball: Track = {
  start: notchRest(rimLeft),
  opening,
  later: [startTwo, startThree].map((section) => ({ step: stepOf(section.name), start: notchRest(section), opening })),
  ring: "purple",
  sections: route,
};
