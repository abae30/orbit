import type { Mesh } from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { Vec3 } from "../../simulation";
import type { Piece } from "../../track";

/**
 * Which part each piece belongs to, counted from 0. A part is what looks like one thing: one
 * section, from seam to seam, in one color. What is bolted to it in steel goes with it. What
 * is of another color, or swings by itself, is a part of its own.
 */
export function partsOf(pieces: readonly Pick<Piece, "section" | "color" | "part">[]): number[] {
  const place = (it: (typeof pieces)[number]) => `${it.section}|${it.part}`;
  // The section's own ribbon comes first among its pieces.
  const main = new Map<string, string>();
  for (const it of pieces) {
    if (it.color !== "steel" && !main.has(place(it))) main.set(place(it), it.color);
  }
  // A pin that does not swing, in a section that does, may have no plastic of its own.
  const numbers = new Map<string, number>();
  return pieces.map((it) => {
    const color = it.color === "steel" ? (main.get(place(it)) ?? "steel") : it.color;
    const key = `${place(it)}|${color}`;
    if (!numbers.has(key)) numbers.set(key, numbers.size);
    return numbers.get(key)!;
  });
}

/** Neighbouring triangles of one part, in one mesh. */
export interface Run {
  mesh: number;
  part: number;
  /** In the mesh's index. */
  start: number;
  count: number;
}

/** Divides meshes into runs of triangles of the same part. */
export function runsOf(meshes: readonly Mesh[], parts: readonly number[]): Run[] {
  return meshes.flatMap(({ geometry }, mesh) => {
    const runs: Run[] = [];
    const index = geometry.index!.array;
    const piece = geometry.getAttribute("piece").array;
    for (let i = 0; i < index.length; i += 3) {
      const part = parts[piece[index[i]!]!]!;
      const last = runs.at(-1);
      if (last?.part === part) last.count += 3;
      else runs.push({ mesh, part, start: i, count: 3 });
    }
    return runs;
  });
}

/** How much of the marble a part hides. */
export interface Hiding {
  /** From 0 to 1. What is right beside the marble counts for less. */
  share: number;
  /** How far in front of the marble's middle, on average. */
  ahead: number;
}

/** Points on the marble as the player sees it, across and up, in its radii. Each stands for as much of it. */
const SAMPLES = [
  [0, 0],
  ...[0, 1, 2, 3, 4, 5].map((i) => [0.55 * Math.cos((i * Math.PI) / 3), 0.55 * Math.sin((i * Math.PI) / 3)]),
  ...Array.from({ length: 12 }, (_, i) => [0.9 * Math.cos(((i + 0.5) * Math.PI) / 6), 0.9 * Math.sin(((i + 0.5) * Math.PI) / 6)]),
].map(([x, y]) => ({
  x: x! * MARBLE_RADIUS,
  y: y! * MARBLE_RADIUS,
  /** How far the marble's surface is in front of its middle there. */
  surface: MARBLE_RADIUS * Math.sqrt(1 - x! ** 2 - y! ** 2),
}));
/**
 * What is this near, in front of the marble's middle, counts for half, rising to all: the lip
 * beside the marble may cover a good deal of it before its whole lane need fade.
 */
const BESIDE = { half: 0.9, all: 1.6 };
const CHUNK = 24;

/**
 * Measures how much of the marble each part hides, by looking from the eye at spots spread
 * over the marble. The eye and the marble are in the room; world matrices must be up to date.
 */
export function createLookout(meshes: readonly Mesh[], runs: readonly Run[], count: number) {
  // Balls around few triangles each, so that most of the track is passed over at once.
  const chunks = meshes.map((mesh, m) => {
    const own: { part: number; start: number; end: number }[] = [];
    for (const run of runs) {
      if (run.mesh !== m) continue;
      for (let start = run.start; start < run.start + run.count; start += CHUNK * 3) {
        own.push({ part: run.part, start, end: Math.min(run.start + run.count, start + CHUNK * 3) });
      }
    }
    const position = mesh.geometry.getAttribute("position").array;
    const index = mesh.geometry.index!.array;
    const balls = new Float32Array(own.length * 4);
    own.forEach(({ start, end }, i) => {
      const low = [Infinity, Infinity, Infinity];
      const high = [-Infinity, -Infinity, -Infinity];
      for (let k = start; k < end; k++) {
        for (let axis = 0; axis < 3; axis++) {
          const value = position[index[k]! * 3 + axis]!;
          low[axis] = Math.min(low[axis]!, value);
          high[axis] = Math.max(high[axis]!, value);
        }
      }
      for (let axis = 0; axis < 3; axis++) balls[i * 4 + axis] = (low[axis]! + high[axis]!) / 2;
      balls[i * 4 + 3] = Math.hypot(high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!) / 2;
    });
    return { own, balls, position, index };
  });
  /** For each part and sample, how far in front the furthest triangle is, or 0. */
  const ahead = new Float32Array(count * SAMPLES.length);
  const result: Hiding[] = Array.from({ length: count }, () => ({ share: 0, ahead: 0 }));
  /** The three corners in turn: across and up where the line of sight meets the marble's plane, and one over the distance. */
  const x = [0, 0, 0];
  const y = [0, 0, 0];
  const near = [0, 0, 0];

  return function look(eye: Vec3, marble: Vec3): readonly Hiding[] {
    ahead.fill(0);
    meshes.forEach((mesh, m) => {
      const { own, balls, position, index } = chunks[m]!;
      const from = toOwn(mesh, eye);
      const to = toOwn(mesh, marble);
      const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const sx = (to.x - from.x) / far;
      const sy = (to.y - from.y) / far;
      const sz = (to.z - from.z) / far;
      // Any two directions square to the line of sight, taken from the axis it is furthest from.
      const flat = Math.abs(sy) < 0.7;
      const length = flat ? Math.hypot(sx, sz) : Math.hypot(sx, sy);
      const rx = flat ? sz / length : sy / length;
      const ry = flat ? 0 : -sx / length;
      const rz = flat ? -sx / length : 0;
      const ux = sy * rz - sz * ry;
      const uy = sz * rx - sx * rz;
      const uz = sx * ry - sy * rx;
      for (let c = 0; c < own.length; c++) {
        const bx = balls[c * 4]! - from.x;
        const by = balls[c * 4 + 1]! - from.y;
        const bz = balls[c * 4 + 2]! - from.z;
        const radius = balls[c * 4 + 3]!;
        const along = bx * sx + by * sy + bz * sz;
        if (along - radius > far) continue;
        const reach = radius + MARBLE_RADIUS;
        if (bx * bx + by * by + bz * bz - along * along > reach * reach) continue;
        const { part, start, end } = own[c]!;
        for (let k = start; k < end; k += 3) {
          for (let j = 0; j < 3; j++) {
            const at = index[k + j]! * 3;
            const px = position[at]! - from.x;
            const py = position[at + 1]! - from.y;
            const pz = position[at + 2]! - from.z;
            near[j] = 1 / (px * sx + py * sy + pz * sz);
            x[j] = (px * rx + py * ry + pz * rz) * far * near[j]!;
            y[j] = (px * ux + py * uy + pz * uz) * far * near[j]!;
          }
          const [ax, bx_, cx] = x as [number, number, number];
          const [ay, by_, cy] = y as [number, number, number];
          if (Math.min(ax, bx_, cx) > MARBLE_RADIUS || Math.max(ax, bx_, cx) < -MARBLE_RADIUS) continue;
          if (Math.min(ay, by_, cy) > MARBLE_RADIUS || Math.max(ay, by_, cy) < -MARBLE_RADIUS) continue;
          const area = (bx_ - ax) * (cy - ay) - (cx - ax) * (by_ - ay);
          if (area === 0) continue;
          for (let s = 0; s < SAMPLES.length; s++) {
            const sample = SAMPLES[s]!;
            const v = ((sample.x - ax) * (cy - ay) - (cx - ax) * (sample.y - ay)) / area;
            const w = ((bx_ - ax) * (sample.y - ay) - (sample.x - ax) * (by_ - ay)) / area;
            if (v < 0 || w < 0 || v + w > 1) continue;
            const front = far - 1 / (near[0]! * (1 - v - w) + near[1]! * v + near[2]! * w);
            const slot = part * SAMPLES.length + s;
            if (front > sample.surface && front > ahead[slot]!) ahead[slot] = front;
          }
        }
      }
    });
    for (let part = 0; part < count; part++) {
      let share = 0;
      let sum = 0;
      let hits = 0;
      for (let s = 0; s < SAMPLES.length; s++) {
        const front = ahead[part * SAMPLES.length + s]!;
        if (front === 0) continue;
        hits++;
        sum += front;
        share += 0.5 + 0.5 * Math.min(1, Math.max(0, (front - BESIDE.half) / (BESIDE.all - BESIDE.half)));
      }
      result[part]!.share = share / SAMPLES.length;
      if (hits > 0) result[part]!.ahead = sum / hits;
    }
    return result;
  };
}

/** A place in the room, in a mesh's own axes. The mesh is turned and moved, never stretched. */
function toOwn({ matrixWorld: { elements: e } }: Mesh, at: Vec3): Vec3 {
  const x = at.x - e[12]!;
  const y = at.y - e[13]!;
  const z = at.z - e[14]!;
  return {
    x: x * e[0]! + y * e[1]! + z * e[2]!,
    y: x * e[4]! + y * e[5]! + z * e[6]!,
    z: x * e[8]! + y * e[9]! + z * e[10]!,
  };
}

/** Share of the marble a part must hide to begin to fade, and the least with which it stays so. */
const HIDES = { from: 0.3, until: 0.1 };
/** Once several parts together hide this much, each of them fades that hides any at all to speak of. */
const TOGETHER = 0.5;
/** Seconds to fade, and to turn solid again. */
const FADE = { in: 0.22, out: 0.4 };

/** Eases each part between solid, 0, and faded, 1. */
export function createFades(count: number) {
  const faded: boolean[] = Array.from({ length: count }, () => false);
  const way = new Float32Array(count);
  return {
    way,
    update(hiding: readonly Hiding[], elapsed: number) {
      const all = hiding.reduce((sum, { share }) => sum + share, 0);
      hiding.forEach(({ share }, part) => {
        faded[part] = share > (faded[part] || all > TOGETHER ? HIDES.until : HIDES.from);
        way[part] = Math.min(1, Math.max(0, way[part]! + (faded[part] ? elapsed / FADE.in : -elapsed / FADE.out)));
      });
    },
  };
}

/** How much of the marble's own light should come through one part, and at least through however many. */
const THROUGH = { one: 0.38, each: 0.75, least: 0.16 };

/** How solid each faded part looks, with `layers` of them, which need not be whole, one before the other. */
export function solidity(layers: number): number {
  const n = Math.max(1, layers);
  return 1 - Math.max(THROUGH.least, THROUGH.one * THROUGH.each ** (n - 1)) ** (1 / n);
}

/** From this share of its fading on, more shows of what is behind a part's nearest surface. By the end it is all, this deep. */
const DEEPER = { from: 0.3, all: 20 };

/** How far behind a part's nearest surface one sees the rest of it and other faded parts, in centimetres. */
export function depthSeen(way: number): number {
  return DEEPER.all * Math.max(0, (way - DEEPER.from) / (1 - DEEPER.from)) ** 3;
}

/** Centimetres by which one part must be nearer than another before the two change places. */
const CLEARLY = 1.5;

/**
 * Puts parts in order, the furthest from the eye first. Two that both show clear change places only
 * once one is clearly the nearer, for their colors mix a little differently then.
 */
export function sortParts(order: number[], way: ArrayLike<number>, ahead: ArrayLike<number>) {
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0; j--) {
      const [a, b] = [order[j - 1]!, order[j]!];
      const margin = way[a]! > 0.05 && way[b]! > 0.05 ? CLEARLY : 0;
      if (ahead[a]! - ahead[b]! <= margin) break;
      order[j - 1] = b;
      order[j] = a;
    }
  }
}
