import { type Vec3, add, cross, dot, scale, subtract, unit } from "../simulation/vector";
import type { Flap, Section, Station, Support, TrackColor } from "./index";

/**
 * Obstacles with parts that swing on axles, for a layout to put anywhere in the
 * shell and at any angle. Nothing drives them but gravity, the marble and the way
 * the maze ball is moved.
 */

/** Where an obstacle begins, as the track before it would end there. */
export interface Placement {
  /** The middle of the running surface. */
  at: Vec3;
  heading: Vec3;
  /** Which way the running surface faces. */
  up: Vec3;
}

export interface MovingObstacle {
  /** In playing order. The first starts at `entry` and the last ends at `exit`. */
  sections: Section[];
  /** End the section before with this very station and the ribbon carries on without a gap. */
  entry: Station;
  /** Begin the section after with this one. */
  exit: Station;
}

const DEGREE = Math.PI / 180;
/** The ordinary channel that leads in and out. */
const CHANNEL = { width: 1.7, rim: 0.45 };
/** Friction on the axles. A part let go swings a few times and hangs still within two seconds. */
const DRAG = 3;
/** The plates that axles pass through. */
const PLATE = 0.22;
/** Centimetres across the axle, from the outside of what swings to the inside of what holds it. */
const FROM_BOSS = { end: 0.36, play: 0.08 };

/** Places and directions by how far they are to the right, up and onwards of a placement. */
function frame({ at, heading, up }: Placement) {
  const onwards = unit(heading);
  const above = unit(subtract(up, scale(onwards, dot(up, onwards))));
  const right = cross(onwards, above);
  const direction = (x: number, y: number, z: number): Vec3 =>
    add(add(scale(right, x), scale(above, y)), scale(onwards, z));
  return { direction, place: (x: number, y: number, z: number) => add(at, direction(x, y, z)) };
}

export interface CarrierOptions extends Placement {
  colors?: { track: TrackColor; cradle: TrackColor };
  /** Centimetres from the axle down to the cradle's floor. */
  drop?: number;
  /** Degrees from where it takes the marble to where it lets it go. */
  swing?: number;
  /** How far the cradle's floor rises to each lip. Lower, and a marble that comes in fast rolls out over the gap. */
  lip?: number;
}

/** Degrees the maze ball can be tipped forwards before the cradle leaves the dock. */
const CARRIER_HOLD = 10;
/** Room between the cradle's lips and the fixed track, and the step down each way. Too narrow for the marble. */
const CLEARANCE = 0.22;
const LEDGE = 0.1;
const DOCK = 2.1;
const CRADLE = { half: 0.85, width: 1.4, rim: 0.4 };

/**
 * A swinging carrier: a dock, a gap, and a landing beyond and above it. A dished
 * cradle hangs in the gap from an axle overhead, held by two arms that rise from
 * the dock. At rest it lies against the dock. Tip the maze ball forwards and it
 * hangs plumb while the dock tips away behind it, until it comes up against the
 * landing; tip on, and the marble rolls out over its front lip.
 *
 * It covers 3 steps and is entered level. It is left climbing by 47 degrees, seen from
 * the entry, so the player has tipped the maze ball some 60 degrees forwards by then.
 *
 * Space, with the defaults: 7.1 cm onwards, 1.9 cm to each side, 3.5 cm above the
 * entry and 0.6 cm below it. The layout must hold up both the dock and the landing;
 * keep what holds them out of the space between, which the cradle sweeps.
 *
 * Harder: a lower `lip`, a longer `swing`. Easier: a higher `lip`. A longer `drop`
 * widens the gap and slows the swing.
 */
export function swingingCarrier(options: CarrierOptions): MovingObstacle {
  const { colors = { track: "teal", cradle: "marigold" }, drop = 2.7, swing = 40, lip = 0.13 } = options;
  const { place, direction } = frame(options);
  const { half } = CRADLE;

  /** The way down from the axle to the cradle, and along it, once swung by some degrees from the dock. */
  const hanging = (degrees: number) => {
    const angle = (CARRIER_HOLD + degrees) * DEGREE;
    return {
      down: { y: -Math.cos(angle), z: Math.sin(angle) },
      along: { y: Math.sin(angle), z: Math.cos(angle) },
    };
  };
  const docked = hanging(0);
  const axle = {
    y: -LEDGE - docked.down.y * (drop - lip) + docked.along.y * half,
    z: DOCK + CLEARANCE - docked.down.z * (drop - lip) + docked.along.z * half,
  };
  /** A place in the cradle, by distance beyond its middle, below the axle and across it. */
  const onCradle = (along: number, below: number, across = 0, degrees = 0) => {
    const { down, along: ahead } = hanging(degrees);
    return place(across, axle.y + down.y * below + ahead.y * along, axle.z + down.z * below + ahead.z * along);
  };
  const cradleWay = (along: number, below: number, degrees = 0) => {
    const { down, along: ahead } = hanging(degrees);
    return direction(0, down.y * below + ahead.y * along, down.z * below + ahead.z * along);
  };
  const across = direction(1, 0, 0);

  const floor = (along: number): Station => ({
    at: onCradle(along * half, drop - lip * along ** 2),
    heading: cradleWay(1, (-2 * lip * along) / half),
    up: cradleWay(0, -1),
    width: CRADLE.width,
    rim: CRADLE.rim,
  });

  /** The inside of the cradle's arms, and of the fixed ones outside them. */
  const inner = CRADLE.width / 2 + 0.2;
  const outer = inner + PLATE + FROM_BOSS.end + FROM_BOSS.play;
  const sling = { rim: 0, thickness: PLATE };
  /** A ribbon that goes down one side, under the floor and up the other. */
  const slung: Station[] = [
    { ...sling, at: onCradle(0, -0.27, inner), heading: cradleWay(0, 1), up: scale(across, -1), width: 0.5 },
    { ...sling, at: onCradle(0, 1.2, inner), heading: cradleWay(0, 1), up: scale(across, -1), width: 0.5 },
    { ...sling, at: onCradle(0, drop - 0.45, inner), heading: cradleWay(0, 1), up: scale(across, -1), width: 0.7 },
    { ...sling, at: onCradle(0, drop + 0.2), heading: scale(across, -1), up: cradleWay(0, -1), width: 0.8 },
    { ...sling, at: onCradle(0, drop - 0.45, -inner), heading: cradleWay(0, -1), up: across, width: 0.7 },
    { ...sling, at: onCradle(0, 1.2, -inner), heading: cradleWay(0, -1), up: across, width: 0.5 },
    { ...sling, at: onCradle(0, -0.27, -inner), heading: cradleWay(0, -1), up: across, width: 0.5 },
  ];

  /** From inside the dock's edge out to the side and up to the axle. */
  const arm = (side: number): Support => {
    const facing = scale(across, -side);
    const plate = { up: facing, rim: 0, thickness: PLATE };
    return {
      stations: [
        { at: place(0.62 * side, -0.02, 1.1), heading: add(scale(across, side), direction(0, -0.2, 0)), up: direction(0, 1, 0), width: 0.7, rim: 0, thickness: 0.16 },
        { ...plate, at: place(outer * side, 0.6, 1.1 + (axle.z - 1.1) * 0.25), heading: direction(0, 1, 0.25), width: 0.6 },
        { ...plate, at: place(outer * side, axle.y - 0.6, axle.z), heading: direction(0, 1, 0), width: 0.5 },
        { ...plate, at: place(outer * side, axle.y + 0.27, axle.z), heading: direction(0, 1, 0), width: 0.5 },
      ],
      sunk: 0.35,
    };
  };

  const entry: Station = { at: place(0, 0, 0), heading: direction(0, 0, 1), up: direction(0, 1, 0), ...CHANNEL };
  const landing = (onwards: number, below: number): Station => ({
    at: onCradle(half + CLEARANCE + onwards, drop - lip + LEDGE + below, 0, swing),
    heading: cradleWay(1, 0.06, swing),
    up: cradleWay(0, -1, swing),
    ...CHANNEL,
  });
  const exit = landing(DOCK, 0.06 * DOCK);
  return {
    entry,
    exit,
    sections: [
      {
        name: "dock",
        color: colors.track,
        steps: 1,
        stations: [entry, { ...entry, at: place(0, 0, DOCK) }],
        supports: [arm(1), arm(-1)],
      },
      {
        name: "swinging carrier",
        color: colors.cradle,
        steps: 1,
        stations: [floor(-1), floor(0), floor(1)],
        hinge: {
          at: place(0, axle.y, axle.z),
          axis: across,
          limits: [0, swing * DEGREE],
          drag: DRAG,
          axle: { from: inner + PLATE - 0.02, to: outer + PLATE + 0.14, light: true },
          bars: [slung],
        },
      },
      { name: "landing stage", color: colors.track, steps: 1, stations: [landing(0, 0), exit] },
    ],
  };
}

export interface GateOptions extends Placement {
  colors?: { track: TrackColor; flap: TrackColor };
  /** The side to tip down to open it, as seen by the marble. */
  opens?: "left" | "right";
  /** How high the edges curl beside the flap. Lower, and a marble tipped a little too far goes over them. */
  rim?: number;
}

/** The walls have risen by `walled`, so a marble that waits at the flap or bounces off it is held on every side. */
const GATE = { length: 5, width: 2.2, walled: [1.6, 3.5], flap: 2.8 } as const;
/** The flap's axle, above the running surface and to the side it does not open to. */
const GATE_AXLE = { up: 2.5, aside: 0.6 };
/** The flap's end, by its middle, and how wide it is there. */
const FLAP = { up: 0.52, aside: -0.05, width: 0.72, thickness: 0.26 };
/** Degrees that it swings from shut to open. */
const GATE_SWING = 50;

/**
 * A tipping gate: a flap that hangs across the track from an axle running along
 * it, overhead and to one side. The marble only pushes it against its axle, never
 * open. Tip the maze ball to the side it opens to and the flap hangs away over that
 * edge, while the marble rides up inside the same edge and can roll by beneath it.
 *
 * It opens enough from about 40 degrees, and past 65 the marble goes over the edge. It
 * covers 2 steps, and is entered and left level, by an ordinary channel.
 *
 * Space, with the defaults: 5 cm onwards, 3 cm above the entry and 0.3 cm below it,
 * 1.8 cm to the side its arms stand on and 1.5 cm to the side it opens to, plus room
 * there for a marble to fall. The layout must hold it up, from beneath or from the
 * side of its arms.
 *
 * Harder: a lower `rim`, or bends in the track before and after. Easier: a higher one.
 */
export function tippingGate(options: GateOptions): MovingObstacle {
  const { colors = { track: "coral", flap: "marigold" }, opens = "left", rim = 1.1 } = options;
  const { place: anywhere, direction: anyWay } = frame(options);
  /** Mirrored for a gate that opens to the right. */
  const side = opens === "left" ? 1 : -1;
  const place = (x: number, y: number, z: number) => anywhere(x * side, y, z);
  const direction = (x: number, y: number, z: number) => anyWay(x * side, y, z);
  const onwards = direction(0, 0, 1);
  const middle = GATE.flap;

  const station = (z: number, shape: { width: number; rim: number }): Station => ({
    at: place(0, 0, z),
    heading: onwards,
    up: direction(0, 1, 0),
    ...shape,
  });
  const [entry, exit] = [station(0, CHANNEL), station(GATE.length, CHANNEL)];

  const [dx, dy] = [FLAP.aside - GATE_AXLE.aside, FLAP.up - GATE_AXLE.up];
  /** Down the flap from the axle, by share of the way to its end. */
  const down = (share: number, width: number): Station => ({
    at: place(GATE_AXLE.aside + dx * share, GATE_AXLE.up + dy * share, middle - FLAP.thickness / 2),
    heading: direction(dx, dy, 0),
    up: scale(onwards, -1),
    width,
    rim: 0,
    thickness: FLAP.thickness,
  });
  const flap: Flap = {
    color: colors.flap,
    at: place(GATE_AXLE.aside, GATE_AXLE.up, middle),
    axis: scale(onwards, side),
    limits: [0, GATE_SWING * DEGREE],
    drag: DRAG,
    axle: { from: FLAP.thickness / 2 - 0.02, to: 0.92, light: true },
    bars: [[down(-0.12, 0.5), down(0.35, 0.46), down(0.72, FLAP.width), down(1, FLAP.width)]],
  };

  /** Rises from the edge and leans in to hold one end of the axle. */
  const arm = (end: number): Support => {
    const z = middle + end * (FLAP.thickness / 2 + FROM_BOSS.end + FROM_BOSS.play + (end < 0 ? 0 : PLATE));
    const plate = { up: scale(onwards, 1), rim: 0, thickness: PLATE, width: 0.5 };
    return {
      stations: [
        { ...plate, at: place(1.22, 0.35, z), heading: direction(0.3, 1, 0), width: 0.34 },
        { ...plate, at: place(1.38, 1.6, z), heading: direction(-0.25, 1, 0) },
        { ...plate, at: place(GATE_AXLE.aside - 0.12, GATE_AXLE.up + 0.18, z), heading: direction(-1, 0.6, 0) },
      ],
    };
  };
  const walls = { width: GATE.width, rim };
  return {
    entry,
    exit,
    sections: [
      {
        name: "tipping gate",
        color: colors.track,
        steps: 2,
        stations: [entry, ...GATE.walled.map((z) => station(z, walls)), exit],
        supports: [arm(-1), arm(1)],
        flaps: [flap],
      },
    ],
  };
}
