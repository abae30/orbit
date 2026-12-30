import { type Vec3, add, cross, dot, length, lerp, scale, subtract, unit } from "../simulation/vector";

/**
 * A place a ribbon passes through. Between stations it follows a smooth curve
 * that leaves and arrives along each `heading`.
 */
export interface Station {
  /** The middle of the running surface. */
  at: Vec3;
  heading: Vec3;
  /** Which way the running surface faces. Need not be exactly square to `heading`. */
  up: Vec3;
  /** Across the running surface, edge to edge. */
  width: number;
  /** How far the edges curl up above the middle. */
  rim: number;
  /** From the running surface to the underside. Defaults to that of ordinary track. */
  thickness?: number;
}

/** One slice across a ribbon. */
export interface Ring {
  at: Vec3;
  heading: Vec3;
  up: Vec3;
  right: Vec3;
  /** The running surface from left to right, as offsets along `right` and `up`. */
  surface: Point[];
  /** The whole closed outline, clockwise seen along `heading`, starting with `surface`. */
  outline: OutlinePoint[];
}

export interface Point {
  x: number;
  y: number;
}

interface OutlinePoint extends Point {
  normal: Point;
}

const THICKNESS = 0.3;
/** Greatest distance between slices. */
const SPACING = 0.2;
/**
 * Greatest change of direction between slices, in radians. A marble in a hollow
 * made of coarser facets rocks between them instead of settling.
 */
const BEND = 0.05;
/** Points across the running surface, and around each rounded edge. */
const ACROSS = 17;
const AROUND = 5;
/** How sharply the edges curl: 2 is a round gutter, higher is flatter with steeper edges. */
const CURL = 3;

/** Points per slice, the same for every ribbon so any two can be joined. */
export const OUTLINE_POINTS = 2 * (ACROSS + AROUND);

/** Slices along the smooth curve through the stations. */
export function sweep(stations: readonly Station[]): Ring[] {
  const rings: Ring[] = [];
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = stations[i]!;
    const b = stations[i + 1]!;
    const chord = length(subtract(b.at, a.at));
    const count = sliceCount(a, b, chord);
    // The next stretch starts with this one's last slice.
    const last = i + 2 === stations.length ? count : count - 1;
    for (let j = 0; j <= last; j++) rings.push(ringBetween(a, b, chord, j / count));
  }
  return rings;
}

function sliceCount(a: Station, b: Station, chord: number): number {
  const samples = Math.ceil(chord / SPACING) * 4;
  let sharpest = 0;
  let before = ringBetween(a, b, chord, 0);
  for (let i = 1; i <= samples; i++) {
    const ring = ringBetween(a, b, chord, i / samples);
    sharpest = Math.max(sharpest, length(subtract(ring.heading, before.heading)));
    before = ring;
  }
  return Math.ceil(Math.max((chord * 1.1) / SPACING, (sharpest * samples) / BEND));
}

function ringBetween(a: Station, b: Station, chord: number, t: number): Ring {
  const from = scale(unit(a.heading), chord);
  const to = scale(unit(b.heading), chord);
  const t2 = t * t;
  const t3 = t2 * t;
  const blend = (p0: number, m0: number, p1: number, m1: number) =>
    p0 * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + p1 * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
  const slope = (p0: number, m0: number, p1: number, m1: number) =>
    (p0 - p1) * (6 * t2 - 6 * t) + m0 * (3 * t2 - 4 * t + 1) + m1 * (3 * t2 - 2 * t);
  const along = (f: typeof blend): Vec3 => ({
    x: f(a.at.x, from.x, b.at.x, to.x),
    y: f(a.at.y, from.y, b.at.y, to.y),
    z: f(a.at.z, from.z, b.at.z, to.z),
  });

  const eased = 3 * t2 - 2 * t3;
  const heading = unit(along(slope));
  const facing = lerp(unit(a.up), unit(b.up), eased);
  const up = unit(subtract(facing, scale(heading, dot(facing, heading))));
  const width = a.width + (b.width - a.width) * eased;
  const rim = a.rim + (b.rim - a.rim) * eased;
  const thick = a.thickness ?? THICKNESS;
  const thickness = thick + ((b.thickness ?? THICKNESS) - thick) * eased;
  return { at: along(blend), heading, up, right: cross(heading, up), ...profile(width, rim, thickness) };
}

function profile(
  width: number,
  rim: number,
  thickness: number,
): Pick<Ring, "surface" | "outline"> {
  const half = width / 2;
  const top = Array.from({ length: ACROSS }, (_, i): OutlinePoint => {
    const s = (2 * i) / (ACROSS - 1) - 1;
    const slope = (CURL * rim * Math.sign(s) * Math.abs(s) ** (CURL - 1)) / half;
    const n = Math.hypot(slope, 1);
    return { x: s * half, y: rim * Math.abs(s) ** CURL, normal: { x: -slope / n, y: 1 / n } };
  });
  const under = top.map(({ x, y, normal }) => ({
    x: x - normal.x * thickness,
    y: y - normal.y * thickness,
    normal: { x: -normal.x, y: -normal.y },
  }));
  /** A half circle around an edge, from the running surface to the underside or back. */
  const edge = (from: OutlinePoint, to: OutlinePoint) =>
    Array.from({ length: AROUND }, (_, i): OutlinePoint => {
      const angle = (Math.PI * (i + 1)) / (AROUND + 1);
      const { x, y } = from.normal;
      const normal = {
        x: x * Math.cos(angle) + y * Math.sin(angle),
        y: y * Math.cos(angle) - x * Math.sin(angle),
      };
      return {
        x: (from.x + to.x + normal.x * thickness) / 2,
        y: (from.y + to.y + normal.y * thickness) / 2,
        normal,
      };
    });
  return {
    surface: top,
    outline: [
      ...top,
      ...edge(top.at(-1)!, under.at(-1)!),
      ...[...under].reverse(),
      ...edge(under[0]!, top[0]!),
    ],
  };
}

/** Where a point of a slice sits in the maze ball. */
export function place(ring: Ring, point: Point): Vec3 {
  return add(ring.at, turned(ring, point));
}

/** A direction across a slice, as a direction in the maze ball. */
export function turned(ring: Ring, direction: Point): Vec3 {
  return add(scale(ring.right, direction.x), scale(ring.up, direction.y));
}

/** Triangles joining one slice to the next, given each slice's first vertex. */
export function wall(first: number, second: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < OUTLINE_POINTS; i++) {
    const j = (i + 1) % OUTLINE_POINTS;
    indices.push(first + i, first + j, second + i, second + i, first + j, second + j);
  }
  return indices;
}

/** Triangles closing off a ribbon at its first or last slice. */
export function cap(first: number, end: "start" | "finish"): number[] {
  const indices: number[] = [];
  // Pair each point of the running surface with the one beneath it.
  const beneath = (i: number) => (2 * ACROSS + AROUND - 1 - i) % OUTLINE_POINTS;
  const triangle = (a: number, b: number, c: number) => {
    if (a === b || b === c || a === c) return;
    if (end === "start") indices.push(first + a, first + b, first + c);
    else indices.push(first + a, first + c, first + b);
  };
  const half = Math.floor(AROUND / 2);
  for (let i = -half - 1; i < ACROSS + half; i++) {
    const a = (i + OUTLINE_POINTS) % OUTLINE_POINTS;
    const b = (i + 1 + OUTLINE_POINTS) % OUTLINE_POINTS;
    triangle(a, beneath(i), b);
    triangle(b, beneath(i), beneath(i + 1));
  }
  return indices;
}
