import { type Vec3, add, cross, dot, fromRotationVector, length, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Section, type Station, type Track, type TrackColor } from "../index";
import { home } from "../moulded";
import { type Moulding, type Plane, arc, fence, plate, rivet, tube } from "../mouldings";

/**
 * The tower. From home at the bottom in front, the marble goes round and up close to the shell:
 * past the pegs behind, up the lime strap on the left, over the rods in front, up through the
 * wall of shelves on the right, along the waves behind and over the top. There a hook turns it
 * right way up into the corkscrew in the middle, and a stair of cups takes it down to the finish.
 *
 * Directions around the ball are in degrees from the front: 90 is right, 180 back, 270 left.
 */
export const name = "The tower";

const DEGREE = Math.PI / 180;
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const UP = v(0, 1, 0);
const sin = (degrees: number) => Math.sin(degrees * DEGREE);
const cos = (degrees: number) => Math.cos(degrees * DEGREE);
/** Level, out from the middle. */
const out = (degrees: number) => v(sin(degrees), 0, cos(degrees));
/** Level, the way that directions grow. */
const onwards = (degrees: number) => v(cos(degrees), 0, -sin(degrees));
const around = (degrees: number, radius: number, y: number) => add(scale(out(degrees), radius), v(0, y, 0));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sum = (...parts: Vec3[]) => parts.reduce(add);

interface Shape {
  width: number;
  lips: Edges;
  thickness?: number;
}
interface Place extends Partial<Shape> {
  at: Vec3;
  up?: Vec3;
  /** Worked out from its neighbours where left out. */
  heading?: Vec3;
}

/** Moulded track through a row of places. */
function track(places: readonly Place[], shape: Shape): Station[] {
  const ups = places.map(({ up }) => unit(up ?? UP));
  const spots = places.map(({ at }) => at);
  const across = (points: readonly Vec3[], i: number) => subtract(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!);
  return places.map((place, i): Station => {
    let far = 0;
    for (let k = Math.max(0, i - 1); k < Math.min(places.length - 1, i + 1); k++) far += length(subtract(spots[k + 1]!, spots[k]!));
    const heading = unit(place.heading ?? across(spots, i));
    return {
      at: place.at,
      heading,
      up: unit(subtract(ups[i]!, scale(heading, dot(ups[i]!, heading)))),
      rolling: scale(across(ups, i), 1 / far),
      rim: 0,
      width: place.width ?? shape.width,
      lips: place.lips ?? shape.lips,
      thickness: place.thickness ?? shape.thickness ?? 0.3,
    };
  });
}
const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count));

/** A place by its direction, how far out and how high, its floor leaning in by so many degrees: 0 is level, 90 a wall. */
const spot = (degrees: number, radius: number, y: number, lean = 0, rest: Partial<Place> = {}): Place => ({
  at: around(degrees, radius, y),
  up: add(scale(UP, cos(lean)), scale(out(degrees), -sin(lean))),
  ...rest,
});
/** The same on a sphere, by its height in degrees above the middle, facing the middle of the ball. */
const facing = (degrees: number, height: number, radius: number, rest: Partial<Place> = {}): Place =>
  spot(degrees, radius * cos(height), radius * sin(height), 90 + height, rest);

/** A straight bar with square ends, `wide` along `across` and `deep` square to that. */
function bar(from: Vec3, to: Vec3, color: Moulding["color"], across: Vec3, wide: number, deep: number): Moulding {
  const way = subtract(to, from);
  const up = unit(cross(across, way));
  const half = wide / 2;
  return plate({ at: add(from, scale(up, deep / 2)), heading: way, up }, color, [[-half, 0], [half, 0], [half, length(way)], [-half, length(way)]], [], deep);
}
/** A pair of rivets side by side through the floor of some track, seen from behind it. */
const riveted = ({ at, up, heading }: Station, back = 0.3, thickness = 0.3): Moulding[] => {
  const side = unit(cross(heading, up));
  return [0.4, -0.4].map((aside) => rivet(sum(at, scale(heading, back), scale(side, aside), scale(up, -thickness)), scale(up, -1), 0.2));
};

// ---- Home, low in front, and the lane behind it with the pegs. ----

const FLOOR = -5.75;
const start = home({ color: "yellow", out: v(0, -0.5, cos(30)), down: v(0, -1, 0), leaves: "right", level: 60 });

const BED = { radius: 5, width: 2.7, from: 98, to: 190 };
const bed: Section = {
  name: "pegs",
  color: "yellow",
  steps: 4,
  stations: [
    start.end,
    ...track(
      [
        spot(78, 4.75, FLOOR, 0, { width: 1.9, heading: onwards(74) }),
        ...steps(BED.from, BED.to, 5).map((degrees) => spot(degrees, BED.radius, FLOOR, 0, { heading: onwards(degrees) })),
        spot(209, 5.1, FLOOR + 0.03, 5, { width: 1.6 }),
      ],
      { width: BED.width, lips: [0.5, 0.5] },
    ),
  ],
};
/** Where each peg stands: its direction, and how far outwards from the middle of the lane. */
export const PEGS = [[107, 0.44], [131, -0.44], [155, 0.44], [179, -0.44]] as const;
bed.mouldings = PEGS.map(([degrees, aside]) => tube(around(degrees, BED.radius + aside, FLOOR - 0.1), UP, "purple", 0.05, 0.17, 0.95, 20));

// ---- Up the left wall. ----

const RODS = { from: 326, to: 368, y: 0.2 };
const strap: Shape = { width: 1.45, lips: [0.4, 0.4] };
const climb: Section = {
  name: "left strap",
  color: "lime",
  steps: 4,
  stations: [
    bed.stations.at(-1)!,
    ...track(
      [
        spot(209, 5.1, FLOOR + 0.03, 5, { width: 1.6 }),
        spot(219, 5.35, FLOOR + 0.3, 16),
        spot(228, 5.85, FLOOR + 0.9, 30),
        spot(235.5, 6.75, FLOOR + 1.65, 44),
        spot(241, 7.36, FLOOR + 2.5, 57),
        facing(245, -16, 8.05),
        facing(251, -10, 8),
        spot(261, 7.85, -1.08, 67),
        spot(273, 7.8, -0.98, 50),
        spot(287, 7.75, -0.7, 31, { lips: [0.55, 0.55] }),
        spot(300, 7.72, -0.25, 13, { width: 1.4, lips: [0.65, 0.7] }),
        spot(314, 7.75, 0.08, 0, { width: 1.2, lips: [0.65, 0.7] }),
        spot(RODS.from, 7.75, RODS.y, 0, { heading: onwards(RODS.from), width: 1.2, lips: [0.6, 0.6], thickness: 0.36 }),
      ],
      strap,
    ).slice(1),
  ],
};

// ---- Over the rods in front. ----

const alongRods = (degrees: number, deeper = 0) => spot(degrees, 7.75, RODS.y - deeper);
const rods: Section = {
  name: "twin rods",
  color: "purple",
  steps: 2,
  // Their ends are sunk into the lanes on both sides.
  stations: track(
    [alongRods(RODS.from - 3.6, 0.13), alongRods(RODS.from + 1), ...steps(RODS.from + 10, RODS.to - 10, 2).map((degrees) => alongRods(degrees)), alongRods(RODS.to - 1), alongRods(RODS.to + 3.6, 0.13)],
    strap,
  ),
  form: { kind: "rods", apart: 0.8, radius: 0.15 },
  tucked: true,
};
const PANEL = { far: 7.3, bottom: 0.1, top: 4.05, width: 3.7 };
const wallAt = (z: number, y: number): Place => ({ at: v(PANEL.far, y, z), up: v(-1, 0, 0) });
const front: Section = {
  name: "front lane",
  color: "orange",
  steps: 2,
  stations: [
    ...track(
      [
        spot(RODS.to, 7.75, RODS.y - 0.11, 0, { heading: onwards(RODS.to), width: 1.7, thickness: 0.36 }),
        spot(RODS.to + 9, 7.75, 0.04, 4, { heading: onwards(RODS.to + 9) }),
        spot(32, 7.75, -0.12, 18),
        spot(50, 7.75, -0.6, 37),
        spot(64, 7.72, -1.05, 57),
        spot(76, 7.6, -1.3, 76),
        { ...wallAt(0.2, -0.75), heading: v(0, 0.9, -0.42) },
        { ...wallAt(0, PANEL.bottom), heading: UP, width: 1.7, lips: [0.5, 0.5] },
      ],
      { width: 1.5, lips: [0.85, 0.85] },
    ),
  ],
};

// ---- Up through the shelves on the right wall. ----

export const SHELVES = [
  { y: 1.42, from: "back" },
  { y: 2.8, from: "front" },
] as const;
const panel: Section = {
  name: "wall of shelves",
  color: "yellow",
  steps: 3,
  stations: [
    front.stations.at(-1)!,
    ...track(
      [
        { ...wallAt(0, PANEL.bottom), heading: UP },
        { ...wallAt(0, PANEL.bottom + 0.65), heading: UP, width: PANEL.width },
        { ...wallAt(0, PANEL.top - 0.55), heading: UP, width: PANEL.width },
        { ...wallAt(0, PANEL.top), heading: UP, width: 1.7 },
      ],
      { width: PANEL.width, lips: [0.6, 0.6] },
    ).slice(1),
  ],
  mouldings: [
    // Ribs on its back.
    ...[-1.2, 0, 1.2].map((z) => bar(v(PANEL.far + 0.36, PANEL.bottom + 0.55, z), v(PANEL.far + 0.36, PANEL.top - 0.55, z), "yellow", v(0, 0, 1), 0.18, 0.26)),
    ...[1.42, 2.8].map((y) => bar(v(PANEL.far + 0.36, y, -1.8), v(PANEL.far + 0.36, y, 1.8), "yellow", UP, 0.18, 0.26)),
    ...SHELVES.map(({ y, from }) => {
    // Drawn from behind the marble going up: x is towards the front.
    const side = from === "front" ? 1 : -1;
    return fence({ at: v(PANEL.far, y, 0), heading: UP, up: v(-1, 0, 0) }, "purple", [[(side * PANEL.width) / 2, 0], [side * (PANEL.width / 2 - 2.3), 0]], 0.65, 0.18);
    }),
  ],
};

// ---- Along the waves behind. ----

const HOOK = { towards: 370, aside: 280 };
const WAVES = { from: 128, to: 262, count: 4 };
const waves: Section = {
  name: "waves",
  color: "orange",
  steps: 5,
  stations: [
    panel.stations.at(-1)!,
    ...track(
      [
        { ...wallAt(0, PANEL.top), heading: UP },
        { at: v(7.22, 4.85, -0.35), up: v(-1, 0, 0), width: 1.5 },
        { at: v(6.95, 5.18, -1.2), up: v(-1, 0, 0.1) },
        spot(113, 6.5, 5.02, 76),
        ...steps(0, 1, WAVES.count * 8).map((t) => {
          const swell = 0.12 * Math.sin(t * WAVES.count * 2 * Math.PI);
          const lean = 60;
          return spot(mix(WAVES.from, WAVES.to, t), 6.32 - swell * sin(lean), 4.62 + swell * cos(lean), lean, { lips: [0.6, 0.6 + swell * 2.1] });
        }),
        spot(280, 6.4, 4.55, 56),
      ],
      { width: 1.5, lips: [0.85, 0.85] },
    ).slice(1),
  ],
};

// ---- Over the top, and by the hook into the corkscrew. ----

const COIL = { radius: 1.7, turns: 2.192, pitch: 2, from: HOOK.aside };
/** On the way over the top and round the hook: around a middle, at so many degrees above the way it comes from. */
const e1 = out(HOOK.towards);
const e2 = scale(out(HOOK.aside), COIL.radius);
const turned = (degrees: number) => add(scale(e1, cos(degrees)), scale(UP, sin(degrees)));
const OVER = { far: 7.85, bend: 2, from: 96 };
const over = (degrees: number, rest: Partial<Place> = {}): Place => ({ at: add(e2, scale(turned(degrees), OVER.far)), up: scale(turned(degrees), -1), ...rest });
const bendAt = add(e2, scale(turned(OVER.from), OVER.far - OVER.bend));
const hooked = (degrees: number, rest: Partial<Place> = {}): Place => ({ at: add(bendAt, scale(turned(degrees), OVER.bend)), up: scale(turned(degrees), -1), ...rest });

const top: Section = {
  name: "over the top",
  color: "lime",
  steps: 5,
  stations: [
    waves.stations.at(-1)!,
    ...track(
      [spot(280, 6.4, 4.55, 56), spot(300, 6.72, 4.25, 54), spot(320, 7.12, 3.6, 65), spot(338, 7.4, 3.2, 86), over(28), over(41), over(55), over(70), over(84), over(OVER.from), ...[126, 156, 186, 216, 244].map((degrees) => hooked(degrees)), hooked(268, { heading: add(e1, v(0, -0.12, 0)) })],
      { width: 1.4, lips: [0.5, 0.5] },
    ).slice(1),
  ],
};
const hookEnd = top.stations.at(-1)!;

/** On the corkscrew, so many degrees on from under the hook. */
const coil = (gone: number, rest: Partial<Place> = {}): Place => {
  const degrees = COIL.from + gone;
  const slope = COIL.pitch / (2 * Math.PI * COIL.radius);
  return {
    at: around(degrees, COIL.radius, hookEnd.at.y - 0.12 - (COIL.pitch * gone) / 360),
    heading: add(onwards(degrees), v(0, -slope, 0)),
    up: add(UP, scale(out(degrees), -0.1)),
    ...rest,
  };
};
const COILED = COIL.turns * 360;
const lastCoil = coil(COILED);
const corkscrew: Section = {
  name: "corkscrew",
  color: "purple",
  steps: 4,
  stations: [
    hookEnd,
    ...track([{ ...hookEnd }, ...steps(12, COILED, 20).map((gone) => coil(gone)), { at: sum(lastCoil.at, scale(unit(lastCoil.heading!), 0.45)), heading: lastCoil.heading! }], { width: 1.4, lips: [0.4, 0.65] }).slice(1),
  ],
};

const CAGE = { inner: 2.5, outer: 2.76, top: 2.55, bottom: lastCoil.at.y - 0.45 };
const level = (y: number): Plane => ({ at: v(0, y, 0), heading: v(0, 0, -1), up: UP });
const exits = COIL.from + COILED;
corkscrew.mouldings = [
  tube(v(0, lastCoil.at.y - 0.5, 0), UP, "yellow", 0.3, 0.9, hookEnd.at.y - lastCoil.at.y + 0.9, 40),
  tube(v(0, CAGE.top, 0), UP, "yellow", CAGE.inner, CAGE.outer, 0.4, 56),
  // The lower hoop is open where the marble leaves.
  fence(level(CAGE.bottom), "yellow", arc(0, 0, (CAGE.inner + CAGE.outer) / 2, exits + 85 - 90, exits + 340 - 90), 0.4, CAGE.outer - CAGE.inner),
  ...[95, 155, 215, 275, 335].map((past) => {
    const way = out(exits + past);
    const at = scale(way, (CAGE.inner + CAGE.outer) / 2);
    return bar(add(at, v(0, CAGE.bottom, 0)), add(at, v(0, CAGE.top + 0.2, 0)), "yellow", cross(way, UP), 0.5, CAGE.outer - CAGE.inner - 0.02);
  }),
];

// ---- Down the cups. ----

const CUP = { radius: 1.2, wall: 0.6, rim: 0.16, far: 1.95, first: 41, drop: 1.6 };
const cupAt = (i: number) => around(exits + CUP.first + 90 * i, CUP.far, lastCoil.at.y - 1.65 - CUP.drop * i);
/** Which way the marble leaves the lowest one. */
const LEAVES = 272;
const cups = [0, 1, 2, 3].map((i): Section => {
  const at = cupAt(i);
  const to = subtract(cupAt(i + 1), at);
  const heading = i === 3 ? out(LEAVES) : unit(v(to.x, 0, to.z));
  return {
    name: `cup ${"abcd"[i]}`,
    color: i % 2 ? "orange" : "lime",
    steps: 1,
    stations: [{ at, heading, up: UP, width: 1.5, rim: 0, lips: [0, 0] }],
    form: { kind: "dish", radius: CUP.radius, wall: CUP.wall, gaps: [{ at: 0, wide: 66 }] },
    // What shows from below: a ring, and a rivet in its middle.
    mouldings: [
      // The first has a tall back, for the marble comes off the corkscrew at a run.
      ...(i === 0 ? [fence({ at, heading: unit(lastCoil.heading!), up: UP }, "lime", arc(0, 0, CUP.radius + CUP.rim / 2, -15, 138), 2.5, CUP.rim)] : []),
      tube(add(at, v(0, -0.36, 0)), UP, i % 2 ? "orange" : "lime", 0.72, 0.9, 0.2, 32), rivet(add(at, v(0, -0.2, 0)), v(0, -1, 0), 0.26),
    ],
  };
});
const under: Shape = { width: 1.5, lips: [0.5, 0.5] };
const sole = (degrees: number, height = -64, rest: Partial<Place> = {}) => facing(degrees, height, 8.35, rest);
const lowest: Section = {
  name: "lane beneath",
  color: "orange",
  steps: 2,
  stations: track(
    [{ at: sum(cupAt(3), scale(out(LEAVES), CUP.radius + 0.2), v(0, -0.08, 0)), heading: out(LEAVES) }, sole(258, -63), sole(236), sole(212), sole(190), sole(168)],
    under,
  ),
};
const finish: Section = {
  name: "finish",
  color: "purple",
  steps: 1,
  finish: true,
  stations: track([lowest.stations.at(-1)!, sole(150, -64, { width: 1.9 }), sole(128, -64, { width: 1.9 })], { width: 1.9, lips: [0.6, 0.6] }),
  mouldings: [
    // The stem that the cups grow from.
    tube(v(0, -9.93, 0), UP, "yellow", 0.2, 0.64, lastCoil.at.y - 0.4 + 9.93, 32),
  ],
};
{
  // Its far end is closed.
  const { at, heading, up } = finish.stations.at(-1)!;
  finish.mouldings = [
    ...finish.mouldings!,
    plate({ at: add(at, scale(heading, 0.12)), heading: up, up: heading }, "purple", [[-1.1, -0.3], [1.1, -0.3], [1.1, 0.75], [0.8, 0.95], [-0.8, 0.95], [-1.1, 0.75]], [], 0.24),
  ];
}

/** Ribs moulded under a level part, along a circle around the middle of the ball. */
const beneath = (y: number): Plane => ({ at: v(0, y, 0), heading: v(0, 0, 1), up: v(0, -1, 0) });
/** On that plane, x is right and y towards the front, so directions run backwards from there. */
const rib = (color: TrackColor, y: number, radius: number, from: number, to: number, deep = 0.22) => fence(beneath(y), color, arc(0, 0, radius, 90 - from, 90 - to), deep, 0.18);
/** Shallow ribs across the back of some track, at some of its stations. */
const ribbed = ({ color, stations }: Section, ...which: number[]): Moulding[] =>
  which.map((i) => {
    const { at, up, heading, width } = stations[i]!;
    const side = scale(unit(cross(heading, up)), width / 2 + 0.13);
    const under = add(at, scale(up, -0.34));
    return bar(subtract(under, side), add(under, side), color, unit(heading), 0.2, 0.18);
  });
/** A hoop that the track runs through. */
const hoop = ({ at, up, heading }: Station, color: TrackColor, inner = 1): Moulding => tube(sum(at, scale(up, 0.42), scale(heading, -0.25)), heading, color, inner, inner + 0.18, 0.5, 40);

const pin = (degrees: number, from: number, y: number, color: TrackColor): Moulding =>
  bar(around(degrees, from, y), around(degrees, Math.sqrt(9.97 ** 2 - y * y), y), color, onwards(degrees), 0.7, 0.5);
panel.mouldings = [...panel.mouldings!, bar(v(PANEL.far + 0.25, 2.14, 0), v(9.74, 2.14, 0), "yellow", v(0, 0, 1), 0.7, 0.5)];
bed.mouldings = [
  ...bed.mouldings,
  rib("yellow", FLOOR - 0.3, BED.radius - 0.95, 98, 192),
  rib("yellow", FLOOR - 0.3, BED.radius + 0.95, 98, 192),
  ...[107, 131, 155, 179].map((degrees) => bar(around(degrees, BED.radius - 0.95, FLOOR - 0.38), around(degrees, BED.radius + 0.95, FLOOR - 0.38), "yellow", onwards(degrees), 0.18, 0.24)),
  pin(124, 6.2, FLOOR - 0.05, "yellow"), pin(212, 6.2, FLOOR - 0.05, "yellow")];

export const ball: Track = {
  // Where it comes to rest with the ball tipped towards the player.
  start: v(0, -5.625, 7.306),
  opening: fromRotationVector(v(24 * DEGREE, 0, 0)),
  ring: "purple",
  sections: [
    ...start.sections,
    bed,
    { ...climb, mouldings: [...riveted(climb.stations[0]!), hoop(climb.stations[3]!, "purple"), ...ribbed(climb, 4, 5, 7, 8, 9, 10)] },
    rods,
    { ...front, mouldings: ribbed(front, 1, 2, 3, 4) },
    { ...panel, mouldings: [...panel.mouldings!, ...riveted(panel.stations[0]!, 0.25)] },
    { ...waves, mouldings: [...riveted(waves.stations[1]!, 0.1), ...ribbed(waves, 4, 8, 12, 16, 20, 24, 28, 32)] },
    { ...top, mouldings: [...riveted(top.stations[0]!), hoop(top.stations[3]!, "purple"), ...ribbed(top, 2, 4, 5, 6, 7, 8, 9, 10, 11)] },
    corkscrew,
    ...cups,
    { ...lowest, mouldings: ribbed(lowest, 1, 2, 3, 4) },
    finish,
  ],
};
