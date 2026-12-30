import { type Color } from "three";
import type { Shape } from "../track/shapes";

/** Something that light meets inside the maze ball. */
export interface Surface {
  shape: Shape;
  color: Color;
}

/** Width in centimetres of the cells in which the track is looked up. */
const CELL = 0.12;
const REACH = 10.6;
const CELLS = Math.ceil((2 * REACH) / CELL);
/** Directions looked in from every point. */
const RAYS = 26;
/** Where a ray starts, far enough out to clear the surface it leaves. */
const CLEAR = 0.17;
/** How far to look. Beyond it, light comes in from the room. */
const FURTHEST = 7;
const SMOOTHINGS = 3;

/**
 * What every point of the track sees around itself, worked out once: four numbers
 * for each vertex of each surface. The first three are the color of the plastic it
 * faces, as a share of its whole view, and the last is the share left open to the
 * room. It gives soft shade where pieces are close, and lets each piece tint the next.
 */
export function lightBetween(surfaces: readonly Surface[]): Float32Array[] {
  const filled = new Uint8Array(CELLS ** 3);
  // Nothing inside the shell is outside the grid.
  const cell = (v: number) => ((v + REACH) / CELL) | 0;
  const index = (x: number, y: number, z: number) => (cell(x) * CELLS + cell(y)) * CELLS + cell(z);

  surfaces.forEach(({ shape: { vertices, indices } }, number) => {
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3];
      const at = (axis: number, u: number, v: number) =>
        vertices[a + axis]! * (1 - u - v) + vertices[b + axis]! * u + vertices[c + axis]! * v;
      const side = (p: number, q: number) =>
        Math.hypot(vertices[p]! - vertices[q]!, vertices[p + 1]! - vertices[q + 1]!, vertices[p + 2]! - vertices[q + 2]!);
      const count = Math.max(1, Math.ceil(Math.max(side(a, b), side(b, c), side(a, c)) / (CELL * 0.8)));
      for (let j = 0; j <= count; j++) {
        for (let k = 0; k <= count - j; k++) {
          filled[index(at(0, j / count, k / count), at(1, j / count, k / count), at(2, j / count, k / count))] =
            number + 1;
        }
      }
    }
  });

  // More rays near straight up, where a matt surface takes in most light.
  const rays = new Float64Array(RAYS * 3);
  for (let i = 0; i < RAYS; i++) {
    const out = Math.sqrt((i + 0.5) / RAYS);
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    rays.set([out * Math.cos(angle), out * Math.sin(angle), Math.sqrt(1 - out * out)], 3 * i);
  }

  const seen = surfaces.map(({ shape: { vertices, normals } }) => {
    const values = new Float32Array((vertices.length / 3) * 4);
    for (let i = 0; i < vertices.length; i += 3) {
      const [nx, ny, nz] = [normals[i]!, normals[i + 1]!, normals[i + 2]!];
      // Two directions square to the normal.
      const sign = nz < 0 ? -1 : 1;
      const p = -1 / (sign + nz);
      const q = nx * ny * p;
      const [ux, uy, uz] = [1 + sign * nx * nx * p, sign * q, -sign * nx];
      const [vx, vy, vz] = [q, sign + ny * ny * p, -ny];
      let [red, green, blue, open] = [0, 0, 0, 0];
      for (let ray = 0; ray < RAYS; ray++) {
        const u = rays[3 * ray]!;
        const v = rays[3 * ray + 1]!;
        const w = rays[3 * ray + 2]!;
        const dx = ux * u + vx * v + nx * w;
        const dy = uy * u + vy * v + ny * w;
        const dz = uz * u + vz * v + nz * w;
        let hit = 0;
        let t = CLEAR;
        // Start above the surface however slanted the ray is.
        const sx = vertices[i]! + nx * CLEAR * 0.6;
        const sy = vertices[i + 1]! + ny * CLEAR * 0.6;
        const sz = vertices[i + 2]! + nz * CLEAR * 0.6;
        while (t < FURTHEST) {
          const x = sx + dx * t;
          const y = sy + dy * t;
          const z = sz + dz * t;
          if (x * x + y * y + z * z > REACH * REACH) break;
          hit = filled[index(x, y, z)]!;
          if (hit) break;
          t += Math.min(0.28, CELL * 0.8 + t * 0.12);
        }
        if (!hit) open++;
        else {
          // Something far off hides less than it seems to: light comes around it.
          const near = 1 - (t / FURTHEST) ** 2 * 0.6;
          const { color } = surfaces[hit - 1]!;
          red += color.r * near;
          green += color.g * near;
          blue += color.b * near;
          open += 1 - near;
        }
      }
      values.set([red / RAYS, green / RAYS, blue / RAYS, open / RAYS], (i / 3) * 4);
    }
    return values;
  });
  for (let i = 0; i < SMOOTHINGS; i++) smooth(surfaces, seen);
  return seen;
}

/**
 * Evens out the grain left by so few rays, by averaging each point with its
 * neighbours. Points that share a place and a direction count as one, so nothing
 * shows where two pieces meet.
 */
function smooth(surfaces: readonly Surface[], seen: readonly Float32Array[]) {
  const spots = new Map<string, number>();
  const spotsOf = surfaces.map(({ shape: { vertices, normals } }) =>
    Array.from({ length: vertices.length / 3 }, (_, i) => {
      const key = [0, 1, 2]
        .map((axis) => `${Math.round(vertices[3 * i + axis]! * 500)},${Math.round(normals[3 * i + axis]! * 4)}`)
        .join();
      const spot = spots.get(key) ?? spots.size;
      spots.set(key, spot);
      return spot;
    }),
  );
  const sums = new Float32Array(spots.size * 5);
  const add = (spot: number, from: Float32Array, vertex: number, weight: number) => {
    for (let k = 0; k < 4; k++) sums[5 * spot + k]! += weight * from[4 * vertex + k]!;
    sums[5 * spot + 4]! += weight;
  };
  surfaces.forEach(({ shape: { indices } }, number) => {
    const own = spotsOf[number]!;
    const values = seen[number]!;
    own.forEach((spot, vertex) => add(spot, values, vertex, 2));
    for (let i = 0; i < indices.length; i++) {
      const vertex = indices[i]!;
      const triangle = i - (i % 3);
      for (const other of [indices[triangle]!, indices[triangle + 1]!, indices[triangle + 2]!]) {
        if (other !== vertex) add(own[vertex]!, values, other, 0.5);
      }
    }
  });
  seen.forEach((values, number) => {
    spotsOf[number]!.forEach((spot, vertex) => {
      for (let k = 0; k < 4; k++) values[4 * vertex + k] = sums[5 * spot + k]! / sums[5 * spot + 4]!;
    });
  });
}
