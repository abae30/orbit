import { MARBLE_RADIUS } from "../dimensions";
import { type Vec3, add, cross, dot, scale, subtract, unit } from "../simulation/vector";
import type { Station } from "./ribbon";
import type { Mesh, Shape } from "./shapes";

/**
 * A round funnel that the marble circles down in and drops out of. The section has
 * one station: the middle of the hole, level with its edge, with `up` along the
 * funnel's axis and `heading` where its number stands upright. Its width and rim mean nothing.
 */
export interface Bowl {
  kind: "bowl";
  /** Of the hole and of the running surface's outer edge. */
  hole: number;
  radius: number;
  /** From the hole's edge up to the outer edge. */
  depth: number;
  /** Whether the marble circles to the left, seen from above, or to the right. */
  turns: "left" | "right";
  /** Roughly how far the marble rolls on its way down, for measuring progress. */
  length: number;
}

/** Where a marble is over a bowl. `travelled` counts from the bowl's edge. */
export interface BowlSpot {
  travelled: number;
  gap: number;
  at: Vec3;
  heading: Vec3;
  up: Vec3;
}

export type BowlLook<T = BowlSpot & { step: number }> = (marble: Vec3) => T | null;

const THICKNESS = 0.28;
/** Slope at the hole, as rise over run. Enough that a level funnel always empties. */
const LEAST_SLOPE = 0.2;
/** Slices around it: the marble needs them finer than the eye does. */
const AROUND = { solid: 120, drawn: 48 };
/** Points across its running surface, and around each edge. */
const ACROSS = { solid: 14, drawn: 5 };
const EDGE = { solid: 5, drawn: 3 };

/** A point of its cross-section: distance from the axis and height. */
interface ProfilePoint {
  r: number;
  y: number;
  /** Which way it faces, outwards and upwards. */
  normal: { r: number; y: number };
  side: number;
}

/** The height of a bowl's running surface so far from its axis, above the hole's edge. */
export function bowlHeight({ hole, radius, depth }: Pick<Bowl, "hole" | "radius" | "depth">, r: number): number {
  const out = r - hole;
  const across = radius - hole;
  return LEAST_SLOPE * out + ((depth - LEAST_SLOPE * across) * out ** 2) / across ** 2;
}

function slopeAt({ hole, radius, depth }: Bowl, r: number): number {
  const across = radius - hole;
  return LEAST_SLOPE + (2 * (depth - LEAST_SLOPE * across) * (r - hole)) / across ** 2;
}

/** The closed outline of its cross-section, from the hole over the running surface, and back beneath it. */
function profile(bowl: Bowl, detail: "solid" | "drawn"): ProfilePoint[] {
  const across = ACROSS[detail];
  const around = EDGE[detail];
  const top = Array.from({ length: across + 1 }, (_, i): ProfilePoint => {
    const r = bowl.hole + ((bowl.radius - bowl.hole) * i) / across;
    const slope = slopeAt(bowl, r);
    const size = Math.hypot(slope, 1);
    return { r, y: bowlHeight(bowl, r), normal: { r: -slope / size, y: 1 / size }, side: 1 };
  });
  const under = top.map(({ r, y, normal }) => ({
    r: r - normal.r * THICKNESS,
    y: y - normal.y * THICKNESS,
    normal: { r: -normal.r, y: -normal.y },
    side: -1,
  }));
  /** Half a circle around an edge, clockwise as `profile` runs. */
  const edge = (from: ProfilePoint, to: ProfilePoint) =>
    Array.from({ length: around }, (_, i): ProfilePoint => {
      const angle = (Math.PI * (i + 1)) / (around + 1);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const normal = {
        r: from.normal.r * cos + from.normal.y * sin,
        y: from.normal.y * cos - from.normal.r * sin,
      };
      return {
        r: (from.r + to.r + normal.r * THICKNESS) / 2,
        y: (from.y + to.y + normal.y * THICKNESS) / 2,
        normal,
        side: from.side * cos,
      };
    });
  return [...top, ...edge(top.at(-1)!, under.at(-1)!), ...[...under].reverse(), ...edge(under[0]!, top[0]!)];
}

/** Everything the track needs of a bowl: its shapes, where a number goes, and where a marble in it is. */
export function buildBowl(
  station: Station,
  bowl: Bowl,
): { solid: Mesh; drawn: Shape; number: { along: number; size: number }; look: BowlLook<BowlSpot> } {
  const up = unit(station.up);
  const ahead = unit(subtract(station.heading, scale(up, dot(station.heading, up))));
  const right = cross(ahead, up);
  const point = (forwards: number, sideways: number, y: number) =>
    add(station.at, add(add(scale(ahead, forwards), scale(right, sideways)), scale(up, y)));
  // The number lies on the wall to the side that the marble circles to, for it comes in on the other.
  const middle = ((bowl.hole + bowl.radius) / 2) * (bowl.turns === "left" ? -1 : 1);

  const shape = (detail: "solid" | "drawn"): Shape => {
    const outline = profile(bowl, detail);
    const around = AROUND[detail];
    const vertices: number[] = [];
    const normals: number[] = [];
    const strip: number[] = [];
    const indices: number[] = [];
    for (let j = 0; j < around; j++) {
      const angle = (2 * Math.PI * j) / around;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      outline.forEach(({ r, y, normal, side }, i) => {
        vertices.push(...Object.values(point(r * cos, r * sin, y)));
        const out = add(scale(ahead, cos), scale(right, sin));
        normals.push(...Object.values(add(scale(out, normal.r), scale(up, normal.y))));
        // Flat across the whole bowl instead of around it, so that a number is not bent.
        strip.push(r * sin - middle, r * cos, side, THICKNESS);
        const next = i + 1 === outline.length ? 1 - outline.length : 1;
        const [a, b] = [j * outline.length + i, ((j + 1) % around) * outline.length + i];
        indices.push(a, b, a + next, b, b + next, a + next);
      });
    }
    return {
      vertices: new Float32Array(vertices),
      normals: new Float32Array(normals),
      strip: new Float32Array(strip),
      indices: new Uint32Array(indices),
    };
  };

  const surface = profile(bowl, "solid").slice(0, ACROSS.solid + 1);
  return {
    solid: shape("solid"),
    drawn: shape("drawn"),
    number: { along: 0, size: Math.min(1.05, 0.56 * (bowl.radius - bowl.hole)) },
    look(marble) {
      const from = subtract(marble, station.at);
      const y = dot(from, up);
      const flat = subtract(from, scale(up, y));
      const r = Math.hypot(flat.x, flat.y, flat.z);
      if (y < 0 || r > bowl.radius || y > bowl.depth + 2) return null;
      if (r > bowl.hole && y < bowlHeight(bowl, r)) return null;
      let nearest = { away: Infinity, r: 0, y: 0 };
      for (let i = 0; i + 1 < surface.length; i++) {
        const [p, q] = [surface[i]!, surface[i + 1]!];
        const [dr, dy] = [q.r - p.r, q.y - p.y];
        const t = Math.max(0, Math.min(1, ((r - p.r) * dr + (y - p.y) * dy) / (dr * dr + dy * dy)));
        const [nr, ny] = [p.r + dr * t, p.y + dy * t];
        const away = Math.hypot(r - nr, y - ny);
        if (away < nearest.away) nearest = { away, r: nr, y: ny };
      }
      const out = r > 1e-6 ? scale(flat, 1 / r) : ahead;
      const slope = slopeAt(bowl, nearest.r);
      const inwards = unit(add(scale(out, -1), scale(up, -slope)));
      const facing = unit(add(scale(out, -slope), up));
      const around = scale(cross(up, out), bowl.turns === "left" ? 1 : -1);
      const share = Math.min(1, (bowl.radius - r) / (bowl.radius - bowl.hole));
      return {
        travelled: bowl.length * share,
        gap: nearest.away - MARBLE_RADIUS,
        at: add(station.at, add(scale(out, nearest.r), scale(up, nearest.y))),
        // Around it at the edge, and straight for the hole by the time it is near.
        heading: unit(add(scale(around, 1 - share), scale(inwards, 0.3 + share))),
        up: facing,
      };
    },
  };
}
