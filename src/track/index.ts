import { MARBLE_RADIUS } from "../dimensions";
import {
  type Pose,
  type Quat,
  type Vec3,
  add,
  dot,
  length,
  lerp,
  rotate,
  scale,
  seenFrom,
  subtract,
} from "../simulation/vector";
import { type Ring, type Station, OUTLINE_POINTS, cap, place, sweep, turned, wall } from "./ribbon";

export type { Station } from "./ribbon";

export type TrackColor = "coral" | "teal" | "marigold" | "off-white";

/** One stretch of the track. Positions are in centimetres, in the maze ball's own axes. */
export interface Section {
  name: string;
  color: TrackColor;
  /** How many steps it covers, sharing its length equally. */
  steps: number;
  /**
   * Where its ribbon runs. A section that starts at the previous one's last
   * station continues the same ribbon; one that starts elsewhere leaves a gap.
   */
  stations: readonly Station[];
  /**
   * Makes the section a moving part: a ribbon of its own that swings freely about
   * this hinge, pushed only by gravity and the marble. Its stations describe the
   * pose it starts in. Leave room for it to swing: it passes through fixed track.
   */
  hinge?: Hinge;
  /** Marks the cup that ends the track. The marble finishes by settling in it. */
  finish?: boolean;
}

export interface Hinge {
  at: Vec3;
  /** The line it turns about. Angles follow the right-hand rule. */
  axis: Vec3;
  /** The furthest it swings each way from its starting pose, in radians. Unlimited if left out. */
  limits?: readonly [min: number, max: number];
}

export interface Track {
  /** Where the marble's centre rests at the start, in the maze ball's own axes. */
  start: Vec3;
  /** How the maze ball is turned when play begins. Defaults to its own axes lying along the screen's. */
  opening?: Quat;
  /** In playing order. Steps are numbered from 1 through the whole list. */
  sections: readonly Section[];
}

export interface Mesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** A short length of track, drawn separately so that it can fade by itself. */
export interface Piece extends Mesh {
  section: string;
  color: TrackColor;
  step: number;
  /** Which of the track's moving parts it belongs to, if any, as an index. */
  part: number | null;
  normals: Float32Array;
}

/** A spot on the running surface, below a marble. */
export interface Spot {
  step: number;
  /** Whether it is in the finish cup. */
  finish: boolean;
  /** Centimetres travelled along the running surface from the first section's start. */
  travelled: number;
  /** Space between the marble and the surface: near zero when touching. */
  gap: number;
  /** The middle of the running surface here, and how it lies. */
  at: Vec3;
  heading: Vec3;
  up: Vec3;
}

/** A section on a hinge. Its shape is in the maze ball's axes, in its starting pose. */
export interface MovingPart {
  hinge: Hinge;
  solid: Mesh;
}

export interface BuiltTrack {
  /** Everything fixed that the marble can touch, as one closed mesh without internal seams. */
  solid: Mesh;
  /** The hinged sections, in playing order. */
  parts: MovingPart[];
  /** The same surface, divided for drawing. */
  pieces: Piece[];
  /**
   * The nearest running surface close beneath a marble centred here, if there is
   * one. `parts` says how each moving part has moved from its starting pose, in the
   * maze ball's axes, as the simulation reports it; left out, they are where they start.
   */
  below(marble: Vec3, parts?: readonly Pose[]): Spot | null;
}

/** How far from the middle of the running surface to look for a marble. */
const REACH = 3;
/** Longest a drawn piece may be. */
const PIECE_LENGTH = 1.6;

interface Slice {
  ring: Ring;
  step: number;
  section: Section;
  travelled: number;
}

/** A pair of neighbouring slices and the ribbon between them. */
interface Link {
  from: Slice;
  to: Slice;
  startsRibbon: boolean;
  endsRibbon: boolean;
  part: number | null;
}

/** Works out every shape of a track from its one description. */
export function buildTrack(sections: readonly Section[]): BuiltTrack {
  const links = linkUp(sections);
  const fixed = links.filter(({ part }) => part === null);
  const hinges = sections.flatMap(({ hinge }) => hinge ?? []);
  const moving = hinges.map((_, i) => links.filter(({ part }) => part === i));
  return {
    solid: solidMesh(fixed),
    parts: hinges.map((hinge, i) => ({ hinge, solid: solidMesh(moving[i]!) })),
    pieces: divide(links).map(drawnPiece),
    below(marble, parts) {
      let best = findBelow(fixed, marble);
      moving.forEach((links, i) => {
        const pose = parts?.[i];
        const spot = findBelow(links, pose ? seenFrom(pose, marble) : marble);
        if (!spot || (best && best.gap <= spot.gap)) return;
        best = pose ? carried(spot, pose) : spot;
      });
      return best;
    },
  };
}

function linkUp(sections: readonly Section[]): Link[] {
  const links: Link[] = [];
  let step = 1;
  let travelled = 0;
  let previousEnd: Vec3 | undefined;
  let parts = 0;
  for (const section of sections) {
    const rings = sweep(section.stations);
    const spans = rings.slice(1).map((ring, i) => length(subtract(ring.at, rings[i]!.at)));
    const total = spans.reduce((sum, span) => sum + span, 0);
    const start = travelled;
    const slice = (ring: Ring): Slice => {
      const share = Math.floor(((travelled - start) / total) * section.steps);
      return { ring, section, travelled, step: step + Math.min(section.steps - 1, share) };
    };

    const first = section.stations[0]?.at;
    const part = section.hinge ? parts++ : null;
    const joined = !section.hinge && first && previousEnd && length(subtract(first, previousEnd)) < 1e-6;
    if (joined) links.at(-1)!.endsRibbon = false;
    let from = rings[0] && slice(rings[0]);
    rings.slice(1).forEach((ring, i) => {
      travelled += spans[i]!;
      const to = slice(ring);
      links.push({
        from: from!,
        to,
        startsRibbon: i === 0 && !joined,
        endsRibbon: i === spans.length - 1,
        part,
      });
      from = to;
    });
    step += section.steps;
    // Nothing joins on to a moving part.
    previousEnd = section.hinge ? undefined : (section.stations.at(-1)?.at ?? previousEnd);
  }
  return links;
}

function solidMesh(links: readonly Link[]): Mesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const addRing = ({ ring }: Slice) => {
    for (const point of ring.outline) vertices.push(...Object.values(place(ring, point)));
    return vertices.length / 3 - OUTLINE_POINTS;
  };
  let first = 0;
  for (const link of links) {
    if (link.startsRibbon) {
      first = addRing(link.from);
      indices.push(...cap(first, "start"));
    }
    const second = addRing(link.to);
    indices.push(...wall(first, second));
    if (link.endsRibbon) indices.push(...cap(second, "finish"));
    first = second;
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

/** Groups links into short runs that never cross a step, a section or a gap. */
function divide(links: readonly Link[]): Link[][] {
  const runs: Link[][] = [];
  for (const link of links) {
    const run = runs.at(-1);
    const head = run?.[0];
    if (
      head &&
      !link.startsRibbon &&
      head.from.section === link.from.section &&
      head.from.step === link.from.step &&
      link.to.travelled - head.from.travelled <= PIECE_LENGTH
    ) {
      run.push(link);
    } else runs.push([link]);
  }
  return runs;
}

function drawnPiece(links: Link[]): Piece {
  const vertices: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const addRing = ({ ring }: Slice, flat?: Vec3) => {
    for (const point of ring.outline) {
      vertices.push(...Object.values(place(ring, point)));
      normals.push(...Object.values(flat ?? turned(ring, point.normal)));
    }
    return vertices.length / 3 - OUTLINE_POINTS;
  };
  const head = links[0]!;
  const tail = links.at(-1)!;
  let first = addRing(head.from);
  for (const link of links) {
    const second = addRing(link.to);
    indices.push(...wall(first, second));
    first = second;
  }
  // Closed at both ends, even where it joins the next: that one may have faded.
  indices.push(...cap(addRing(head.from, scale(head.from.ring.heading, -1)), "start"));
  indices.push(...cap(addRing(tail.to, tail.to.ring.heading), "finish"));
  return {
    section: head.from.section.name,
    color: head.from.section.color,
    step: head.from.step,
    part: head.part,
    vertices: new Float32Array(vertices),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
  };
}

/** A spot on a moving part, taken along with it. */
function carried(spot: Spot, { position, orientation }: Pose): Spot {
  return {
    ...spot,
    at: add(rotate(orientation, spot.at), position),
    heading: rotate(orientation, spot.heading),
    up: rotate(orientation, spot.up),
  };
}

function findBelow(links: readonly Link[], marble: Vec3): Spot | null {
  let best: Spot | null = null;
  for (const { from, to } of links) {
    const a = from.ring;
    const b = to.ring;
    const offset = subtract(marble, a.at);
    if (length(offset) > REACH) continue;
    // Between the two slices, allowing for them not being parallel.
    const past = dot(offset, a.heading);
    const short = -dot(subtract(marble, b.at), b.heading);
    if (past < -1e-6 || short < -1e-6) continue;
    const t = past + short < 1e-9 ? 0 : past / (past + short);
    const at = lerp(a.at, b.at, t);
    const up = lerp(a.up, b.up, t);
    const right = lerp(a.right, b.right, t);
    const x = dot(subtract(marble, at), right);
    const y = dot(subtract(marble, at), up);
    const surface = a.surface.map((p, i) => {
      const q = b.surface[i]!;
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    });
    if (Math.abs(x) > surface.at(-1)!.x || y < 0) continue;
    let nearest = Infinity;
    for (let i = 0; i + 1 < surface.length; i++) {
      const p = surface[i]!;
      const q = surface[i + 1]!;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const s = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(x - p.x - s * dx, y - p.y - s * dy));
    }
    const gap = nearest - MARBLE_RADIUS;
    if (best && best.gap <= gap) continue;
    best = {
      step: from.step,
      finish: from.section.finish ?? false,
      travelled: from.travelled + (to.travelled - from.travelled) * t,
      gap,
      at,
      heading: lerp(a.heading, b.heading, t),
      up,
    };
  }
  return best;
}

/** The marble's centre when it sits on the middle of the surface at a station. */
export function restingOn(station: Station): Vec3 {
  return add(station.at, scale(station.up, MARBLE_RADIUS));
}
