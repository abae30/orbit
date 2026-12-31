import { type Vec3, add, cross, scale, unit } from "../../simulation/vector";
import type { Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, plate } from "../mouldings";
import { turnedSolid } from "../shapes";
import { by } from "./ball-9-cliffs";

/** Obstacles of ball 9 that no ball before it had. "Level" and "above" are the lane's own. */

const DEGREE = Math.PI / 180;

/** How far the rungs stand up out of the floor: the marble takes a push over each. */
const RUNG = { high: 0.042, radius: 0.2, apart: 0.78 };
/** Round rungs across a lane, that show on both sides of it like those of a ladder. */
export function ladderRungs(from: Station, long: number, color: Moulding["color"]): Moulding[] {
  const right = cross(unit(from.heading), unit(from.up));
  const half = from.width / 2 + 0.42;
  const count = Math.floor((long - 0.3) / RUNG.apart);
  return Array.from({ length: count }, (_, i) => ({
    color,
    shape: turnedSolid(by(from, 0.45 + i * RUNG.apart, 0, RUNG.high - RUNG.radius), right, [[-half, 0], [-half, RUNG.radius - 0.05], [-half + 0.05, RUNG.radius], [half - 0.05, RUNG.radius], [half, RUNG.radius - 0.05], [half, 0]], 20),
  }));
}

/** Its axle runs along it, this far above its floor. */
const SWAY = { axle: 1.32, step: 0.06, gap: 0.2, most: 32 };
/** A bridge slung from an axle that runs along it overhead, so that it sways from side to side under the marble. */
export function swayBridge(from: Station, long: number, colors: { bridge: TrackColor; posts: TrackColor }): { sections: Section[] } {
  const [ahead, up] = [unit(from.heading), unit(from.up)];
  const right = cross(ahead, up);
  const spot = (on: number, high = 0): Station => ({ ...from, at: by(from, on, 0, high), width: 1.45, lips: [0.4, 0.4], thickness: 0.18 });
  const middle = by(from, long / 2, 0, SWAY.axle);
  /** Up from one lip, through the axle and down to the other. */
  const strap = (on: number): Station[] => {
    const side = (x: number, y: number, dx: number, dy: number): Station => {
      const heading = unit(add(scale(right, dx), scale(up, dy)));
      return { at: by(from, on, x, y), heading, up: cross(heading, ahead), width: 0.36, rim: 0, thickness: 0.16 };
    };
    return [side(-0.84, 0.05, 0, 1), side(-0.74, 0.8, 0.55, 0.85), side(0, SWAY.axle + 0.1, 1, 0), side(0.74, 0.8, 0.55, -0.85), side(0.84, 0.05, 0, -1)];
  };
  const inset = 0.45;
  const post = (on: number): Moulding => {
    const [half, open, high] = [1.32, 1.06, SWAY.axle + 0.32];
    return plate({ at: by(from, on, 0, 0), heading: up, up: scale(ahead, -1) }, colors.posts, [[-half, -0.3], [-open, -0.3], [-open, 0.7], [-0.62, 1.12], [0.62, 1.12], [open, 0.7], [open, -0.3], [half, -0.3], [half, 0.85], [0.42, high], [-0.42, high], [-half, 0.85]], [], 0.24);
  };
  const reach = long / 2 + 0.55;
  return {
    sections: [
      {
        name: "swaying bridge",
        color: colors.bridge,
        steps: 2,
        stations: [spot(SWAY.gap), spot(long / 2, -0.03), spot(long - SWAY.gap)],
        hinge: { at: middle, axis: ahead, limits: [-SWAY.most * DEGREE, SWAY.most * DEGREE], drag: 5, axle: { from: long / 2 - inset + 0.05, to: reach, light: true }, bars: [strap(inset), strap(long - inset)] },
      },
      { name: "bridge posts", color: colors.posts, steps: 0, stations: [], mouldings: [post(-0.45), post(long + 0.21)] },
    ],
  };
}

export const BARRIER = { long: 3.3, at: 1.75, width: 1.7, axle: 1.1, opens: 52 };
/**
 * A barrier as at a railway crossing, but one that swings up by itself when the lane is tipped to
 * its right: a weight outside the left lip helps it. The marble cannot push it open. It has to
 * lie along the high right lip and roll by beneath.
 */
export function barrier(from: Station, colors: { lane: TrackColor; bar: TrackColor }): { sections: Section[]; end: Station } {
  const { long, at: on, width, axle, opens } = BARRIER;
  const [ahead, up] = [unit(from.heading), unit(from.up)];
  const lane = (far: number, extra: Partial<Station> = {}): Station => ({ ...from, at: by(from, far, 0, 0), width, lips: [0.72, 0.65], ...extra });
  const left = -(width / 2 + 0.08);
  const hinge = by(from, on, left, axle);
  /** To draw on across the lane, from the axle to the right and up, for something so thick. */
  const across = (far: number, thickness: number) => ({ at: by(from, far - thickness / 2, left, axle), heading: up, up: scale(ahead, -1) });
  const end = lane(long, { width: 1.6, lips: [0.7, 0.7] });
  const cheek: Flat[] = [[-0.28, -axle - 0.2], [0.02, -axle - 0.2], [0.02, -0.3], [0.16, -0.1], [0.16, 0.12], [0.04, 0.24], [-0.16, 0.24], [-0.28, 0.12]];
  const beam: Flat[] = [[0, 0.14], [-0.12, 0], [0, -0.14], [0.3, -0.42], [0.42, -0.72], [width - 0.23, -0.72], [width - 0.15, -0.64], [width - 0.15, -0.36], [width - 0.25, -0.26], [0.6, -0.12], [0.2, 0.14]];
  const weight: Flat[] = [[0, 0.12], [-0.5, 0.12], [-0.64, 0.32], [-1.15, 0.32], [-1.15, -0.25], [-0.64, -0.25], [-0.5, -0.06], [0, -0.06]];
  return {
    end,
    sections: [
      {
        name: "barrier", color: colors.lane, steps: 2, stations: [from, lane(0.8), lane(long - 0.7), end],
        mouldings: [-0.58, 0.58].map((off) => plate(across(on + off, 0.18), colors.lane, cheek, [], 0.18)),
      },
      {
        name: "barrier arm", color: colors.bar, steps: 0, bare: true,
        // Its own sleeve, along the axle.
        stations: [-0.22, 0.22].map((off) => ({ at: add(hinge, scale(ahead, off)), heading: ahead, up, width: 0.2, rim: 0, thickness: 0.1 })),
        hinge: { at: hinge, axis: ahead, limits: [-opens * DEGREE, 0], drag: 2, axle: { from: 0, to: 0.78, light: true } },
        mouldings: [plate(across(on, 0.26), colors.bar, beam, [], 0.26), plate(across(on, 0.6), colors.bar, weight, [], 0.6)],
      },
    ],
  };
}
