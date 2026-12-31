import { type Vec3, add, cross, dot, scale, subtract, unit } from "../../simulation/vector";
import type { Flap, Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, type Plane, arc, plate, tube } from "../mouldings";

/**
 * Three machines with one moving part each, to place anywhere like the obstacles in
 * `moving-obstacles.ts`: a paddle wheel, a turnstile and a trapdoor. Nothing drives them but
 * gravity, the marble and the turning of the maze ball. "Level" and "above" are the entry's own.
 */

const DEGREE = Math.PI / 180;

/** Directions at a place, square to one another, and places by them: onwards, above and to the right. */
export function frame({ at, heading, up }: Pick<Station, "at" | "heading" | "up">) {
  const above = unit(up);
  const ahead = unit(subtract(heading, scale(above, dot(heading, above))));
  const right = cross(ahead, above);
  const way = (x: number, y: number, z = 0): Vec3 => add(add(scale(ahead, x), scale(above, y)), scale(right, z));
  return { ahead, above, right, way, place: (x: number, y: number, z = 0) => add(at, way(x, y, z)) };
}

/** A flat blade that reaches from one distance to another from an axle, facing to both sides. */
function blade(at: Vec3, out: Vec3, facing: Vec3, color: TrackColor, half: number, from: number, to: number, thickness: number): Moulding {
  const c = 0.12;
  const outline: Flat[] = [[-half, from], [half, from], [half, to - c], [half - c, to], [c - half, to], [-half, to - c]];
  return plate({ at: add(at, scale(unit(facing), thickness / 2)), heading: out, up: facing }, color, outline, [], thickness);
}

/** What holds one end of an axle: a flat arm with a round head, square to the axle, from `foot` to it. */
function arm(axle: Vec3, foot: Vec3, facing: Vec3, color: TrackColor, wide = 0.6): Moulding {
  const long = Math.hypot(foot.x - axle.x, foot.y - axle.y, foot.z - axle.z);
  const half = wide / 2;
  return plate(
    { at: axle, heading: subtract(foot, axle), up: facing },
    color,
    [...arc(0, 0, half + 0.06, 180, 0, 10).map(([x, y]): Flat => [x, -y]), [half, long], [-half, long]],
    [],
    0.2,
  );
}

// ---- Paddle wheel ----

export const WHEEL = { casing: 2.55, tip: 2.32, blades: 6, half: 0.62, cheek: 0.11, width: 1.76 };
/** Degrees that the paddles lean ahead, the way the wheel goes. */
const LEAN = 32;

export interface WheelPlace {
  /** The middle of its axle. */
  at: Vec3;
  /** Which way the marble leaves beneath it. */
  heading: Vec3;
  up: Vec3;
  colors: { casing: TrackColor; wheel: TrackColor; blades: TrackColor; arms: TrackColor };
  /** How the wheel stands at first, in degrees. */
  turned?: number;
}

/**
 * A water wheel. The marble drops from a lane into the pocket between two paddles, high at the
 * back, and its weight turns the wheel, which lets it down slowly inside a curved casing. At the
 * bottom it rolls out ahead. Stiff enough on its axle that it never hurries.
 *
 * It covers 3 steps. Bring the lane in heading the same way, to end at `mouth`.
 */
export function paddleWheel({ at, heading, up, colors, turned = 15 }: WheelPlace) {
  const hub = { at, heading, up };
  const { place, way, right } = frame(hub);
  const { casing, tip, blades, half, cheek, width } = WHEEL;
  /** Around the casing, from 0 degrees at the bottom to 90 at the back. */
  const round = (degrees: number, lip: number): Station => {
    const [sin, cos] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)];
    return {
      at: place(-casing * sin, -casing * cos),
      heading: way(cos, -sin),
      up: way(sin, cos),
      rolling: way(-cos / casing, sin / casing),
      width,
      rim: 0,
      lips: [lip, lip],
    };
  };
  const end: Station = { at: place(2.5, -casing - 0.05), heading: way(1, -0.03), up: way(0.03, 1), width, rim: 0, lips: [0.5, 0.5] };
  const spokes = Array.from({ length: blades }, (_, i) => (i * 360) / blades + turned);
  const out = (degrees: number) => way(Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE));
  const facing = (degrees: number) => way(-Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE));
  const side = cheek + half;
  /** From the drum to where the tips go around. */
  const paddle = Math.sqrt(tip ** 2 - (1.12 * Math.sin(LEAN * DEGREE)) ** 2) - 1.12 * Math.cos(LEAN * DEGREE);
  const first = out(spokes[0]!);
  const wheel: Section = {
    name: "wheel",
    color: colors.wheel,
    steps: 0,
    bare: true,
    // One paddle with the one across from it. The others are moulded on.
    stations: [-0.5, 0.5].map((far) => ({ at: add(at, scale(first, far)), heading: first, up: facing(spokes[0]!), width: 2 * half - 0.3, rim: 0, thickness: 0.2 })),
    hinge: { at, axis: right, drag: 70, axle: { from: side - 0.3, to: 1.3 } },
    mouldings: [
      ...spokes.map((degrees) => blade(at, out(degrees), facing(degrees), colors.blades, half, 0.25, 1.1, 0.18)),
      // The paddles lean ahead. Were they straight, a marble that met one end-on would press on the axle and turn nothing.
      ...spokes.map((degrees) => blade(add(at, scale(out(degrees), 1.12)), out(degrees + LEAN), facing(degrees + LEAN), colors.blades, half, 0, paddle, 0.12)),
      ...[1, -1].map((sign) => tube(add(at, scale(right, sign * half)), scale(right, sign), colors.wheel, 1.05, tip - 0.02, cheek, 60)),
      // The drum keeps the marble out by the casing.
      tube(add(at, scale(right, -half)), right, colors.wheel, 1.05, 1.2, 2 * half, 48),
      tube(add(at, scale(right, -side + 0.01)), right, colors.wheel, 0.16, 0.42, 2 * side - 0.02, 28),
    ],
  };
  const holds = [1, -1].map((sign) => {
    const aside = width / 2 + 0.33;
    return arm(add(at, scale(right, sign * aside)), add(place(0, -casing - 0.15), scale(right, sign * aside)), scale(right, sign), colors.arms, 0.7);
  });
  return {
    /** Where the middle of the lane that feeds it ends. */
    mouth: place(-2.5, 0.55),
    end,
    sections: [
      {
        name: "paddle wheel",
        color: colors.casing,
        steps: 3,
        stations: [{ ...round(92, 0.3), width: width + 0.2 }, round(69, 0.75), round(46, 0.75), round(23, 0.75), { ...round(0, 0.75), rolling: undefined }, end],
        mouldings: holds,
      },
      wheel,
    ] as Section[],
  };
}

// ---- Turnstile ----

const DISH = { radius: 2.1, wall: 0.75 };
const ARM = { reach: 1.72, low: 0.13, high: 0.95, thickness: 0.16 };

export interface TurnstilePlace {
  /** The middle of its floor. */
  at: Vec3;
  up: Vec3;
  /** Which way the marble goes as it comes in and as it leaves. */
  enters: Vec3;
  leaves: Vec3;
  colors: { dish: TrackColor; arms: TrackColor };
}

/** A round dish with a turnstile in it: the marble must push an arm around ahead of it to get from the way in to the way out. */
export function turnstile({ at, up, enters, leaves, colors }: TurnstilePlace) {
  const { above, ahead, right } = frame({ at, up, heading: leaves });
  const flat = (v: Vec3) => unit(subtract(v, scale(above, dot(v, above))));
  const [into, from] = [flat(enters), scale(flat(enters), -1)];
  const lane = { width: 1.5, rim: 0, lips: [0.6, 0.6] as const };
  const hinge = add(at, scale(above, 0.6));
  const out = (degrees: number) => add(scale(ahead, Math.cos(degrees * DEGREE)), scale(right, Math.sin(degrees * DEGREE)));
  const spokes = [45, 135, 225, 315];
  const first = out(45);
  return {
    /** Where the way in ends and the way out begins. */
    entry: { at: add(at, add(scale(from, 1.95), scale(above, 0.07))), heading: into, up: above, ...lane } as Station,
    exit: { at: add(at, add(scale(ahead, DISH.radius + 0.22), scale(above, -0.06))), heading: ahead, up: above, ...lane } as Station,
    sections: [
      {
        name: "turnstile",
        color: colors.dish,
        steps: 1,
        stations: [{ at, heading: ahead, up: above, width: 1.5, rim: 0, lips: [0, 0] }],
        form: {
          kind: "dish",
          ...DISH,
          gaps: [{ at: 0, wide: 56 }, { at: Math.atan2(dot(from, right), dot(from, ahead)) / DEGREE, wide: 56 }],
        },
      },
      {
        name: "turnstile arms",
        color: colors.arms,
        steps: 0,
        bare: true,
        stations: [-0.5, 0.5].map((far) => ({ at: add(hinge, scale(first, far)), heading: first, up: out(135), width: 0.5, rim: 0, thickness: 0.14 })),
        hinge: { at: hinge, axis: above, drag: 6, axle: { from: 0.05, to: 0.58 } },
        mouldings: spokes.map((degrees) => {
          const [way, face] = [out(degrees), out(degrees + 90)];
          const plane: Plane = { at: add(at, scale(face, ARM.thickness / 2)), heading: above, up: face };
          // Along `way`, whichever side of the plane that is.
          const sign = Math.sign(dot(cross(above, face), way));
          const { reach, low, high } = ARM;
          return plate(plane, colors.arms, ([[0.1, low], [reach - 0.1, low], [reach, low + 0.1], [reach, high - 0.35], [reach - 0.35, high], [0.1, high]] as const).map(([x, y]): Flat => [sign * x, y]), [], ARM.thickness);
        }),
      },
    ] as Section[],
  };
}

// ---- Trapdoor ----

export const TRAPDOOR = { long: 1.75, drop: 1.75, opens: 45 };

/**
 * A door in the floor. A weight beneath holds it shut until the marble is on it; then it swings
 * down and lets the marble on to the track below, and shuts again behind it. Walls stand
 * around it, so there is no other way on.
 *
 * It covers 1 step and carries on from a level station, into a lane `drop` lower that heads the same way.
 */
export function trapdoor(from: Station, colors: { box: TrackColor; door: TrackColor }) {
  const { place, way, right, above, ahead } = frame(from);
  const { long, drop, opens } = TRAPDOOR;
  const half = from.width / 2;
  const door = { width: 0.94, rim: 0, lips: [0, 0] as const, thickness: 0.2 };
  const axle = place(0.4, -0.2);
  const lean = 62 * DEGREE;
  /** From the axle back and down to the weight. */
  const down = way(-Math.cos(lean), -Math.sin(lean));
  const across = way(-Math.sin(lean), Math.cos(lean));
  const wall = (sign: number): Moulding =>
    plate(
      { at: place(0, 0, sign * (half + 0.15)), heading: above, up: scale(right, sign) },
      colors.box,
      // Drawn along the way on, whichever way that is on the plane.
      ([[-0.25, -0.3], [0, -0.75], [0.5, -0.95], [long + 0.4, -0.95], [long + 0.4, 1], [long, 1.2], [0.3, 1.2], [-0.25, 0.6]] as const).map(([x, y]): Flat => [sign * x, y]),
      [],
      0.15,
    );
  const beyond = long + 0.4;
  return {
    end: { at: place(0.97, -drop), heading: way(1, -0.06), up: way(0.06, 1), width: from.width, rim: 0, lips: [0.85, 0.85] } as Station,
    sections: [
      {
        name: "trapdoor",
        color: colors.door,
        steps: 1,
        stations: [
          { at: place(0.24, 0), heading: ahead, up: above, ...door },
          { at: place(long + 0.12, 0), heading: ahead, up: above, ...door },
        ],
        hinge: {
          at: axle,
          // Its far end goes down.
          axis: scale(right, -1),
          limits: [0, opens * DEGREE],
          drag: 25,
          axle: { from: 0.27, to: half + 0.32, light: true },
          bars: [
            [
              { at: add(axle, scale(across, -0.12)), heading: down, up: across, width: 0.7, rim: 0, thickness: 0.2 },
              { at: add(axle, add(scale(down, 0.75), scale(across, -0.12))), heading: down, up: across, width: 0.7, rim: 0, thickness: 0.2 },
            ],
            [
              { at: add(axle, add(scale(down, 0.7), scale(across, -0.05))), heading: down, up: across, width: 0.76, rim: 0, thickness: 0.7 },
              { at: add(axle, add(scale(down, 1.65), scale(across, -0.05))), heading: down, up: across, width: 0.76, rim: 0, thickness: 0.7 },
            ],
          ],
        },
        mouldings: [],
      },
    ] as Section[],
    /** Its walls. They stand still, so they belong on the lane below. */
    box: [
      // Behind the marble, where it lands.
      plate({ at: place(0.98, -drop - 0.25), heading: above, up: ahead }, colors.box, [[-half - 0.1, 0], [half + 0.1, 0], [half + 0.1, 0.7], [-half - 0.1, 0.7]], [], 0.15),
      wall(1),
      wall(-1),
      plate(
        { at: place(beyond, 0), heading: above, up: scale(ahead, -1) },
        colors.box,
        [[-half - 0.15, -0.12], [half + 0.15, -0.12], [half + 0.15, 1], [half - 0.1, 1.2], [0.1 - half, 1.2], [-half - 0.15, 1]],
        [],
        0.15,
      ),
    ] as Moulding[],
  };
}


// ---- Swing door ----

const PORTAL = { half: 1.28, open: 1.02, high: 2.42, axle: 1.72, thickness: 0.3 };

/** A door that hangs across a strap from a portal over it. The marble pushes it open and it falls to behind it, so there is no rolling back. */
export function swingDoor(on: Station, colors: { portal: TrackColor; door: TrackColor }): { portal: Moulding; door: Flap } {
  const { place, ahead, above, right } = frame(on);
  const { half, open, high, axle, thickness } = PORTAL;
  const hang = (y: number, width: number): Station => ({ at: place(0.08, y), heading: scale(above, -1), up: ahead, width, rim: 0, thickness: 0.16 });
  const c = 0.35;
  return {
    portal: plate(
      { at: place(thickness / 2, 0), heading: above, up: ahead },
      colors.portal,
      [[-half, -0.3], [-open, -0.3], [-open, high - 0.4], [0.1 - open, high - 0.3], [open - 0.1, high - 0.3], [open, high - 0.4], [open, -0.3], [half, -0.3], [half, high - c], [half - c, high], [c - half, high], [-half, high - c]],
      [],
      thickness,
    ),
    door: {
      color: colors.door,
      at: place(0, axle),
      // Its foot swings ahead.
      axis: scale(right, 1),
      limits: [0, 74 * DEGREE],
      drag: 4,
      axle: { from: 0.36, to: open + 0.06, light: true },
      bars: [[hang(axle + 0.16, 0.8), hang(axle - 0.45, 0.8), hang(0.95, 1.0), hang(0.28, 1.0)]],
    },
  };
}
