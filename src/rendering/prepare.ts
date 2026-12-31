import { Color } from "three";
import { type Piece, type Track, buildTrack } from "../track";
import { lightBetween } from "./bounce";

export const COLORS: Record<Piece["color"], number> = {
  coral: 0xee6651,
  teal: 0x12948f,
  marigold: 0xf2a117,
  "off-white": 0xf1ebdf,
  yellow: 0xffd050,
  orange: 0xff8024,
  lime: 0xb4dc2e,
  purple: 0x3f2391,
  steel: 0xb9b8b5,
};

/** Numbers for each vertex, by the name of the attribute. */
export const SIZES = { position: 3, normal: 3, strip: 4, seen: 4, piece: 1 };

/** What is drawn as one mesh. */
export interface Region {
  key: string;
  /** The moving part that it is, if any, as an index. */
  part: number | null;
  values: Record<string, Float32Array>;
  indices: Uint32Array;
}

/**
 * All that is worked out about a track before it can be drawn, which takes a while. Plain
 * data, so that another thread can do it while this one goes on drawing.
 */
export interface PreparedTrack {
  /** How many moving parts it has. */
  parts: number;
  pieces: (Pick<Piece, "section" | "color" | "part" | "number" | "seams"> & { from: number; to: number })[];
  regions: Region[];
}

export function prepareTrack(track: Track): PreparedTrack {
  const { pieces, parts } = buildTrack(track.sections);
  const seen = lightBetween(pieces.map((shape) => ({ shape, color: new Color(COLORS[shape.color]) })));
  return {
    parts: parts.length,
    pieces: pieces.map(({ section, color, part, number, seams, strip }) => ({ section, color, part, number, seams, ...extent(strip, 4, 1) })),
    regions: [...neighbourhoods(pieces)].map(([key, indices]) => ({
      key,
      part: pieces[indices[0]!]!.part,
      ...merged(indices.map((index) => ({ piece: pieces[index]!, seen: seen[index]!, index }))),
    })),
  };
}

/** What of it to hand over to another thread without copying. */
export function buffersOf({ regions }: PreparedTrack): ArrayBufferLike[] {
  return regions.flatMap(({ values, indices }) => [...Object.values(values), indices].map(({ buffer }) => buffer));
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

/** Several pieces as one, every vertex knowing which piece it belongs to. */
function merged(pieces: readonly { piece: Piece; seen: Float32Array; index: number }[]): Pick<Region, "values" | "indices"> {
  const count = pieces.reduce((sum, { piece }) => sum + piece.vertices.length / 3, 0);
  const values: Region["values"] = Object.fromEntries(Object.entries(SIZES).map(([name, size]) => [name, new Float32Array(count * size)]));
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
  return { values, indices };
}
