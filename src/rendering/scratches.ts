import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from "three";

const WIDTH = 4096;
const HEIGHT = 2048;
/** How gently a mark fades to its sides, in radians: enough to be smooth between the map's points. */
const SOFTNESS = (0.8 * Math.PI) / HEIGHT;

/**
 * Hairlines and specks from handling, mapped by longitude and latitude. Each is
 * laid out on the sphere itself, so none is stretched near the poles.
 */
export function scratchTexture(): DataTexture {
  const random = seeded(7);
  const marks = new Uint8Array(WIDTH * HEIGHT);
  // Where the map's points lie on the sphere.
  const longitudes = Array.from({ length: WIDTH }, (_, i) => ((i + 0.5) / WIDTH) * 2 * Math.PI);
  const latitudes = Array.from({ length: HEIGHT }, (_, j) => ((j + 0.5) / HEIGHT - 0.5) * Math.PI);
  const sines = Float64Array.from(longitudes, Math.sin);
  const cosines = Float64Array.from(longitudes, Math.cos);
  const heights = Float64Array.from(latitudes, Math.sin);
  const flats = Float64Array.from(latitudes, Math.cos);

  /** Lays down a short length of a line through a point, fading softly to its sides and ends. */
  const mark = (at: readonly number[], heading: readonly number[], length: number, strength: number) => {
    const [x, y, z] = at as [number, number, number];
    const row = (Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI + 0.5) * HEIGHT - 0.5;
    const column = (Math.atan2(x, z) / (2 * Math.PI) + 1) * WIDTH - 0.5;
    const reach = 3 * SOFTNESS + length;
    const rows = Math.ceil((reach / Math.PI) * HEIGHT);
    const columns = Math.min(WIDTH / 2, Math.ceil((reach / (2 * Math.PI) / Math.max(0.01, Math.hypot(x, z))) * WIDTH));
    for (let j = Math.max(0, Math.floor(row) - rows); j <= Math.min(HEIGHT - 1, row + rows); j++) {
      for (let i = Math.floor(column) - columns; i <= column + columns; i++) {
        const wrapped = ((i % WIDTH) + WIDTH) % WIDTH;
        const dx = sines[wrapped]! * flats[j]! - x;
        const dy = heights[j]! - y;
        const dz = cosines[wrapped]! * flats[j]! - z;
        const along = dx * heading[0]! + dy * heading[1]! + dz * heading[2]!;
        const beyond = Math.max(0, Math.abs(along) - length);
        const off = dx * dx + dy * dy + dz * dz - along * along + beyond * beyond;
        const value = strength * 255 * Math.exp(-off / (2 * SOFTNESS * SOFTNESS));
        const spot = j * WIDTH + wrapped;
        if (value > marks[spot]!) marks[spot] = value;
      }
    }
  };

  /** A slightly bent stroke across the sphere, fading towards its ends. */
  const stroke = (from: number[], heading: number, reach: number, strength: number) => {
    let [x, y, z] = from as [number, number, number];
    // Any direction square to the starting point, then turned by `heading`.
    const flat = Math.hypot(x, z) || 1;
    const east = [z / flat, 0, -x / flat];
    const north = [y * east[2]! - z * east[1]!, z * east[0]! - x * east[2]!, x * east[1]! - y * east[0]!];
    let d = [0, 1, 2].map((i) => Math.cos(heading) * east[i]! + Math.sin(heading) * north[i]!);
    const bend = (random() - 0.5) * 0.006;
    const step = 0.0016;
    const count = Math.ceil(reach / step);
    for (let i = 0; i < count; i++) {
      const worn = strength * Math.sin(Math.PI * ((i + 0.5) / count)) * (0.8 + 0.2 * Math.sin(i * 0.1));
      mark([x, y, z], d, step / 2, worn);
      const side = [y * d[2]! - z * d[1]!, z * d[0]! - x * d[2]!, x * d[1]! - y * d[0]!];
      d = d.map((value, k) => value + bend * side[k]! - step * [x, y, z][k]!);
      [x, y, z] = [x + step * d[0]!, y + step * d[1]!, z + step * d[2]!];
      const size = Math.hypot(x, y, z);
      [x, y, z] = [x / size, y / size, z / size];
    }
  };

  const anywhere = () => {
    const height = 2 * random() - 1;
    const angle = 2 * Math.PI * random();
    const flat = Math.sqrt(1 - height * height);
    return [flat * Math.sin(angle), height, flat * Math.cos(angle)];
  };

  for (let i = 0; i < 260; i++) {
    stroke(anywhere(), 2 * Math.PI * random(), 0.04 + 0.55 * random() ** 3, 0.1 + 0.4 * random() ** 3);
  }
  // Scuffs: a few short strokes side by side.
  for (let i = 0; i < 16; i++) {
    const place = anywhere();
    const heading = 2 * Math.PI * random();
    for (let j = 0; j < 7; j++) {
      const near = place.map((value) => value + (random() - 0.5) * 0.05);
      const size = Math.hypot(...near);
      stroke(near.map((value) => value / size), heading + (random() - 0.5) * 0.3, 0.02 + 0.06 * random(), 0.35 * random());
    }
  }
  for (let i = 0; i < 200; i++) mark(anywhere(), [0, 1, 0], 0, 0.2 + 0.4 * random());

  const texture = new DataTexture(marks, WIDTH, HEIGHT, RedFormat);
  texture.wrapS = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The same marks on every visit. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
