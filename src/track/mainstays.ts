import { SHELL_RADIUS } from "../dimensions";
import { type Vec3, add, cross, dot, scale, subtract, unit } from "../simulation/vector";
import type { Section, Station, Support, TrackColor } from "./index";
import { strut } from "./both-sides";
import type { Obstacle } from "./obstacles";

/**
 * The scoop that a stretch opens with, the seesaw, and the spiral with the finish cup, to
 * place anywhere. "Level", "above" and "left" are the entry's own, and sizes are in centimetres.
 */

const DEGREE = Math.PI / 180;

/** Directions at a station, square to one another, and places by them. */
function frame({ at, heading, up }: Station) {
  const ahead = unit(heading);
  const above = unit(subtract(up, scale(ahead, dot(up, ahead))));
  const right = cross(ahead, above);
  const way = (x: number, y: number, z = 0): Vec3 => add(add(scale(ahead, x), scale(above, y)), scale(right, z));
  return { way, place: (x: number, y: number, z = 0) => add(at, way(x, y, z)) };
}

/** A support's foot on the shell. */
const FOOT = { width: 0.88, rim: 0.1, thickness: 0.36 };

/**
 * Holds up track from straight beneath: it leaves the middle of the underside and bends away
 * to stand on the shell. Only for ribbon with a plain underside. With `loose`, it holds what
 * is no ribbon of the route, such as a seesaw's cradle, and no clasp goes around that.
 */
export function prop(on: Station, towards: Vec3, loose = false): Support {
  const { way, place } = frame(on);
  const foot = unit(towards);
  const planted = scale(foot, SHELL_RADIUS + 0.02);
  const root = place(0, -0.1);
  const clear = place(0, -0.75);
  const across = way(0, 0, 1);
  const settled = subtract(across, scale(foot, dot(across, foot)));
  return {
    ...(!loose && { grips: on }),
    stands: true,
    sunk: loose ? 0 : 0.25,
    stations: [
      { at: root, heading: way(0, -1), up: across, width: 0.8, rim: 0.03, thickness: 0.2 },
      { at: clear, heading: add(way(0, -1.2), unit(subtract(planted, clear))), up: across, width: 0.62, rim: 0.05, thickness: 0.28 },
      { at: planted, heading: foot, up: dot(settled, settled) > 0.04 ? settled : way(1, 0), ...FOOT },
    ],
  };
}

/**
 * Holds a seesaw's cradle out to one side, where other track lies straight beneath it. The arm
 * leaves square to the seesaw, or turned by so many radians to the right.
 */
export function aside(cradle: Station, side: "left" | "right", towards: Vec3, turned = 0): Support {
  const heading = frame(cradle).way(Math.cos(turned), 0, Math.sin(turned));
  const { stands, stations } = strut({ ...cradle, heading }, side, towards);
  return { stands, sunk: 0, stations };
}

/**
 * Holds up track that has no clear way to the shell by other track that has: a post from one
 * edge of the first, or from its underside, to the underside of the second. Both ribbons need
 * a plain underside there, but the first may be two-faced when it is held by an edge.
 */
export function post(on: Station, side: "left" | "right" | "under", other: Station): Support {
  const first = frame(on);
  const second = frame(other);
  const deep = (station: Station) => station.thickness ?? 0.3;
  const across = side === "under" ? first.way(0, 0, 1) : first.way(0, 1);
  const out = side === "under" ? first.way(0, -1) : first.way(0, 0, side === "right" ? 1 : -1);
  const root = side === "under" ? first.place(0, -0.1) : first.place(0, 0.08 - deep(on) / 2);
  const clear = add(root, scale(out, side === "under" ? 0.65 : on.width / 2 + 0.55));
  const top = second.place(0, 0.08 - deep(other));
  const heading = second.way(0, 1);
  const square = subtract(across, scale(heading, dot(across, heading)));
  const arm = { width: 0.62, rim: 0.05, thickness: 0.26 };
  return {
    grips: on,
    sunk: side === "under" ? 0.25 : 0.4 * on.width,
    stations: [
      { at: root, heading: out, up: across, width: 0.8, rim: 0.03, thickness: side === "under" ? 0.2 : 0.17 },
      { at: clear, heading: add(scale(out, 1.2), unit(subtract(top, clear))), up: across, ...arm },
      { at: top, heading, up: dot(square, square) > 0.04 ? square : second.way(1, 0), ...arm, width: 0.8 },
    ],
  };
}

export interface ScoopPlace {
  color: TrackColor;
  /** From the shell's centre to the mouth. */
  out: Vec3;
  /** Which way it runs down the shell from there. Need not be square to `out`. */
  down: Vec3;
  /** Which way it bends once it has left the shell, seen by the marble. */
  leaves: "left" | "right";
  /** Degrees around the curve off the shell to where it levels out. Fewer than the usual 90 suit a mouth above its hollow. */
  level?: number;
}

export interface Scoop extends Obstacle {
  /** Where a marble comes to rest in it, with `up` straight up. */
  hollow: Station;
}

/** Radius of the curve that takes the marble off the shell. */
const PEEL = 2.6;
const MOUTH = 3.2;

/**
 * A tongue that lies against the shell, peels away from it and levels out in a hollow, where a
 * marble waits; then it bends to one side and climbs a little to its end. A marble loose in
 * the shell is rolled down on to it at the mouth. All of it curves one way at a time, or its
 * walls would fold.
 *
 * It reaches 3 below the mouth and 5 in from the shell. Keep 2 cm of the shell clear outside the
 * mouth. The hollow can also be entered by a drop from 1.6 above it.
 */
export function scoop({ color, out: outwards, down: downwards, leaves, level = 90 }: ScoopPlace): Scoop {
  const out = unit(outwards);
  const down = unit(subtract(downwards, scale(out, dot(downwards, out))));
  const inwards = scale(out, -1);
  /** Around the curve, from 0 degrees at the mouth. */
  const peeling = (degrees: number, shape: Pick<Station, "width" | "rim" | "thickness">): Station => {
    const [sin, cos] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)];
    // Sunk a hair into the shell, or its edge would be a ledge that stops the marble.
    const middle = scale(out, SHELL_RADIUS + 0.03 - PEEL);
    return {
      at: add(middle, add(scale(out, PEEL * cos), scale(down, PEEL * sin))),
      heading: add(scale(down, cos), scale(inwards, sin)),
      up: add(scale(inwards, cos), scale(down, -sin)),
      ...shape,
    };
  };
  const hollow = peeling(level, { width: 2.3, rim: 0.58 });
  const { way, place } = frame(hollow);
  const side = leaves === "right" ? 1 : -1;
  const bend = 55 * DEGREE;
  const radius = 2.7;
  const end: Station = {
    at: place(0.5 + radius * Math.sin(bend), 0.3, side * radius * (1 - Math.cos(bend))),
    heading: way(Math.cos(bend), 0, side * Math.sin(bend)),
    up: hollow.up,
    width: 1.9,
    rim: 0.6,
  };
  return {
    hollow,
    end,
    sections: [
      {
        name: "scoop",
        color,
        steps: 1,
        tongue: true,
        stations: [
          // Across the mouth it follows the curve of the shell.
          peeling(0, { width: MOUTH, rim: (MOUTH / 2) ** 2 / (2 * SHELL_RADIUS), thickness: 0.13 }),
          peeling(level / 2, { width: 2.8, rim: 0.7 }),
          hollow,
          end,
        ],
      },
    ],
  };
}

const CHANNEL = { width: 1.7, rim: 0.45 };
/** The near arm is longer, so its own weight brings that end back down to meet the marble. */
const NEAR_ARM = 2.6;
const FAR_ARM = 2;
/** How it lies waiting, sloping up from the near end, and how far the far end swings down. In radians. */
const RESTING = 0.125;
const SWING = 0.25;
/** Room for the ends to swing past the fixed track. Too narrow for a marble. */
const CLEARANCE = 0.25;
/** The marble steps down by this much on to the seesaw, and again off it. */
const LEDGE = 0.1;
/** The axle ends this far to each side of the middle, in the arms of its cradle. */
const AXLE_REACH = 1.72;
/** Edges low enough that a marble which flies off before it tips goes over them. */
const SHALLOW = 0.3;

export interface Seesaw extends Obstacle {
  /** The underside of the cradle, for a `prop` to hold it by. */
  cradle: Station;
}

/**
 * A seesaw that waits with its near end down, tips once the marble is past its hinge, and swings
 * back when it has gone. A ribbon slung beneath like a stirrup carries its axle.
 *
 * Space: 5.1 onwards, 1.9 to each side, 1.5 above and 1.2 below. It leaves 0.4 lower,
 * 5 degrees downhill, in a ribbon with low edges. Rushed at 30 cm/s or more, the marble
 * flies off before it tips.
 */
export function seesaw(from: Station, { name = "seesaw", color = "marigold" as TrackColor } = {}): Seesaw {
  const { way, place } = frame(from);
  const near = CLEARANCE + NEAR_ARM * Math.cos(RESTING);
  const hinge = { x: near, y: -LEDGE + NEAR_ARM * Math.sin(RESTING) };
  /** On the line through it, by distance from its hinge, once it has tipped by an angle. */
  const spot = (distance: number, tipped = 0) =>
    place(hinge.x + distance * Math.cos(RESTING - tipped), hinge.y + distance * Math.sin(RESTING - tipped));
  const along = way(Math.cos(RESTING), Math.sin(RESTING));
  const upright = way(-Math.sin(RESTING), Math.cos(RESTING));
  const axis = way(0, 0, 1);
  const end: Station = {
    ...from,
    at: add(spot(FAR_ARM + CLEARANCE, SWING), way(0, -LEDGE)),
    heading: way(1, -0.1),
    up: way(0.1, 1),
    width: 2,
    rim: SHALLOW,
    thickness: 0.3,
  };

  const arm = { width: 0.72, rim: 0, thickness: 0.24 };
  const inner = AXLE_REACH - 0.36;
  const held = (across: number, height: number) => place(hinge.x, hinge.y + height, across);
  const stirrup: Support = {
    stations: [
      { ...arm, at: held(inner, 0.3), heading: way(0, -1), up: way(0, 0, -1), width: 0.42 },
      { ...arm, at: held(inner, -0.2), heading: way(0, -1), up: way(0, 0, -1) },
      { ...arm, at: held(0, -0.85), heading: way(0, 0, -1), up: way(0, 1), width: 0.9 },
      { ...arm, at: held(-inner, -0.2), heading: way(0, 1), up: way(0, 0, 1) },
      { ...arm, at: held(-inner, 0.3), heading: way(0, 1), up: way(0, 0, 1), width: 0.42 },
    ],
  };
  return {
    end,
    cradle: { ...arm, at: held(0, -0.9), heading: way(1, 0), up: way(0, 1), width: 0.9 },
    sections: [
      {
        name,
        color,
        steps: 2,
        stations: [
          { at: spot(-NEAR_ARM), heading: along, up: upright, ...CHANNEL },
          { at: spot(FAR_ARM), heading: along, up: upright, ...CHANNEL },
        ],
        hinge: {
          at: place(hinge.x, hinge.y),
          axis,
          limits: [-SWING, 0],
          axle: { from: 0.84, to: AXLE_REACH, light: true },
        },
        supports: [stirrup],
      },
    ],
  };
}

export interface SpiralShape {
  colors?: { spiral: TrackColor; cup: TrackColor };
  steps?: number;
  /** Which way it circles. */
  side?: "left" | "right";
  /** Its radius at the top and at the bottom, which leaves the middle open. */
  top?: number;
  tightest?: number;
  turns?: number;
}

/** How far it sinks per radian. A whole turn leaves room for a marble between the coils. */
const SINK = 0.36;

/**
 * An open spiral that tightens as it sinks, and the finish cup that ends the track. The tilt
 * that carries the marble must keep coming around: left to run, it goes over the low edge.
 *
 * Space: a cylinder of its `top` radius + 1, its axis that radius to the side of the entry; 1.3
 * above it, and 2.3 below for each of its `turns`, and 1.5 more for the cup.
 */
export function spiral(from: Station, options: SpiralShape = {}): Obstacle {
  const { colors = { spiral: "teal", cup: "marigold" }, steps = 5, side = "left", top = 3.6, tightest = 2, turns = 1.5 } = options;
  const coiled = turns * 2 * Math.PI;
  const sign = side === "right" ? 1 : -1;
  const { way, place } = frame(from);
  /** From its axis outwards, and the way that it goes, so many radians around. */
  const outwards = (angle: number) => way(Math.sin(angle), 0, -sign * Math.cos(angle));
  const onwards = (angle: number) => way(Math.cos(angle), 0, sign * Math.sin(angle));
  const axis = (drop: number) => place(0, -drop, sign * top);
  const coil = (share: number): Station => {
    const left = 1 - share;
    const angle = share * coiled;
    const radius = tightest + (top - tightest) * left ** 3;
    const inward = (3 * (top - tightest) * left ** 2) / coiled;
    const out = outwards(angle);
    return {
      at: add(axis(SINK * angle), scale(out, radius)),
      heading: add(add(scale(onwards(angle), radius), scale(out, -inward)), way(0, -SINK)),
      up: add(way(0, 1), scale(out, -0.09)),
      width: 1.7 - 0.2 * share,
      // Enough to steer against, but a marble left to run away goes over the edge.
      rim: 0.14 + 0.31 * left ** 6,
    };
  };
  const count = Math.round(turns * 8);
  const bottom = coil(1);
  const ahead = onwards(coiled);
  const below = (x: number, drop: number) => add(bottom.at, add(scale(ahead, x), way(0, -drop)));
  const slope = 75 * DEGREE;
  const cup: Section = {
    name: "finish cup",
    color: colors.cup,
    steps: 1,
    finish: true,
    // Its edges swell and taper once each: more stations would make them ripple.
    stations: [
      bottom,
      { at: below(2.2, 0.95), heading: ahead, up: way(0, 1), width: 2.3, rim: 0.95 },
      {
        at: below(4, -0.25),
        heading: add(scale(ahead, Math.cos(slope)), way(0, Math.sin(slope))),
        up: add(scale(ahead, -Math.sin(slope)), way(0, Math.cos(slope))),
        width: 1.6,
        rim: 0.6,
      },
    ],
  };
  return {
    end: cup.stations.at(-1)!,
    sections: [
      {
        name: "spiral",
        color: colors.spiral,
        steps,
        stations: [from, ...Array.from({ length: count }, (_, i) => coil((i + 1) / count))],
      },
      cup,
    ],
  };
}
