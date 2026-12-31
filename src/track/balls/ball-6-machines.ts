import { type Vec3, add, cross, dot, scale, subtract, unit } from "../../simulation/vector";
import type { Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, arc, circle, fence, plate, tube } from "../mouldings";
import { turnedSolid } from "../shapes";

/**
 * The works of the clockwork: a cogwheel in a loop, a pendulum, a crane, a drawbridge, a drum with
 * two doors and a signal arm. Each has one moving part, that nothing drives but gravity, the marble
 * and the turning of the maze ball. "Level", "above" and "right" are those of the station given.
 */

const DEGREE = Math.PI / 180;
const sin = (degrees: number) => Math.sin(degrees * DEGREE);
const cos = (degrees: number) => Math.cos(degrees * DEGREE);

type Seat = Pick<Station, "at" | "heading" | "up">;

/** Directions at a place, square to one another, and places by them: onwards, above and to the right. */
export function frame({ at, heading, up }: Seat) {
  const above = unit(up);
  const ahead = unit(subtract(heading, scale(above, dot(heading, above))));
  const right = cross(ahead, above);
  const way = (x: number, y: number, z = 0): Vec3 => add(add(scale(ahead, x), scale(above, y)), scale(right, z));
  return { ahead, above, right, way, place: (x: number, y: number, z = 0) => add(at, way(x, y, z)) };
}

/** A plate that stands along the way, drawn by onwards and above, its middle so far to the right. */
export function alongside(on: Seat, aside: number, color: Moulding["color"], outline: readonly Flat[], thickness: number, holes: readonly (readonly Flat[])[] = []): Moulding {
  const { place, above, right } = frame(on);
  return plate({ at: place(0, 0, aside + thickness / 2), heading: above, up: right }, color, outline, holes, thickness);
}
/** A plate that stands across the way, drawn by right and above, its middle so far on. */
export function athwart(on: Seat, onwards: number, color: Moulding["color"], outline: readonly Flat[], thickness: number, holes: readonly (readonly Flat[])[] = []): Moulding {
  const { place, above, ahead } = frame(on);
  return plate({ at: place(onwards - thickness / 2, 0), heading: above, up: scale(ahead, -1) }, color, outline, holes, thickness);
}
/** A flat bar from one spot of a drawing to another. */
export function strip([x, y]: Flat, [u, w]: Flat, wide: number): Flat[] {
  const long = Math.hypot(u - x, w - y);
  const [a, b] = [(-(w - y) / long) * (wide / 2), ((u - x) / long) * (wide / 2)];
  return [[x + a, y + b], [x - a, y - b], [u - a, w - b], [u + a, w + b]];
}
const box = (x0: number, y0: number, x1: number, y1: number): Flat[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** What a moving part is known by: a scrap of ribbon that lies hidden in its plastic, along `way` from `at`. */
const core = (at: Vec3, way: Vec3, up: Vec3, half: number, thickness = 0.1, width = 0.2): Station[] =>
  [-half, half].map((far) => ({ at: add(at, add(scale(unit(way), far), scale(unit(up), thickness / 2))), heading: way, up, width, rim: 0, thickness }));

// ---- The cogwheel ----

export const COG = { floor: 2.85, tip: 2.62, root: 1.62, teeth: 7 };

/**
 * Half a loop with a great cogwheel in it. The marble goes in at the bottom between two teeth, and
 * turns the wheel along as the ball is turned over about its axle, until it comes out on the
 * ceiling. `at` is the middle of the axle and `heading` the way in, at the bottom.
 */
export function cogwheel(at: Vec3, heading: Vec3, up: Vec3, steps: number, colors: { loop: TrackColor; cog: TrackColor; hub: TrackColor; arms: TrackColor }) {
  const on: Seat = { at, heading, up };
  const { place, way, right } = frame(on);
  const R = COG.floor;
  const round = (degrees: number): Station => ({
    at: place(R * sin(degrees), -R * cos(degrees)),
    heading: way(cos(degrees), sin(degrees)),
    up: way(-sin(degrees), cos(degrees)),
    rolling: way(-cos(degrees) / R, -sin(degrees) / R),
    width: 1.5,
    rim: 0,
    lips: [0.65, 0.65],
  });
  const outline: Flat[] = Array.from({ length: COG.teeth }, (_, i) => {
    const middle = (360 * i) / COG.teeth + 12;
    const spot = (radius: number, degrees: number): Flat => [radius * cos(middle + degrees), radius * sin(middle + degrees)];
    const root = 360 / COG.teeth / 2;
    return [spot(COG.root, -root), spot(COG.root, -root * 0.72), spot(COG.root, -13), spot(COG.tip - 0.08, -5.2), spot(COG.tip, -3.6), spot(COG.tip, 3.6), spot(COG.tip - 0.08, 5.2), spot(COG.root, 13), spot(COG.root, root * 0.72)];
  }).flat();
  const windows = Array.from({ length: 5 }, (_, i) => circle(1.0 * cos(72 * i), 1.0 * sin(72 * i), 0.36));
  return {
    entry: round(0),
    end: round(180),
    sections: [
      {
        name: "cogwheel loop",
        color: colors.loop,
        steps,
        stations: Array.from({ length: 7 }, (_, i) => round(30 * i)),
        // Arms from the back of the loop hold the axle.
        mouldings: [1, -1].map((side) => alongside(on, side * 0.99, colors.arms, [[-0.1, -0.36], [0.2, -0.42], [R + 0.28, -0.7], [R + 0.28, 0.7], [0.2, 0.42], [-0.1, 0.36], [-0.32, 0.2], [-0.32, -0.2]], 0.2, [circle(1.05, 0, 0.2), circle(1.75, 0, 0.26)])),
      },
      {
        name: "cogwheel",
        color: colors.cog,
        steps: 0,
        bare: true,
        stations: core(at, way(1, 0), right, 0.4),
        hinge: { at, axis: right, drag: 3, axle: { from: 0.3, to: 1.2 } },
        mouldings: [
          alongside(on, 0, colors.cog, outline, 0.56, windows),
          ...[1, -1].map((side) => tube(add(at, scale(right, side * 0.26)), scale(right, side), colors.hub, 0.1, 0.5, 0.14, 28)),
        ],
      },
    ] as Section[],
  };
}

// ---- The pendulum ----

/** A clock's pendulum that hangs in the way between two hoops, and swings from side to side. The marble squeezes by when it is out to one side, or shoulders it out of the way. */
export function pendulum(on: Station, colors: { frame: TrackColor; bob: TrackColor; rod: TrackColor }) {
  const { place, ahead, above } = frame(on);
  const high = 2.95;
  const half = on.width / 2 + 0.17;
  const bob = place(-0.46, 1.12);
  return {
    mouldings: [0.86, -0.86].map((far) =>
      athwart(on, far, colors.frame, [[-half - 0.26, -0.3], [-half, -0.3], [-half, 1.7], [-half + 0.35, 2.5], [half - 0.35, 2.5], [half, 1.7], [half, -0.3], [half + 0.26, -0.3], [half + 0.26, 1.85], [half - 0.35, 3.3], [0.35 - half, 3.3], [-half - 0.26, 1.85]], 0.22),
    ),
    section: {
      name: "pendulum",
      color: colors.bob,
      steps: 0,
      bare: true,
      stations: core(place(0, 1), above, ahead, 0.3),
      hinge: { at: place(0, high), axis: ahead, limits: [-34 * DEGREE, 34 * DEGREE], drag: 0.6, axle: { from: 0.12, to: 1, light: true } },
      mouldings: [
        { color: colors.bob, shape: turnedSolid(bob, ahead, [[0, 0], [0.02, 0.08], [0.3, 0.54], [0.38, 0.6], [0.54, 0.6], [0.62, 0.54], [0.9, 0.08], [0.92, 0]], 36) },
        athwart(on, 0, colors.rod, [[-0.13, 1.4], [0.13, 1.4], [0.13, high + 0.1], [0.24, high + 0.3], [-0.24, high + 0.3], [-0.13, high + 0.1]], 0.2),
      ],
    } as Section,
  };
}

// ---- The crane ----

export const CRANE = { arm: 2.5, from: 47, swing: 90, ledge: 0.35, weight: 1.8 };

/**
 * A cup on a long arm. The marble's weight takes it down in a wide arc to the side, while the
 * weight at the other end of the arm goes up; at the bottom the cup has tipped so far that the
 * marble rolls out. Empty, it goes up again. The arm's axle is to the `side` of the way in.
 */
export function crane(from: Station, side: "left" | "right", colors: { cup: TrackColor; arm: TrackColor; weight: TrackColor }) {
  const { way, place, ahead, above, right } = frame(from);
  const sign = side === "right" ? 1 : -1;
  const { arm, swing, ledge, weight } = CRANE;
  const middle = 1.0;
  /** Towards the axle, and above. */
  const spot = (q: number, y: number, on = middle) => place(on, y, sign * q);
  const lean = 10;
  const cupUp = way(0, cos(lean), sign * sin(lean));
  const axle = { q: arm * cos(CRANE.from), y: -ledge - arm * sin(CRANE.from) };
  const floor = (on: number): Station => ({ at: spot(0, -ledge, on), heading: ahead, up: cupUp, width: 1.3, rim: 0, thickness: 0.22, lips: sign > 0 ? [0.3, 1] : [1, 0.3] });
  const cup: Seat = floor(middle);
  const flat = (q: number, y: number): Flat => [sign * q, y];
  const plane: Seat = { at: spot(0, 0), heading: ahead, up: above };
  const beyond = { q: axle.q + weight * cos(CRANE.from), y: axle.y - weight * sin(CRANE.from) };
  const [near, far] = [0.3, 1.72];
  /** Where the cup ends up. */
  const last = { q: axle.q - arm * cos(swing - CRANE.from), y: axle.y - arm * sin(swing - CRANE.from) };
  return {
    axle: spot(axle.q, axle.y),
    /** The middle of the cup's floor once it is down, and the way that the marble leaves it. */
    down: spot(last.q, last.y),
    leaves: scale(right, -sign),
    ahead,
    /** Holds the axle on both sides, and stands on what lies beneath. */
    yoke: [0.82, -0.82].map((far) => athwart(plane, far, colors.weight, strip(flat(axle.q - 0.05, axle.y + 0.3), flat(axle.q + 0.35, -5.95), 0.5), 0.2)),
    section: {
      name: "crane",
      color: colors.cup,
      steps: 1,
      stations: [floor(near), floor((near + far) / 2), floor(far)],
      // Its outer end goes down.
      hinge: { at: spot(axle.q, axle.y), axis: scale(ahead, -sign), limits: [0, swing * DEGREE], drag: 60, axle: { from: 0.2, to: 0.95, light: true } },
      mouldings: [
        athwart(cup, far - middle + 0.05, colors.cup, [[-0.8, -0.22], [0.8, -0.22], [0.8, 0.9], [0.65, 1.05], [-0.65, 1.05], [-0.8, 0.9]], 0.16),
        athwart(cup, near - middle - 0.03, colors.cup, box(-0.8, -0.22, 0.8, 0.12), 0.14),
        // The arm, from beneath the cup past the axle to the weight.
        athwart(plane, 0, colors.arm, strip(flat(0.12, -ledge - 0.25), flat(beyond.q, beyond.y), 0.46), 0.3),
        { color: colors.weight, shape: tube(spot(beyond.q, beyond.y, middle - 0.55), ahead, "steel", 0.12, 1.15, 1.1, 40).shape },
      ],
    } as Section,
  };
}

// ---- The drawbridge ----

export const BRIDGE = { gap: 2.85, up: 54 };

/** A bridge that weights on both sides hold up in the marble's way. Pushed against, it goes over and down across the gap. */
export function drawbridge(from: Station, colors: { bridge: TrackColor; weight: TrackColor; frame: TrackColor }) {
  const { place, way, ahead, above, right } = frame(from);
  const pivot = { x: 0.44, y: -0.22 };
  const hinge = place(pivot.x, pivot.y);
  const deck = (x: number, lip: number): Station => ({ at: place(x, -0.03), heading: ahead, up: above, width: 1.05, rim: 0, thickness: 0.2, lips: [lip, lip] });
  const out = from.width / 2 + 0.15;
  const beside = out + 0.28;
  const holds = out + 0.65;
  return {
    /** Where the track goes on. */
    end: { ...from, at: place(BRIDGE.gap, -0.12) } as Station,
    mouldings: [
      ...[1, -1].map((side) => alongside(from, side * holds, colors.frame, [[-2.35, -0.7], [-1.75, -0.7], [0.6, -0.5], [0.76, -0.3], [0.76, -0.12], [0.6, 0.08], [0.26, 0.08], [-1.75, -0.3], [-2.35, -0.25]], 0.2)),
      athwart(from, -2.05, colors.frame, box(-holds, -0.65, holds, -0.27), 0.5),
    ],
    section: {
      name: "drawbridge",
      color: colors.bridge,
      steps: 1,
      stations: [deck(pivot.x - 0.24, 0.05), deck(0.9, 0.3), deck(BRIDGE.gap - 0.2, 0.3)],
      hinge: { at: hinge, axis: right, limits: [0, BRIDGE.up * DEGREE], drag: 5, axle: { from: beside - 0.1, to: holds + 0.16, light: true } },
      mouldings: [
        tube(add(hinge, scale(right, -beside - 0.1)), right, colors.bridge, 0.05, 0.17, 2 * beside + 0.2, 20),
        ...[1, -1].flatMap((side) => [
          alongside({ at: hinge, heading: ahead, up: above }, side * beside, colors.bridge, strip([0.15, 0], [-1.1, -0.05], 0.3), 0.24),
          tube(add(hinge, add(way(-1.2, -0.06), scale(right, side * beside - 0.15))), right, colors.weight, 0.1, 0.57, 0.27, 28),
        ]),
      ],
    } as Section,
  };
}

// ---- The drum ----

export const DRUM = { dish: 1.64, ring: 1.44, wall: 0.7 };

/**
 * A drum with a door on each side that turns in a round dish. The hand on its lid is heavy and always
 * points downhill, so the doors face the way in as the marble comes, and have to be brought
 * around to the way out by tipping the ball that way.
 */
export function drum(at: Vec3, up: Vec3, enters: Vec3, leaves: Vec3, colors: { dish: TrackColor; drum: TrackColor; hand: TrackColor }) {
  const on: Seat = { at, heading: leaves, up };
  const { above, ahead, right, place } = frame(on);
  const into = unit(subtract(enters, scale(above, dot(enters, above))));
  const back = Math.atan2(-dot(into, right), -dot(into, ahead)) / DEGREE;
  const lane = { width: 1.4, rim: 0, lips: [0.6, 0.6] as const };
  /** Turned so that the hand points along the way in. */
  const facing: Seat = { at, heading: into, up: above };
  const first = frame(facing);
  const top = 1.18;
  const lid = { ...facing, at: place(0, top + 0.5) };
  return {
    entry: { at: add(at, add(scale(into, -DRUM.dish - 0.12), scale(above, 0.17))), heading: into, up: above, ...lane } as Station,
    exit: { at: place(DRUM.dish + 0.14, -0.05), heading: ahead, up: above, ...lane } as Station,
    sections: [
      {
        name: "drum",
        color: colors.dish,
        steps: 1,
        stations: [{ at, heading: ahead, up: above, width: 1.5, rim: 0, lips: [0, 0] }],
        form: { kind: "dish", radius: DRUM.dish, wall: DRUM.wall, gaps: [{ at: 0, wide: 54 }, { at: back, wide: 54 }] },
      },
      {
        name: "drum doors",
        color: colors.drum,
        steps: 0,
        bare: true,
        stations: core(first.place(0, top + 0.4), into, above, 0.6),
        hinge: { at, axis: above, drag: 4 },
        mouldings: [
          ...[0, 180].map((turn) => fence({ ...facing, at: place(0, 0.18) }, colors.drum, arc(0, 0, DRUM.ring, turn - 56, turn + 56), top - 0.1, 0.13)),
          tube(place(0, top), above, colors.drum, DRUM.ring - 0.12, DRUM.ring + 0.09, 0.3, 48),
          // The hand. Its long end is the heavy one.
          plate(lid, colors.hand, [[-0.16, -1.5], [0.16, -1.5], [0.2, 0], [0.24, 1], [0.62, 1.05], [0, 1.9], [-0.62, 1.05], [-0.24, 1], [-0.2, 0]], [], 0.24),
          tube(place(0, top + 0.24), above, colors.drum, 0.08, 0.36, 0.42, 28),
          tube(first.place(1.32, top + 0.2), above, colors.hand, 0.05, 0.42, 0.42, 28),
        ],
      },
    ] as Section[],
  };
}

// ---- The signal arm ----

/**
 * A railway signal's arm across the way, with a grating down to the floor. Its weight hangs on the
 * right and keeps it shut. The ball has to be tipped well over to the left, which lifts the arm;
 * the marble then rolls by along its left wall. Give the track there high walls.
 */
export function signal(on: Station, colors: { arm: TrackColor; weight: TrackColor; post: TrackColor }) {
  const { place, ahead, right } = frame(on);
  const [aside, high] = [2.15, 1.25];
  const half = on.width / 2 - 0.15;
  const outer = on.width / 2 + 0.13;
  const heavy = { z: aside + 0.42, y: high - 1.35 };
  return {
    mouldings: [
      athwart(on, 0.62, colors.post, [[outer - 0.06, -0.3], [outer + 0.55, -0.3], [aside + 0.32, high - 0.35], [aside + 0.32, high + 0.12], [aside + 0.12, high + 0.32], [aside - 0.12, high + 0.32], [aside - 0.32, high + 0.12], [outer - 0.06, 0.45]], 0.22),
    ],
    section: {
      name: "signal arm",
      color: colors.arm,
      steps: 0,
      bare: true,
      stations: core(place(0, high, aside - 0.7), right, ahead, 0.3),
      // Its left end goes up.
      hinge: { at: place(0, high, aside), axis: scale(ahead, 1), limits: [0, 34 * DEGREE], drag: 5, axle: { from: 0.08, to: 0.8, light: true } },
      mouldings: [
        athwart(on, 0, colors.arm, [
          [0.15 - half, 0.2], [half, 0.2], [half, high - 0.17], [aside + 0.1, high - 0.17], [aside + 0.28, high], [aside + 0.1, high + 0.17], [-half - 0.02, high + 0.17],
        ], 0.2, [-1, 0, 1].map((i) => box(i * 0.4 - 0.12, 0.4, i * 0.4 + 0.12, high - 0.2))),
        athwart(on, 0, colors.arm, strip([aside, high], [heavy.z, heavy.y], 0.3), 0.18),
        { color: colors.weight, shape: tube(place(-0.66, heavy.y, heavy.z), ahead, "steel", 0.08, 0.5, 1.05, 28).shape },
      ],
    } as Section,
  };
}
