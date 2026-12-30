import { MARBLE_RADIUS } from "../dimensions";
import { type OutlinePoint, type Point, type Ring, OUTLINE_POINTS, place } from "./ribbon";

/**
 * Two parallel round rods that the marble rolls between. The section's stations
 * give the line along which the marble's lowest point travels, so the marble goes
 * straight on from a ribbon's middle to there. Their width and rim mean nothing.
 */
export interface Rods {
  kind: "rods";
  /** Between the middles of the two rods. */
  apart: number;
  radius: number;
}

/** How far the rods' middles are above the marble's lowest point. Usually a hair below it. */
function height({ apart, radius }: Rods): number {
  return MARBLE_RADIUS - Math.sqrt((MARBLE_RADIUS + radius) ** 2 - (apart / 2) ** 2);
}

/** Makes the running surface of a slice that of the rods, for telling where the marble is. */
export function runningOnRods(ring: Ring, rods: Rods): Ring {
  const { apart, radius } = rods;
  const y = height(rods);
  const count = (ring.surface.length - 1) / 2;
  const over = (side: number) =>
    Array.from({ length: count }, (_, i): Point => {
      const angle = Math.PI * (1 - i / (count - 1));
      return { x: (side * apart) / 2 + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
    });
  // Between them there is nothing, so that is put out of the marble's reach.
  return { ...ring, surface: [...over(-1), { x: 0, y: y - 2 * radius }, ...over(1)] };
}

/** The slices of each rod. */
export function twoRods(rings: readonly Ring[], rods: Rods): Ring[][] {
  const { apart, radius } = rods;
  const outline = Array.from({ length: OUTLINE_POINTS }, (_, i): OutlinePoint => {
    // A ribbon's outline has the middle of its running surface at 8, and so does this.
    const angle = Math.PI / 2 - ((i - 8) / OUTLINE_POINTS) * 2 * Math.PI;
    const normal = { x: Math.cos(angle), y: Math.sin(angle) };
    return { x: radius * normal.x, y: radius * normal.y, normal, side: normal.y };
  });
  return [-1, 1].map((side) =>
    rings.map((ring) => ({
      ...ring,
      at: place(ring, { x: (side * apart) / 2, y: height(rods) }),
      outline,
      surface: outline.slice(0, ring.surface.length),
      thickness: 2 * radius,
    })),
  );
}
