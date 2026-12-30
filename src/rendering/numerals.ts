import { DataTexture, LinearFilter, RedFormat } from "three";

/** Width of a digit's cell, as a share of its height. */
export const CELL_WIDTH = 0.8;
/** Empty space above and below a digit in its cell, as a share of the cell's height. */
export const MARGIN = 0.12;
/** Distances are stored from 0 to 1 for this far outside to this far inside a stroke, in digit heights. */
export const SPREAD = 0.12;

const CELL = { width: 64, height: 80 };
/** Half the width of a stroke, for a digit of height 1. */
const HALF_STROKE = 0.082;

type Path = [number, number][];

/** An arc by its middle, radii and angles in degrees, anticlockwise from the right. */
function arc(x: number, y: number, rx: number, ry: number, from: number, to: number): Path {
  const count = Math.ceil(Math.abs(to - from) / 12);
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / count) * Math.PI) / 180;
    return [x + rx * Math.cos(angle), y + ry * Math.sin(angle)];
  });
}

/**
 * The digits, drawn for this toy as single round-ended strokes that curl like its
 * track: 6 and 9 are spirals. Each is about 0.6 wide and 1 high, its foot at 0.
 */
const DIGITS: Path[][] = [
  [arc(0.3, 0.5, 0.25, 0.42, 0, 360)],
  [[[0.12, 0.72], [0.34, 0.92], [0.34, 0.08]]],
  [[...arc(0.3, 0.68, 0.23, 0.24, 165, -35), [0.08, 0.08], [0.55, 0.08]]],
  [[...arc(0.28, 0.71, 0.2, 0.21, 150, -80), ...arc(0.28, 0.29, 0.24, 0.21, 80, -150)]],
  [[[0.34, 0.92], [0.05, 0.31], [0.57, 0.31]], [[0.41, 0.6], [0.41, 0.08]]],
  [[[0.5, 0.92], [0.15, 0.92], [0.11, 0.53], ...arc(0.28, 0.33, 0.25, 0.25, 118, -145)]],
  [[...arc(0.55, 0.32, 0.5, 0.6, 105, 180), ...arc(0.3, 0.32, 0.25, 0.24, 180, 500)]],
  [[[0.07, 0.92], [0.54, 0.92], [0.4, 0.6], [0.26, 0.08]]],
  [arc(0.3, 0.71, 0.19, 0.21, 0, 360), arc(0.3, 0.29, 0.24, 0.21, 0, 360)],
  [[...arc(0.05, 0.68, 0.5, 0.6, -75, 0), ...arc(0.3, 0.68, 0.25, 0.24, 0, 320)]],
];

/**
 * All ten digits side by side, as distances to the edge of the stroke, so that
 * they stay crisp however near they are seen.
 */
export function digitTexture(): DataTexture {
  const { width, height } = CELL;
  const across = width * DIGITS.length;
  const pixels = new Uint8Array(across * height);
  const perPixel = 1 / (height * (1 - 2 * MARGIN));
  DIGITS.forEach((paths, digit) => {
    const points = paths.flat();
    const left = Math.min(...points.map(([x]) => x));
    const right = Math.max(...points.map(([x]) => x));
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const x = (column + 0.5 - width / 2) * perPixel + (left + right) / 2;
        const y = (row + 0.5 - MARGIN * height) * perPixel;
        const inside = HALF_STROKE - toPaths(paths, x, y);
        const stored = Math.min(1, Math.max(0, inside / (2 * SPREAD) + 0.5));
        pixels[row * across + digit * width + column] = stored * 255;
      }
    }
  });
  const texture = new DataTexture(pixels, across, height, RedFormat);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function toPaths(paths: readonly Path[], x: number, y: number): number {
  let nearest = Infinity;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1]!;
      const [bx, by] = path[i]!;
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
  }
  return nearest;
}
