import { type Vec3, add, cross, dot, fromRotationVector, length, scale, subtract, unit } from "../../simulation/vector";
import type { Edges, Opening, Section, Station, Track, TrackColor } from "../index";
import { type Flat, type Moulding, type Plane, circle, fence, plate, rivet, slot, thickened, tube } from "../mouldings";

/**
 * The wall climber. The marble runs around the rim of the plate and across its middle, then
 * climbs the left wall, crosses the ceiling, comes down the right wall into a dish, runs along
 * the back wall in the orange channel, and comes back to the floor for a spiral down through
 * the plate. Whatever it runs on always curves up ahead of it, so it lies in the bend while
 * the ball is turned after it. Between these arches, all along the shell, the ball is empty.
 *
 * Directions around the ball are in degrees from the front: 90 is right, 180 back, 270 left.
 */
export const name = "Wall climber";

const UP: Vec3 = { x: 0, y: 1, z: 0 };
const DEGREE = Math.PI / 180;
const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** A level direction out from the middle, and a place that far out and that high. */
const out = (degrees: number) => v(Math.sin(degrees * DEGREE), 0, Math.cos(degrees * DEGREE));
const around = (degrees: number, radius: number, y = 0) => add(scale(out(degrees), radius), v(0, y, 0));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const eased = (t: number) => t * t * (3 - 2 * t);

interface Shape {
  width: number;
  lips: Edges;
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
  const between = (points: readonly Vec3[], i: number) => {
    const [a, b] = [Math.max(0, i - 1), Math.min(points.length - 1, i + 1)];
    return subtract(points[b]!, points[a]!);
  };
  const spots = places.map(({ at }) => at);
  return places.map((place, i): Station => {
    const [a, b] = [Math.max(0, i - 1), Math.min(places.length - 1, i + 1)];
    let far = 0;
    for (let k = a; k < b; k++) far += length(subtract(spots[k + 1]!, spots[k]!));
    return {
      at: place.at,
      heading: unit(place.heading ?? between(spots, i)),
      up: ups[i]!,
      rolling: scale(between(ups, i), 1 / far),
      rim: 0,
      width: place.width ?? shape.width,
      lips: place.lips ?? shape.lips,
    };
  });
}

const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count));

// ---- The plate ----

const level: Plane = { at: v(0, -0.02, 0), heading: v(0, 0, -1), up: UP };
const flat = (x: number, z: number): Flat => [x, -z];
/** A slot around the middle of the plate, between two directions. */
const cut = (radius: number, width: number, from: number, to: number) => slot(0, 0, radius, width, from - 90, to - 90);

const RIM = 7.8;
const EDGE = 8.7;
/** Where the lane across the middle runs. */
const MIDDLE = 0.2;
const lane: Shape = { width: 1.5, lips: [0.35, 0.35] };

/** The spiral through the plate. */
const SPIRAL = { x: 0.8, z: -3.75, radius: 2.1 };

// ---- Start block ----

const NOTCH = { floor: 0.55, pitch: 1.72, front: 8.05, back: 6.3 };
const notch: Shape = { width: 1.15, lips: [0.6, 0.6] };
const DIGITS: readonly (readonly Flat[])[] = [
  [[-0.14, 0.2], [0.03, 0.34], [0.03, -0.34]],
  [[-0.2, 0.2], [-0.08, 0.33], [0.1, 0.32], [0.19, 0.18], [0.12, 0], [-0.2, -0.33], [0.22, -0.33]],
  [[-0.19, 0.27], [0, 0.34], [0.18, 0.2], [0.02, 0.03], [0.2, -0.16], [0, -0.35], [-0.2, -0.26]],
];

function startNotch(which: 0 | 1 | 2, color: TrackColor): { from: Place[]; block: Moulding[]; start: Vec3 } {
  const x = (which - 1) * NOTCH.pitch;
  const { floor, front, back } = NOTCH;
  const half = NOTCH.pitch / 2 - 0.02;
  const facing = (z: number): Plane => ({ at: v(x, 0, z), heading: UP, up: v(0, 0, 1) });
  const body: Flat[] = [
    [-half, -0.29], [half, -0.29], [half, floor + 0.66], [0.65, floor + 0.66],
    [0.65, floor - 0.15], [-0.65, floor - 0.15], [-0.65, floor + 0.66], [-half, floor + 0.66],
  ];
  const wall: Flat[] = [[-half, -0.31], [half, -0.31], [half, floor + 0.8], [0.45, floor + 0.8], [0.22, floor + 0.5], [-0.22, floor + 0.5], [-0.45, floor + 0.8], [-half, floor + 0.8]];
  const ink = color === "purple" ? "yellow" : "purple";
  return {
    from: [
      { at: v(x, floor, front - 0.04), heading: v(0, 0, -1), ...notch },
      { at: v(x, floor, back), heading: v(0, 0, -1), ...notch },
    ],
    block: [
      plate(facing(front - 0.02), color, body, [], front - back - 0.3),
      plate(facing(front + 0.26), color, wall, [], 0.3),
      fence({ ...facing(front + 0.25), at: v(x, 0.38, front + 0.25) }, ink, DIGITS[which]!, 0.05, 0.1),
    ],
    start: v(x, floor + 0.5, front - 0.56),
  };
}
const one = startNotch(0, "yellow");
const two = startNotch(1, "purple");
const three = startNotch(2, "yellow");

// ---- Dishes ----

interface Hung {
  at: Vec3;
  up: Vec3;
  /** The way out. */
  heading: Vec3;
}
const DISH = { radius: 1.7, wall: 0.55 };

function dish(title: string, { at, up, heading }: Hung, openings: readonly { towards: Vec3; wide: number }[]): Section {
  const right = cross(heading, up);
  return {
    name: title,
    color: "purple",
    steps: 1,
    stations: [{ at, heading, up, width: 1.5, rim: 0, lips: [0, 0] }],
    form: {
      kind: "dish",
      ...DISH,
      gaps: openings.map(({ towards, wide }) => ({ at: Math.atan2(dot(towards, right), dot(towards, heading)) / DEGREE, wide })),
    },
    // What fastens it shows on its back.
    mouldings: [0.4, -0.4].map((aside) => rivet(add(at, add(scale(right, aside), scale(up, -0.2))), scale(up, -1), 0.2)),
  };
}
/** Where track ends that lets the marble drop into a dish from one side: a little above its floor, just inside its wall. */
const above = ({ at, up }: Hung, side: Vec3): Place => ({
  at: add(at, add(scale(side, 1.3), scale(up, 0.34))),
  heading: scale(side, -1),
  up,
});
/** Where track starts that takes the marble on from a dish: right outside its wall, a hair lower. */
const beyond = ({ at, up, heading }: Hung): Place => ({ at: add(at, add(scale(heading, 1.92), scale(up, -0.08))), heading, up });

/** On the right wall, square to the shell. */
const RIGHT = { towards: 65, height: 26, far: 7.7 };
const [sinR, cosR] = [Math.sin(RIGHT.height * DEGREE), Math.cos(RIGHT.height * DEGREE)];
const rightOut = out(RIGHT.towards);
const rightDown = add(scale(rightOut, sinR), v(0, -cosR, 0));
const rightDish: Hung = {
  at: add(scale(rightOut, RIGHT.far * cosR), v(0, RIGHT.far * sinR, 0)),
  up: add(scale(rightOut, -cosR), v(0, -sinR, 0)),
  heading: v(Math.cos(RIGHT.towards * DEGREE), 0, -Math.sin(RIGHT.towards * DEGREE)),
};

/** At the back on the left, leaning back like a plate on a dresser. */
const LEFT = { towards: 215, lean: 35, far: 5.9, y: 3.3 };
const [sinL, cosL] = [Math.sin(LEFT.lean * DEGREE), Math.cos(LEFT.lean * DEGREE)];
const leftIn = scale(out(LEFT.towards), -1);
const leftAlong = v(Math.cos(LEFT.towards * DEGREE), 0, -Math.sin(LEFT.towards * DEGREE));
const leftDish: Hung = {
  at: around(LEFT.towards, LEFT.far, LEFT.y),
  up: add(scale(leftIn, cosL), v(0, sinL, 0)),
  heading: add(scale(leftIn, sinL), v(0, -cosL, 0)),
};

// ---- The route ----

const first: Section = {
  name: "first bend",
  color: "yellow",
  steps: 3,
  stations: track(
    [
      ...one.from,
      { at: v(-1.75, 0.12, 4.9), heading: v(-0.15, -0.15, -1), width: 1.4, lips: [0.4, 0.4] },
      { at: v(-3.6, 0, 3.3), heading: v(-1, 0, -0.1) },
      { at: v(-5.9, 0, 3.55), heading: v(-1, 0, -0.05) },
      { at: around(-72, RIM), heading: v(-0.31, 0, -0.95) },
    ],
    lane,
  ),
  mouldings: one.block,
};

const HAIRPIN = 1.75;
const around3 = track(
  [
    ...steps(-72, -254, 9).map((degrees) => ({
      at: around(degrees, RIM),
      heading: v(-Math.cos(degrees * DEGREE), 0, Math.sin(degrees * DEGREE)),
      // The way out to the shell is guarded less and less.
    })),
    { at: v(7.55, 0, MIDDLE - HAIRPIN), heading: v(0, 0, 1) },
    { at: v(7.55 - 0.293 * HAIRPIN, 0, MIDDLE - 0.293 * HAIRPIN), heading: v(-1, 0, 1), lips: [0.35, 0.55] },
    { at: v(7.55 - HAIRPIN, 0, MIDDLE), heading: v(-1, 0, 0) },
  ],
  lane,
);

/** Along x, where the second start joins, the lane is open to the front. */
const middle: Section = {
  name: "middle lane",
  color: "yellow",
  steps: 3,
  stations: track(
    [
      { at: v(7.55 - HAIRPIN, 0, MIDDLE), heading: v(-1, 0, 0) },
      { at: v(0.75, 0, MIDDLE), heading: v(-1, 0, 0) },
      { at: v(0.25, 0, MIDDLE), heading: v(-1, 0, 0), lips: [0, 0.35] },
      { at: v(-1.25, 0, MIDDLE), heading: v(-1, 0, 0), lips: [0, 0.35] },
      { at: v(-1.75, 0, MIDDLE), heading: v(-1, 0, 0) },
      { at: v(-3.4, 0, MIDDLE), heading: v(-1, 0, 0) },
    ],
    lane,
  ),
};

const edgeLane: Section = {
  name: "rim lane",
  color: "yellow",
  steps: 7,
  stations: around3,
  mouldings: [
    // The plate, cut out wherever nothing runs.
    plate(level, "yellow", circle(0, 0, EDGE), [
      circle(SPIRAL.x, -SPIRAL.z, SPIRAL.radius + 0.95),
      cut(5.3, 0.75, 218, 256),
      cut(6.25, 0.75, 208, 258),
      cut(6.3, 0.75, 110, 137),
      cut(5.35, 0.75, 110, 121),
      cut(7.6, 0.75, -54, -24),
      cut(6.6, 0.75, -52, -30),
      cut(7.6, 0.75, 34, 60),
      cut(6.6, 0.75, 30, 66),
      thickened([flat(-1.6, 1.75), flat(-5.6, 1.75)], 0.85),
    ]),
    tube(around(31, 7.95, -0.1), UP, "yellow", 0.26, 0.55, 1.1, 32),
    ...[45, 135, 225, 315].map((degrees) =>
      plate({ at: around(degrees, 0, 0.1), heading: out(degrees), up: UP }, "yellow", [[-0.36, EDGE - 0.2], [0.36, EDGE - 0.2], [0.36, 9.98], [-0.36, 9.98]], [], 0.46),
    ),
    tube(add(around(-128, RIM, 0.42), scale(v(-Math.cos(-128 * DEGREE), 0, Math.sin(-128 * DEGREE)), -0.22)), v(-Math.cos(-128 * DEGREE), 0, Math.sin(-128 * DEGREE)), "purple", 0.98, 1.16, 0.44),
  ],
};

/** The left arch: a bend up from the floor, and from there along the shell to its top. */
const ARCH = { bend: 2.4, far: 7.25 };
const bendAt = { x: -Math.sqrt((ARCH.far - ARCH.bend) ** 2 - ARCH.bend ** 2), y: ARCH.bend };
const leaves = Math.atan2(bendAt.y, -bendAt.x) / DEGREE;
/** Over the ball from the left to the right dish, at an angle above the left: always facing the middle. */
const lands = 180 - Math.atan2(rightDish.at.y, rightDish.at.x) / DEGREE;
function overhead(degrees: number, far: number): Place {
  const t = Math.max(0, (degrees - leaves) / (lands - leaves));
  // From straight across, it swings to the front little by little.
  const aside = mix(MIDDLE / ARCH.far, rightDish.at.z / Math.hypot(rightDish.at.x, rightDish.at.y), 0.6 * t * t + 0.4 * t ** 3);
  const way = unit(v(-Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE), aside));
  return { at: scale(way, far), up: scale(way, -1) };
}
/** Which way it comes to the dish. */
const arriving = unit(subtract(overhead(lands, 1).at, overhead(lands - 1, 1).at));
const strap: Shape = { width: 1.4, lips: [0.4, 0.4] };
const climb: Section = {
  name: "left arch",
  color: "lime",
  steps: 4,
  stations: track(
    [
      middle.stations.at(-1)!,
      ...steps(-90, leaves, 5).map((degrees): Place => {
        const way = v(-Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE), 0);
        return { at: add(v(bendAt.x, bendAt.y, MIDDLE), scale(way, ARCH.bend)), up: scale(way, -1), heading: v(Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE), 0) };
      }),
      ...steps(leaves, 88, 4).slice(1).map((degrees) => overhead(degrees, ARCH.far)),
    ],
    strap,
  ),
};

const channel: Shape = { width: 1.6, lips: [0.85, 0.85] };
const enters = above(rightDish, scale(arriving, -1));
const down: Section = {
  name: "right arch",
  color: "orange",
  steps: 2,
  stations: track(
    [
      { ...overhead(80, ARCH.far + 0.28), width: 1.95 },
      ...steps(80, lands - 20, 4).slice(1).map((degrees) => overhead(degrees, ARCH.far + 0.28)),
      { ...enters, lips: [0.6, 0.6] },
    ],
    channel,
  ),
};

const intoLeft = above(leftDish, scale(leftAlong, -1));
const fromRight = beyond(rightDish);
/** Along the back, standing on edge: its floor faces the middle of the ball. Its walls bulge in and out. */
const back: Section = {
  name: "back channel",
  color: "orange",
  steps: 5,
  stations: (() => {
    const [a, b] = [fromRight.at, intoLeft.at];
    const angle = (p: Vec3) => (Math.atan2(p.x, p.z) / DEGREE + 360) % 360;
    const [from, to] = [angle(a), angle(b)];
    const count = 10;
    return track(
      steps(0, 1, count).map((t, i): Place => {
        if (i === 0) return { ...fromRight, width: 1.7 };
        if (i === count) return { ...intoLeft, width: 1.5, lips: [0.5, 0.5] };
        const degrees = mix(from, to, t);
        const share = eased(t);
        const lean = mix(-RIGHT.height, LEFT.lean, share) * DEGREE;
        const far = mix(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z), t ** 3);
        const tall = mix(a.y, b.y, share) + 0.35 * Math.sin(Math.PI * t);
        return {
          at: around(degrees, far + 0.25 * Math.sin(Math.PI * t), tall),
          up: add(scale(out(degrees), -Math.cos(lean)), v(0, Math.sin(lean), 0)),
          width: i > 1 && i < count - 1 ? (i % 2 ? 1.5 : 2.0) : 1.6,
        };
      }),
      channel,
    );
  })(),
};

/** So far around the spiral, in degrees, from where the marble comes on to it. */
const spiralAt = (turned: number): Place => {
  // Where the way from the dish touches the circle.
  const a = (LEFT.towards + 90 + turned) * DEGREE;
  const y = -(turned / 360) * 1.65;
  return {
    at: v(SPIRAL.x + SPIRAL.radius * Math.sin(a), y, SPIRAL.z + SPIRAL.radius * Math.cos(a)),
    heading: v(Math.cos(a), -1.65 / (2 * Math.PI * SPIRAL.radius), -Math.sin(a)),
  };
};
const landing: Section = {
  name: "strap to the floor",
  color: "lime",
  steps: 1,
  stations: track([beyond(leftDish), spiralAt(0)], strap),
};
const lowered: Shape = { width: 1.4, lips: [0.4, 0.4] };
const spiral: Section = {
  name: "spiral",
  color: "orange",
  steps: 4,
  stations: track(steps(0, 360, 9).map(spiralAt), lowered),
};
/** Below the plate to the front, where one sees it from outside. */
const sweep: Section = {
  name: "lower sweep",
  color: "orange",
  steps: 4,
  stations: track(
    [
      spiral.stations.at(-1)!,
      { at: v(1.35, -2.3, 1.3), heading: v(0.45, -0.18, 0.9) },
      { at: v(1.0, -2.85, 4.4), heading: v(-0.65, -0.16, 0.75) },
      { at: v(-1.7, -3.3, 5.2), heading: v(-1, -0.14, -0.12) },
    ],
    lowered,
  ),
};
{
  const { at, heading } = sweep.stations[1]!;
  const way = unit(v(heading.x, 0, heading.z));
  // Hangs it from the plate.
  sweep.mouldings = [tube(add(v(at.x, at.y + 0.62, at.z), scale(way, -0.25)), way, "purple", 1.22, 1.42, 0.5)];
}

const last = sweep.stations.at(-1)!;
const CUP = { radius: 1.05, wall: 0.16, deep: 0.95 };
const lastWay = unit(v(last.heading.x, 0, last.heading.z));
const cupAt = add(add(last.at, scale(lastWay, 0.75)), v(0, -1.35, 0));
const cup: Section = {
  name: "finish cup",
  color: "purple",
  steps: 1,
  finish: true,
  stations: track([-0.7, 0.7].map((far) => ({ at: add(cupAt, scale(lastWay, far)), heading: lastWay })), { width: 1.4, lips: [0, 0] }),
  mouldings: [
    plate({ at: add(cupAt, v(0, -0.02, 0)), heading: lastWay, up: UP }, "purple", circle(0, 0, CUP.radius + 0.1), [], 0.32),
    tube(add(cupAt, v(0, -0.36, 0)), UP, "purple", CUP.radius, CUP.radius + CUP.wall, CUP.deep + 0.36),
  ],
};

// ---- Starts 2 and 3 ----

const second: Section = {
  name: "second start",
  color: "purple",
  steps: 0,
  stations: track(
    [...two.from, { at: v(-0.12, 0.22, 4.9), heading: v(-0.18, -0.15, -1), lips: [0.5, 0.5] }, { at: v(-0.37, 0.14, 3.55), heading: v(-0.15, 0, -1), lips: [0.4, 0.4] }],
    notch,
  ),
  mouldings: two.block,
};
const secondLane: Section = {
  name: "second lane",
  color: "yellow",
  steps: 0,
  stations: track([{ at: v(-0.37, 0.08, 3.6), heading: v(-0.15, 0, -1) }, { at: v(-0.5, 0.08, MIDDLE + 0.8), heading: v(0, 0, -1) }], lane),
};
const climbs = 180 - (90 - RIGHT.height);
const lowEnd = above(rightDish, rightDown);
const lowBend = lowEnd.at.y / (1 - Math.cos(climbs * DEGREE));
const lowFar = dot(lowEnd.at, rightOut) - lowBend * Math.sin(climbs * DEGREE);
const third: Section = {
  name: "third start",
  color: "yellow",
  steps: 0,
  stations: track(
    [
      ...three.from,
      { at: v(1.8, 0.1, 4.7), heading: v(0.1, -0.1, -1), width: 1.4, lips: [0.4, 0.4] },
      { at: v(3.5, 0, 2.35), heading: v(1, 0, -0.1) },
      { at: scale(rightOut, lowFar), heading: rightOut },
    ],
    lane,
  ),
  mouldings: three.block,
};
const lowStrap: Section = {
  name: "strap up the right wall",
  color: "lime",
  steps: 0,
  stations: track(
    [
      third.stations.at(-1)!,
      ...steps(0, climbs, 4).slice(1).map((degrees): Place => {
        const [s, c] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)];
        return {
          at: add(scale(rightOut, lowFar + lowBend * s), v(0, lowBend * (1 - c), 0)),
          heading: add(scale(rightOut, c), v(0, s, 0)),
          up: add(scale(rightOut, -s), v(0, c, 0)),
        };
      }),
    ],
    strap,
  ),
};

/** A pair of rivets side by side through the floor of some track, seen from behind it. */
const riveted = ({ at, up, heading }: Station, back: number, thickness = 0.3): Moulding[] => {
  const top = unit(up);
  const ahead = unit(heading);
  const side = unit(cross(ahead, top));
  return [0.4, -0.4].map((aside) =>
    rivet(add(add(at, scale(ahead, back)), add(scale(side, aside), scale(top, -thickness))), scale(top, -1), 0.2),
  );
};

const opening = fromRotationVector({ x: 26 * DEGREE, y: 0, z: 0 });
const from = (start: Vec3): Opening => ({ start, opening });

export const ball: Track = {
  ...from(one.start),
  later: [
    { ...from(two.start), step: 11 },
    { ...from(three.start), step: 20 },
  ],
  ring: "purple",
  sections: [
    second,
    secondLane,
    third,
    lowStrap,
    first,
    edgeLane,
    middle,
    climb,
    { ...down, mouldings: riveted(down.stations[0]!, 0.35) },
    dish("right dish", rightDish, [
      { towards: rightDish.heading, wide: 66 },
      { towards: rightDown, wide: 64 },
      { towards: scale(arriving, -1), wide: 68 },
    ]),
    back,
    dish("left dish", leftDish, [
      { towards: leftDish.heading, wide: 60 },
      { towards: scale(leftAlong, -1), wide: 68 },
    ]),
    landing,
    spiral,
    sweep,
    cup,
  ],
};
