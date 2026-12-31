import { type Vec3, add, cross, dot, fromRotationVector, length, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Section, type Station, type Track, type TrackColor, restingOn } from "../index";
import { type Flat, type Moulding, type Plane, arc, circle, fence, plate, rivet, tube } from "../mouldings";

export const name = "The outer rail";

/**
 * Three loops that all begin at the start block in front: around the plate's rim and up on its
 * side; over the top by the tall strap and around the shell on the thin rail; and by the cup and
 * the chain of discs down the rainbow to the finish in its middle.
 *
 * Angles around the ball are in degrees, seen from above: 0 is to the right, 90 at the back,
 * 180 to the left, and -90 or 270 in front. Heights are above the plate.
 */
const DEGREE = Math.PI / 180;
const UP: Vec3 = { x: 0, y: 1, z: 0 };
const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const outwards = (angle: number) => vec(Math.cos(angle * DEGREE), 0, -Math.sin(angle * DEGREE));
/** The way that angles go down: clockwise from above. */
const clockwise = (angle: number) => vec(Math.sin(angle * DEGREE), 0, Math.cos(angle * DEGREE));
const around = (radius: number, angle: number, y: number): Vec3 => ({ ...scale(outwards(angle), radius), y });
const mix = (...parts: [Vec3, number][]) => unit(parts.reduce((sum, [v, by]) => add(sum, scale(v, by)), vec(0, 0, 0)));

const track = (at: Vec3, heading: Vec3, { up = UP, width = 1.4, lips = [0.35, 0.35] as Edges } = {}): Station => ({
  at,
  heading: unit(heading),
  up: unit(up),
  width,
  rim: 0,
  lips,
});

/** Lets the floor roll over evenly from station to station. */
const smooth = (stations: readonly Station[]): Station[] =>
  stations.map((station, i) => {
    const [before, after] = [stations[i - 1], stations[i + 1]];
    if (!before || !after) return station;
    const apart = length(subtract(station.at, before.at)) + length(subtract(after.at, station.at));
    return { ...station, rolling: scale(subtract(after.up, before.up), 1 / apart) };
  });

/** A block standing on end: an outline seen from above, x to the right and y to the back, from its top down. */
const level = (y: number): Plane => ({ at: vec(0, y, 0), heading: vec(0, 0, -1), up: UP });
const box = (x: number, from: number, to: number, wide: number): Flat[] => [
  [x - wide / 2, from],
  [x + wide / 2, from],
  [x + wide / 2, to],
  [x - wide / 2, to],
];

/** Two riveted lugs beside a lane, as where parts of different colors are fastened together. */
function fastened(station: Station, color: TrackColor): Moulding[] {
  const up = unit(subtract(station.up, scale(station.heading, dot(station.up, station.heading))));
  const right = cross(station.heading, up);
  return [-1, 1].flatMap((side) => {
    const at = add(station.at, add(scale(right, side * (station.width / 2 + 0.42)), scale(up, 0.05)));
    const plane: Plane = { at, heading: station.heading, up };
    return [plate(plane, color, circle(0, 0, 0.36), [], 0.3), rivet(at, up, 0.21)];
  });
}

/** Closes a lane off across its end, standing a little beyond the station. */
function stop(station: Station, color: TrackColor, height: number, beyond = 0.05): Moulding {
  const half = station.width / 2 + 0.08;
  return fence({ ...station, at: add(station.at, scale(station.heading, beyond)) }, color, [[-half, 0], [half, 0]], height, 0.16);
}

const FLOOR = 0.04;
const PLATE = 8.7;
const RIM = 7.5;

// ---- The first loop: along the rim, on its side over the right, and back across the middle.

const NOTCH = { y: 0.35, z: 7.8, width: 1.15, lips: [0.5, 0.5] as Edges };
const notch = (x: number, z = NOTCH.z) => track(vec(x, NOTCH.y, z), vec(0, 0, -1), NOTCH);

const rim = (angle: number, extra: Parameters<typeof track>[2] = {}) => track(around(RIM, angle, FLOOR), clockwise(angle), extra);
const rimLane: Section = {
  name: "rim lane",
  color: "yellow",
  steps: 4,
  stations: [
    notch(-1.75),
    notch(-1.75, 6.9),
    track(vec(-3.5, FLOOR, 5.45), vec(-1, 0, -0.35)),
    rim(210),
    rim(180),
    rim(150),
    rim(122),
  ],
};
/** The lane stands up until its floor is a wall. */
const onEdge: Section = {
  name: "lane on its side",
  color: "lime",
  steps: 3,
  stations: smooth([
    rimLane.stations.at(-1)!,
    track(around(7.85, 98, 0.5), clockwise(98), { up: mix([UP, 1], [outwards(98), -0.9]) }),
    track(around(8.1, 76, 0.95), clockwise(76), { up: scale(outwards(76), -1) }),
    track(around(8.1, 52, 0.95), clockwise(52), { up: scale(outwards(52), -1) }),
    track(around(7.85, 30, 0.5), clockwise(30), { up: mix([UP, 1], [outwards(30), -0.9]) }),
    rim(8),
  ]),
  mouldings: fastened(rim(120), "lime"),
};
const crossing: Section = {
  name: "lane across the middle",
  color: "yellow",
  steps: 2,
  stations: [
    onEdge.stations.at(-1)!,
    track(vec(5.5, FLOOR, 0.6), vec(-1, 0, 0.05)),
    track(vec(1.8, FLOOR, 0.6), vec(-1, 0, 0)),
    track(vec(-1.9, FLOOR, 0.6), vec(-1, 0, 0)),
  ],
};
const DISH = vec(0.2, 0.06, 3.3);
const curl: Section = {
  name: "way into the dish",
  color: "lime",
  steps: 1,
  stations: [
    crossing.stations.at(-1)!,
    track(vec(-3.25, 0.25, 1.95), vec(0, 0, 1), { lips: [0.35, 0.5] }),
    track(vec(-1.9, 0.5, 3.3), vec(1, 0, 0), { lips: [0.35, 0.5] }),
    track(vec(-1.05, 0.5, 3.3), vec(1, 0, 0), { width: 1.2 }),
  ],
  mouldings: fastened(track(vec(-1.55, FLOOR, 0.6), vec(-1, 0, 0)), "lime"),
};
const prongs: Section = {
  name: "start 2",
  color: "purple",
  steps: 0,
  stations: [notch(0), notch(0, 6.6), track(vec(0.1, 0.4, 4.5), vec(0.05, 0, -1), { width: 1.15, lips: [0.4, 0.4] })],
};
const dish: Section = {
  name: "dish",
  color: "purple",
  steps: 1,
  stations: [track(DISH, vec(1, 0, -0.1))],
  form: {
    kind: "dish",
    radius: 1.5,
    wall: 0.5,
    gaps: [
      { at: 0, wide: 58 },
      { at: 90, wide: 58 },
      { at: 180, wide: 60 },
    ],
  },
};

// ---- The second loop: up the wall, over the top and around on the rail.

const STRAP = -27;
const [REACH, TOP] = [7.7, 8.5];
/** The strap goes over the top: so many degrees up from its foot. */
const over = (degrees: number, extra: Parameters<typeof track>[2] = {}) => {
  // Narrower high up, to hide less of what is beneath.
  const [c, s] = [Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE)];
  const out = outwards(STRAP);
  return track(
    { ...scale(out, REACH * c), y: TOP * s },
    add(scale(out, -REACH * s), scale(UP, TOP * c)),
    { up: add(scale(out, -c / REACH), scale(UP, -s / TOP)), width: 1.2, ...extra },
  );
};
/** How the floor curves up into the strap. */
const FOOT = { from: 5.4, radius: 2.1 };
const rise = (degrees: number) => {
  const [c, s] = [Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE)];
  const out = outwards(STRAP);
  return track({ ...scale(out, FOOT.from + FOOT.radius * s), y: FLOOR + FOOT.radius * (1 - c) }, add(scale(out, c), scale(UP, s)), {
    up: add(scale(out, -s), scale(UP, c)),
  });
};
const strapLane: Section = {
  name: "lane to the strap",
  color: "yellow",
  steps: 1,
  stations: [
    track(vec(1.45, FLOOR, 3.2), vec(1, 0, -0.12), { width: 1.3 }),
    track(vec(3.4, FLOOR, 2.65), vec(1, 0, 0)),
    track(around(FOOT.from, STRAP, FLOOR), outwards(STRAP)),
  ],
};
const FAR = STRAP + 180;
const RAIL = { radius: 8.8, y: 2.53, width: 0.42, lips: [0.2, 0.2] as Edges };
const strap: Section = {
  name: "tall strap",
  color: "lime",
  steps: 6,
  stations: smooth([
    strapLane.stations.at(-1)!,
    rise(40),
    rise(75),
    over(28),
    over(45),
    over(65),
    over(90),
    over(115),
    over(140, { lips: [0.35, 0.5] }),
    track(around(7.75, FAR - 5, 3.4), mix([UP, -1], [clockwise(FAR), 0.8], [outwards(FAR), 0.5]), {
      up: mix([outwards(FAR), -1], [UP, 0.45]),
      lips: [0.35, 0.7],
    }),
    track(around(8.6, 128, RAIL.y + 0.12), clockwise(128), { up: mix([UP, 1], [outwards(128), -0.15]), width: 1.15, lips: [0.35, 0.5] }),
  ]),
  mouldings: fastened(strapLane.stations.at(-1)!, "lime"),
};
const railAt = (angle: number, y = RAIL.y) => track(around(RAIL.radius, angle, y), clockwise(angle), RAIL);
const CUP = vec(3.6, 1.5, 4.9);
/** Holds the rail up from the plate's edge. */
const bracket = (angle: number): Moulding[] => {
  const top = around(8.57, angle, RAIL.y - 0.24);
  const plane: Plane = { at: top, heading: outwards(angle), up: UP };
  return [
    plate(plane, "yellow", box(0, -0.12, 0.12, 0.55), [], RAIL.y),
    plate({ ...plane, at: add(top, vec(0, 0.02, 0)) }, "yellow", box(0, -0.14, 0.6, 0.9), [], 0.2),
  ];
};
const rail: Section = {
  name: "thin rail",
  color: "purple",
  steps: 7,
  stations: [
    strap.stations.at(-1)!,
    // Its lips sink before it narrows, or the marble would wedge between them.
    { ...railAt(116, RAIL.y + 0.12), width: 0.85 },
    railAt(86),
    railAt(66),
    railAt(46),
    railAt(16),
    railAt(-8),
    railAt(-30, 2.4),
    track(vec(6.85, 2.05, 5.25), vec(-0.85, -0.15, 0.5), { width: 0.8, lips: [0.35, 0.3] }),
    track(vec(5.5, 1.97, 5.35), vec(-1, 0, -0.18), { width: 1.2 }),
    track(vec(4.75, 1.95, 5.1), vec(-1, 0, -0.3), { width: 1.2 }),
  ],
  mouldings: [...bracket(98), ...bracket(42), ...bracket(-10)],
};

// ---- The third loop: the cup, the chain of discs, and down the rainbow.

const ramp: Section = {
  name: "start 3",
  color: "yellow",
  steps: 0,
  stations: [notch(1.75), notch(1.75, 7.15), track(vec(2.75, 1.8, 5.6), vec(0.6, 0.35, -1), { width: 1.15, lips: [0.4, 0.4] })],
};
const cup: Section = {
  name: "cup",
  color: "purple",
  steps: 1,
  stations: [track(CUP, vec(0, 0, -1))],
  form: {
    kind: "dish",
    radius: 1.25,
    wall: 0.95,
    gaps: [
      { at: 0, wide: 66 },
      { at: 95, wide: 72 },
      { at: 232, wide: 68 },
    ],
  },
};
/** The rainbow's middle, seen from above. */
const EYE = vec(0, 0, -1.4);
const ARCS = [4.5, 3, 1.5] as const;
const bow = (radius: number, angle: number, y: number, extra: Parameters<typeof track>[2] = {}, way = 1): Station =>
  track(add(EYE, around(radius, angle, y)), scale(clockwise(angle), -way), { width: 1.15, ...extra });

/** Round discs in a row, each cut into the next. */
const DISCS = { apart: 1.12, radius: 0.84, links: 4 };
const chain: Section = {
  name: "chain of discs",
  color: "purple",
  steps: 2,
  stations: [
    { ...track(vec(3.6, CUP.y - 0.02, 3.5), vec(0, 0, -1), { width: 1.15, lips: [0.3, 0.3] }), thickness: 0.22 },
    ...Array.from({ length: DISCS.links * 8 + 1 }, (_, i) => {
      const t = i / (DISCS.links * 8);
      const eased = t * t;
      const gone = t * DISCS.links * DISCS.apart;
      const off = Math.abs(((gone + DISCS.apart / 2) % DISCS.apart) - DISCS.apart / 2);
      const width = 2 * Math.sqrt(DISCS.radius ** 2 - off ** 2);
      return track(vec(3.6 + 0.9 * eased, CUP.y - 0.02, 3.05 - gone), vec((0.9 * 2 * t) / (DISCS.links * DISCS.apart), 0, -1), { width, lips: [0.28, 0.28] });
    }),
  ],
};
const START = chain.stations.at(-1)!.at;
const hoop = (on: Station, radius = 0.95): Moulding =>
  tube(subtract(add(on.at, scale(on.up, 0.42)), scale(on.heading, 0.18)), on.heading, "purple", radius, radius + 0.16, 0.36);

/** An arc turns in at its end and lets the marble drop on to the next one, which starts beneath. */
const LANDING = -1.25;
const start = (radius: number, side: number, y: number): Station =>
  track(vec(side * radius, y, -0.62), vec(0, 0, -1), { width: 1.15, lips: side > 0 ? [0.5, 0.35] : [0.35, 0.5] });
const turnIn = (x: number, side: number, y: number): Station =>
  track(vec(side * x, y, LANDING), vec(-side, 0, 0), { width: 1.15, lips: side > 0 ? [0.4, 0.35] : [0.35, 0.4] });
const outer: Section = {
  name: "rainbow, outside",
  color: "orange",
  steps: 3,
  stations: [
    track(vec(START.x, 1.38, START.z + 0.05), vec(0.15, 0, -1), { width: 1.15 }),
    ...[45, 90, 135, 167].map((angle) => bow(ARCS[0], angle, 1.38 - (0.45 * angle) / 180)),
    turnIn(3.62, -1, 0.9),
  ],
};
const middle: Section = {
  name: "rainbow, middle",
  color: "orange",
  steps: 2,
  stations: [
    start(ARCS[1], -1, 0.3),
    ...[180, 135, 90, 45, 17].map((angle) => bow(ARCS[1], angle, 0.3 - (0.33 * (180 - angle)) / 180, {}, -1)),
    turnIn(2.12, 1, -0.05),
  ],
};
const inner: Section = {
  name: "rainbow, inside",
  color: "orange",
  steps: 1,
  stations: [
    start(ARCS[2], 1, -0.65),
    ...[0, 45, 90, 145].map((angle) => bow(ARCS[2], angle, -0.65 - (0.14 * angle) / 180)),
    turnIn(0.68, -1, -0.8),
  ],
};
const finish: Section = {
  name: "finish cup",
  color: "lime",
  steps: 1,
  finish: true,
  stations: [
    track(vec(-0.74, -1.32, LANDING), vec(1, -0.2, 0), { width: 1.35, lips: [0.5, 0.5] }),
    track(vec(0, -1.42, LANDING), vec(1, 0, 0), { width: 1.35, lips: [0.5, 0.5] }),
    track(vec(0.72, -1.34, LANDING), vec(1, 0.2, 0), { width: 1.35, lips: [0.5, 0.5] }),
  ],
};
const reversed = (station: Station): Station => ({ ...station, heading: scale(station.heading, -1) });
const ends = (section: Section, first: number, last: number): Moulding[] => [
  ...(first ? [stop(reversed(section.stations[0]!), section.color, first)] : []),
  ...(last ? [stop(section.stations.at(-1)!, section.color, last)] : []),
];

/** A thin upright web that holds the arcs together from below, and to the plate. */
const web = (angle: number): Moulding => {
  const share = angle / 180;
  const [a, b, c] = [1.38 - 0.45 * share - 0.27, 0.3 - 0.33 * (1 - share) - 0.27, -0.65 - 0.14 * share - 0.27];
  const plane: Plane = { at: add(EYE, scale(clockwise(angle), 0.1)), heading: UP, up: clockwise(angle) };
  // Seen that way, right is towards the outside or the middle.
  const side = Math.sign(dot(cross(plane.heading, plane.up), outwards(angle)));
  const outline: Flat[] = [[0.9, c], [2.2, c], [2.32, b], [3.7, b], [3.82, a], [5.1, a], [5.1, a - 0.25], [3.9, b - 0.2], [2.4, c - 0.2], [0.9, c - 0.2]];
  return plate(plane, "orange", outline.map(([r, y]): Flat => [side * r, y]), [], 0.2);
};

// ---- The plate, the start block and what holds them.

/** A half round hole, flat towards the front, for the rainbow. */
const bay: Flat[] = arc(0, 0, 6.55, 4, 176);
/** A cut-out shaped like a drop, broad at the back. */
const tear: Flat[] = [...arc(-5.45, -0.55, 0.85, -20, 200, 14), [-5.95, -1.7], [-5.0, -3.15], [-4.78, -3.2], [-4.62, -3.02], [-4.6, -1.8]];
/** Beneath the cup, from the lane to the strap out to the edge. */
const under: Flat[] = [
  ...arc(3.0, -4.75, 0.6, 90, 180, 4),
  ...arc(3.2, -6.6, 0.55, 180, 280, 5),
  ...arc(5.5, -4.7, 0.55, -40, 90, 6),
];
/** The slot along the lane across the middle, with its edge cut into teeth. */
const toothed: Flat[] = [
  [-0.9, -1.55],
  ...Array.from({ length: 10 }, (_, i): Flat[] => [[-0.9 + i * 0.4, -1.95], [-0.7 + i * 0.4, -1.95], [-0.62 + i * 0.4, -1.75], [-0.58 + i * 0.4, -1.75]]).flat(),
  [3.1, -1.95],
  [3.1, -1.55],
];
const ground: Moulding[] = [
  plate(level(-0.02), "yellow", circle(0, 0, PLATE), [
    bay,
    tear,
    under,
    toothed,
    // So that the dish and the prongs show from below.
    circle(DISH.x, -DISH.z, 1.35),
    arc(0.05, -5.35, 0.5, 0, 180, 6).concat(arc(0.05, -6.3, 0.5, 180, 360, 6)),
  ]),
  ...[-1, 1].map((side) => rivet(vec(3.15 * side, -0.02, 7.6), UP)),
  ...[38, 142, 205, 335].map((angle) =>
    plate({ at: around(0, 0, 0.12), heading: outwards(angle), up: UP }, "yellow", box(0, PLATE - 0.12, 9.96, 0.85), [], 0.55),
  ),
];

/** Strokes of the numbers on the start block, in a box 0.6 wide and 1 high around the middle. */
const DIGITS: readonly (readonly (readonly Flat[])[])[] = [
  [[[-0.14, 0.32], [0.04, 0.48], [0.04, -0.5]]],
  [[...arc(0, 0.22, 0.27, 165, -20, 8), [-0.28, -0.48]], [[-0.28, -0.48], [0.32, -0.48]]],
  [arc(-0.02, 0.25, 0.25, 150, -90, 9), arc(-0.02, -0.25, 0.26, 90, -150, 9)],
];
const block: Moulding[] = [-1.75, 0, 1.75].flatMap((x, i) => {
  const color: TrackColor = i === 1 ? "purple" : "yellow";
  const [left, right] = [x - 0.87, x + 0.87];
  /** Its front follows the shell. */
  const front = (at: number): Flat => [at, -Math.sqrt(8.85 ** 2 - at ** 2)];
  const face = [left, x - 0.4, x, x + 0.4, right].map(front);
  const top = level(1.05);
  return [
    plate(level(0.32), color, [...face, [right, -6.75], [left, -6.75]], [], 1.1),
    plate(top, color, [...face, [right, -7.87], [left, -7.87]], [], 1.2),
    ...DIGITS[i]!.map((stroke) =>
      fence({ ...top, at: vec(x, 1.05, 8.32) }, i === 1 ? "yellow" : "purple", stroke.map(([a, b]): Flat => [a * 0.62, b * 0.62]), 0.05, 0.1),
    ),
  ];
});

rimLane.mouldings = [...ground, ...block, hoop(rim(192), 1.0)];
outer.mouldings = [web(55), web(125), hoop(outer.stations[2]!), ...fastened(outer.stations[0]!, "orange")];
middle.mouldings = ends(middle, 0.6, 0);
inner.mouldings = ends(inner, 0.6, 0);
finish.mouldings = ends(finish, 0.2, 0.55);

/** Tipped towards the player, so that the marble lies against the back of its notch. */
const opening = fromRotationVector(vec(28 * DEGREE, 0, 0));
const waiting = (x: number) => ({ start: restingOn(notch(x, 7.36)), opening });

export const ball: Track = {
  ...waiting(-1.75),
  later: [
    { ...waiting(0), step: 11 },
    { ...waiting(1.75), step: 26 },
  ],
  ring: "purple",
  sections: [rimLane, onEdge, crossing, curl, prongs, dish, strapLane, strap, rail, ramp, cup, chain, outer, middle, inner, finish],
};
