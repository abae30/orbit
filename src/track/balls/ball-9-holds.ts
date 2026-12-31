import { SHELL_RADIUS } from "../../dimensions";
import { type Vec3, add, cross, dot, length, scale, subtract, unit } from "../../simulation/vector";
import { type Flat, type Moulding, plate, rivet } from "../mouldings";
import { DEGREE, type Three, place } from "./ball-3-kit";
import { type Cliff, type Face, HALF, drawing, facing, fenceOn, spotOn } from "./ball-9-cliffs";

/** What holds the lanes to the cliffs, and the cliffs in the shell. None of it is in the marble's way. */

/** A flat bar between two places, `wide` across and facing about `up`. */
export function strut(from: Vec3, to: Vec3, up: Vec3, color: Moulding["color"], wide = 0.6, thick = 0.26): Moulding {
  const along = subtract(to, from);
  const heading = unit(along);
  const top = unit(subtract(up, scale(heading, dot(up, heading))));
  const [half, long] = [wide / 2, length(along)];
  return plate({ at: add(from, scale(top, thick / 2)), heading, up: top }, color, [[-half, 0], [half, 0], [half, long], [-half, long]], [], thick);
}
/** Out of a face, to carry the middle of a ledge whose floor is at `v`. */
export const arm = (it: Cliff, face: Face, u: number, v: number, reach: number, color: Moulding["color"], under = 0.24): Moulding =>
  strut(spotOn(it, face, u, v - under, HALF - 0.06), spotOn(it, face, u, v - under, reach), it.v, color, 0.55, 0.24);
/** Out of a face, to carry a lane or a board whose back is so far off it. */
export const standoff = (it: Cliff, face: Face, u: number, v: number, off: number, color: Moulding["color"]): Moulding =>
  strut(spotOn(it, face, u, v, HALF - 0.06), spotOn(it, face, u, v, off), it.v, color, 0.6, 0.4);

/** A tab in line with a cliff, from its rim straight out to the shell. `degrees` go around from u towards v. */
export function tab(it: Cliff, degrees: number, from: number, color: Moulding["color"], wide = 0.9): Moulding {
  const n = facing(it, 1);
  const middle = scale(n, dot(it.middle, n));
  const out = add(scale(it.u, Math.cos(degrees * DEGREE)), scale(it.v, Math.sin(degrees * DEGREE)));
  const reach = Math.sqrt((SHELL_RADIUS - 0.03) ** 2 - (length(middle) + HALF) ** 2 - (wide / 2) ** 2);
  return strut(add(middle, scale(out, from)), add(middle, scale(out, reach)), n, color, wide, 2 * HALF - 0.04);
}
/** From something near the shell straight out to it. */
export const pin = (from: Vec3, color: Moulding["color"], wide = 0.55): Moulding => {
  const out = unit(from);
  return strut(from, scale(out, SHELL_RADIUS - 0.06), Math.abs(out.y) > 0.8 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }, color, wide, 0.36);
};
export const between = (from: Three, to: Three, up: Three, color: Moulding["color"], wide = 0.6): Moulding => strut(place(from), place(to), place(up), color, wide);

/** Low ribs across bare rock, as strata show. */
export const strata = (it: Cliff, face: Face, color: Moulding["color"], paths: readonly (readonly Flat[])[]): Moulding[] => paths.map((path) => fenceOn(it, face, color, path, 0.13, 0.2, HALF));
export const rivetsOn = (it: Cliff, face: Face, spots: readonly Flat[]): Moulding[] => spots.map(([u, v]) => rivet(spotOn(it, face, u, v, HALF), facing(it, face), 0.2));
export { cross, drawing };
