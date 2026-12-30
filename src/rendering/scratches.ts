import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from "three";

const WIDTH = 4096;
const HEIGHT = 2048;

/**
 * Hairlines and specks from handling, mapped by longitude and latitude. Each is
 * laid out on the sphere itself, so none is stretched near the poles.
 */
export function scratchTexture(): DataTexture {
  const random = seeded(7);
  const marks = new Uint8Array(WIDTH * HEIGHT);

  const mark = (longitude: number, latitude: number, strength: number) => {
    const y = (latitude / Math.PI + 0.5) * HEIGHT;
    const x = (longitude / (2 * Math.PI)) * WIDTH;
    const spread = Math.min(WIDTH / 2, 1 / Math.max(0.01, Math.cos(latitude)));
    const row = Math.floor(y);
    if (row < 0 || row >= HEIGHT) return;
    for (let i = Math.floor(x - spread / 2); i <= x + spread / 2; i++) {
      const at = row * WIDTH + (((i % WIDTH) + WIDTH) % WIDTH);
      marks[at] = Math.max(marks[at]!, strength * 255);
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
    const bend = (random() - 0.5) * 0.003;
    const step = 0.0008;
    const count = Math.ceil(reach / step);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const worn = strength * Math.sin(Math.PI * t) ** 0.5 * (0.75 + 0.25 * Math.sin(i * 0.05));
      mark(Math.atan2(x, z) + 2 * Math.PI, Math.asin(Math.max(-1, Math.min(1, y))), worn);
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
  for (let i = 0; i < 260; i++) stroke(anywhere(), 0, 0.0016, 0.3 + 0.5 * random());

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
