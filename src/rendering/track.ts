import { BufferAttribute, BufferGeometry, Color, Group, Mesh } from "three";
import type { Pose, Vec3 } from "../simulation";
import { type Piece, type Track, buildTrack } from "../track";
import { lightBetween } from "./bounce";
import { createPlastic, createSurroundings } from "./plastic";

const COLORS: Record<Piece["color"], number> = {
  coral: 0xee6651,
  teal: 0x12948f,
  marigold: 0xf2a117,
  "off-white": 0xf1ebdf,
  steel: 0xb9b8b5,
};
const INK = { pale: new Color(0xfbf6ea), dark: new Color(0x2a4a50) };

export interface TrackModel {
  group: Group;
  /** Place the moving parts, as the simulation's state gives them. */
  move(parts: readonly Pose[]): void;
  /** Say where in the room the marble is, for it shades what it lies on. */
  shadeNear(marble: Vec3): void;
  setShadowSamples(count: number): void;
}

export function createTrackModel(track: Track): TrackModel {
  const group = new Group();
  const built = buildTrack(track.sections);
  const parts = built.parts.map(() => new Group());
  if (parts.length > 0) group.add(...parts);
  const surroundings = createSurroundings();
  const colors = built.pieces.map((piece) => new Color(COLORS[piece.color]));
  const seen = lightBetween(built.pieces.map((shape, i) => ({ shape, color: colors[i]! })));
  const material = createPlastic(
    surroundings,
    built.pieces.map((piece, i) => ({
      color: colors[i]!,
      number: piece.number && { ...piece.number, ink: piece.color === "off-white" ? INK.dark : INK.pale },
      ...extent(piece.strip, 4, 1),
      seams: piece.seams,
      metal: piece.color === "steel",
    })),
  );
  for (const [key, indices] of neighbourhoods(built.pieces)) {
    const mesh = new Mesh(merged(indices.map((i) => ({ piece: built.pieces[i]!, seen: seen[i]!, index: i }))), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `track around ${key}`;
    onlyThroughTheShell(mesh);
    const { part } = built.pieces[indices[0]!]!;
    (part === null ? group : parts[part]!).add(mesh);
  }
  return {
    group,
    move(poses) {
      poses.forEach(({ position, orientation }, i) => {
        parts[i]!.position.copy(position);
        parts[i]!.quaternion.copy(orientation);
      });
    },
    shadeNear(marble) {
      surroundings.marble.value.copy(marble);
    },
    setShadowSamples(count) {
      surroundings.shadowSamples.value = count;
    },
  };
}

/** Width in centimetres of the regions whose pieces are drawn as one mesh. */
const REGION = 7;

/**
 * Pieces to draw together, by index: each moving part, and what is fixed in each
 * region. One mesh for everything would take the fewest calls, but then all of it
 * would be drawn for each of the six sides that the marble reflects, and close up.
 */
function neighbourhoods(pieces: readonly Piece[]): Map<string, number[]> {
  const regions = new Map<string, number[]>();
  pieces.forEach(({ part, vertices }, i) => {
    const middle = [0, 1, 2].map((axis) => {
      const { from, to } = extent(vertices, 3, axis);
      return Math.round((from + to) / 2 / REGION);
    });
    const key = part === null ? middle.join() : `part ${part}`;
    regions.set(key, [...(regions.get(key) ?? []), i]);
  });
  return regions;
}

/** The least and most of one number out of every few. */
function extent(values: ArrayLike<number>, every: number, which: number) {
  let [from, to] = [Infinity, -Infinity];
  for (let i = which; i < values.length; i += every) {
    from = Math.min(from, values[i]!);
    to = Math.max(to, values[i]!);
  }
  return { from, to };
}

/** Several pieces as one geometry, every vertex knowing which piece it belongs to. */
function merged(pieces: readonly { piece: Piece; seen: Float32Array; index: number }[]): BufferGeometry {
  const count = pieces.reduce((sum, { piece }) => sum + piece.vertices.length / 3, 0);
  const all = { position: 3, normal: 3, strip: 4, seen: 4, piece: 1 };
  const values = Object.fromEntries(Object.entries(all).map(([name, size]) => [name, new Float32Array(count * size)]));
  const indices = new Uint32Array(pieces.reduce((sum, { piece }) => sum + piece.indices.length, 0));
  let vertex = 0;
  let used = 0;
  for (const { piece, seen, index } of pieces) {
    values.position!.set(piece.vertices, vertex * 3);
    values.normal!.set(piece.normals, vertex * 3);
    values.strip!.set(piece.strip, vertex * 4);
    values.seen!.set(seen, vertex * 4);
    const next = vertex + piece.vertices.length / 3;
    values.piece!.fill(index, vertex, next);
    for (const i of piece.indices) indices[used++] = i + vertex;
    vertex = next;
  }
  const geometry = new BufferGeometry();
  for (const [name, size] of Object.entries(all)) {
    geometry.setAttribute(name, new BufferAttribute(values[name]!, size));
  }
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
}

/**
 * Leaves a mesh out of the last pass, straight onto the canvas. The shell's near side
 * covers it there with its own picture of everything inside, taken from an earlier
 * pass, so all that work would never be seen.
 */
function onlyThroughTheShell(mesh: Mesh) {
  mesh.onBeforeRender = (renderer) => {
    if (renderer.getRenderTarget() === null) mesh.geometry.setDrawRange(0, 0);
  };
  mesh.onAfterRender = () => mesh.geometry.setDrawRange(0, Infinity);
}
