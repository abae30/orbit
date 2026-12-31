import { type Vec3, add, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../../simulation/vector";
import type { Edges, Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, type Plane, arc, plate, tube } from "../mouldings";
import { turnedSolid } from "../shapes";
import { frame } from "./ball-4-machines";

/**
 * What the fairground is built with: a way to lay lanes on the inside of the shell, and its new
 * rides, each to place anywhere. Nothing drives them but gravity, the marble and the player.
 */

const DEGREE = Math.PI / 180;
export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const UP = v(0, 1, 0);
export const sum = (...parts: Vec3[]) => parts.reduce(add);

/** From the middle of the ball. Around, 0 is the front, 90 the right, 180 the back and 270 the left; then degrees up from level. */
export const out = (around: number, up = 0) =>
  v(Math.sin(around * DEGREE) * Math.cos(up * DEGREE), Math.sin(up * DEGREE), Math.cos(around * DEGREE) * Math.cos(up * DEGREE));
/** Level, the way that directions around the ball grow. */
export const onwards = (around: number) => out(around + 90);
/** Along the shell towards the top. */
export const upwards = (around: number, up = 0) => out(around, up + 90);

export interface Shape {
  width: number;
  lips: Edges;
}
export interface Place extends Partial<Shape> {
  at: Vec3;
  up?: Vec3;
  /** Worked out from its neighbours where left out. */
  heading?: Vec3;
  /** Degrees that the floor is laid over to its left. */
  lean?: number;
}

/** How far out most lanes run: a loose marble still passes behind them. */
const FAR = 8.2;
/** A place on a lane that lies along the shell with its floor to the middle of the ball. */
export const on = (around: number, up: number, { far = FAR, ...rest }: Omit<Place, "at"> & { far?: number } = {}): Place => ({
  at: scale(out(around, up), far),
  up: scale(out(around, up), -1),
  ...rest,
});
/** A station as a place, to carry on from. */
export const from = ({ at, heading, up, width, lips }: Station): Place => ({ at, heading, up, width, lips: lips! });

/** Moulded track through a row of places. */
export function track(places: readonly Place[], shape: Shape): Station[] {
  const spots = places.map(({ at }) => at);
  const around = (i: number) => [Math.max(0, i - 1), Math.min(places.length - 1, i + 1)] as const;
  const headings = places.map(({ heading }, i) => {
    const [a, b] = around(i);
    return unit(heading ?? subtract(spots[b]!, spots[a]!));
  });
  const ups = places.map(({ up = UP, lean = 0 }, i) => {
    const square = unit(subtract(up, scale(headings[i]!, dot(up, headings[i]!))));
    return rotate(fromRotationVector(scale(headings[i]!, -lean * DEGREE)), square);
  });
  return places.map((place, i): Station => {
    const [a, b] = around(i);
    let far = 0;
    for (let k = a; k < b; k++) far += length(subtract(spots[k + 1]!, spots[k]!));
    return {
      at: place.at,
      heading: headings[i]!,
      up: ups[i]!,
      rolling: scale(subtract(ups[b]!, ups[a]!), 1 / far),
      rim: 0,
      width: place.width ?? shape.width,
      lips: place.lips ?? shape.lips,
    };
  });
}

/**
 * A walk along the shell from (around, up), as a turtle draws. `bearing` is the way it goes: 0 is
 * up to the top and 90 the way that directions grow. It turns evenly while it goes so many centimetres.
 */
export function walk(around: number, up: number, bearing: number, legs: readonly { go: number; turn?: number; places?: number }[], far = FAR): Place[] {
  let spot = out(around, up);
  let ahead = add(scale(upwards(around, up), Math.cos(bearing * DEGREE)), scale(onwards(around), Math.sin(bearing * DEGREE)));
  const places: Place[] = [];
  const put = () => places.push({ at: scale(spot, far), up: scale(spot, -1), heading: ahead });
  put();
  for (const { go, turn = 0, places: count = Math.max(1, Math.round(go / 1.1)) } of legs) {
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 20; j++) {
        // From the middle of the ball, a growing bearing turns clockwise.
        ahead = rotate(fromRotationVector(scale(spot, (-turn * DEGREE) / count / 20)), ahead);
        const step = fromRotationVector(scale(cross(spot, ahead), go / far / count / 20));
        [spot, ahead] = [rotate(step, spot), rotate(step, ahead)];
      }
      put();
    }
  }
  return places;
}

/** Where places given by hand are too few for an even curve: more of them, from a rule. */
export const row = (count: number, place: (share: number) => Place): Place[] => Array.from({ length: count + 1 }, (_, i) => place(i / count));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- Big wheel and rolling barrel: rings that the marble runs around inside ----

/** The inside of a ring as running surface: around an axis, as broad as the ring is long. */
function ring(middle: Vec3, axis: Vec3, first: Vec3, radius: number, width: number, thickness: number): Station[] {
  const count = 12;
  return Array.from({ length: count + 1 }, (_, i): Station => {
    const way = rotate(fromRotationVector(scale(axis, (2 * Math.PI * i) / count)), first);
    return { at: add(middle, scale(way, radius)), up: scale(way, -1), heading: cross(axis, way), rolling: scale(cross(axis, way), -1 / radius), width, rim: 0, thickness };
  });
}

export const BIG_WHEEL = { radius: 1.95, wide: 1.5, play: 0.21, spokes: 6, thickness: 0.22 };

export interface BigWheelPlace {
  /** On the axle, level with the ends of the two lanes. */
  at: Vec3;
  /** The way that the marble goes in. It comes out the other way. */
  axis: Vec3;
  /** From the axle to where the wheel hangs lowest midway. */
  low: Vec3;
  /** Degrees to either side of there where the marble gets on and off. */
  apart: number;
  colors: { wheel: TrackColor; spokes: TrackColor; board: TrackColor };
}

/**
 * A big wheel that hangs still while the player turns the ball around it. The marble rolls in
 * from the side between two of its spokes and lies at the bottom of the rim; turning the ball
 * about the axle brings the other doorway round to it, and tipped that way it rolls out again.
 */
export function bigWheel({ at, axis, low, apart, colors }: BigWheelPlace) {
  const { radius, wide, play, spokes, thickness } = BIG_WHEEL;
  const along = unit(axis);
  const down = unit(subtract(low, scale(along, dot(low, along))));
  const way = (degrees: number) => rotate(fromRotationVector(scale(along, degrees * DEGREE)), down);
  const middle = add(at, scale(along, play + wide / 2));
  const doorway = (degrees: number, deeper: number, heading: number): Station => ({
    at: add(at, scale(way(degrees), radius + deeper)),
    heading: scale(along, heading),
    up: scale(way(degrees), -1),
    width: 1.45,
    rim: 0,
    lips: [0.6, 0.6],
  });
  const far = play + wide;
  // The board with the doorways is drawn from the wheel's side, with `down` to the right.
  const board: Plane = { at: add(at, scale(along, -0.01)), heading: way(90), up: along };
  const size = radius + 0.42;
  /** How far around from the middle of a doorway its side is, at some distance from the axle: a little wider than the lane. */
  const side = (r: number) => Math.asin(Math.min(1, 0.86 / r)) / DEGREE;
  // `way(90)` is ahead on the plane, and to the right of that lies `down`.
  const flat = (degrees: number, r: number): Flat => [r * Math.cos(degrees * DEGREE), r * Math.sin(degrees * DEGREE)];
  const right = down;
  /** Where a doorway is narrowest, near the axle. */
  const narrow = Math.min(side(1.05), apart - 4);
  const doors = [-apart, apart].sort((a, b) => a - b);
  const outline = doors.flatMap((door, i): Flat[] => {
    const next = i + 1 < doors.length ? doors[i + 1]! : doors[0]! + 360;
    const [a, b] = [door + side(size), next - side(size)];
    return [
      flat(door - side(size), size),
      flat(door - narrow, 1.05),
      ...[-36, 0, 36].map((degrees) => flat(door + degrees, 0.66)),
      flat(door + narrow, 1.05),
      ...Array.from({ length: 11 }, (_, k) => flat(mix(a, b, k / 10), size)),
    ].slice(0, -1);
  });
  const spokeAt = (i: number) => way(apart + (360 / spokes) * (i + 0.5));
  const wheel: Section = {
    name: "big wheel",
    color: colors.wheel,
    steps: 1,
    stations: ring(middle, along, spokeAt(0), radius, wide, thickness),
    hinge: { at: middle, axis: along, drag: 8, axle: { from: wide / 2 - 0.02, to: wide / 2 + 0.55 } },
    mouldings: [
      ...Array.from({ length: spokes }, (_, i) => {
        const towards = spokeAt(i);
        const half = wide / 2 - 0.03;
        // Drawn from the rim. Its edge by the doorways is sharp, so that it never stops a marble that meets it end-on.
        return plate({ at: add(middle, scale(towards, radius + 0.06)), heading: along, up: towards }, colors.spokes, [[0.015, 0.42 - half], [0.075, 0.75 - half], [0.075, half], [-0.075, half], [-0.075, 0.75 - half], [-0.015, 0.42 - half]], [], radius - 0.14);
      }),
      // Its far side: a rim and a hub with gaps between that no marble passes.
      plate(
        { at: add(at, scale(along, far + 0.16)), heading: way(90), up: along },
        colors.wheel,
        arc(0, 0, radius + thickness, 0, 360).slice(0, -1),
        Array.from({ length: spokes }, (_, i) => {
          const a = Math.atan2(dot(spokeAt(i), way(90)), dot(spokeAt(i), right)) / DEGREE + 180 / spokes;
          return arc(1.25 * Math.cos(a * DEGREE), 1.25 * Math.sin(a * DEGREE), 0.4, 0, 360).slice(0, -1);
        }),
        0.16,
      ),
      tube(add(middle, scale(along, -wide / 2 + 0.02)), along, colors.spokes, 0.14, 0.42, wide - 0.02, 24),
    ],
  };
  return {
    entry: doorway(-apart, -0.06, 1),
    exit: doorway(apart, 0.07, -1),
    /** Where the marble goes, as degrees around from the lowest place. */
    way,
    middle,
    section: wheel,
    /** Stands still, so it belongs to the lane before. */
    board: plate(board, colors.board, outline, [], 0.2),
  };
}

export const BARREL = { radius: 1.12, long: 3.3, play: 0.21, thickness: 0.2 };

export interface BarrelPlace {
  /** Where the marble rolls in, on the floor. */
  at: Vec3;
  heading: Vec3;
  up: Vec3;
  colors: { barrel: TrackColor; bands: TrackColor; holds: TrackColor };
}

/** A barrel that rolls under the marble as it goes through: it must be kept in the middle, or the floor climbs away with it. */
export function rollingBarrel(place: BarrelPlace) {
  const { colors } = place;
  const { radius, long, play, thickness } = BARREL;
  const { ahead, above, right, place: spot } = frame(place);
  const middle = spot(play + long / 2, radius);
  const outer = radius + thickness;
  const lane = { heading: ahead, up: above, rim: 0 };
  const hoops = [0.55, long - 0.55].map((x) => tube(spot(play + x - 0.18, radius), ahead, colors.holds, outer + 0.26, outer + 0.5, 0.36, 44));
  return {
    middle,
    entry: { ...lane, at: spot(0, 0.06), width: 1.35, lips: [0.6, 0.6] } as Station,
    exit: { ...lane, at: spot(long + 2 * play, -0.07), width: 1.7, lips: [0.7, 0.7] } as Station,
    /** The two hoops that it turns in. */
    hoops,
    section: {
      name: "rolling barrel",
      color: colors.barrel,
      steps: 1,
      stations: ring(middle, ahead, scale(above, -1), radius, long, thickness),
      hinge: { at: middle, axis: ahead, drag: 3 },
      mouldings: [
        ...[0.16, long / 2, long - 0.16].map((x) => tube(spot(play + x - 0.14, radius), ahead, colors.bands, outer - 0.03, outer + 0.1, 0.28, 44)),
      ],
    } as Section,
    right,
  };
}

// ---- Coconut shy ----

const COCONUT = { radius: 0.44, hangs: 1.4, floor: 0.12 };

/** Two or more coconuts that hang side by side across a lane, for the marble to knock out of its way. */
export function coconuts(lane: Station, asides: readonly number[], colors: { frame: TrackColor; coconut: TrackColor }) {
  const { place, ahead, above, right } = frame(lane);
  const half = lane.width / 2 + 0.16;
  const { radius, hangs, floor } = COCONUT;
  const axle = floor + radius + hangs;
  const high = axle + 0.6;
  const post = 0.2;
  return {
    /** Stands across the lane, on its lips. */
    frame: [
      ...[0.3, -0.12].map((x) =>
        plate(
          { at: place(x, 0), heading: above, up: ahead },
          colors.frame,
          [[-half - post, -0.28], [-half, -0.28], [-half, high - 0.5], [-half + 0.15, high - 0.34], [half - 0.15, high - 0.34], [half, high - 0.5], [half, -0.28], [half + post, -0.28], [half + post, high - 0.25], [half, high], [-half, high], [-half - post, high - 0.25]],
          [],
          0.18,
        ),
      ),
    ],
    sections: asides.map((aside, i): Section => {
      const hinge = place(0, axle, aside);
      return {
        name: `coconut ${i + 1}`,
        color: colors.coconut,
        steps: 0,
        bare: true,
        stations: [0.02, hangs - radius * 0.8].map((far) => ({ at: add(hinge, add(scale(above, -far), scale(ahead, 0.06))), heading: scale(above, -1), up: ahead, width: 0.16, rim: 0, thickness: 0.12 })),
        hinge: { at: hinge, axis: right, limits: [-18 * DEGREE, 70 * DEGREE], drag: 3 },
        mouldings: [
          {
            color: colors.coconut,
            shape: turnedSolid(add(hinge, scale(above, -hangs)), above, Array.from({ length: 11 }, (_, k): [number, number] => {
              const a = (k / 10) * Math.PI;
              return [-radius * Math.cos(a), k === 0 || k === 10 ? 0 : radius * Math.sin(a)];
            }), 20),
          },
          tube(add(hinge, scale(right, -0.12)), right, colors.coconut, 0.06, 0.16, 0.24, 14),
        ],
      };
    }),
    /** What they hang from. */
    bar: tube(place(0, axle, -half - post), right, "steel", 0.01, 0.05, 2 * (half + post), 10),
  };
}

// ---- Pinball ----

/** A round bumper with a broad cap, standing on a plane. */
export function bumper(plane: Plane, [x, y]: Flat, radius: number, color: Moulding["color"], height = 0.55): Moulding {
  const { place, above } = frame({ at: plane.at, heading: plane.heading, up: plane.up });
  const c = 0.06;
  return { color, shape: turnedSolid(place(y, 0, x), above, [[-0.05, 0], [-0.05, radius], [height - c, radius], [height, radius - c], [height, 0]], 24) };
}
