import { SHELL_RADIUS } from "../dimensions";
import {
  type Vec3,
  add,
  conjugate,
  cross,
  dot,
  fromRotationVector,
  length,
  multiply,
  rotate,
  scale,
  subtract,
  unit,
} from "../simulation/vector";
import { type Section, type Station, type Support, type Track, restingOn } from "./index";

/**
 * The layout: a wide ribbon sweeps down around the back of the shell, narrows,
 * and curls through the front. It drops over a gap to a second, lower ribbon, whose
 * middle is a seesaw, and that curls in to the central spiral: a coil that tightens
 * as it sinks around an open middle, and ends in a cup beneath it all.
 *
 * Keep every ribbon's edges at least 1.2 cm from the shell, so that a loose
 * marble can pass around it. Only the scoop's mouth meets the shell. The scoop
 * hangs above the front of the lower ribbon, so leave a marble's room beneath it.
 *
 * Each ribbon is held by off-white ones that branch off its outer edge and stand on
 * the shell. Keep them out of the seesaw's swing, the gaps between the spiral's
 * coils, and the space above the cup and beneath the scoop.
 */

const DEGREE = Math.PI / 180;
const RAMP_WIDTH = 2.4;
const RAMP_RIM = 0.6;

/** A station on a circle about the vertical axis, travelling clockwise seen from above. */
function around(options: {
  /** Degrees anticlockwise from the front, seen from above. */
  angle: number;
  radius: number;
  height: number;
  /** Rise per centimetre travelled. */
  climb: number;
  /** Centimetres closer to the axis per centimetre travelled. Defaults to none. */
  inward?: number;
  /** Degrees the surface leans in towards the axis. */
  bank: number;
  width: number;
  rim: number;
}): Station {
  const angle = options.angle * DEGREE;
  const bank = options.bank * DEGREE;
  const outward: Vec3 = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
  const inward = options.inward ?? 0;
  return {
    at: { x: outward.x * options.radius, y: options.height, z: outward.z * options.radius },
    heading: {
      x: -outward.z - outward.x * inward,
      y: options.climb,
      z: outward.x - outward.z * inward,
    },
    up: { x: -outward.x * Math.sin(bank), y: Math.cos(bank), z: -outward.z * Math.sin(bank) },
    width: options.width,
    rim: options.rim,
  };
}

/** Where a support stands on the shell. */
interface Footing {
  /** Degrees anticlockwise from the front, seen from above. */
  angle: number;
  height: number;
}

/** A spot on the shell and the direction out through it. */
function footing({ angle, height }: Footing): Vec3 {
  const flat = Math.sqrt(1 - (height / SHELL_RADIUS) ** 2);
  return { x: Math.sin(angle * DEGREE) * flat, y: height / SHELL_RADIUS, z: Math.cos(angle * DEGREE) * flat };
}

/** Just past the inside of the shell, so that no gap shows. */
const PLANTED = SHELL_RADIUS + 0.02;
const FOOT = { width: 0.88, rim: 0.1, thickness: 0.36 };

/**
 * A ribbon of its own that branches off from inside the track, narrows and flares
 * again into a foot on the shell, turning by `twist` degrees on the way. It leaves
 * by the track's outer edge, or with `under` straight down from its middle.
 */
function brace(on: Station, to: Footing, { under = false, waist = 0.6, twist = 65 } = {}): Support {
  const up = unit(subtract(on.up, scale(unit(on.heading), dot(on.up, unit(on.heading)))));
  const forward = unit(on.heading);
  const sideways = cross(up, forward);
  const out = footing(to);
  const foot = scale(out, PLANTED);
  const root = add(on.at, scale(up, under ? -0.1 : -0.08));
  const leaving = under ? scale(up, -1) : add(sideways, scale(up, -0.35));
  // The marble's side of the strut faces inwards at the foot, with its edges along the track.
  const facing = under ? sideways : up;
  const chord = subtract(foot, root);
  const middle = add(add(root, scale(chord, 0.5)), scale(unit(leaving), 0.12 * length(chord)));
  const settled = unit(subtract(facing, scale(out, dot(facing, out))));
  const twisted = (share: number) => rotate(fromRotationVector(scale(out, share * twist * DEGREE)), settled);
  return {
    grips: on,
    stands: true,
    sunk: under ? 0.25 : 0.4 * on.width,
    stations: [
      { at: root, heading: leaving, up: facing, width: 0.8, rim: 0.03, thickness: 0.17 },
      { at: middle, heading: chord, up: twisted(0.5), width: waist, rim: 0.07, thickness: 0.31 },
      { at: foot, heading: out, up: twisted(1), ...FOOT },
    ],
  };
}

const ramp = (angle: number, height: number, climb: number, bank: number) =>
  around({ angle, radius: 6.2, height, climb, bank, width: RAMP_WIDTH, rim: RAMP_RIM });

const rampTop = ramp(-70, 3, 0, 0);

const rampEnd = around({
  angle: -262,
  radius: 6.2,
  height: 1.9,
  climb: -0.05,
  bank: 4,
  width: 1.5,
  rim: 0.35,
});

const RAIL = { width: 0.9, rim: 0.08 };

/** Degrees around from the front to where the marble waits. */
const HOLLOW_ANGLE = -44;
/** Degrees the maze ball's top tips towards the player as play begins. */
const OPENING_TILT = 25;

/**
 * Where the marble waits, facing the player in the opening pose. It is banked by
 * as much as that pose tips it, so it is level there, and low-rimmed, so the
 * marble shows above its edge.
 */
const hollow = around({
  angle: HOLLOW_ANGLE,
  radius: 6.2,
  height: 2.35,
  climb: 0,
  bank: OPENING_TILT,
  width: 2.4,
  rim: 0.3,
});

const opening = multiply(
  fromRotationVector({ x: OPENING_TILT * DEGREE, y: 0, z: 0 }),
  fromRotationVector({ x: 0, y: -HOLLOW_ANGLE * DEGREE, z: 0 }),
);

/** A station described as the player first sees it, in screen axes. */
function seen(station: Station): Station {
  const own = (v: Vec3) => rotate(conjugate(opening), v);
  return { ...station, at: own(station.at), heading: own(station.heading), up: own(station.up) };
}

const LIP_WIDTH = 3.2;
const lipOut = unit({ x: 0.67, y: 0.3, z: 0.68 });

/**
 * The scoop's mouth. It lies flush against the shell, with its thickness sunk into
 * the wall, so a marble loose in the shell can roll straight up onto it.
 */
const lip = seen({
  // Sunk a hair into the shell, or its edge would be a ledge that stops the marble.
  at: scale(lipOut, SHELL_RADIUS + 0.03),
  heading: { x: 0.15, y: -1, z: 0.29 },
  up: scale(lipOut, -1),
  width: LIP_WIDTH,
  // Follows the curve of the shell across the mouth.
  rim: (LIP_WIDTH / 2) ** 2 / (2 * SHELL_RADIUS),
  thickness: 0.13,
});

/** Where the tongue has left the shell and its sides have risen to hold the marble. */
const throat = seen({
  at: { x: 6.1, y: 1.4, z: 6.85 },
  heading: { x: -0.72, y: -0.68, z: -0.1 },
  up: { x: -0.45, y: 0.5, z: -0.74 },
  width: 2.8,
  rim: 1,
});

/** A broad tongue that peels away from the shell and curls down into the hollow. */
const scoop: Section = {
  name: "scoop",
  color: "marigold",
  steps: 1,
  tongue: true,
  stations: [lip, throat, hollow, rampTop],
};

const rampLeft = ramp(-110, 2.8, -0.06, 8);
const rampBack = ramp(-190, 2.3, -0.06, 16);

const wideRamp: Section = {
  name: "wide ramp",
  color: "coral",
  steps: 3,
  supports: [brace(rampLeft, { angle: -118, height: 1.2 }), brace(rampBack, { angle: -198, height: 0.6 })],
  stations: [
    rampTop,
    rampLeft,
    ramp(-150, 2.55, -0.06, 16),
    rampBack,
    ramp(-230, 2.05, -0.06, 8),
    rampEnd,
  ],
};

const railRight = around({
  angle: -300,
  radius: 5.95,
  height: 1.7,
  climb: -0.06,
  inward: 0.12,
  bank: 0,
  ...RAIL,
});

const narrowRail: Section = {
  name: "narrow rail",
  color: "teal",
  steps: 2,
  supports: [brace(railRight, { angle: -308, height: 0 }, { waist: 0.5 })],
  stations: [
    rampEnd,
    railRight,
    around({ angle: -332, radius: 5.5, height: 1.5, climb: -0.06, inward: 0.12, bank: 0, ...RAIL }),
    around({ angle: -365, radius: 5.2, height: 1.3, climb: -0.06, bank: 0, ...RAIL }),
  ],
};

/** The ribbon's shape through the seesaw and beyond. */
const CHANNEL = { width: 1.7, rim: 0.45 };

/** The middle of the seesaw, over its hinge, as it lies waiting: sloping up from the near end. */
const pivot = around({ angle: -101, radius: 5.3, height: -0.12, climb: 0.12, bank: 0, ...CHANNEL });
const hingeAxis = unit(cross(pivot.heading, pivot.up));
/** The near arm is longer, so its own weight brings that end back down to meet the marble. */
const NEAR_ARM = 2.6;
const FAR_ARM = 2;
/** How far, in radians, the far end swings down. */
const SWING = 0.34;
/** Room for the ends to swing past the fixed track. Too narrow for a marble. */
const CLEARANCE = 0.25;
/** The marble steps down by this much on to the seesaw, and again off it. */
const LEDGE = 0.1;

/** A place on the line through the seesaw, by distance from its hinge, once it has tipped by an angle. */
function onSeesaw(distance: number, tipped = 0): Vec3 {
  const along = rotate(fromRotationVector(scale(hingeAxis, -tipped)), unit(pivot.heading));
  return add(pivot.at, scale(along, distance));
}

const raised = (at: Vec3, by: number): Vec3 => ({ ...at, y: at.y + by });
const level = (slope: number): Vec3 => ({ ...pivot.heading, y: slope });

const landingMiddle = around({
  angle: -45,
  radius: 5.7,
  height: -0.1,
  climb: -0.08,
  bank: 5,
  width: 2.2,
  rim: 0.6,
});

/** Across a gap from the rail and below it. Only a marble that rolls off with purpose reaches it. */
const landing: Section = {
  name: "landing",
  color: "off-white",
  steps: 1,
  supports: [brace(landingMiddle, { angle: -40, height: -3 })],
  stations: [
    around({ angle: -14, radius: 5.3, height: 0.1, climb: -0.1, bank: 0, width: 2.2, rim: 0.6 }),
    landingMiddle,
    { ...pivot, at: raised(onSeesaw(-NEAR_ARM - CLEARANCE), LEDGE), heading: level(-0.05) },
  ],
};

/** The seesaw's axle ends this far to each side of the middle, in the arms of its cradle. */
const AXLE_REACH = 1.72;

/**
 * A ribbon slung beneath the seesaw like a stirrup, whose arms carry the axle, and
 * one more that stands it on the shell. It keeps outside the seesaw's edges, and
 * far enough below them for the seesaw to swing.
 */
function cradle(): Support[] {
  const up: Vec3 = { x: 0, y: 1, z: 0 };
  const outward = scale(hingeAxis, dot(hingeAxis, pivot.at) > 0 ? 1 : -1);
  const place = (across: number, height: number) => add(pivot.at, add(scale(outward, across), scale(up, height)));
  const arm = { width: 0.72, rim: 0, thickness: 0.24 };
  const inner = AXLE_REACH - 0.36;
  const stem = place(0.2, -0.99);
  const foot = footing({ angle: -101, height: -3.6 });
  return [
    {
      stations: [
        { ...arm, at: place(inner, 0.3), heading: scale(up, -1), up: scale(outward, -1), width: 0.42 },
        { ...arm, at: place(inner, -0.2), heading: scale(up, -1), up: scale(outward, -1) },
        { ...arm, at: place(0, -0.85), heading: scale(outward, -1), up, width: 0.9 },
        { ...arm, at: place(-inner, -0.2), heading: up, up: outward },
        { ...arm, at: place(-inner, 0.3), heading: up, up: outward, width: 0.42 },
      ],
    },
    {
      stands: true,
      stations: [
        { at: stem, heading: add(scale(up, -1), scale(outward, 0.8)), up: add(outward, scale(up, 0.8)), width: 0.66, rim: 0.06, thickness: 0.3 },
        { at: scale(foot, PLANTED), heading: foot, up: subtract(up, scale(foot, foot.y)), ...FOOT },
      ],
    },
  ];
}

/** Tips once the marble is past the hinge, and swings back when it has gone. */
const seesaw: Section = {
  name: "seesaw",
  color: "marigold",
  steps: 2,
  stations: [
    { ...pivot, at: onSeesaw(-NEAR_ARM) },
    { ...pivot, at: onSeesaw(FAR_ARM) },
  ],
  hinge: { at: pivot.at, axis: hingeAxis, limits: [-SWING, 0], axle: { from: 0.84, to: AXLE_REACH } },
  supports: cradle(),
};

/** Edges low enough that a marble which flies off the seesaw before it tips goes over them. */
const SHALLOW = 0.3;

const SPIRAL_TOP = { angle: -200, radius: 4.1, height: -1.3 };
const spiralTop = around({ ...SPIRAL_TOP, climb: -0.08, inward: 0.15, bank: 5, ...CHANNEL });

const wayInMiddle = around({
  angle: -160,
  radius: 4.8,
  height: -1,
  climb: -0.08,
  inward: 0.35,
  bank: 5,
  ...CHANNEL,
  rim: SHALLOW,
});

/** Takes the marble from the tipped seesaw in to the edge of the open middle. */
const wayIn: Section = {
  name: "way in",
  color: "coral",
  steps: 1,
  supports: [brace(wayInMiddle, { angle: -166, height: -4 })],
  stations: [
    {
      ...pivot,
      at: raised(onSeesaw(FAR_ARM + CLEARANCE, SWING), -LEDGE),
      heading: level(-0.08),
      width: 2,
      rim: SHALLOW,
    },
    wayInMiddle,
    spiralTop,
  ],
};

/** How far around the spiral goes, in radians: a turn and a half. */
const COILED = 3 * Math.PI;
/** Its radius at the bottom, which leaves the middle open. */
const TIGHTEST = 2.2;
/** How far it sinks per radian. A whole turn leaves room for a marble between the coils. */
const SINK = 0.36;

/** A place on the spiral, by the share of it that lies behind. */
function coil(share: number): Station {
  const left = 1 - share;
  const radius = TIGHTEST + (SPIRAL_TOP.radius - TIGHTEST) * left ** 3;
  return around({
    angle: SPIRAL_TOP.angle - (share * COILED) / DEGREE,
    radius,
    height: SPIRAL_TOP.height - SINK * share * COILED,
    climb: -SINK / radius,
    inward: (3 * (SPIRAL_TOP.radius - TIGHTEST) * left ** 2) / COILED / radius,
    bank: 5,
    width: 1.7 - 0.2 * share,
    // Enough to steer against, but a marble left to run away goes over the edge.
    rim: 0.14 + 0.31 * left ** 6,
  });
}

const spiralEnd = coil(1);

const coils = Array.from({ length: 11 }, (_, i) => coil((i + 1) / 12));

/** Tightens and steepens as it goes, so the tilt that carries the marble must keep coming around. */
const spiral: Section = {
  name: "spiral",
  color: "teal",
  steps: 4,
  stations: [spiralTop, ...coils, spiralEnd],
  supports: [brace(coils[2]!, { angle: 18, height: -5.2 })],
};

/** A place in the cup, by distance onwards from the spiral's end and below it. */
function inCup(onwards: number, drop: number, slope: number, width: number, rim: number): Station {
  const ahead = unit({ ...spiralEnd.heading, y: 0 });
  const pitch = slope * DEGREE;
  return {
    at: add(spiralEnd.at, { ...scale(ahead, onwards), y: -drop }),
    heading: { ...scale(ahead, Math.cos(pitch)), y: Math.sin(pitch) },
    up: { ...scale(ahead, -Math.sin(pitch)), y: Math.cos(pitch) },
    width,
    rim,
  };
}

const cupBottom = inCup(2.2, 0.95, 0, 2.3, 0.95);

/** The ribbon's end dips, broadens and curls up, which is all that holds the marble there. */
const finishCup: Section = {
  name: "finish cup",
  color: "marigold",
  steps: 1,
  finish: true,
  supports: [brace(cupBottom, { angle: -65, height: -9.3 }, { under: true })],
  // Its edges swell and taper once each: more stations would make them ripple.
  stations: [spiralEnd, cupBottom, inCup(4, -0.25, 75, 1.6, 0.6)],
};

export const firstTrack: Track = {
  start: restingOn(hollow),
  opening,
  sections: [scoop, wideRamp, narrowRail, landing, seesaw, wayIn, spiral, finishCup],
};
