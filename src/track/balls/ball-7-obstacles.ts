import { type Vec3, add, scale, unit } from "../../simulation/vector";
import type { Section, Station, TrackColor } from "../index";
import { type Flat, type Moulding, type Plane, arc, fence, plate, tube } from "../mouldings";
import { turnedSolid } from "../shapes";
import { DEGREE, box, frame, straight } from "./ball-7-kit";

/**
 * The gauntlet's own set pieces, to place anywhere. "Level", "above" and "right" are the
 * entry's own. Each gives its sections and the station that the way goes on from.
 */
type On = Pick<Station, "at" | "heading" | "up">;
export interface Piece {
  sections: Section[];
  end: Station;
  /** Where the marble's middle goes, for whoever plays it, and which way is up there. */
  way?: { at: Vec3; up: Vec3 }[];
}

// ---- The tipping plank ----

export const PLANK = { long: 2.9, gap: 0.14, tips: 0.27, axle: -0.62, falls: 0.3 };
/** A plank on one pin beneath its middle line. It lies tipped over to one side or the other, and flops across when the marble does. */
export function tippingPlank(on: On, colors: { plank: TrackColor; blocks: TrackColor }): Piece {
  const { place, ahead, above, right } = frame(on);
  const { long, gap, tips, axle, falls } = PLANK;
  const [near, far] = [gap, gap + long];
  const middle = (near + far) / 2;
  const facing = (x: number, sign: number): Plane => ({ at: place(x, 0), heading: above, up: scale(ahead, sign) });
  // The blocks at both ends that hold its pin, beneath the track there.
  const block = (x: number, sign: number, under: number): Moulding =>
    plate(facing(x, sign), colors.blocks, [[under - 0.5, -0.1 - under], [0.5 - under, -0.1 - under], [0.36, -0.8], [0.2, -0.95], [-0.2, -0.95], [-0.36, -0.8]], [], 0.4);
  const end = straight(on, far + gap, far + gap + 1, { width: 1.6, lips: [0.6, 0.6] }, 0, -falls)[0]!;
  return {
    end,
    sections: [
      {
        name: "tipping plank",
        color: colors.plank,
        steps: 2,
        stations: straight(on, near, far, { width: 1.35, lips: [0.32, 0.32], thickness: 0.2 }, 0, -0.07),
        hinge: { at: place(middle, axle), axis: ahead, limits: [-tips, tips], drag: 14, axle: { from: long / 2 - 0.62, to: long / 2 + gap + 0.3, light: true } },
        mouldings: [
          // Its keel, which the pin goes into.
          plate({ at: place(middle, -0.2, 0.13), heading: above, up: right }, colors.plank, [[1 - long / 2, 0.02], [long / 2 - 1, 0.02], [long / 2 - 1.1, -0.62], [1.1 - long / 2, -0.62]], [], 0.26),
          ...[-1, 1].map((sign) => plate({ at: place(middle + sign * (long / 2 - 0.45) + 0.14, 0), heading: above, up: ahead }, colors.plank, [[-0.45, -0.2], [0.45, -0.2], [0.24, -0.86], [-0.24, -0.86]], [], 0.28)),
        ],
      },
      { name: "plank blocks", color: colors.blocks, steps: 0, stations: [], mouldings: [block(near - gap - 0.02, 1, 0), block(far + gap + 0.02, -1, falls)] },
    ],
  };
}

// ---- The sentry ----

export const SENTRY = { gap: 0.3, axle: -0.72, half: 0.36, width: 1.7, before: 1.7, after: 1.7 };
/** A post that always stays upright, for it hangs by a weight from a pin under the track. It bars the lane until the player leans that far over, and the marble slips by on the low side. */
export function sentry(on: On, colors: { lane: TrackColor; post: TrackColor }): Piece {
  const { place, ahead, above, right } = frame(on);
  const { gap, axle, half, width, before, after } = SENTRY;
  const middle = before + gap / 2;
  const hinge = place(middle, axle);
  const shape = { width, lips: [0.7, 0.7] as const };
  const bracket = (x: number, sign: number) =>
    plate({ at: place(x, 0), heading: above, up: scale(ahead, sign) }, colors.lane, [[-0.7, -0.12], [0.7, -0.12], [0.34, -0.82], [0.16, -0.98], [-0.16, -0.98], [-0.34, -0.82]], [], 0.2);
  const lanes = [straight(on, 0, before, shape), straight(on, before + gap, before + gap + after, shape, 0, -0.01)];
  const lean = 38 * DEGREE;
  const banked = add(scale(above, Math.cos(lean)), scale(right, -Math.sin(lean)));
  return {
    end: lanes[1]![1]!,
    way: [
      { at: place(0.3, 0.5), up: above },
      { at: place(0.9, 0.5, 0.35), up: banked },
      { at: place(middle + 0.7, 0.5, 0.35), up: banked },
      { at: place(middle + 1.5, 0.5, 0.1), up: above },
    ],
    sections: [
      { name: "sentry", color: colors.lane, steps: 1, stations: lanes[0]!, mouldings: [bracket(before - 0.42, 1), bracket(before + gap + 0.42, -1)] },
      {
        name: "sentry post",
        color: colors.post,
        steps: 0,
        bare: true,
        // The weight, hanging straight down.
        stations: [
          { at: add(hinge, scale(above, -0.35)), heading: scale(above, -1), up: ahead, width: 0.7, rim: 0, thickness: 0.2 },
          { at: add(hinge, scale(above, -0.95)), heading: scale(above, -1), up: ahead, width: 1.1, rim: 0, thickness: 0.2 },
        ].map((station) => ({ ...station, at: add(station.at, scale(ahead, 0.1)) })),
        hinge: { at: hinge, axis: ahead, limits: [-0.8, 0.8], drag: 5, axle: { from: 0.1, to: 0.7, light: true } },
        mouldings: [
          plate({ at: add(hinge, scale(ahead, 0.04)), heading: above, up: ahead }, colors.post, [[-0.2, -0.6], [0.2, -0.6], [0.24, 0.6], [half, 0.95], [half, 1.6], ...arc(0, 1.6, half, 0, 180, 10).slice(1, -1), [-half, 1.6], [-half, 0.95], [-0.24, 0.6]], [], 0.08),
          // Two slabs that make the weight as heavy as it has to be.
          ...[1, -1].map((sign) => plate({ at: add(hinge, scale(ahead, sign * 0.35)), heading: above, up: scale(ahead, sign) }, colors.post, [[-0.55, -1.2], [0.55, -1.2], [0.8, -0.95], [0.8, -0.45], [-0.8, -0.45], [-0.8, -0.95]], [], 0.3)),
        ],
      },
      { name: "past the sentry", color: colors.lane, steps: 1, stations: lanes[1]! },
    ],
  };
}

// ---- The combination ----

export const LOCK = { inside: 2.0, cell: 1.5, open: 1.18, walls: 4, strip: 1.2, wall: 0.14 };
/** A square cage with walls across it, each open at another corner: the ball has to be twisted a quarter further for each. */
export function combination(on: On, colors: { cage: TrackColor; walls: TrackColor }): Piece {
  const { place, ahead, above, right } = frame(on);
  const { inside, cell, open, walls, strip, wall } = LOCK;
  const half = inside / 2;
  const long = (walls + 1) * cell - 0.25;
  const side = (x: number, turned: number): Station => {
    const [sin, cos] = [Math.sin(turned * DEGREE), Math.cos(turned * DEGREE)];
    const up = add(scale(above, cos), scale(right, sin));
    return { at: add(place(x, half), scale(up, -half)), heading: ahead, up, width: strip, rim: 0, lips: [0, 0], thickness: 0.2 };
  };
  // Low on the right, high on the right, high on the left, and low on the left.
  const corners = [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
  const across = (x: number): Plane => ({ at: place(x + wall / 2, half), heading: above, up: ahead });
  const s = half + 0.1;
  const cut = half - open;
  const parts = corners.map(([x, y], i) => {
    // An L: the whole square but for that corner.
    const outline: Flat[] = [[-s, -s], [s, -s], [s, cut], [cut, cut], [cut, s], [-s, s]];
    // On a plane whose heading is above and which faces ahead, x goes to the left.
    return plate(across(cell * (i + 1)), colors.walls, outline.map(([a, b]): Flat => [-x * a, y * b]), [], wall);
  });
  const corner = (x: number, [r, u]: readonly [number, number]) => ({ at: place(x, half + u * (half - 0.5), r * (half - 0.5)), up: unit(add(scale(right, -r), scale(above, -u))) });
  return {
    end: { ...side(long, 0), at: place(long, -0.03), width: 1.6, lips: [0.5, 0.5], thickness: 0.3 },
    way: [
      { at: place(0.2, 0.5), up: above },
      ...corners.flatMap((c, i) => [corner(cell * (i + 0.5), c), corner(cell * (i + 1.35), c)]),
      { at: place(long - 0.1, 0.5, -0.2), up: above },
    ],
    sections: [
      {
        name: "combination",
        color: colors.cage,
        steps: 4,
        stations: [side(0, 0), side(long, 0)],
        mouldings: [
          ...parts,
          // Square frames around both its ends.
          ...[0.02, long - 0.3].map((x) =>
            plate({ at: place(x + 0.28, half), heading: above, up: ahead }, colors.cage, box(inside + 0.7, inside + 0.7), [box(inside + 0.02, inside + 0.02)], 0.28),
          ),
        ],
      },
      ...[90, 180, 270].map((turned, i): Section => ({ name: `cage ${i + 1}`, color: colors.cage, steps: 0, stations: [side(0, turned), side(long, turned)] })),
    ],
  };
}

// ---- The broken floor ----

export const SIEVE = { width: 3.2, first: 1.3, slab: 1.45, neck: 1.3, wide: 1.2, necks: 2 };
/** A board with great holes in it, that leave a bridge on the left and on the right in turn. */
export function brokenFloor(on: On, colors: { floor: TrackColor; frame: TrackColor }, first: 1 | -1 = 1): Piece {
  const { place, above } = frame(on);
  const { width, first: porch, slab, neck, wide, necks } = SIEVE;
  const pitch = slab + neck;
  const aside = (width - wide) / 2;
  const long = porch + necks * pitch;
  const sections: Section[] = [];
  const way = [{ at: place(0.3, 0.5), up: above }];
  // Each piece lies a hair lower than the one before it, so that no edge stops the marble.
  for (let i = 0; i <= necks; i++) {
    const side = i % 2 === 0 ? first : -first;
    const from = i ? porch + (i - 1) * pitch + neck : 0;
    const to = i ? from + slab : porch;
    sections.push({ name: `broken floor ${i + 1}`, color: colors.floor, steps: 1, stations: straight(on, from, to, { width, lips: [0, 0], thickness: 0.26 }, 0, -0.03 * i) });
    if (i === necks) break;
    sections.push({ name: `bridge ${i + 1}`, color: colors.floor, steps: 0, stations: straight(on, to - 0.06, to + neck + 0.06, { width: wide, lips: [0, 0], thickness: 0.24 }, side * aside, -0.015 - 0.03 * i) });
    const middle = to - slab / 2;
    way.push({ at: place(middle, 0.5, side * aside), up: above }, { at: place(middle + pitch, 0.5, side * aside), up: above });
  }
  way.push({ at: place(long - slab / 2, 0.5, 0), up: above }, { at: place(long, 0.5, 0), up: above });
  // Its frame, open in the middle of both ends.
  const [h, g] = [width / 2 + 0.2, 0.85];
  sections[0]!.mouldings = [1, -1].map((s) => fence({ ...on, at: place(0, -0.24) }, colors.frame, [[s * g, 0.06], [s * (h - 0.15), 0.06], [s * h, 0.2], [s * h, long - 0.2], [s * (h - 0.15), long - 0.06], [s * g, long - 0.06]], 0.74, 0.18));
  return { sections, way, end: straight(on, long, long + 1, { width: 1.4, lips: [0.4, 0.4] }, 0, -0.13)[0]! };
}

// ---- The turn-over ----

export const FLIP = { high: 1.8, deep: 2.6, width: 1.62 };
/** A lane that ends at a wall, under another that hangs face down: only with the ball turned right over does the marble go on. */
export function turnOver(on: On, colors: { floor: TrackColor; ceiling: TrackColor }): Piece {
  const { place, ahead, above, right } = frame(on);
  const { high, deep, width } = FLIP;
  const down = scale(above, -1);
  const hanging = (x: number): Station => ({ at: place(x, high), heading: ahead, up: down, width: 1.2, rim: 0, lips: [0.4, 0.4], thickness: 0.24 });
  return {
    end: hanging(deep + 1.2),
    way: [
      { at: place(0.2, 0.5), up: above },
      { at: place(deep - 0.75, 0.5), up: above },
      { at: place(deep - 0.75, high / 2), up: right },
      { at: place(deep - 0.7, high - 0.5), up: down },
      { at: place(deep + 1.2, high - 0.5), up: down },
    ],
    sections: [
      {
        name: "turn-over",
        color: colors.floor,
        steps: 1,
        stations: straight(on, 0, deep, { width, lips: [1.5, 1.5] }),
        mouldings: [plate({ at: place(deep - 0.02, 0), heading: above, up: ahead }, colors.floor, [[-width / 2 - 0.1, -0.28], [width / 2 + 0.1, -0.28], [width / 2 + 0.1, 0.62], [-width / 2 - 0.1, 0.62]], [], 0.16)],
      },
      {
        name: "ceiling",
        color: colors.ceiling,
        steps: 1,
        stations: [hanging(0.35), hanging(deep + 1.2)],
        mouldings: [
          // What it hangs by: two brackets astride the lane beneath, and a wall at its near end.
          ...[0.75, 1.95].map((x) => plate({ at: place(x + 0.15, 0), heading: above, up: ahead }, colors.ceiling, [[-1.12, 0.5], [-0.97, 0.5], [-0.97, high + 0.05], [0.97, high + 0.05], [0.97, 0.5], [1.12, 0.5], [1.12, high + 0.3], [-1.12, high + 0.3]], [], 0.3)),
          plate({ at: place(0.42, 0), heading: above, up: ahead }, colors.ceiling, [[-0.7, high - 0.58], [0.7, high - 0.58], [0.7, high + 0.1], [-0.7, high + 0.1]], [], 0.14),
        ],
      },
    ],
  };
}

// ---- Steps down ----

/** A flight of small drops, each tread a slab that rests on the next. */
export function flight(on: On, { color, treads = 5, long = 1.2, drop = 0.34, width = 1.55, steps = 3, turn = 0 }: { color: TrackColor; treads?: number; long?: number; drop?: number; width?: number; steps?: number; /** Degrees to the right on each tread. */ turn?: number }): Piece {
  const sections: Section[] = [];
  let now: On = on;
  const begins = new Set(Array.from({ length: steps }, (_, i) => Math.round((i * treads) / steps)));
  for (let i = 0; i < treads; i++) {
    const { place, way, above } = frame(now);
    const shape = { rim: 0, width, lips: [0.42, 0.42] as const, thickness: drop + 0.06 };
    const [sin, cos] = [Math.sin(turn * DEGREE), Math.cos(turn * DEGREE)];
    const next: Station = { at: place(long * Math.cos((turn / 2) * DEGREE), 0, long * Math.sin((turn / 2) * DEGREE)), heading: way(cos, 0, sin), up: above, ...shape };
    sections.push({ name: `flight ${i + 1}`, color, steps: begins.has(i) ? 1 : 0, tucked: i > 0, stations: [{ at: place(i ? -0.22 : 0, 0), heading: way(1, 0), up: above, ...shape }, next] });
    now = { ...next, at: add(next.at, scale(above, -drop)) };
  }
  return { sections, end: { ...now, rim: 0, width, lips: [0.42, 0.42] } };
}

/** A round post with a broad cap, which the marble goes around. */
export function bumper(foot: Vec3, up: Vec3, color: TrackColor, radius: number): Moulding {
  const cap = radius + 0.06;
  return { color, shape: turnedSolid(foot, up, [[-0.18, 0], [-0.18, radius], [0.5, radius], [0.62, cap], [0.76, cap], [0.9, cap * 0.75], [0.95, 0]], 24) };
}

/** The cup at the end, with a wall behind it for a marble that comes in fast. */
export function cup(at: Vec3, heading: Vec3, color: TrackColor): Section {
  const on: On = { at, heading, up: { x: 0, y: 1, z: 0 } };
  const { place, above } = frame(on);
  const RADIUS = 1.05;
  return {
    name: "finish cup",
    color,
    steps: 1,
    finish: true,
    stations: straight(on, -0.75, 0.75, { width: 1.4, lips: [0, 0] }),
    mouldings: [
      plate({ ...on, at: place(0, -0.02) }, color, arc(0, 0, RADIUS + 0.1, 0, 360).slice(0, -1), [], 0.32),
      tube(place(0, -0.36), above, color, RADIUS, RADIUS + 0.16, 0.86),
      fence(on, color, arc(0, 0, RADIUS + 0.08, 5, 175), 1.5, 0.16),
    ],
  };
}
