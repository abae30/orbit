import { type Vec3, add, cross, scale, unit } from "../simulation/vector";
import { type Ring, OUTLINE_POINTS, between, cap, place, swollen, turned, wall } from "./ribbon";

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

/** The outside of a band around a ribbon, without what lies hidden in the plastic. For collision. */
export function openBand(rings: readonly Ring[]): Mesh {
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
    if (corners.every((corner) => outline[corner % OUTLINE_POINTS]!.side < 0.6)) shown.push(...corners);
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

/** A length of ribbon for drawing. */
export function drawnRibbon(slices: readonly Placed[]): Shape {
  const vertices: number[] = [];
  const normals: number[] = [];
  const strip: number[] = [];
  const indices: number[] = [];
  const addRing = ({ ring, along }: Placed, flat?: Vec3) => {
    const square = Math.sqrt(1 - ring.lean ** 2);
    for (const point of ring.outline) {
      vertices.push(...Object.values(place(ring, point)));
      const normal =
        flat ?? add(scale(turned(ring, point.normal), square), scale(ring.heading, ring.lean));
      normals.push(...Object.values(normal));
      strip.push(point.x, along, point.side, ring.thickness);
    }
    return vertices.length / 3 - OUTLINE_POINTS;
  };
  const head = slices[0]!;
  const tail = slices.at(-1)!;
  let first = addRing(head);
  for (const slice of slices.slice(1)) {
    const second = addRing(slice);
    indices.push(...wall(first, second));
    first = second;
  }
  // Closed at both ends, even where it joins the next: that one may have faded.
  indices.push(...cap(addRing(head, scale(head.ring.heading, -1)), "start"));
  indices.push(...cap(addRing(tail, tail.ring.heading), "finish"));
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
export function turnedSolid(at: Vec3, axis: Vec3, profile: readonly (readonly [number, number])[]): Shape {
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
    for (let j = 0; j < AROUND; j++) {
      const angle = (2 * Math.PI * j) / AROUND;
      const out = add(scale(across, Math.cos(angle)), scale(other, Math.sin(angle)));
      vertices.push(...Object.values(add(at, add(scale(along, distance), scale(out, radius)))));
      const normal = add(scale(out, (d1 - d0) / size), scale(along, -(r1 - r0) / size));
      normals.push(...Object.values(normal));
      strip.push(0, distance, 0, 2 * radius);
      if (i === 0) continue;
      const a = i * AROUND + j;
      const b = i * AROUND + ((j + 1) % AROUND);
      indices.push(a - AROUND, a, b - AROUND, b - AROUND, a, b);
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
