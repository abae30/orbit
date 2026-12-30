import { type Quat, type Vec3, add, cross, fromRotationVector, scale, unit } from "../../simulation/vector";
import type { Edges, Section, Station, Track } from "../index";
import { type Flat, type Moulding, type Plane, arc, fence, plate, rivet, slot, thickened, tube } from "../mouldings";

export const name = "Both sides";

/**
 * One plate with a route on both its faces. Start 1 goes around the top. Start 2 goes down
 * through the plate, up a wall and on along its underside, with the maze ball turned over, and
 * by another wall back to the top. Start 3 climbs a wall and crosses over it all.
 *
 * Places are given from above: x to the right, y away from the player, and height over the plate.
 */
const DEGREE = Math.PI / 180;
type Three = readonly [x: number, y: number, height: number];
const place = ([x, y, height]: Three): Vec3 => ({ x, y: height, z: -y });

const UP: Three = [0, 0, 1];
const DOWN: Three = [0, 0, -1];
/** The height of the lanes that hang face down beneath the plate, whose own underside is at -0.28. */
const UNDER = -0.32;
/** The height of the lowest lanes, from which walls lead up to the underside. */
const LOW = -3.5;

type Extra = Partial<Pick<Station, "width" | "lips" | "thickness" | "rolling">>;
const at = (where: Three, heading: Three, up: Three = UP, extra: Extra = {}): Station => ({
  at: place(where),
  heading: place(heading),
  up: place(up),
  width: 1.5,
  rim: 0,
  lips: [0.35, 0.35],
  thickness: 0.2,
  ...extra,
});

/** Stations along part of a circle around the ball's upright axis, by degrees from the right. `sketch` gives each its height, radius and the rest. */
function around(from: number, to: number, count: number, sketch: (degrees: number, share: number) => { radius: number; height: number; up?: Three } & Extra): Station[] {
  const spot = (share: number): Three => {
    const degrees = from + (to - from) * share;
    const { radius, height } = sketch(degrees, share);
    return [radius * Math.cos(degrees * DEGREE), radius * Math.sin(degrees * DEGREE), height];
  };
  return Array.from({ length: count + 1 }, (_, i) => {
    const share = i / count;
    const [a, b] = [spot(share - 0.01), spot(share + 0.01)];
    const { radius: _r, height: _h, up = UP, ...extra } = sketch(from + (to - from) * share, share);
    return at(spot(share), [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up, extra);
  });
}

/** From a station up a wall and over, until the track faces the other way, `radius` being half of what lies between. */
function over(from: Station, radius: number, aside: number, turn = 180, count = 4, lips: Edges = from.lips!): Station[] {
  const [ahead, up] = [unit(from.heading), unit(from.up)];
  const right = cross(ahead, up);
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = ((turn * i) / count) * DEGREE;
    const share = i / count;
    const drift = share * share * (3 - 2 * share);
    const lean = (6 * share * (1 - share) * aside) / ((turn * DEGREE) * radius);
    return {
      ...from,
      at: add(from.at, add(add(scale(ahead, radius * Math.sin(a)), scale(up, radius * (1 - Math.cos(a)))), scale(right, aside * drift))),
      heading: add(add(scale(ahead, Math.cos(a)), scale(up, Math.sin(a))), scale(right, lean)),
      up: add(scale(up, Math.cos(a)), scale(ahead, -Math.sin(a))),
      rolling: scale(add(scale(up, -Math.sin(a)), scale(ahead, -Math.cos(a))), 1 / radius),
      lips,
    };
  });
}

const level: Plane = { at: { x: 0, y: 0, z: 0 }, heading: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };
const raised = (height: number): Plane => ({ ...level, at: { x: 0, y: height, z: 0 } });

/** An upright bar of plastic between two heights. */
const post = (x: number, y: number, from: number, to: number, color: Moulding["color"], long = 0.9, wide = 0.4, turned = 0): Moulding => {
  const [c, s] = [Math.cos(turned * DEGREE) * (long - wide) / 2, Math.sin(turned * DEGREE) * (long - wide) / 2];
  return plate(raised(to), color, thickened([[x - c, y - s], [x + c, y + s]], wide), [], to - from);
};
/** Two rivets side by side. */
const pair = (x: number, y: number, height: number, apart: number, turned: number, up: Vec3 = level.up): Moulding[] =>
  [-0.5, 0.5].map((side) =>
    rivet(place([x + side * apart * Math.cos(turned * DEGREE), y + side * apart * Math.sin(turned * DEGREE), height]), up, 0.2),
  );

// ---- The start block: three notches side by side at the front rim.

const NOTCHES = [-1.95, 0, 1.95] as const;
/** The inside of the notches' outer end. */
const BACK = -8.5;
const FRONT = -9.05;
const HIGH = 0.85;

function notch(x: number, color: "yellow" | "purple", ink: "yellow" | "purple", strokes: readonly (readonly Flat[])[]): Moulding[] {
  const [half, inner, mouth] = [0.965, 0.71, -7.3];
  const outline: Flat[] = [
    [x - half, FRONT], [x + half, FRONT], [x + half, mouth], [x + inner, mouth],
    ...arc(x, BACK + inner, inner, 0, -180, 12),
    [x - inner, mouth], [x - half, mouth],
  ];
  // Its number stands on the outer face, towards the player.
  const face: Plane = { at: place([x, FRONT, 0.4]), heading: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } };
  return [plate(raised(HIGH), color, outline, [], HIGH + 0.26), ...strokes.map((stroke) => fence(face, ink, stroke, 0.03, 0.09))];
}
const block: Moulding[] = [
  ...notch(NOTCHES[0], "yellow", "purple", [[[-0.12, 0.16], [0, 0.25], [0, -0.25]]]),
  ...notch(NOTCHES[1], "purple", "yellow", [[[-0.15, 0.13], [-0.08, 0.23], [0.06, 0.24], [0.15, 0.13], [0.1, 0], [-0.15, -0.24], [0.17, -0.24]]]),
  ...notch(NOTCHES[2], "yellow", "purple", [[[-0.15, 0.2], [0, 0.25], [0.13, 0.15], [0.02, 0.01], [0.15, -0.12], [0.02, -0.25], [-0.16, -0.19]]]),
];

// ---- Start 1: around the top of the plate.

const RIM = 7;
const startOne: Section = {
  name: "start 1",
  color: "yellow",
  steps: 1,
  stations: [
    at([NOTCHES[0], BACK, 0], [0, 1, 0], UP, { width: 1.3 }),
    at([NOTCHES[0], -7.6, 0], [0, 1, 0], UP, { width: 1.3 }),
    ...around(242, 232, 1, () => ({ radius: RIM, height: 0 })).slice(0, 1),
  ],
};
const rimLane: Section = {
  name: "rim lane",
  color: "yellow",
  steps: 2,
  stations: around(242, 168, 3, () => ({ radius: RIM, height: 0 })),
};
/** Climbs at the left, crosses the back on its side, and comes down at the right. */
const channel: Section = {
  name: "orange channel",
  color: "orange",
  steps: 5,
  stations: around(168, 22, 10, (degrees, share) => {
    const climbed = Math.min(1, Math.min(share, 1 - share) / 0.3);
    const eased = climbed * climbed * (3 - 2 * climbed);
    const lean = 70 * eased * DEGREE;
    const wave = eased * 0.22 * Math.cos(share * 10 * Math.PI);
    return {
      radius: RIM - 0.2 * eased + wave,
      height: 2.7 * eased,
      up: [-Math.sin(lean) * Math.cos(degrees * DEGREE), -Math.sin(lean) * Math.sin(degrees * DEGREE), Math.cos(lean)],
      lips: [0.35 + 0.5 * eased, 0.35 + 0.5 * eased],
    };
  }),
};
const LANE = 0.5;
const straight: Section = {
  name: "toothed lane",
  color: "yellow",
  steps: 3,
  stations: [
    channel.stations.at(-1)!,
    at([6.55, 1.5, 0], [-0.25, -1, 0]),
    at([5.2, LANE, 0], [-1, 0, 0]),
    at([-3, LANE, 0], [-1, 0, 0]),
  ],
};
const bend: Section = {
  name: "bend",
  color: "yellow",
  steps: 2,
  stations: [
    straight.stations.at(-1)!,
    at([-4.75, -1.2, 0], [0, -1, 0]),
    at([-3.3, -3.9, 0], [0.8, -0.6, 0]),
    // A hair higher than the lane it comes out on.
    at([-0.86, -4.75, 0.06], [1, 0, 0]),
  ],
};

// ---- Start 2: down through the plate, and along its underside.

const startTwo: Section = {
  name: "start 2",
  color: "purple",
  steps: 1,
  stations: [
    at([0, BACK, 0], [0, 1, 0], UP, { width: 1.3 }),
    at([0, -6.6, 0], [0, 1, 0], UP, { width: 1.4 }),
    at([0, -5.75, 0], [0, 1, 0], UP, { lips: [0, 0.45] }),
    at([0, -3.9, 0], [0, 1, 0], UP, { lips: [0, 0.45] }),
  ],
};
const chute: Section = {
  name: "chute",
  color: "orange",
  steps: 2,
  stations: [
    startTwo.stations.at(-1)!,
    at([0, -2.9, -0.25], [0, 1, -0.42], UP, { lips: [0.5, 0.5] }),
    at([0, 2.4, -2.95], [0, 1, -0.42], UP, { lips: [0.5, 0.5] }),
    at([0, 3.9, LOW], [0, 1, 0], UP, { lips: [0.5, 0.5] }),
  ],
};
const TALL = (UNDER - LOW) / 2;
const wallOne: Section = { name: "first wall", color: "lime", steps: 2, stations: over(chute.stations.at(-1)!, TALL, -1.2) };
const crossing: Section = {
  name: "under the back",
  color: "yellow",
  steps: 2,
  stations: [
    wallOne.stations.at(-1)!,
    at([-2.6, 2.2, UNDER], [-1, -0.45, 0], DOWN, { lips: [0.4, 0.4] }),
    ...around(172, 180, 1, () => ({ radius: RIM, height: UNDER, up: DOWN, lips: [0.4, 0.4] })).slice(0, 1),
  ],
};
const underRim: Section = {
  name: "under the rim",
  color: "yellow",
  steps: 5,
  stations: around(172, 368, 7, () => ({ radius: RIM, height: UNDER, up: DOWN, lips: [0.4, 0.4] })),
};
const wallTwo: Section = { name: "second wall", color: "lime", steps: 2, stations: over(underRim.stations.at(-1)!, TALL, -1.2, 180, 4, [0.5, 0.5]) };
const ramp: Section = {
  name: "way back up",
  color: "orange",
  steps: 2,
  stations: [
    wallTwo.stations.at(-1)!,
    at([5.15, -1.2, -2.6], [-0.25, -1, 0.42], UP, { lips: [0.5, 0.5] }),
    at([4.2, -3.7, -1.1], [-0.6, -0.8, 0.5], UP, { lips: [0.5, 0.5] }),
    at([2.81, -4.95, 0.06], [-1, -0.1, 0], UP, { lips: [0.5, 0.5] }),
  ],
};

// ---- Start 3: up a wall and over the top.

const startThree: Section = {
  name: "start 3",
  color: "yellow",
  steps: 1,
  stations: [
    at([NOTCHES[2], BACK, 0], [0, 1, 0], UP, { width: 1.3 }),
    at([NOTCHES[2], -6.6, 0], [0, 1, 0], UP, { width: 1.4 }),
    at([NOTCHES[2], -5.9, 0], [0, 1, 0], UP, { lips: [0.45, 0] }),
    at([NOTCHES[2], -4, 0], [0, 1, 0], UP, { lips: [0.45, 0] }),
  ],
};
const DEEP = { lips: [0.85, 0.85] } as const;
const wall = over(startThree.stations.at(-1)!, 1.7, 0, 90, 2, [0.5, 0.5]);
const FACE = -2.3;
const TOWARDS: Three = [0, -1, 0];
const strap: Section = {
  name: "tall strap",
  color: "lime",
  steps: 4,
  stations: [
    ...wall,
    at([NOTCHES[2], FACE, 3.2], [0, 0, 1], TOWARDS, DEEP),
    at([0.2, FACE, 5], [-1, 0, 0], TOWARDS, DEEP),
    at([-2.6, FACE, 4.7], [-1, 0, -0.25], TOWARDS, DEEP),
  ],
};
const dish: Section = {
  name: "dish",
  color: "purple",
  steps: 1,
  stations: [at([-4.1, -2.1, 2.7], [0.1, 1, 0])],
  form: { kind: "dish", radius: 1.6, wall: 0.7, gaps: [{ at: 0, wide: 44 }] },
};
const THIN = { width: 0.42, lips: [0.2, 0.2] } as const;
const rail: Section = {
  name: "thin rail",
  color: "purple",
  steps: 3,
  stations: [
    at([-3.95, -0.5, 2.45], [0.1, 1, 0], UP, THIN),
    at([-2.6, 2.7, 2.4], [0.75, 0.65, 0], UP, THIN),
    at([0.6, 3.6, 2.3], [1, -0.05, 0], UP, THIN),
    at([2.6, 3, 2.2], [0.9, -0.45, 0], UP, THIN),
  ],
};
const finish: Section = {
  name: "finish",
  color: "orange",
  steps: 1,
  finish: true,
  stations: [
    at([2.5, 3.05, 1.6], [0.9, -0.45, 0], UP, { width: 1.9, lips: [0.8, 0.8] }),
    at([4.5, 2.05, 1.6], [0.9, -0.45, 0], UP, { width: 1.9, lips: [0.8, 0.8] }),
  ],
};

// ---- The plate itself, and what holds things to it.

const pin = (degrees: number): Moulding[] => {
  const [c, s] = [Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE)];
  const from = 8;
  const bar: Flat[] = [[-0.4, from], [0.4, from], [0.4, 9.98], [-0.4, 9.98]];
  const turned = bar.map(([across, out]): Flat => [out * c - across * s, out * s + across * c]);
  return [plate(raised(0.2), "yellow", turned, [], 0.5)];
};
const teeth: Flat[] = Array.from({ length: 12 }, (_, i) => i).flatMap((i): Flat[] => [
  [2.6 - i * 0.5, LANE + 1.02],
  [2.35 - i * 0.5, LANE + 1.27],
]);
straight.mouldings = [
  plate(raised(-0.02), "yellow", arc(0, 0, 8.05, 0, 360).slice(0, -1), [
    // Down the middle for the chute.
    thickened([[0, -2.75], [0, -1.6]], 2.3),
    slot(0, 0, 4.75, 2.3, 303, 338),
    // The open back.
    [...arc(0, 0, 5.9, 22, 158), ...arc(0, 0, 3.2, 142, 38)],
    slot(0, 0, 5.45, 0.55, 192, 226),
    [[-3.6, -1.1], [-1.75, -1.1], [-1.75, -2.6], [-2.4, -3.2], [-3.3, -2.7]],
  ]),
  fence(level, "yellow", teeth, 0.3, 0.14),
  ...[35, 145, 205, 335].flatMap(pin),
  ...block,
];

export const ball: Track = {
  start: place([NOTCHES[0], BACK + 0.55, 0.5]),
  opening: tipped(),
  later: [
    { step: 14, start: place([NOTCHES[1], BACK + 0.55, 0.5]), opening: tipped() },
    { step: 30, start: place([NOTCHES[2], BACK + 0.55, 0.5]), opening: tipped() },
  ],
  ring: "purple",
  sections: [
    startOne, rimLane, channel, straight, bend,
    startTwo, chute, wallOne, crossing, underRim, wallTwo, ramp,
    startThree, strap, dish, rail, finish,
  ],
};

/** Held as in the hand, with the front down, so that the plate is seen from above. */
function tipped(): Quat {
  return fromRotationVector({ x: 32 * DEGREE, y: 0, z: 0 });
}
void [tube, pair, post];
