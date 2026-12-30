import { type Vec3, add, cross, dot, scale, unit } from "../simulation/vector";
import {
  type OutlinePoint,
  type Ring,
  OUTLINE_POINTS,
  between,
  cap,
  curvedBetween,
  narrowed,
  onOutline,
  place,
  swollen,
  turned,
  wall,
} from "./ribbon";

export interface Mesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** A closed shape for drawing. */
export interface Shape extends Mesh {
  normals: Float32Array;
  /**
   * Four numbers for every vertex that say where on its ribbon it is: centimetres
   * to the right of the middle, centimetres along, which side (1 for the running
   * surface, -1 for the underside, between them around an edge), and thickness.
   */
  strip: Float32Array;
}

/** A slice for drawing, and how many centimetres along its ribbon it is. */
export interface Placed {
  ring: Ring;
  along: number;
}

/** Four slices' worth of a rounded corner, in radians. */
export const CORNER = [0, 30, 60, 90].map((degrees) => (degrees * Math.PI) / 180);
/** Radius of the corners at a ribbon's end, as a share of its thickness. */
const ROUNDING = 0.28;

/**
 * Rounds off the first slices of a ribbon, or with `finish` the last ones, as
 * moulded plastic is. Only for drawing: it is too little to matter to a marble.
 */
export function rounded(slices: readonly Placed[], finish = false): Placed[] {
  const inwards = finish ? [...slices].reverse() : slices;
  const end = inwards[0]!;
  const radius = end.ring.thickness * ROUNDING;
  const distances = inwards.map(({ along }) => Math.abs(along - end.along));
  const corner = CORNER.map((angle): Placed => {
    const distance = radius * (1 - Math.sin(angle));
    const i = Math.max(1, distances.findIndex((d) => d >= distance));
    const from = distances[i - 1]!;
    const ring = between(inwards[i - 1]!.ring, inwards[i]!.ring, (distance - from) / (distances[i]! - from));
    const cut = radius * (1 - Math.cos(angle));
    return {
      ring: swollen(ring, () => -cut, (finish ? 1 : -1) * Math.sin(angle)),
      along: end.along + (finish ? -distance : distance),
    };
  });
  const result = [...corner.reverse(), ...inwards.filter((_, i) => distances[i]! > radius + 0.01)];
  return finish ? result.reverse() : result;
}

/** Radius of a tongue's corners, seen from above. */
const TONGUE_CORNER = 0.55;

/**
 * Rounds off the first slices of a ribbon like the tip of a tongue: its two corners,
 * and its edge from the running surface all the way to the underside. Only for drawing.
 */
export function tongued(slices: readonly Placed[]): Placed[] {
  const start = slices[0]!;
  const radius = start.ring.thickness / 2;
  // Closest together at the tip, where the outline turns fastest.
  const distances = Array.from({ length: 13 }, (_, i) => TONGUE_CORNER * (1 - Math.cos((i / 12) * (Math.PI / 2))));
  const tip = distances.map((distance): Placed => {
    const along = start.along + distance;
    const i = Math.max(1, slices.findIndex((slice) => slice.along >= along - 1e-9));
    const [a, b] = [slices[i - 1]!, slices[i]!];
    const ring = between(a.ring, b.ring, (along - a.along) / (b.along - a.along));
    const cut = TONGUE_CORNER - Math.sqrt(TONGUE_CORNER ** 2 - (TONGUE_CORNER - distance) ** 2);
    const left = Math.max(0, 1 - distance / radius);
    // Not quite to a point, or its normals would mean nothing.
    const inset = radius * 0.96 * (1 - Math.sqrt(1 - left ** 2));
    return { ring: swollen(narrowed(ring, cut), () => -inset, -left), along };
  });
  return [...tip, ...slices.filter(({ along }) => along > start.along + TONGUE_CORNER + 0.02)];
}

/**
 * How a support's foot spreads out where it meets the shell. A marble lying
 * against both would stay clear of it: keep it in the hollow between them.
 */
const FOOT = {
  /** How far it reaches past the ribbon's edges, and past its two faces. */
  spread: .24,
  rise: .18,
  height: .32,
  /** Thickness at its rim. */
  edge: .05,
  /** 2 makes an ellipse; higher is blunter at the ends. */
  fullness: 2.4,
  slices: 9,
};

/** Swells the last slices of a ribbon into an oval foot, as if moulded in one piece. Only for drawing. */
export function footed(slices: readonly Placed[]): Placed[] {
  const end = slices.at(-1)!;
  const at = (fromEnd: number) => {
    const along = end.along - fromEnd;
    const i = Math.max(1, slices.findIndex((slice) => slice.along >= along - 1e-9));
    const [a, b] = [slices[i - 1]!, slices[i]!];
    return between(a.ring, b.ring, (along - a.along) / (b.along - a.along));
  };
  const result = slices.filter(({ along }) => along < end.along - FOOT.height - 0.02);
  const add = (fromEnd: number, share: number, lean: number) =>
    result.push({ ring: towardsOval(at(fromEnd), share, lean), along: end.along - fromEnd });
  // A hollow quarter of an oval, from along the ribbon to nearly along the shell.
  for (let i = 0; i < FOOT.slices; i++) {
    const angle = (i / FOOT.slices) * (Math.PI / 2);
    const [across, down] = [FOOT.spread * Math.sin(angle), FOOT.height * Math.cos(angle)];
    add(
      FOOT.edge + (FOOT.height - FOOT.edge) * (1 - Math.sin(angle)),
      1 - Math.cos(angle),
      -across / Math.hypot(across, down),
    );
  }
  // Its rounded edge.
  const radius = FOOT.edge / 2;
  for (const angle of [...CORNER.map((a) => -a).reverse(), ...CORNER.slice(1)]) {
    add(radius * (1 - Math.sin(angle)), 1 - (radius * (1 - Math.cos(angle))) / FOOT.spread, Math.sin(angle));
  }
  return result;
}

/** A slice whose outline has gone some share of the way to the oval of a foot. */
function towardsOval(ring: Ring, share: number, lean: number): Ring {
  const { surface, outline, thickness } = ring;
  const top = Math.max(...outline.map(({ y }) => y));
  const bottom = Math.min(...outline.map(({ y }) => y));
  const wide = Math.max(...outline.map(({ x }) => x)) + FOOT.spread;
  const high = (thickness + top - Math.min(...surface.map(({ y }) => y))) / 2 + FOOT.rise;
  const mix = (p: number, q: number) => p + (q - p) * share;
  return {
    ...ring,
    lean,
    outline: outline.map((point, i) => {
      // The outline runs clockwise from the surface's left edge, so the surface's middle is on top.
      const angle = Math.PI / 2 - ((i - (surface.length - 1) / 2) / outline.length) * 2 * Math.PI;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const x = Math.sign(cos) * Math.abs(cos) ** (2 / FOOT.fullness);
      const y = Math.sign(sin) * Math.abs(sin) ** (2 / FOOT.fullness);
      const across = (Math.sign(x) * Math.abs(x) ** (FOOT.fullness - 1)) / wide;
      const down = (Math.sign(y) * Math.abs(y) ** (FOOT.fullness - 1)) / high;
      const size = Math.hypot(across, down);
      const normal = { x: mix(point.normal.x, across / size), y: mix(point.normal.y, down / size) };
      const length = Math.hypot(normal.x, normal.y);
      return {
        x: mix(point.x, wide * x),
        y: mix(point.y, (top + bottom) / 2 + high * y),
        normal: { x: normal.x / length, y: normal.y / length },
        side: point.side,
      };
    }),
  };
}

/** The outside of a band around a ribbon, without what lies hidden in the plastic. For collision. */
export function openBand(rings: readonly Ring[], hides: (point: OutlinePoint) => boolean): Mesh {
  const vertices = rings.flatMap((ring) =>
    ring.outline.flatMap((point) => Object.values(place(ring, point))),
  );
  const indices: number[] = [];
  for (let i = 1; i < rings.length; i++) {
    indices.push(...wall((i - 1) * OUTLINE_POINTS, i * OUTLINE_POINTS));
  }
  const { outline } = rings[0]!;
  const shown: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const corners = indices.slice(i, i + 3);
    if (corners.every((corner) => !hides(outline[corner % OUTLINE_POINTS]!))) shown.push(...corners);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(shown) };
}

/** A length of ribbon as a closed mesh without internal seams, for collision. */
export function solidRibbon(rings: readonly Ring[]): Mesh {
  const vertices = rings.flatMap((ring) =>
    ring.outline.flatMap((point) => Object.values(place(ring, point))),
  );
  const last = (rings.length - 1) * OUTLINE_POINTS;
  const indices = [...cap(0, "start")];
  for (let i = 0; i < last; i += OUTLINE_POINTS) indices.push(...wall(i, i + OUTLINE_POINTS));
  indices.push(...cap(last, "finish"));
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

/**
 * What a drawn ribbon may leave out. The marble's own surface is far finer, or it
 * would rattle, but the eye cannot tell once normals are blended from point to point.
 */
const SPARING = {
  /** Centimetres by which a face may miss the true shape, across a slice and along the ribbon. */
  across: 0.022,
  along: 0.005,
  /** What `along` is for a support: nothing there is long and evenly curved enough to show a corner. */
  support: 0.009,
  /** And for trim, which is thin and tightly curved, so that much of it is a pixel or two. */
  trim: 0.016,
  /** Radians by which its blended normal may be off, across a slice. More, and highlights change their shape. */
  gloss: 0.05,
  /** Most that the surface turns between neighbouring points, in radians: across, and along. */
  bend: 0.8,
  turn: 0.4,
  /** Faces shorter than this, in centimetres, may turn further along the ribbon: they are a pixel or two. */
  tiny: 0.09,
  /** Most that the ribbon itself turns along a face with print on it, or the print would bend at the seams. */
  printed: 0.07,
  /** What `across` is at a closed end, where the outline itself is the edge that shows, and how near to it that holds. */
  end: 0.003,
  nearEnd: 0.06,
  /** And where one ribbon carries on from another, for the line between them shows, and under print. */
  seam: 0.006,
  print: 0.014,
  /** Longest face, in centimetres. Shade is worked out only at the points, so it needs enough of them. */
  length: 0.8,
};

/** Outline points that every slice keeps: the middles and edges of both sides, and the outermost of the rims. */
const KEPT = [0, 8, 16, 19, 22, 30, 38, 41, 44];

/** The outermost points of the right and left edges among them. */
const [RIGHT, LEFT] = [KEPT[3]!, KEPT[7]!];

/** The points from one edge's outermost to the other's over the running surface, left to right. */
function overOnly<T extends { at: number }>(points: readonly T[]): T[] {
  return [
    ...points.filter(({ at }) => at >= LEFT).map((point) => ({ ...point, at: point.at - OUTLINE_POINTS })),
    ...points.filter(({ at }) => at <= RIGHT),
  ];
}

/** How finely the best places for points and slices are sought: this many between any two known ones. */
const SOUGHT = { across: 2, along: 3 };

/** A point of a slice's outline, and where on it: between the 2nd and 3rd points is 1.5. */
interface DrawnPoint extends OutlinePoint {
  at: number;
}

/**
 * The points around a slice that are enough to draw it. They follow from the slice
 * and the tolerance alone, so two ribbons that share a slice also share its points and leave no crack.
 */
function drawnPoints({ outline }: Ring, tolerance: number): DrawnPoint[] {
  const all = Array.from({ length: OUTLINE_POINTS * SOUGHT.across + 1 }, (_, i) => onOutline(outline, i / SOUGHT.across));
  const enough = (from: number, to: number) => {
    const [a, b] = [all[from]!, all[to]!];
    if (a.normal.x * b.normal.x + a.normal.y * b.normal.y < Math.cos(SPARING.bend)) return false;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const size = Math.hypot(dx, dy) || 1;
    for (let i = Math.min(from, to) + 1; i < Math.max(from, to); i++) {
      const p = all[i]!;
      if (Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / size > tolerance) return false;
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / size ** 2;
      const [nx, ny] = [a.normal.x + (b.normal.x - a.normal.x) * t, a.normal.y + (b.normal.y - a.normal.y) * t];
      if (Math.abs(nx * p.normal.y - ny * p.normal.x) > SPARING.gloss * Math.hypot(nx, ny)) return false;
    }
    return true;
  };
  const kept = KEPT.map((i) => i * SOUGHT.across);
  const points = new Set(kept);
  kept.slice(1).forEach((end, i) => {
    // Always outwards from the middle of a side or edge, so that left and right match.
    const [start, finish] = i % 2 ? [kept[i]!, end] : [end, kept[i]!];
    const onwards = Math.sign(finish - start);
    for (let from = start; from !== finish; ) {
      let to = from + onwards;
      while (to !== finish && enough(from, to + onwards)) to += onwards;
      points.add(to);
      from = to;
    }
  });
  points.delete(OUTLINE_POINTS * SOUGHT.across);
  return [...points].sort((a, b) => a - b).map((i) => ({ ...all[i]!, at: i / SOUGHT.across }));
}

/** The slices of a ribbon that are enough to draw it, always with its first and last. */
export function drawnSlices(given: readonly Placed[], prints: readonly Stretch[], coarse?: Drawing["coarse"]): Placed[] {
  const slices = given.flatMap((slice, i): Placed[] => {
    const next = given[i + 1];
    if (!next || slice.ring.lean !== 0 || next.ring.lean !== 0) return [slice];
    return Array.from({ length: SOUGHT.along }, (_, j) => {
      const t = j / SOUGHT.along;
      return j === 0
        ? slice
        : { ring: curvedBetween(slice.ring, next.ring, t), along: slice.along + (next.along - slice.along) * t };
    });
  });
  const tolerance = SPARING[coarse ?? "along"];
  // Plain numbers, three for each point: a long track has half a million of these.
  const known = slices.map(({ ring }) => {
    const points = new Float64Array(3 * OUTLINE_POINTS);
    const normals = new Float64Array(3 * OUTLINE_POINTS);
    const { at, right, up, heading, lean } = ring;
    const square = Math.sqrt(1 - lean ** 2);
    ring.outline.forEach(({ x, y, normal }, i) => {
      points[3 * i] = at.x + right.x * x + up.x * y;
      points[3 * i + 1] = at.y + right.y * x + up.y * y;
      points[3 * i + 2] = at.z + right.z * x + up.z * y;
      normals[3 * i] = (right.x * normal.x + up.x * normal.y) * square + heading.x * lean;
      normals[3 * i + 1] = (right.y * normal.x + up.y * normal.y) * square + heading.y * lean;
      normals[3 * i + 2] = (right.z * normal.x + up.z * normal.y) * square + heading.z * lean;
    });
    return { points, normals };
  });
  const enough = (from: number, to: number) => {
    const [a, b] = [slices[from]!, slices[to]!];
    const long = b.along - a.along;
    if (long > SPARING.length) return false;
    const printed = prints.some(([start, finish]) => b.along > start && a.along < finish);
    if (printed && dot(a.ring.heading, b.ring.heading) < Math.cos(SPARING.printed)) return false;
    const least = Math.cos(long < SPARING.tiny ? Math.PI / 3 : SPARING.turn) - 1e-6;
    const [{ points: p, normals: m }, { points: q, normals: n }] = [known[from]!, known[to]!];
    for (let k = 0; k < p.length; k += 3) {
      if (m[k]! * n[k]! + m[k + 1]! * n[k + 1]! + m[k + 2]! * n[k + 2]! < least) return false;
      const [px, py, pz] = [p[k]!, p[k + 1]!, p[k + 2]!];
      const [cx, cy, cz] = [q[k]! - px, q[k + 1]! - py, q[k + 2]! - pz];
      const chord = cx * cx + cy * cy + cz * cz || 1;
      for (let i = from + 1; i < to; i++) {
        const { points } = known[i]!;
        const [x, y, z] = [points[k]! - px, points[k + 1]! - py, points[k + 2]! - pz];
        // How far it is from the straight line between the two.
        const t = (x * cx + y * cy + z * cz) / chord;
        const aside = (x - t * cx) ** 2 + (y - t * cy) ** 2 + (z - t * cz) ** 2;
        if (aside > tolerance ** 2) return false;
      }
    }
    return true;
  };
  const kept = [slices[0]!];
  for (let from = 0; from < slices.length - 1; ) {
    let to = from + 1;
    while (to + 1 < slices.length && enough(from, to + 1)) to++;
    kept.push(slices[to]!);
    from = to;
  }
  return kept;
}

/** Which way a slice's surface faces, where its end is being rounded off too. */
function leaning(ring: Ring, normal: OutlinePoint["normal"]): Vec3 {
  return add(scale(turned(ring, normal), Math.sqrt(1 - ring.lean ** 2)), scale(ring.heading, ring.lean));
}

/** A row of vertices by where each is along the row, for joining to another row. */
type Row = { at: number; vertex: number }[];

/** Fills the space between two rows that start and end together, however many points each has. */
function joined(a: Row, b: Row): number[] {
  const indices: number[] = [];
  for (let i = 0, j = 0; i + 1 < a.length || j + 1 < b.length; ) {
    const [p, q] = [a[i + 1], b[j + 1]];
    const next = p && (!q || p.at <= q.at) ? p : q!;
    const [first, second, third] = [a[i]!.vertex, next.vertex, b[j]!.vertex];
    if (first !== second && second !== third && third !== first) indices.push(first, second, third);
    if (next === p) i++;
    else j++;
  }
  return indices;
}

export type Stretch = readonly [from: number, to: number];

export interface Drawing {
  /** Whether its start and its finish show, and so need closing. */
  closed: readonly [start: boolean, finish: boolean];
  /** Leaves out the faces that have this at all their corners. */
  hides?: (point: OutlinePoint) => boolean;
  /** What it is, if no part of the route: that can do with fewer slices. */
  coarse?: "support" | "trim";
  /** Where something is printed on it, from and to so many centimetres along. */
  print?: Stretch;
  /**
   * Draws only the running surface's half of it, out to the middle of each edge. The
   * other half is another shape. Both need the same slices, so all those given are
   * used: choose them with `drawnSlices`. The front one closes the ends of both.
   */
  half?: "front" | "back";
}

/** A length of ribbon for drawing. */
export function drawnRibbon(slices: readonly Placed[], drawing: Drawing): Shape {
  const { closed, hides = () => false, print, half } = drawing;
  const vertices: number[] = [];
  const normals: number[] = [];
  const strip: number[] = [];
  const indices: number[] = [];
  const hidden = new Set<number>();
  const ends = [slices[0]!.along, slices.at(-1)!.along] as const;
  const tolerance = (along: number) => {
    if (ends.some((end, i) => closed[i] && Math.abs(end - along) < SPARING.nearEnd)) return SPARING.end;
    if (ends.includes(along)) return SPARING.seam;
    return print && along > print[0] && along < print[1] ? SPARING.print : SPARING.across;
  };
  const addRow = ({ ring, along }: Placed, flat?: Vec3): Row => {
    const points = drawnPoints(ring, tolerance(along));
    const row = (half && !flat ? overOnly(points) : points).map((point) => {
      vertices.push(...Object.values(place(ring, point)));
      normals.push(...Object.values(flat ?? leaning(ring, point.normal)));
      // A flat end is no side at all, or the mould's line around the edges would run across it.
      strip.push(point.x, along, flat ? 0.5 : point.side, ring.thickness);
      const vertex = vertices.length / 3 - 1;
      if (hides(point)) hidden.add(vertex);
      return { at: point.at, vertex };
    });
    return half && !flat ? row : [...row, { at: OUTLINE_POINTS, vertex: row[0]!.vertex }];
  };
  const kept = half ? slices : drawnSlices(slices, print ? [print] : [], drawing.coarse);
  let before = addRow(kept[0]!);
  for (const slice of kept.slice(1)) {
    const row = addRow(slice);
    const faces = joined(before, row);
    for (let k = 0; k < faces.length; k += 3) {
      const [a, b, c] = [faces[k]!, faces[k + 1]!, faces[k + 2]!];
      if (!hidden.has(a) || !hidden.has(b) || !hidden.has(c)) indices.push(a, b, c);
    }
    before = row;
  }
  const close = (row: Row) => {
    const over = overOnly(row.slice(0, -1));
    const beneath = row.filter(({ at }) => at >= RIGHT && at <= LEFT).map(({ at, vertex }) => ({ at: 2 * RIGHT - at, vertex }));
    return joined(over, beneath.reverse());
  };
  const [head, tail] = [kept[0]!, kept.at(-1)!];
  if (closed[0] && half !== "back") indices.push(...close(addRow(head, scale(head.ring.heading, -1))).reverse());
  if (closed[1] && half !== "back") indices.push(...close(addRow(tail, tail.ring.heading)));
  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    strip: new Float32Array(strip),
    indices: new Uint32Array(indices),
  };
}

const AROUND = 28;

/**
 * A round solid, as if turned on a lathe. Its profile runs from one end to the
 * other as pairs of distance along the axis and radius, and must start and end on
 * the axis. Points twice in a row make a sharp corner.
 */
export function turnedSolid(at: Vec3, axis: Vec3, profile: readonly (readonly [number, number])[], sides = AROUND): Shape {
  const along = unit(axis);
  const across = unit(cross(along, Math.abs(along.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 }));
  const other = cross(along, across);
  const vertices: number[] = [];
  const normals: number[] = [];
  const strip: number[] = [];
  const indices: number[] = [];
  profile.forEach(([distance, radius], i) => {
    const [d0, r0] = profile[Math.max(0, i - 1)]!;
    const [d1, r1] = profile[Math.min(profile.length - 1, i + 1)]!;
    const size = Math.hypot(d1 - d0, r1 - r0) || 1;
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      const out = add(scale(across, Math.cos(angle)), scale(other, Math.sin(angle)));
      vertices.push(...Object.values(add(at, add(scale(along, distance), scale(out, radius)))));
      const normal = add(scale(out, (d1 - d0) / size), scale(along, -(r1 - r0) / size));
      normals.push(...Object.values(normal));
      strip.push(0, distance, 0, 2 * radius);
      if (i === 0) continue;
      const a = i * sides + j;
      const b = i * sides + ((j + 1) % sides);
      indices.push(a - sides, a, b - sides, b - sides, a, b);
    }
  });
  return {
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    strip: new Float32Array(strip),
    indices: new Uint32Array(indices),
  };
}

/** Several closed meshes as one. */
export function together(meshes: readonly Mesh[]): Mesh {
  const vertices = new Float32Array(meshes.reduce((sum, mesh) => sum + mesh.vertices.length, 0));
  const indices = new Uint32Array(meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0));
  let vertex = 0;
  let index = 0;
  for (const mesh of meshes) {
    vertices.set(mesh.vertices, vertex);
    indices.set(mesh.indices.map((i) => i + vertex / 3), index);
    vertex += mesh.vertices.length;
    index += mesh.indices.length;
  }
  return { vertices, indices };
}
