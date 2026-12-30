import { ShapeUtils, Vector2 } from "three";
import { type Vec3, add, cross, dot, scale, subtract, unit } from "../simulation/vector";
import type { TrackColor } from "./index";
import { type Shape, turnedSolid } from "./shapes";

/**
 * Moulded plastic that is no ribbon: plates with holes cut through them, fences that stand on
 * them, dishes, rivets. All of it is solid to the marble. Lying on it is a fall, unless a
 * section's ribbon or dish runs there.
 */
export interface Moulding {
  color: TrackColor | "steel";
  shape: Shape;
}

/** Where flat things are drawn: x to the right of `heading`, y along it, with `up` towards the viewer. */
export interface Plane {
  at: Vec3;
  heading: Vec3;
  up: Vec3;
}

export type Flat = readonly [x: number, y: number];

const BEVEL = 0.04;
/** Corners sharper than this keep a crease, in radians. */
const CREASE = 0.6;

function axesOf({ heading, up }: Plane) {
  const top = unit(up);
  const ahead = unit(subtract(heading, scale(top, dot(heading, top))));
  return { top, ahead, right: cross(ahead, top) };
}

/** Where a spot on a plane is in the maze ball, so high above it. */
export function onPlane(plane: Plane, [x, y]: Flat, height = 0): Vec3 {
  const { top, ahead, right } = axesOf(plane);
  return add(plane.at, add(add(scale(right, x), scale(ahead, y)), scale(top, height)));
}

/**
 * A flat plate whose top lies in the plane: any outline, with holes through it. Neither may
 * cross itself or another. Thin webs between holes should be at least 0.2 cm.
 */
export function plate(plane: Plane, color: Moulding["color"], outline: readonly Flat[], holes: readonly (readonly Flat[])[] = [], thickness = 0.26): Moulding {
  const { top, ahead, right } = axesOf(plane);
  const vertices: number[] = [];
  const normals: number[] = [];
  const strip: number[] = [];
  const indices: number[] = [];
  const spot = (x: number, y: number, height: number, normal: Vec3, side: number) => {
    const at = add(plane.at, add(add(scale(right, x), scale(ahead, y)), scale(top, height)));
    vertices.push(at.x, at.y, at.z);
    normals.push(normal.x, normal.y, normal.z);
    strip.push(x, y, side, thickness);
    return vertices.length / 3 - 1;
  };
  const down = scale(top, -1);
  const bevel = Math.min(BEVEL, thickness / 3);
  const contours = [outline, ...holes].map((given, which) => {
    const points = given.map(([x, y]) => new Vector2(x, y)).filter((p, i, all) => p.distanceTo(all[(i + 1) % all.length]!) > 1e-4);
    // Plastic is always to the left: anticlockwise outside, clockwise around a hole.
    if (ShapeUtils.area(points) > 0 !== (which === 0)) points.reverse();
    return points;
  });
  const inset = contours.map((points) =>
    points.map((p, i) => {
      const [n, m] = [outwards(points, i - 1), outwards(points, i)];
      const share = Math.max(0.35, 1 + n.dot(m));
      return new Vector2(p.x - (bevel * (n.x + m.x)) / share, p.y - (bevel * (n.y + m.y)) / share);
    }),
  );
  for (const [height, normal, side] of [[0, top, 1], [-thickness, down, -1]] as const) {
    const own = inset.flat();
    const first = own.map(({ x, y }) => spot(x, y, height, normal, side))[0]!;
    for (const [a, b, c] of ShapeUtils.triangulateShape(inset[0]!, inset.slice(1)) as [number, number, number][]) {
      const [p, q, r] = [own[a]!, own[b]!, own[c]!];
      const turns = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      if (turns > 0 === side > 0) indices.push(first + a, first + b, first + c);
      else indices.push(first + a, first + c, first + b);
    }
  }
  contours.forEach((points, k) => {
    points.forEach((_, i) => {
      const j = (i + 1) % points.length;
      const n = outwards(points, i);
      const smooth = (m: Vector2) => (n.dot(m) > Math.cos(CREASE) ? n.clone().add(m).normalize() : n);
      const ends = [
        { at: points[i]!, in: inset[k]![i]!, out: smooth(outwards(points, i - 1)) },
        { at: points[j]!, in: inset[k]![j]!, out: smooth(outwards(points, j)) },
      ];
      const columns = ends.map(({ at, in: within, out }) => {
        const out3 = add(scale(right, out.x), scale(ahead, out.y));
        return [
          spot(within.x, within.y, 0, top, 1),
          spot(at.x, at.y, -bevel, out3, 0),
          spot(at.x, at.y, bevel - thickness, out3, 0),
          spot(within.x, within.y, -thickness, down, -1),
        ];
      }) as [number[], number[]];
      for (let level = 0; level < 3; level++) {
        const [a, b, c, d] = [columns[0][level]!, columns[1][level]!, columns[0][level + 1]!, columns[1][level + 1]!];
        indices.push(a, c, b, b, c, d);
      }
    });
  });
  return {
    color,
    shape: {
      vertices: new Float32Array(vertices),
      normals: new Float32Array(normals),
      strip: new Float32Array(strip),
      indices: new Uint32Array(indices),
    },
  };
}

/** Which way the side after a corner faces, away from the plastic. */
function outwards(points: readonly Vector2[], i: number): Vector2 {
  const [a, b] = [points[(i + points.length) % points.length]!, points[(i + 1 + points.length) % points.length]!];
  return new Vector2(b.y - a.y, a.x - b.x).normalize();
}

/** A thin upright wall standing on a plane along a path, with round ends. Its foot is sunk in a little. */
export function fence(plane: Plane, color: Moulding["color"], path: readonly Flat[], height: number, thickness = 0.16): Moulding {
  const top: Plane = { ...plane, at: onPlane(plane, [0, 0], height) };
  return plate(top, color, thickened(path, thickness), [], height + 0.08);
}

/** The outline of a path given some width, with round ends. */
export function thickened(path: readonly Flat[], width: number): Flat[] {
  const points = path.map(([x, y]) => new Vector2(x, y));
  const way = (i: number) => points[i + 1]!.clone().sub(points[i]!).normalize();
  const last = points.length - 1;
  const side = (i: number, sign: number): Flat => {
    const [before, after] = [way(Math.max(0, i - 1)), way(Math.min(last - 1, i))];
    const along = before.clone().add(after).normalize();
    const reach = (sign * width) / 2 / Math.max(0.5, along.dot(after));
    return [points[i]!.x + along.y * reach, points[i]!.y - along.x * reach];
  };
  const end = (i: number, ahead: Vector2): Flat[] =>
    [45, 90, 135].map((degrees) => {
      const a = (degrees * Math.PI) / 180;
      const [across, forth] = [(Math.cos(a) * width) / 2, (Math.sin(a) * width) / 2];
      return [points[i]!.x + ahead.y * across + ahead.x * forth, points[i]!.y - ahead.x * across + ahead.y * forth];
    });
  return [
    ...points.map((_, i) => side(i, 1)),
    ...end(last, way(last - 1)),
    ...points.map((_, i) => side(last - i, -1)),
    ...end(0, way(0).negate()),
  ];
}

/** Points on part of a circle, anticlockwise from one angle to another, in degrees from the right. */
export function arc(x: number, y: number, radius: number, from: number, to: number, count = Math.max(4, Math.ceil((Math.abs(to - from) / 360) * (24 + radius * 10)))): Flat[] {
  return Array.from({ length: count + 1 }, (_, i): Flat => {
    const angle = ((from + ((to - from) * i) / count) * Math.PI) / 180;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

export const circle = (x: number, y: number, radius: number): Flat[] => arc(x, y, radius, 0, 360).slice(0, -1);

/** A slot shaped like part of a ring, such as those cut through the plate to see past it. */
export const slot = (x: number, y: number, radius: number, width: number, from: number, to: number): Flat[] =>
  thickened(arc(x, y, radius, from, to), width);

/** An upright hoop, or any part of a tube, standing around an axis from `at`: its wall runs from `inner` to `outer`. */
export function tube(at: Vec3, axis: Vec3, color: Moulding["color"], inner: number, outer: number, long: number, sides = 48): Moulding {
  const b = 0.04;
  // Closed on itself, for it has a hole through it.
  const ring = [[0, inner + b], [0, outer - b], [b, outer], [long - b, outer], [long, outer - b], [long, inner + b], [long - b, inner], [b, inner], [0, inner + b]] as const;
  return { color, shape: turnedSolid(at, axis, ring, sides) };
}

/** A shiny steel rivet, its head on the surface at `at` and facing `up`. */
export function rivet(at: Vec3, up: Vec3, radius = 0.24): Moulding {
  const dome = [0, 25, 50, 70, 90].map((degrees): [number, number] => {
    const a = (degrees * Math.PI) / 180;
    return [0.02 + radius * 0.42 * Math.cos(a), radius * Math.sin(a)];
  });
  return { color: "steel", shape: turnedSolid(at, up, [[-0.06, 0], [-0.06, radius], ...dome.reverse()], 28) };
}
