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
  /**
   * How `up` changes here for each centimetre on. Left out, the ribbon comes to a station
   * without rolling over any further, which over a row of them makes it sway.
   */
  rolling?: Vec3;
  /** Across the running surface, edge to edge. */
  width: number;
  /** How far the edges curl up above the middle. */
  rim: number;
  /** How far each edge curls up, where the two differ. Takes the place of `rim`. */
  rims?: Edges;
  /**
   * How far each edge also curls away on the underside, which makes a channel of that
   * too, for a marble to run in once the maze ball is turned over. Left out, the
   * underside follows the running surface.
   */
  back?: Edges;
  /**
   * Makes it moulded track as on a real maze ball, in place of a curled gutter: a flat floor
   * `width` across, between thin upright lips of these heights. `rim`, `rims` and `back` then
   * mean nothing. 0 leaves that side open. Give it to every station of a ribbon.
   */
  lips?: Edges;
  /** From the running surface to the underside. Defaults to that of ordinary track. */
  thickness?: number;
}

/** Heights of a ribbon's left and right edges, as seen along its heading with its running surface up. */
export type Edges = readonly [left: number, right: number];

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
  thickness: number;
  /** What it was made from, for a flat floor between lips. */
  lipped?: { width: number; lips: Edges };
  /** How far a rounded end has turned here: 1 faces along `heading`, -1 against it, 0 squarely outwards. */
  lean: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface OutlinePoint extends Point {
  normal: Point;
  /** 1 on the running surface, -1 on the underside, and between them around the edges. */
  side: number;
}

export const THICKNESS = 0.3;
/** How thick an upright lip is, and how round the corner at its foot. */
export const LIP = 0.15;
const FILLET = 0.14;
/** Greatest distance between slices. */
const SPACING = 0.2;
/**
 * Greatest change of direction between slices, in radians. A marble in a hollow
 * made of coarser facets rocks between them instead of settling.
 */
const BEND = 0.05;
/** The same for how far a ribbon twists about its own length, which only its edges feel in full. */
const TWIST = 0.08;
/** Points across the running surface, and around each rounded edge. */
const ACROSS = 17;
const AROUND = 5;
/** Radius of an edge's crest where a ribbon has edges on both faces. */
const CREST = 0.11;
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
  let twisted = 0;
  let before = ringBetween(a, b, chord, 0);
  for (let i = 1; i <= samples; i++) {
    const ring = ringBetween(a, b, chord, i / samples);
    sharpest = Math.max(sharpest, length(subtract(ring.heading, before.heading)));
    twisted = Math.max(twisted, Math.abs(dot(ring.up, before.right)));
    before = ring;
  }
  // Ribbons with a plain underside keep the slices they always had.
  const twist = a.back || b.back ? (twisted * samples) / TWIST : 0;
  return Math.ceil(Math.max((chord * 1.1) / SPACING, (sharpest * samples) / BEND, twist));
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
  const leaning = (axis: "x" | "y" | "z") =>
    blend(unit(a.up)[axis], (a.rolling?.[axis] ?? 0) * chord, unit(b.up)[axis], (b.rolling?.[axis] ?? 0) * chord);
  const facing = a.rolling || b.rolling ? { x: leaning("x"), y: leaning("y"), z: leaning("z") } : lerp(unit(a.up), unit(b.up), eased);
  const up = unit(subtract(facing, scale(heading, dot(facing, heading))));
  const width = a.width + (b.width - a.width) * eased;
  const edges = (p: Edges, q: Edges): Edges => [p[0] + (q[0] - p[0]) * eased, p[1] + (q[1] - p[1]) * eased];
  const rims = edges(a.rims ?? [a.rim, a.rim], b.rims ?? [b.rim, b.rim]);
  const thick = a.thickness ?? THICKNESS;
  const thickness = thick + ((b.thickness ?? THICKNESS) - thick) * eased;
  if (a.lips || b.lips) {
    const lipped = { width, lips: edges(a.lips ?? b.lips!, b.lips ?? a.lips!) };
    return { at: along(blend), heading, up, right: cross(heading, up), ...lippedProfile(lipped, thickness), thickness, lipped, lean: 0 };
  }
  const back = a.back ?? b.back;
  const under = back && {
    edges: edges(a.back ?? back, b.back ?? back),
    share: (a.back ? 1 - eased : 0) + (b.back ? eased : 0),
  };
  return { at: along(blend), heading, up, right: cross(heading, up), ...profile(width, rims, thickness, under), thickness, lean: 0 };
}

/** A flat floor between two upright lips, with as many points as any other slice and in the same order. */
function lippedProfile({ width, lips }: NonNullable<Ring["lipped"]>, thickness: number): Pick<Ring, "surface" | "outline"> {
  const half = width / 2;
  const point = (x: number, y: number, nx: number, ny: number, side: number): OutlinePoint => {
    const size = Math.hypot(nx, ny);
    return { x, y, normal: { x: nx / size, y: ny / size }, side };
  };
  /** One side from the middle outwards, as if it were the right one. */
  const oneSide = (lip: number) => {
    const height = Math.max(lip, 0.05);
    const round = Math.min(FILLET, height * 0.6);
    const crest = Math.max(height - LIP / 2, height * 0.7);
    const foot = half - round;
    const floor = [0, 1 / 3, 2 / 3, 1].map((share) => point(foot * share, 0, 0, 1, 1));
    const fillet = [30, 60, 88].map((degrees) => {
      const a = (degrees * Math.PI) / 180;
      return point(foot + round * Math.sin(a), round * (1 - Math.cos(a)), -Math.sin(a), Math.cos(a), 1);
    });
    const wall = [point(half + 0.002, (round + crest) / 2, -1, 0, 1), point(half + 0.004, crest, -1, 0, 1)];
    const over = [120, 60, 0].map((degrees, i) => {
      const a = (degrees * Math.PI) / 180;
      return point(half + LIP / 2 + (LIP / 2) * Math.cos(a), crest + (height - crest) * Math.sin(a), Math.cos(a), Math.sin(a), [0.6, 0.3, 0][i]!);
    });
    const corner = 0.05;
    const bottom = -thickness + corner;
    const outside = [point(half + LIP, (crest + bottom) / 2, 1, 0, -0.3), point(half + LIP, bottom, 1, 0, -0.6)];
    const under = Array.from({ length: (ACROSS + 1) / 2 }, (_, i) => point(((half + LIP - corner) * (8 - i)) / 8, -thickness, 0, -1, -1));
    return { top: [...floor, ...fillet, ...wall], edge: [...over, ...outside], under };
  };
  const mirrored = (points: readonly OutlinePoint[]) =>
    points.map((p): OutlinePoint => ({ ...p, x: -p.x, normal: { x: -p.normal.x, y: p.normal.y } })).reverse();
  const [left, right] = [oneSide(lips[0]), oneSide(lips[1])];
  const surface = [...mirrored(left.top), ...right.top.slice(1)];
  const outline = [...surface, ...right.edge, ...right.under, ...mirrored(left.under).slice(1), ...mirrored(left.edge)];
  // On a rail narrower than itself, the marble rides on the tops of the lips.
  return { surface: [outline.at(-1)!, ...surface.slice(1, -1), right.edge[0]!], outline };
}

function profile(
  width: number,
  rims: Edges,
  thickness: number,
  /** Edges of the underside's own, and how far it has gone from following the running surface to having them. */
  back?: { edges: Edges; share: number },
): Pick<Ring, "surface" | "outline"> {
  const half = width / 2;
  const top = Array.from({ length: ACROSS }, (_, i): OutlinePoint => {
    const s = (2 * i) / (ACROSS - 1) - 1;
    const rim = rims[s < 0 ? 0 : 1];
    const slope = (CURL * rim * Math.sign(s) * Math.abs(s) ** (CURL - 1)) / half;
    const n = Math.hypot(slope, 1);
    return { x: s * half, y: rim * Math.abs(s) ** CURL, normal: { x: -slope / n, y: 1 / n }, side: 1 };
  });
  const under = top.map(({ x, y, normal }) => ({
    x: x - normal.x * thickness,
    y: y - normal.y * thickness,
    normal: { x: -normal.x, y: -normal.y },
    side: -1,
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
        side: from.side * Math.cos(angle),
      };
    });
  const plain = [
    ...top,
    ...edge(top.at(-1)!, under.at(-1)!),
    ...[...under].reverse(),
    ...edge(under[0]!, top[0]!),
  ];
  if (!back) return { surface: top, outline: plain };

  const channel = top.map((_, i): OutlinePoint => {
    const s = (2 * i) / (ACROSS - 1) - 1;
    const rim = back.edges[s < 0 ? 0 : 1];
    const slope = (CURL * rim * Math.sign(s) * Math.abs(s) ** (CURL - 1)) / half;
    const n = Math.hypot(slope, 1);
    return { x: s * half, y: -thickness - rim * Math.abs(s) ** CURL, normal: { x: -slope / n, y: -1 / n }, side: -1 };
  });
  const flanged = [
    ...top,
    ...flange(top.at(-1)!, channel.at(-1)!),
    ...[...channel].reverse(),
    ...flange(channel[0]!, top[0]!),
  ];
  const outline = plain.map((p, i) => mixed(p, flanged[i]!, back.share));
  return { surface: top, outline };
}

/** The outside of an edge that stands up on both faces: over one crest, down the wall and around the other. */
function flange(from: OutlinePoint, to: OutlinePoint): OutlinePoint[] {
  const out = Math.sign(from.x);
  const crest = (point: OutlinePoint, share: number): OutlinePoint => {
    // From the crest's own direction, over the top, to straight outwards.
    const start = Math.atan2(point.normal.y, point.normal.x * out);
    const angle = start * (1 - share);
    const normal = { x: out * Math.cos(angle), y: Math.sin(angle) };
    return {
      x: point.x + CREST * (normal.x - point.normal.x),
      y: point.y + CREST * (normal.y - point.normal.y),
      normal,
      side: point.side * (1 - 0.7 * share),
    };
  };
  const [a, b] = [crest(from, 1), crest(to, 1)];
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, normal: { x: out, y: 0 }, side: 0 };
  return [crest(from, 1 / 3), crest(from, 2 / 3), middle, crest(to, 2 / 3), crest(to, 1 / 3)];
}

/** An outline's point part of the way to another's. */
function mixed(p: OutlinePoint, q: OutlinePoint, t: number): OutlinePoint {
  const mix = (a: number, b: number) => a + (b - a) * t;
  const normal = { x: mix(p.normal.x, q.normal.x), y: mix(p.normal.y, q.normal.y) };
  const size = Math.hypot(normal.x, normal.y);
  return { x: mix(p.x, q.x), y: mix(p.y, q.y), normal: { x: normal.x / size, y: normal.y / size }, side: mix(p.side, q.side) };
}

/**
 * The same slice as seen by a marble on its back, whose running surface is the
 * underside. With `backwards` it is also travelled the other way.
 */
export function behind(ring: Ring, backwards: boolean): Ring {
  const across = backwards ? 1 : -1;
  const flipped = ring.outline.map(
    ({ x, y, normal, side }): OutlinePoint => ({
      x: across * x,
      y: -y - ring.thickness,
      normal: { x: across * normal.x, y: -normal.y },
      side: -side,
    }),
  );
  // The new surface runs from left to right again: the old one's underside from one end or the other.
  const first = backwards ? 2 * ACROSS + AROUND - 1 : ACROSS + AROUND;
  const outline = flipped.map((_, i) => flipped[(first + (backwards ? -i : i) + OUTLINE_POINTS) % OUTLINE_POINTS]!);
  return {
    ...ring,
    at: subtract(ring.at, scale(ring.up, ring.thickness)),
    heading: scale(ring.heading, -across),
    up: scale(ring.up, -1),
    right: scale(ring.right, across),
    surface: outline.slice(0, ACROSS),
    outline,
    lean: -across * ring.lean,
  };
}

/** A slice part of the way from one to its neighbour. */
export function between(a: Ring, b: Ring, t: number): Ring {
  const mix = (p: number, q: number) => p + (q - p) * t;
  const point = (p: Point, q: Point): Point => ({ x: mix(p.x, q.x), y: mix(p.y, q.y) });
  const outline = a.outline.map((p, i) => {
    const q = b.outline[i]!;
    return { ...point(p, q), normal: point(p.normal, q.normal), side: p.side };
  });
  return {
    at: lerp(a.at, b.at, t),
    heading: unit(lerp(a.heading, b.heading, t)),
    up: unit(lerp(a.up, b.up, t)),
    right: unit(lerp(a.right, b.right, t)),
    outline,
    surface: outline.slice(0, ACROSS),
    thickness: mix(a.thickness, b.thickness),
    ...(a.lipped &&
      b.lipped && {
        lipped: {
          width: mix(a.lipped.width, b.lipped.width),
          lips: [mix(a.lipped.lips[0], b.lipped.lips[0]), mix(a.lipped.lips[1], b.lipped.lips[1])] as const,
        },
      }),
    lean: 0,
  };
}

/** Like `between`, but it keeps to the curve that the ribbon follows instead of cutting its corners. */
export function curvedBetween(a: Ring, b: Ring, t: number): Ring {
  const tangent = length(subtract(b.at, a.at));
  const [t2, t3] = [t * t, t * t * t];
  const at = add(
    lerp(a.at, b.at, 3 * t2 - 2 * t3),
    add(scale(a.heading, tangent * (t3 - 2 * t2 + t)), scale(b.heading, tangent * (t3 - t2))),
  );
  return { ...between(a, b, t), at };
}

/** A point part of the way from one of an outline to the next, on the curve through them. */
export function onOutline(outline: readonly OutlinePoint[], index: number): OutlinePoint {
  const first = Math.floor(index);
  const p = outline[first % outline.length]!;
  const t = index - first;
  if (t === 0) return p;
  const q = outline[(first + 1) % outline.length]!;
  const [x, y] = [q.x - p.x, q.y - p.y];
  const chord = Math.hypot(x, y) || 1;
  const mix = (a: number, b: number) => a + (b - a) * t;
  const normal = { x: mix(p.normal.x, q.normal.x), y: mix(p.normal.y, q.normal.y) };
  const size = Math.hypot(normal.x, normal.y) || 1;
  const result = {
    x: mix(p.x, q.x),
    y: mix(p.y, q.y),
    normal: { x: normal.x / size, y: normal.y / size },
    side: mix(p.side, q.side),
  };
  // Where the outline is stretched, it no longer runs square to its normals, so they do not tell how it curves.
  const alongIt = (n: Point) => (x * n.y - y * n.x) / chord;
  if (alongIt(p.normal) > 0.92 && alongIt(q.normal) > 0.92) {
    const [leave, arrive] = [chord * t * (1 - t) ** 2, -chord * t * t * (1 - t)];
    const eased = 3 * t * t - 2 * t ** 3;
    result.x = p.x + x * eased + p.normal.y * leave + q.normal.y * arrive;
    result.y = p.y + y * eased - p.normal.x * leave - q.normal.x * arrive;
  }
  return result;
}

/** The same slice with its edges cut off, each by some distance. What is left lies as it did. */
export function narrowed(ring: Ring, by: number): Ring {
  if (ring.lipped) {
    const { width, lips } = ring.lipped;
    const lipped = { width: width - 2 * by, lips: [lips[0] - by, lips[1] - by] as const };
    return { ...ring, ...lippedProfile(lipped, ring.thickness), lipped };
  }
  const edge = ring.surface.at(-1)!;
  const share = 1 - by / edge.x;
  const rims = [ring.surface[0]!.y, edge.y].map((rim) => rim * share ** CURL) as [number, number];
  return { ...ring, ...profile(2 * edge.x * share, rims, ring.thickness) };
}

/** The same slice with every point of its outline moved outwards by some distance. */
export function swollen(ring: Ring, by: (point: OutlinePoint) => number, lean = 0): Ring {
  const outline = ring.outline.map((point) => {
    const out = by(point);
    return { ...point, x: point.x + point.normal.x * out, y: point.y + point.normal.y * out };
  });
  return { ...ring, outline, surface: outline.slice(0, ACROSS), lean };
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
