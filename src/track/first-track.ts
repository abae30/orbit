import type { Vec3 } from "../simulation/vector";
import { type Section, type Station, type Track, restingOn } from "./index";

/**
 * The layout: a wide ribbon sweeps down around the back of the shell, narrows,
 * and curls through the front towards an open middle, kept clear of everything
 * within about 3 cm of the vertical axis for the central spiral.
 *
 * Keep every ribbon's edges at least 1.2 cm from the shell, so that a loose
 * marble can pass around it.
 */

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
  const angle = (options.angle * Math.PI) / 180;
  const bank = (options.bank * Math.PI) / 180;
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

const ramp = (angle: number, height: number, climb: number, bank: number) =>
  around({ angle, radius: 6.2, height, climb, bank, width: RAMP_WIDTH, rim: RAMP_RIM });

const hollow = ramp(-54, 2.9, 0, 0);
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

/** A shallow hollow against a curled back wall, where the marble waits. */
const start: Section = {
  name: "start",
  color: "marigold",
  steps: 1,
  stations: [ramp(-40, 3.9, -1.4, 0), hollow, rampTop],
};

const wideRamp: Section = {
  name: "wide ramp",
  color: "coral",
  steps: 3,
  stations: [
    rampTop,
    ramp(-110, 2.8, -0.06, 8),
    ramp(-150, 2.55, -0.06, 16),
    ramp(-190, 2.3, -0.06, 16),
    ramp(-230, 2.05, -0.06, 8),
    rampEnd,
  ],
};

const narrowRail: Section = {
  name: "narrow rail",
  color: "teal",
  steps: 2,
  stations: [
    rampEnd,
    around({ angle: -300, radius: 5.95, height: 1.7, climb: -0.06, inward: 0.12, bank: 0, ...RAIL }),
    around({ angle: -332, radius: 5.5, height: 1.5, climb: -0.06, inward: 0.12, bank: 0, ...RAIL }),
    around({ angle: -365, radius: 5.2, height: 1.3, climb: -0.06, bank: 0, ...RAIL }),
  ],
};

export const firstTrack: Track = {
  start: restingOn(hollow),
  sections: [start, wideRamp, narrowRail],
};
