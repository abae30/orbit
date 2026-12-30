import { type Vec3, add, cross, dot, fromRotationVector, rotate, scale, subtract, unit } from "../simulation/vector";
import { bowlHeight } from "./bowl";
import type { Section, Station, TrackColor } from "./index";

/**
 * Obstacles to place anywhere along a track, in any orientation. Each carries on
 * from the station that the track has reached, in the direction and at the slope it
 * has there, and ends in a ribbon of the same width and rim. Build the next section
 * from `end`:
 *
 *     const steps = stairs(ramp.stations.at(-1)!);
 *     const next = { ..., stations: [steps.end, ...] };
 *
 * "Level" and "down" below are the entry's own: enter on a slope of about 1 in 20,
 * and all of it slopes so. Sizes are in centimetres. A footprint is length by width
 * by height, from edge to edge, seen along the entry, and measured with a ribbon 2
 * wide and 0.55 high at both ends; leave a marble's room (1.2) around it. The speeds
 * given are those of the marble, in cm/s, as the scripted player plays it. No obstacle brings supports: add them to the sections it returns,
 * gripping any of their stations unless its description says otherwise.
 */
export interface Obstacle {
  sections: Section[];
  /** Where the ribbon has got to, for whatever comes next. */
  end: Station;
}

/** A ribbon's cross-section. */
type Profile = Pick<Station, "width" | "rim" | "thickness">;
type Side = "left" | "right";

const DEGREE = Math.PI / 180;
/** Longest arc, in radians, that a single curve between two stations draws truly. */
const ARC = 45 * DEGREE;

/** Draws a ribbon the way a turtle walks: ahead, and around bends. */
class Pen {
  constructor(private now: Station) {
    const heading = unit(now.heading);
    const up = unit(subtract(now.up, scale(heading, dot(now.up, heading))));
    this.now = { ...now, heading, up };
  }

  /** Where it is, with another cross-section if one is given. */
  here(profile: Partial<Profile> = {}): Station {
    this.now = { ...this.now, ...profile };
    return this.now;
  }

  /** Lifts it off and puts it down this far ahead, to the right and above. */
  hop(ahead: number, right: number, above: number): this {
    const { at, heading, up } = this.now;
    const across = scale(cross(heading, up), right);
    this.now = { ...this.now, at: add(at, add(add(scale(heading, ahead), across), scale(up, above))) };
    return this;
  }

  /** Straight ahead, changing to another cross-section on the way if one is given. */
  go(length: number, profile: Partial<Profile> = {}): Station {
    return this.hop(length, 0, 0).here(profile);
  }

  /** Around a bend to the left, or by a negative angle to the right. */
  turn(degrees: number, radius: number, profile?: Partial<Profile>): Station[] {
    return this.bend(degrees, radius, () => this.now.up, profile);
  }

  /** Upwards, or by a negative angle downwards. */
  climb(degrees: number, radius: number, profile?: Partial<Profile>): Station[] {
    return this.bend(degrees, radius, () => cross(this.now.heading, this.now.up), profile);
  }

  private bend(degrees: number, radius: number, axisHere: () => Vec3, profile: Partial<Profile> = {}): Station[] {
    const count = Math.max(1, Math.ceil(Math.abs(degrees * DEGREE) / ARC - 1e-6));
    const from = this.now;
    const share = (key: "width" | "rim", i: number) =>
      from[key] + ((profile[key] ?? from[key]) - from[key]) * (i / count);
    return Array.from({ length: count }, (_, i) => {
      const { at, heading, up } = this.now;
      const angle = (degrees * DEGREE) / count;
      const axis = axisHere();
      const inwards = scale(cross(axis, heading), Math.sign(angle) * radius);
      const turn = fromRotationVector(scale(axis, angle));
      this.now = {
        ...this.now,
        ...profile,
        width: share("width", i + 1),
        rim: share("rim", i + 1),
        at: subtract(add(at, inwards), rotate(turn, inwards)),
        heading: rotate(turn, heading),
        up: rotate(turn, up),
      };
      return this.now;
    });
  }
}

const shapeOf = ({ width, rim, thickness = 0.3 }: Station) => ({ width, rim, thickness });
const signOf = (side: Side) => (side === "left" ? 1 : -1);

/**
 * Tight bends to and fro on a low-edged ribbon, joined by short straights.
 *
 * Footprint: 10.1 x 4 x 0.9 as it comes, 2.7 of its width to the side of the
 * `first` bend, and 2.3 longer for each bend more. It leaves as it was entered, but
 * with an even number of `bends` 1.8 to that side. It is played by
 * tilting from side to side in time; past about 30 the marble goes over the outside
 * of a bend. Harder: more `bends`, a lower `rim`, less `width`.
 */
export function zigzag(
  from: Station,
  {
    color = "teal" as TrackColor,
    steps = 3,
    bends = 3,
    first = "left" as Side,
    width = 1.3,
    rim = 0.2,
  } = {},
): Obstacle {
  const ANGLE = 56;
  const RADIUS = 0.95;
  /** Half of a straight between two bends. */
  const LEG = 0.6;
  const pen = new Pen(from);
  const stations = [pen.here(), pen.go(0.5, { width, rim })];
  let side = signOf(first);
  stations.push(...pen.turn(side * ANGLE, RADIUS), pen.go(LEG));
  for (let i = 0; i < bends; i++) {
    side = -side;
    stations.push(pen.go(LEG), ...pen.turn(side * 2 * ANGLE, RADIUS), pen.go(LEG));
  }
  stations.push(pen.go(LEG), ...pen.turn(-side * ANGLE, RADIUS), pen.go(0.6, shapeOf(from)));
  return { sections: [{ name: "zigzag", color, steps, stations }], end: pen.here() };
}

/** Of a tunnel's hoops: along the track, how thick, and their inner radius around a rolling marble. */
const HOOP = { width: 0.32, thickness: 0.2, radius: 0.86, middle: 0.5 };

/** A hoop over a ribbon at one of its stations, rooted in both its edges. */
function hoop(on: Station): Station[] {
  const right = cross(on.heading, on.up);
  const { radius, middle } = HOOP;
  const station = (degrees: number, below = 0): Station => {
    const [x, y] = [-Math.cos(degrees * DEGREE), Math.sin(degrees * DEGREE)];
    return {
      at: add(on.at, add(scale(right, x * radius), scale(on.up, middle + y * radius - below))),
      heading: add(scale(right, y), scale(on.up, -x)),
      // Its smooth side faces the marble.
      up: add(scale(right, -x), scale(on.up, -y)),
      width: HOOP.width,
      rim: 0,
      thickness: HOOP.thickness,
    };
  };
  const foot = middle - 0.18;
  return [station(0, foot), station(0), station(45), station(90), station(135), station(180), station(180, foot)];
}

/**
 * A curving channel under open hoops, too close together for the marble to leave
 * between them, then a low-edged bend the other way out in the open.
 *
 * Footprint: 10.2 x 4.7 x 1.8 as it comes, ending 9 ahead, 0.6 to the side of the
 * exit and turned 70 degrees that way. The marble shows between the hoops from above
 * and from both sides, so leave those open to view. Past about 30 it goes over the
 * edge of the bend after the last hoop. Harder: more `hoops`, a sharper `exit`, a lower `rim` there.
 * Supports: grip below the first or last station, not between the hoops.
 */
export function tunnel(
  from: Station,
  {
    color = "coral" as TrackColor,
    steps = 3,
    hoops = 5,
    /** Degrees that it turns from one hoop to the next. */
    bend = 10,
    /** Which way it turns under the hoops. */
    side = "left" as Side,
    /** Degrees that it turns back outside. */
    exit = 110,
    rim = 0.12,
  } = {},
): Obstacle {
  const PITCH = 1.22;
  const pen = new Pen(from);
  const stations = [pen.here(), pen.go(1, { width: 1.5, rim: 0.42 })];
  const covered = [stations.at(-1)!];
  for (let i = 1; i < hoops; i++) {
    covered.push(...(bend === 0 ? [pen.go(PITCH)] : pen.turn(signOf(side) * bend, PITCH / (bend * DEGREE))));
  }
  stations.push(...covered.slice(1), pen.go(0.7, { width: 1.4, rim }));
  stations.push(...pen.turn(-signOf(side) * exit, 1.7), pen.go(0.8, shapeOf(from)));
  return { sections: [{ name: "tunnel", color, steps, stations, trim: covered.map(hoop) }], end: pen.here() };
}

/**
 * Up and over a narrow, low-edged crest.
 *
 * Footprint: 6 x 2.6 x 1.4 as it comes, with its crest 1 above the entry. It leaves
 * as it was entered. The marble must be tipped up one side and held back down the
 * other, and a lean to the side on top takes it off. Speed alone does not: straight
 * on, it comes down on the far side. Harder: more `steepness`, a tighter `crest`, less `width`.
 */
export function humpBridge(
  from: Station,
  {
    color = "marigold" as TrackColor,
    steps = 2,
    /** Degrees, at the steepest. */
    steepness = 44,
    /** Radius of the curve over the top. */
    crest = 1.4,
    width = 1.1,
    rim = 0.1,
  } = {},
): Obstacle {
  const FOOT_RADIUS = 2.2;
  const pen = new Pen(from);
  const middle = { width, rim };
  const stations = [pen.here(), pen.go(0.5), ...pen.climb(steepness, FOOT_RADIUS, middle)];
  stations.push(...pen.climb(-steepness, crest), ...pen.climb(-steepness, crest));
  stations.push(...pen.climb(steepness, FOOT_RADIUS, shapeOf(from)), pen.go(0.5));
  return { sections: [{ name: "hump-backed bridge", color, steps, stations }], end: pen.here() };
}

/**
 * A curving flight of small drops, each tread a slab that rests on the next.
 *
 * Footprint: 5.9 x 8 x 2.9 as it comes, ending 4.2 ahead, 6.4 to the `side` it turns
 * to and 1.9 lower, turned by 108 degrees: 0.38 down and 18 degrees around for each of
 * its `treads`, and half of one more. A marble let down one tread at a time stays
 * on; past about 30 it skips treads and leaves over the low outer edge. Harder: a deeper
 * `drop` (up to 0.42), more `turn`, a lower `rim`.
 */
export function stairs(
  from: Station,
  {
    color = "off-white" as TrackColor,
    steps = 3,
    treads = 5,
    drop = 0.38,
    /** Degrees for each tread. */
    turn = 18,
    side = "right" as Side,
    width = 1.8,
    rim = 0.12,
  } = {},
): Obstacle {
  const LONG = 1.5;
  /** How far each slab reaches back beneath the one above. */
  const LAP = 0.3;
  const slab = { width, rim, thickness: drop + 0.04 };
  const pen = new Pen(from);
  const walk = (length: number) =>
    turn === 0 ? [pen.go(length)] : pen.turn((signOf(side) * turn * length) / LONG, LONG / (turn * DEGREE));
  const flights: Station[][] = [[pen.here(), pen.go(0.8, slab), ...walk(LONG / 2)]];
  for (let i = 1; i <= treads; i++) {
    pen.hop(-LAP, 0, -drop);
    flights.push([pen.here(), ...walk(LAP + (i < treads ? LONG : LONG / 2))]);
  }
  flights.at(-1)!.push(pen.go(1.2, shapeOf(from)));
  // Steps begin on the treads that come nearest to sharing them out equally.
  const begins = new Set(Array.from({ length: steps }, (_, i) => Math.round((i * flights.length) / steps)));
  return {
    sections: flights.map((stations, i) => ({ name: `stairs ${i + 1}`, color, steps: begins.has(i) ? 1 : 0, stations, tucked: i > 0 })),
    end: pen.here(),
  };
}

/**
 * Two parallel round rods with nothing between or beside them, moulded into the
 * ribbons at both ends.
 *
 * Footprint: 9.2 x 2.6 x 1 as it comes, of which the rods are `length`. It leaves
 * 0.04 lower, and turned by `bend` degrees. All of it is one step, with its number at
 * the start, for rods cannot wear one. A sideways tilt past about 30 degrees takes
 * the marble over a rod. Harder: a longer
 * or bent pair, or rods less far `apart`, on which the marble rides higher.
 * Supports: grip the two ribbons, never the rods.
 */
export function twinRods(
  from: Station,
  {
    color = "teal" as TrackColor,
    rodColor = "off-white" as TrackColor,
    length = 5,
    /** Degrees, to the left if positive. */
    bend = 0,
    apart = 0.62,
    radius = 0.14,
  } = {},
): Obstacle {
  /** How far the rods reach into each ribbon, and from there down into its plastic. */
  const ROOTED = 0.5;
  const SUNK = 0.13;
  const LEDGE = 0.04;
  const mouth = { width: 1.7, rim: 0.4, thickness: 0.36 };
  const pen = new Pen(from);
  const before = [pen.here(), pen.go(1.4, mouth), pen.go(1)];

  const root = (here: Station, ahead: number) => new Pen(here).hop(ahead, 0, -SUNK).here();
  const mouthEnd = pen.here();
  const inside = new Pen(mouthEnd).go(-0.15);
  const over = bend === 0 ? [pen.go(length)] : pen.turn(bend, length / Math.abs(bend * DEGREE));
  const farEnd = pen.here();
  const rods = [root(mouthEnd, -ROOTED), inside, ...over, new Pen(farEnd).go(0.15), root(farEnd, ROOTED)];

  const after = [pen.hop(0, 0, -LEDGE).here(), pen.go(0.6), pen.go(1.2, shapeOf(from))];
  return {
    sections: [
      { name: "way on to the rods", color, steps: 1, stations: before },
      { name: "twin rods", color: rodColor, steps: 0, stations: rods, form: { kind: "rods", apart, radius }, tucked: true },
      { name: "way off the rods", color, steps: 0, stations: after },
    ],
    end: pen.here(),
  };
}

/**
 * A straight, flat-topped beam with no edges at all.
 *
 * Footprint: 7.8 x 2.6 x 1.1 as it comes, of which the beam is `length`. It leaves straight ahead. Any sideways tilt rolls the marble off, and
 * nothing brings it back but the player. Harder: more `length`, less `width`.
 */
export function balanceBeam(
  from: Station,
  { color = "marigold" as TrackColor, steps = 2, length = 5, width = 0.7 } = {},
): Obstacle {
  const beam = { width, rim: 0, thickness: 0.46 };
  const pen = new Pen(from);
  const stations = [pen.here(), pen.go(1.4, beam), pen.go(length / 2), pen.go(length / 2), pen.go(1.4, shapeOf(from))];
  return { sections: [{ name: "balance beam", color, steps, stations }], end: pen.here() };
}

/**
 * A round bowl. The marble comes in over its edge, circles down, and drops through
 * the hole on to a deep, broad catcher that leads away beneath.
 *
 * Footprint: 6.8 x 6.4 x 3.8 as it comes. The bowl is 4.8 across, and its middle lies
 * 4.3 ahead of the entry and 1.6 to the `side` it circles to. The catcher leads 3.8
 * out from beneath that middle and ends 2.9 below the entry, turned from it by `leave`
 * degrees to the other side. A marble that comes in at up to about 25 circles down
 * by itself, five times or so; from about 30 it climbs the wall and flies out half a
 * turn on. That is why the catcher leads the other way: nothing should lie where it
 * would land. Leave the bowl open to view from above. Harder: less `depth` (at 0.9, 20
 * is too fast). Supports: grip the way in and the catcher; one for the bowl itself
 * must end in its underside and have no `grips`.
 */
export function funnel(
  from: Station,
  {
    color = "coral" as TrackColor,
    catcher = "teal" as TrackColor,
    side = "left" as Side,
    /** Degrees, turning away from the side it circles to. */
    leave = 90,
    radius = 2.3,
    depth = 1.1,
  } = {},
): Obstacle {
  const HOLE = 0.66;
  const bowl = { hole: HOLE, radius, depth };
  /** How far from the bowl's axis the marble comes in, and how far before its nearest to it the ribbon ends. */
  const ASIDE = radius - 0.65;
  const SHORT = 1.2;
  const DIP = 14;
  /** From its end down to the hole: just over the bowl there, and clear of the bowl's edge on the way. */
  const above = Math.max(
    bowlHeight(bowl, Math.hypot(ASIDE, SHORT)) + 0.08,
    depth + 0.07 - Math.tan(DIP * DEGREE) * (Math.sqrt(radius ** 2 - ASIDE ** 2) - SHORT),
  );
  const sign = signOf(side);

  const start = new Pen(from).here();
  const pen = new Pen(start);
  const chute = { width: 1.1, rim: 0.3, thickness: 0.24 };
  const wayIn = [start, pen.go(1.5, chute), ...pen.climb(-DIP, 3), pen.go(0.9)];
  const nose = pen.here();
  const middle = new Pen({ ...nose, heading: start.heading, up: start.up }).hop(SHORT, -sign * ASIDE, 0).here();
  const hole = new Pen(middle).hop(0, 0, -above).here();

  const out = new Pen({ ...hole, ...shapeOf(from) });
  const axis = hole.up;
  const heading = rotate(fromRotationVector(scale(axis, -sign * leave * DEGREE)), hole.heading);
  const beneath = { ...out.here(), at: subtract(hole.at, scale(axis, 1.55)), heading, width: 2.3, rim: 0.8, thickness: 0.3 };
  const back = new Pen(beneath).hop(-1.25, 0, 0.62).here();
  const catching = new Pen(beneath);
  const wayOut: Station[] = [
    { ...back, heading: subtract(scale(heading, 0.6), scale(axis, 0.8)), up: add(scale(axis, 0.6), scale(heading, 0.8)), width: 1.6, rim: 0.3 },
    catching.here(),
    catching.go(1.6),
    catching.go(2.2, shapeOf(from)),
  ];
  return {
    sections: [
      { name: "way into the funnel", color, steps: 0, stations: wayIn },
      {
        name: "funnel",
        color,
        steps: 1,
        stations: [hole],
        form: { kind: "bowl", ...bowl, turns: side, length: 8 },
      },
      { name: "funnel catcher", color: catcher, steps: 1, stations: wayOut },
    ],
    end: catching.here(),
  };
}

/**
 * A run down to a lip that curls up, a gap with nothing beneath, and a broad catcher
 * beyond and below it.
 *
 * Footprint: 10.2 x 3.2 x 3 as it comes: 4 to the lip, the `gap`, and 4.8 of catcher.
 * It leaves straight ahead, 2.1 lower, or uphill where it is to `brake`. Keep the space above
 * the gap free. A marble needs about 26 to be carried across, which the run gives it if it is
 * let go; held back, it drops into the gap. Harder: a wider `gap`, a narrower catcher `width`.
 */
export function launchJump(
  from: Station,
  {
    color = "coral" as TrackColor,
    catcher = "off-white" as TrackColor,
    gap = 1.4,
    /** From the lip down to the catcher. */
    drop = 1.1,
    width = 2.6,
    /** Degrees by which the catcher's end climbs, which slows the marble down. */
    brake = 0,
    /** Steps on the catcher. A long leap comes down past the first of two. */
    landing = 2,
  } = {},
): Obstacle {
  const pen = new Pen(from);
  const chute = { width: 1.6, rim: 0.5 };
  const run = [pen.here(), pen.go(0.5), ...pen.climb(-28, 2.4, chute), pen.go(1.2), ...pen.climb(42, 1.9)];
  const lip = pen.here();
  const level = new Pen({ ...lip, heading: new Pen(from).here().heading, up: new Pen(from).here().up });
  level.hop(gap, 0, -drop);
  const land = [
    level.here({ width, rim: 0.7, thickness: 0.3 }),
    level.go(2.6),
    ...(brake > 0 ? level.climb(brake, 2.2, shapeOf(from)) : [level.go(2.2, shapeOf(from))]),
  ];
  return {
    sections: [
      { name: "launch ramp", color, steps: 2, stations: run },
      { name: "jump catcher", color: catcher, steps: landing, stations: land },
    ],
    end: level.here(),
  };
}
