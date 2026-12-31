import { type Vec3, add, cross, dot, fromRotationVector, length, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Moulding, type Section, type Station, type Track, restingOn } from "../index";
import { type Flat, type Plane, arc, fence, plate, rivet, slot } from "../mouldings";

/**
 * The open one: a yellow plate that is mostly holes, one orange channel over the back, one lime
 * strap up a wall, one purple dish and one spiral down through the plate. The start block has a
 * notch for each of its three stretches, and what leaves a notch drops over a lip into its lane.
 */

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const UP = v(0, 1, 0);
/** The top of the plate, a hair below the lanes. Flat things on it are drawn by x and by how far back they are. */
const top: Plane = { at: v(0, -0.02, 0), heading: v(0, 0, -1), up: UP };
const raised = (y: number): Plane => ({ ...top, at: v(0, y, 0) });

/** Where the rim lane runs, and the outer edge of the plate. */
const RIM = 7.3;
const EDGE = 8.32;
const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** A place by its angle seen from above, in degrees from the right by way of the back. */
const around = (degrees: number, radius = RIM, y = 0) => v(radius * Math.cos(radians(degrees)), y, -radius * Math.sin(radians(degrees)));

interface Spot {
  at: Vec3;
  up?: Vec3;
  lips?: Edges;
  heading?: Vec3;
  width?: number;
}

/** Lane through the spots. Between its ends it heads and rolls evenly from each spot to the next. */
function lane(spots: readonly Spot[], lips: Edges = [0.38, 0.38], width = 1.5): Station[] {
  return spots.map((spot, i) => {
    const [before, after] = [spots[i - 1], spots[i + 1]];
    const heading = spot.heading ?? unit(subtract((after ?? spot).at, (before ?? spot).at));
    const up = spot.up ?? UP;
    const apart = before && after ? length(subtract(spot.at, before.at)) + length(subtract(after.at, spot.at)) : 0;
    const square = unit(subtract(up, scale(heading, dot(up, heading))));
    return {
      at: spot.at,
      heading,
      up: square,
      ...(before && after && { rolling: scale(subtract(unit(after.up ?? UP), unit(before.up ?? UP)), 1 / apart) }),
      width: spot.width ?? width,
      rim: 0,
      lips: spot.lips ?? lips,
    };
  });
}

/** Lane along the rim. */
const rim = (from: number, to: number, count: number, lips?: Edges) =>
  lane(
    Array.from({ length: count + 1 }, (_, i) => {
      const at = from + ((to - from) * i) / count;
      const on = around(at + (to > from ? 90 : -90), 1);
      return { at: around(at), heading: on };
    }),
    lips,
  );

/** A straight bar with square ends, `wide` along `across` and `deep` square to that. */
function bar(from: Vec3, to: Vec3, color: Moulding["color"], across: Vec3, wide: number, deep: number): Moulding {
  const way = subtract(to, from);
  const up = unit(cross(across, way));
  const half = wide / 2;
  const flat: Flat[] = [[-half, 0], [half, 0], [half, length(way)], [-half, length(way)]];
  return plate({ at: add(from, scale(up, deep / 2)), heading: way, up }, color, flat, [], deep);
}

const rivets = (up: Vec3, ...places: Vec3[]) => places.map((at) => rivet(at, up, 0.2));

// ---- The start block.

/** How high the notches' floors stand above the plate: enough to roll over a lane's lip. */
const NOTCH = 0.45;
const BLOCK = { top: 1.05, inner: 8.24, front: 9.3, outer: 9.66 };
const byX = (x: number, radius: number): Flat => [x, -Math.sqrt(radius ** 2 - x ** 2)];
/** Part of the block between two distances to the right, and two from the middle. */
const wedge = (from: number, to: number, inner: number, outer: number): Flat[] => {
  const count = 6;
  const xs = Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  return [...xs.map((x) => byX(x, outer)), ...xs.reverse().map((x) => byX(x, inner))];
};
const notch = (x: number): Station[] => {
  const spot = (radius: number): Spot => ({ at: v(x, NOTCH, Math.sqrt(radius ** 2 - x ** 2)), heading: v(0, 0, -1) });
  return lane([spot(BLOCK.front + 0.05), spot(BLOCK.inner - 0.06)], [0.5, 0.5], 1.16);
};
const block = raised(BLOCK.top);
const tall = BLOCK.top + 0.36;
const cheeks: [number, number, Moulding["color"]][] = [
  [-2.86, -2.52, "yellow"],
  [-1.28, -0.94, "yellow"],
  [-0.92, -0.62, "purple"],
  [0.62, 0.92, "purple"],
  [0.94, 1.28, "yellow"],
  [2.52, 2.86, "yellow"],
];
const startBlock: Moulding[] = [
  ...cheeks.map(([from, to, color]) => plate(block, color, wedge(from, to, BLOCK.inner, BLOCK.front + 0.02), [], tall)),
  plate(block, "yellow", wedge(-2.86, -0.94, BLOCK.front, BLOCK.outer), [], tall),
  plate(block, "purple", wedge(-0.92, 0.92, BLOCK.front, BLOCK.outer), [], tall),
  plate(block, "yellow", wedge(0.94, 2.86, BLOCK.front, BLOCK.outer), [], tall),
];
/** The numbers 1, 2 and 3 on the block's face, as strokes from -0.5 to 0.5 across and upwards. */
const DIGITS: Flat[][] = [
  [[-0.24, 0.26], [0.02, 0.5], [0.02, -0.5]],
  [...arc(0, 0.2, 0.3, 170, -40, 8), [-0.32, -0.48], [0.36, -0.48]],
  [...arc(0, 0.24, 0.26, 160, -80, 8), ...arc(-0.02, -0.22, 0.29, 75, -160, 8)],
];
const digits = DIGITS.map((strokes, i): Moulding => {
  const x = (i - 1) * 1.9;
  const facing = unit(v(x, 0, Math.sqrt(BLOCK.outer ** 2 - x ** 2)));
  const face: Plane = { at: add(scale(facing, BLOCK.outer - 0.03), v(0, 0.42, 0)), heading: UP, up: facing };
  const size = 0.72;
  return fence(face, i === 1 ? "yellow" : "purple", strokes.map(([a, b]): Flat => [a * size, b * size]), 0.07, 0.13);
});

// ---- The first stretch: round the left, over the back in the orange channel, across the middle.

const first: Section = { name: "start 1", color: "yellow", steps: 1, stations: notch(-1.9) };
const left: Section = { name: "left rim", color: "yellow", steps: 2, stations: rim(262, 196, 4) };

/** Up, leant so many degrees from the plate's up towards the middle of the shell. */
const inwards = (degrees: number, lean: number) => add(scale(UP, Math.cos(radians(lean))), scale(around(degrees, 1), -Math.sin(radians(lean))));
const over = (degrees: number, radius: number, y: number, lean: number, lips: Edges): Spot => ({ at: around(degrees, radius, y), up: inwards(degrees, lean), lips });
const channel: Section = {
  name: "orange channel",
  color: "orange",
  steps: 5,
  stations: [
    left.stations.at(-1)!,
    ...lane([
      { ...left.stations.at(-1)! },
      over(180, 7.3, 0.35, 0, [0.8, 0.8]),
      over(163, 7.25, 1.1, 22, [0.9, 0.7]),
      over(146, 7.2, 1.95, 52, [0.9, 0.5]),
      over(130, 7.2, 2.65, 76, [0.45, 0.42]),
      over(119, 7.2, 3.0, 86, [0.85, 0.42]),
      over(108, 7.2, 3.2, 90, [0.45, 0.42]),
      over(97, 7.2, 3.3, 90, [0.85, 0.42]),
      over(86, 7.2, 3.25, 90, [0.45, 0.42]),
      over(75, 7.1, 3.1, 86, [0.85, 0.42]),
      over(63, 6.85, 2.75, 70, [0.6, 0.5]),
      over(48, 6.3, 2.05, 38, [0.8, 0.7]),
      { at: v(4.6, 1.1, -3.3), up: v(-0.1, 1, 0), lips: [0.8, 0.8] },
      { at: v(4.72, 0.35, -1.75), heading: unit(v(-0.1, -0.42, 1)), lips: [0.6, 0.6] },
    ]).slice(1),
  ],
};
const across: Section = {
  name: "middle lane",
  color: "yellow",
  steps: 2,
  stations: [
    channel.stations.at(-1)!,
    ...lane([
      { at: v(4.3, 0.05, -0.72), heading: unit(v(-0.75, -0.1, 0.7)), lips: [0.6, 0.45] },
      { at: v(3.1, 0, -0.3), heading: v(-1, 0, 0) },
      { at: v(-2.6, 0, -0.3), heading: v(-1, 0, 0) },
    ]),
  ],
};
const back: Section = {
  name: "turn",
  color: "yellow",
  steps: 1,
  stations: [
    across.stations.at(-1)!,
    ...lane([
      { at: v(-3.95, 0, 1.05), heading: v(0, 0, 1), lips: [0.38, 0.5] },
      { at: v(-2.6, 0, 2.4), heading: v(1, 0, 0) },
    ]),
  ],
};

// ---- The second: from the prongs up the lime strap into the dish.

const second: Section = { name: "start 2", color: "purple", steps: 0, stations: notch(0) };
const prongs: Section = {
  name: "prongs",
  color: "purple",
  steps: 0,
  stations: lane([
    { at: v(0, NOTCH + 0.02, 8.3), heading: v(0, 0, -1) },
    { at: v(-0.35, NOTCH + 0.02, 5.8), heading: v(0, 0, -1) },
    { at: v(0, NOTCH + 0.02, 3.25), heading: unit(v(0.3, 0, -1)) },
  ]),
  form: { kind: "rods", apart: 0.76, radius: 0.14 },
};
const front: Section = {
  name: "front lane",
  color: "yellow",
  steps: 1,
  stations: [back.stations.at(-1)!, ...lane([{ at: v(1.8, 0, 2.4), heading: v(1, 0, 0) }])],
};
/** The lime strap curls up into a wall that stands here, with its face to the left. */
const WALL = 4;
const CURL = 1.8;
const DISH = v(3.15, 1.4, 4.95);
/** Which way from its middle the dish has the strap standing behind its wall. */
const CLOSED = unit(v(0.66, 0, 0.75));
const inwardsOf = v(-1, 0, 0);
const strap: Section = {
  name: "lime strap",
  color: "lime",
  steps: 3,
  stations: [
    front.stations.at(-1)!,
    ...lane(
      [
        ...[0, 45, 90].map((a): Spot => {
          const [sin, cos] = [Math.sin(radians(a)), Math.cos(radians(a))];
          return { at: v(WALL - CURL + CURL * sin, CURL * (1 - cos), 2.4), heading: v(cos, sin, 0), up: v(-sin, cos, 0) };
        }),
        { at: v(WALL, 4.1, 2.4), heading: UP, up: inwardsOf },
        { at: v(WALL, 5.05, 2.8), heading: unit(v(0, 1, 1)), up: inwardsOf },
        { at: v(WALL, 5.45, 3.8), heading: v(0, 0, 1), up: inwardsOf },
        { at: v(WALL, 5.0, 4.95), heading: unit(v(0, -1, 0.9)), up: v(-0.95, -0.2, -0.25) },
        // Coming down it turns its face to the middle, so that the marble leaves it against the dish's closed side.
        { at: v(WALL - 0.02, 3.95, 5.55), heading: unit(v(0, -1, 0.15)), up: v(-0.8, 0, -0.6) },
        { at: add(DISH, add(scale(CLOSED, 0.98), v(0.05, 1.45, -0.05))), heading: v(0, -1, 0), up: scale(CLOSED, -1) },
      ],
      [0.45, 0.45],
      1.3,
    ),
  ],
};
const dish: Section = {
  name: "dish",
  color: "purple",
  steps: 1,
  stations: lane([{ at: DISH, heading: unit(v(0.875, 0, -0.485)), up: v(-0.08, 1, 0) }]),
  form: { kind: "dish", radius: 1.5, wall: 0.6, gaps: [{ at: 0, wide: 56 }] },
  mouldings: [
    // The strap reaches down and holds it.
    bar(add(DISH, add(scale(CLOSED, 1.56), v(0, -0.1, 0))), add(DISH, add(scale(CLOSED, 1.56), v(0, 1.95, 0))), "lime", cross(CLOSED, UP), 0.7, 0.22),
    ...[1, 1.6].flatMap((y) => rivets(CLOSED, add(DISH, add(scale(CLOSED, 1.66), v(0, y, 0))))),
  ],
};

// ---- The third: round the right and the back, and down the spiral.

const third: Section = { name: "start 3", color: "yellow", steps: 0, stations: notch(1.9) };
const right: Section = {
  name: "right rim",
  color: "yellow",
  steps: 4,
  // Low by the notch, and high where the dish lets the marble drop.
  stations: rim(278, 446, 9).map((station, i) => (i === 2 || i === 3 ? { ...station, lips: [0.45, 0.9] as const } : station)),
};
const HOLE = v(0, 0, -4.3);
/**
 * The spiral's middle line, so many degrees on from where it leaves the rim: two turns and a
 * quarter, each well clear of the one above it, drawn in from the rim's own curve.
 */
const winding = (turned: number, aside = 0) =>
  add(HOLE, around(90 + turned, 2.1 + 0.9 * Math.max(0, 1 - turned / 200) ** 1.4 + aside, -(1.95 * Math.max(0, turned - 14)) / 360));
const spiral: Section = {
  name: "spiral",
  color: "orange",
  steps: 4,
  stations: [
    right.stations.at(-1)!,
    ...lane(
      [
        ...Array.from({ length: 21 }, (_, i): Spot => ({ at: winding(i * 40) })),
        { at: v(-2.1, -4.55, -3.6), heading: unit(v(0, -0.12, 1)) },
      ],
      [0.5, 0.6],
      1.4,
    ),
  ],
};
/** The last lane runs out under the front, below the prongs, to a closed end where the marble stays. */
const home: Section = {
  name: "finish",
  color: "purple",
  steps: 2,
  stations: [
    spiral.stations.at(-1)!,
    ...lane(
      [
        { at: v(-2.1, -4.8, -0.6) },
        { at: v(-1.7, -4.9, 2.2) },
        { at: v(0.1, -4.95, 4.2) },
        { at: v(2.3, -4.95, 4.9), heading: v(1, 0, 0.1) },
      ],
      [0.6, 0.6],
      1.5,
    ),
  ],
  finish: true,
  mouldings: [
    bar(v(2.35, -5.24, 4.9), v(2.35, -4.2, 4.9), "purple", v(-0.1, 0, 1), 1.8, 0.2),
    // It hangs from the plate by one post.
    bar(v(-3.12, -0.2, -0.3), v(-3.12, -4.95, -0.3), "yellow", v(0, 0, 1), 0.6, 0.24),
    ...rivets(v(-1, 0, 0), v(-3.24, -4.68, -0.3)),
  ],
};

// ---- The plate and what holds it.

const teeth: Flat[] = Array.from({ length: 13 }, (_, i): Flat => [2.4 - i * 0.4, i % 2 === 0 ? -0.72 : -0.9]);
const between: Flat[] = [...teeth, [-2.7, -0.85], [-2.7, -1.3], [2.6, -1.3]];
/** The hole between the rim and a straight cut, seen from above. */
const segment = (radius: number, from: number, to: number, ...rest: Flat[]): Flat[] => [...arc(0, 0, radius, from, to), ...rest];
const INNER = 6.38;
const frame = plate(top, "yellow", arc(0, 0, EDGE, 0, 360).slice(0, -1), [
  // Behind the middle lane, for the spiral.
  [
    ...arc(0, 0, INNER, 14, 87),
    // The spiral sinks through the plate here, so the plate makes way for the whole of it.
    ...Array.from({ length: 6 }, (_, i) => winding(8 + i * 7, 0.92)).map(({ x, z }): Flat => [x, -z]),
    // No lane runs along the rim here, under the orange channel, so it is left narrow.
    ...arc(0, 0, 7.45, 112, 172),
    [-6.3, 1.4],
    [3.5, 1.6],
  ],
  between,
  // In front of it, on both sides of the prongs.
  segment(INNER, 206, 328, [4.6, -3.4], [-3.2, -3.4]),
  // Arcs around the turn, and one by the right rim.
  slot(-2.6, -1.05, 2.62, 0.45, 134, 220),
  slot(-2.6, -1.05, 3.3, 0.45, 150, 192),
  slot(0, 0, 5.8, 0.6, -26, 4),
]);

const pins = [24, 156, 206, 334].flatMap((degrees): Moulding[] => {
  const out = around(degrees, 1);
  const side = cross(out, UP);
  const at = (radius: number) => add(scale(out, radius), v(0, -0.1, 0));
  return [bar(at(8.25), at(9.96), "yellow", side, 0.62, 0.5), bar(at(8.25), at(8.6), "yellow", side, 1.1, 0.42)];
});
/** The closed ends of the two rim lanes, by the prongs. */
const ends = [261.6, 278.4].map((degrees) => fence(top, "yellow", [6.52, 8.1].map((r): Flat => [r * Math.cos(radians(degrees)), r * Math.sin(radians(degrees))]), 0.5));

/** Pairs of rivets where a part of another color takes over, on the outside of the lane's wall. */
channel.mouldings = [
  ...[191.5, 194.5].flatMap((degrees) => rivets(around(degrees, 1), around(degrees, 8.2, 0.02))),
  ...rivets(v(1, 0, -0.1), v(5.44, 0.42, -2.15), v(5.5, 0.62, -2.65)),
];
strap.mouldings = rivets(v(0, 0, 1), v(1.55, 0.02, 3.3), v(2.05, 0.02, 3.3));
spiral.mouldings = [84, 87.5].flatMap((degrees) => rivets(around(degrees, 1), around(degrees, 8.2, 0.02)));
left.mouldings = [frame, ...pins, ...ends, ...startBlock, ...digits];

export const name = "Open";
const starts = [first, second, third].map(({ stations }) => {
  const at = restingOn(stations[0]!);
  // Against the notch's front wall, as it lies once the ball is tipped towards the player.
  return { ...at, z: at.z - 0.53 };
}) as [Vec3, Vec3, Vec3];
/** Tipped towards the player, as the real one is held to look into it. */
const opening = fromRotationVector(v(radians(32), 0, 0));

const sections = [first, left, channel, across, back, second, prongs, front, strap, dish, third, right, spiral, home];
const stepOf = (section: Section) => sections.slice(0, sections.indexOf(section)).reduce((sum, { steps }) => sum + steps, 1);

export const ball: Track = {
  start: starts[0],
  opening,
  later: [
    { start: starts[1], opening, step: stepOf(front) },
    { start: starts[2], opening, step: stepOf(right) },
  ],
  ring: "purple",
  sections,
};
