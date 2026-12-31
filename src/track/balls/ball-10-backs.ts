import { type Vec3, add, cross, dot, length, scale, subtract, unit } from "../../simulation/vector";
import type { TrackColor } from "../index";
import { type Flat, type Moulding, plate, rivet, tube } from "../mouldings";
import { type Station, sweep } from "../ribbon";
import { frame } from "./ball-4-machines";

/** What stiffens the fairground's plastic from behind, so that no side of the ball shows a bare flat back. */

const DEEP = 0.3;

/** A keel down the middle of a lane's underside, with a bar across it every so often. */
export function ribbed(stations: readonly Station[], color: TrackColor, { from = 0.5, to = 0.5, apart = 1.3, keel = 0.2 } = {}): Moulding[] {
  const rings = sweep(stations);
  const along = [0];
  rings.forEach((ring, i) => {
    if (i) along.push(along[i - 1]! + length(subtract(ring.at, rings[i - 1]!.at)));
  });
  const span = along.at(-1)! - from - to;
  if (span < 0.3) return [];
  const count = Math.max(1, Math.round(span / apart));
  const nearest = (far: number) => along.reduce((best, d, i) => (Math.abs(d - far) < Math.abs(along[best]! - far) ? i : best), 0);
  const result: Moulding[] = [];
  const beneath = (i: number, far: number): Vec3 => add(rings[i]!.at, scale(unit(rings[i]!.up), -far));
  for (let k = 0; k <= count; k++) {
    const ring = rings[nearest(from + (span * k) / count)]!;
    const half = (ring.lipped?.width ?? 1.5) / 2 + 0.06;
    result.push(plate({ at: add(ring.at, scale(unit(ring.up), -DEEP - 0.12)), heading: ring.heading, up: scale(ring.up, -1) }, color, [[-half, -0.13], [half, -0.13], [half, 0.13], [-half, 0.13]], [], 0.2));
  }
  const pieces = count * 2;
  for (let k = 0; k < pieces; k++) {
    const [i, j] = [nearest(from + (span * k) / pieces), nearest(from + (span * (k + 1)) / pieces)];
    if (i === j) continue;
    const [a, b] = [beneath(i, DEEP - 0.06), beneath(j, DEEP - 0.06)];
    const ahead = subtract(b, a);
    const down = scale(add(rings[i]!.up, rings[j]!.up), -1);
    const side = unit(cross(ahead, down));
    const long = length(ahead);
    result.push(plate({ at: add(a, scale(side, 0.08)), heading: ahead, up: side }, color, [[0, -0.05], [0, long + 0.05], [keel, long + 0.05], [keel, -0.05]].map(([x, y]): Flat => [dot(cross(ahead, side), down) > 0 ? x! : -x!, y!]), [], 0.16));
  }
  return result;
}

/** Rings and spokes on the back of something round or flat, around a rivet. `up` is away from the plastic. */
export function rosette(place: { at: Vec3; heading: Vec3; up: Vec3 }, color: TrackColor, radii: readonly number[], spokes = 6): Moulding[] {
  const { place: spot, above, way } = frame(place);
  const [inner, outer] = [radii[0]!, radii.at(-1)!];
  return [
    ...radii.map((radius) => tube(spot(0, -0.06), above, color, radius - 0.1, radius + 0.1, 0.24, 36)),
    ...Array.from({ length: spokes }, (_, i) => {
      const a = (i / spokes) * 2 * Math.PI;
      return plate({ at: spot(0, 0.12), heading: way(Math.cos(a), 0, Math.sin(a)), up: above }, color, [[-0.09, inner], [0.09, inner], [0.09, outer], [-0.09, outer]], [], 0.18);
    }),
    rivet(spot(0, 0.02), above, 0.26),
  ];
}
