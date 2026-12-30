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
import { type OutlinePoint, type Ring, type Station, between, sweep, swollen } from "./ribbon";
import {
  type Mesh,
  type Placed,
  type Shape,
  CORNER,
  drawnRibbon,
  footed,
  openBand,
  rounded,
  solidRibbon,
  together,
  tongued,
  turnedSolid,
} from "./shapes";

export type { Station } from "./ribbon";
export type { Mesh } from "./shapes";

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
  /** Its ribbon starts as a tongue that lies against the shell, with a round tip instead of a square end. */
  tongue?: boolean;
  /** What holds it in the shell. They are solid to the marble but no part of the route. */
  supports?: readonly Support[];
  /** Marks the cup that ends the track. The marble finishes by settling in it. */
  finish?: boolean;
}

/** A ribbon that holds up a section. Its ends are not rounded, so sink them into something. */
export interface Support {
  stations: readonly Station[];
  /** The station of its section that it holds. A clasp goes around the track there. */
  grips?: Station;
  /** How much of its start lies hidden inside the track, in centimetres. Defaults to none. */
  sunk?: number;
  /** Whether it stands on the shell, on a moulded foot. */
  stands?: boolean;
}

export interface Hinge {
  at: Vec3;
  /** The line it turns about. Angles follow the right-hand rule. */
  axis: Vec3;
  /** The furthest it swings each way from its starting pose, in radians. Unlimited if left out. */
  limits?: readonly [min: number, max: number];
  /**
   * Shows what it turns on: on each side, a round boss on the section from `from`
   * centimetres off the hinge's middle, and a steel pin from it out to `to`.
   */
  axle?: { from: number; to: number };
}

export interface Track {
  /** Where the marble's centre rests at the start, in the maze ball's own axes. */
  start: Vec3;
  /** How the maze ball is turned when play begins. Defaults to its own axes lying along the screen's. */
  opening?: Quat;
  /** In playing order. Steps are numbered from 1 through the whole list. */
  sections: readonly Section[];
}

/** A short length of track, or something that holds it, drawn as one mesh. */
export interface Piece extends Shape {
  section: string;
  /** What it is, unless it is a length of the track itself. */
  fitting: "joint" | "support" | "axle" | null;
  color: TrackColor | "steel";
  step: number;
  /** Which of the track's moving parts it belongs to, if any, as an index. */
  part: number | null;
  /** The number of its step, where it reaches near enough to show some of it. */
  number: StepNumber | null;
  /** Whether it meets another section's ribbon at its start and at its end. */
  seams: readonly [start: boolean, end: boolean];
}

/** A number on the running surface, read with the track's direction going to the right. */
export interface StepNumber {
  value: number;
  /** Where its middle is, by the `strip` coordinate along the track. */
  along: number;
  /** Its height, across the track. */
  size: number;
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
  /** Everything fixed that the marble can touch. The route in it has no internal seams. */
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
/** From the start of a step to the middle of its number. */
const NUMBER_AT = 1;
/** Most of a number's height, and the most of the track's width that it takes up. */
const NUMBER_SIZE = { most: 1.05, share: 0.56 };

/** Where two sections meet, the second reaches back around the first like a socket. */
const JOINT = { before: 0.42, after: 0.3, thickness: 0.075 };
/** The band by which a support holds the track. */
const CLASP = { before: 0.3, after: 0.3, thickness: 0.085 };
/** Least distance between a support's slices. */
const SUPPORT_SPACING = 0.15;
const PIN_RADIUS = 0.13;
const BOSS_RADIUS = 0.25;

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

  const pieces: Piece[] = [];
  const fittings: { part: number | null; solid: Mesh }[] = [];
  for (const section of sections) {
    const own = links.filter(({ from }) => from.section === section);
    if (own.length === 0) continue;
    pieces.push(...drawnTrack(own));
    for (const { solid, ...piece } of fittingsOf(section, own, fixed)) {
      pieces.push(...piece.drawn);
      fittings.push({ part: piece.part, solid });
    }
  }
  const solidMesh = (links: readonly Link[], part: number | null) =>
    together([
      ...ribbons(links).map((ribbon) => solidRibbon([ribbon[0]!.from, ...ribbon.map(({ to }) => to)].map(({ ring }) => ring))),
      ...fittings.filter((fitting) => fitting.part === part).map(({ solid }) => solid),
    ]);
  return {
    solid: solidMesh(fixed, null),
    parts: hinges.map((hinge, i) => ({ hinge, solid: solidMesh(moving[i]!, i) })),
    pieces,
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

/** Whether a section carries on the ribbon of the one before it. Nothing joins on to a moving part. */
function joins(section: Section | undefined, previous: Section | undefined): boolean {
  if (!section || !previous || section.hinge || previous.hinge) return false;
  const start = section.stations[0]?.at;
  const end = previous.stations.at(-1)?.at;
  return !!start && !!end && length(subtract(start, end)) < 1e-6;
}

function linkUp(sections: readonly Section[]): Link[] {
  const links: Link[] = [];
  let step = 1;
  let travelled = 0;
  let parts = 0;
  sections.forEach((section, index) => {
    const joined = joins(section, sections[index - 1]);
    const goesOn = joins(sections[index + 1], section);
    const rings = sweep(section.stations);
    const spans = rings.slice(1).map((ring, i) => length(subtract(ring.at, rings[i]!.at)));
    const total = spans.reduce((sum, span) => sum + span, 0);
    const start = travelled;
    const slice = (ring: Ring): Slice => {
      const share = Math.floor(((travelled - start) / total) * section.steps);
      return { ring, section, travelled, step: step + Math.min(section.steps - 1, share) };
    };

    const part = section.hinge ? parts++ : null;
    let from = rings[0] && slice(rings[0]);
    rings.slice(1).forEach((ring, i) => {
      travelled += spans[i]!;
      const to = slice(ring);
      links.push({ from: from!, to, startsRibbon: i === 0 && !joined, endsRibbon: i === spans.length - 1 && !goesOn, part });
      from = to;
    });
    step += section.steps;
  });
  return links;
}

/** Groups links into the ribbons they make up. */
function ribbons(links: readonly Link[]): Link[][] {
  const runs: Link[][] = [];
  for (const link of links) {
    if (link.startsRibbon || runs.length === 0) runs.push([link]);
    else runs.at(-1)!.push(link);
  }
  return runs;
}

/** Groups neighbours into runs no longer than a piece may be, ending where `cut` says so too. */
function divide<T>(items: readonly T[], ends: (item: T) => [number, number], cut: (head: T, item: T) => boolean) {
  const runs: T[][] = [];
  for (const item of items) {
    const head = runs.at(-1)?.[0];
    if (head && !cut(head, item) && ends(item)[1] - ends(head)[0] <= PIECE_LENGTH) runs.at(-1)!.push(item);
    else runs.push([item]);
  }
  return runs;
}

/** One section's own ribbon, in short pieces that never cross a step. */
function drawnTrack(links: readonly Link[]): Piece[] {
  const runs = divide(
    links,
    ({ from, to }) => [from.travelled, to.travelled],
    (head, link) => head.from.step !== link.from.step,
  );
  let start = links[0]!.from;
  return runs.map((run, i): Piece => {
    const head = run[0]!;
    const { section, step } = head.from;
    if (step !== start.step) start = head.from;
    const from = head.from.travelled - start.travelled;
    const to = run.at(-1)!.to.travelled - start.travelled;
    const width = sliceAt(links, start.travelled + NUMBER_AT).outline.reduce((most, { x }) => Math.max(most, 2 * x), 0);
    const size = Math.min(NUMBER_SIZE.most, NUMBER_SIZE.share * width);
    let slices = [head.from, ...run.map((link) => link.to)].map(
      ({ ring, travelled }): Placed => ({ ring, along: travelled - start.travelled }),
    );
    if (head.startsRibbon) slices = section.tongue ? tongued(slices) : rounded(slices);
    if (run.at(-1)!.endsRibbon) slices = rounded(slices, true);
    return {
      ...drawnRibbon(slices),
      section: section.name,
      fitting: null,
      color: section.color,
      step,
      part: head.part,
      // Two digits are about as wide as they are high.
      number: from < NUMBER_AT + size && to > NUMBER_AT - size ? { value: step, along: NUMBER_AT, size } : null,
      seams: [i === 0 && !head.startsRibbon, i + 1 === runs.length && !run.at(-1)!.endsRibbon],
    };
  });
}

interface Fitting {
  part: number | null;
  solid: Mesh;
  drawn: Piece[];
}

/** Everything on a section besides its ribbon: the joint at its start, its supports and its axle. */
function fittingsOf(section: Section, own: readonly Link[], fixed: readonly Link[]): Fitting[] {
  const { step } = own[0]!.from;
  const part = own[0]!.part;
  const fittings: Fitting[] = [];
  const add = (
    fitting: NonNullable<Piece["fitting"]>,
    color: Piece["color"],
    part: number | null,
    solid: Mesh,
    shapes: Shape[],
  ) => {
    fittings.push({
      part,
      solid,
      drawn: shapes.map((shape) => ({
        ...shape,
        section: section.name,
        fitting,
        color,
        step,
        part,
        number: null,
        seams: [false, false],
      })),
    });
  };
  const addBand = (fitting: "joint" | "support", color: TrackColor, links: readonly Link[], at: number, size: typeof JOINT) => {
    const slices = band(links, at, size);
    add(fitting, color, part, openBand(slices.map(({ ring }) => ring)), [drawnRibbon(slices)]);
  };

  if (part === null && !own[0]!.startsRibbon) {
    addBand("joint", section.color, fixed, own[0]!.from.travelled, JOINT);
  }
  for (const { stations, grips, sunk = 0, stands } of section.supports ?? []) {
    // Nothing rolls along it, so it can do without the track's finest slices.
    const slices: Placed[] = [];
    const rings = sweep(stations);
    rings.forEach((ring, i) => {
      const last = slices.at(-1);
      const gap = last ? length(subtract(ring.at, last.ring.at)) : 0;
      if (!last || gap > SUPPORT_SPACING || i === rings.length - 1) slices.push({ ring, along: (last?.along ?? 0) + gap });
    });
    // The marble cannot reach where the foot spreads, so only the drawing has it.
    const drawn = stands ? footed(slices) : slices;
    const pairs = drawn.slice(1).map((to, i): [Placed, Placed] => [drawn[i]!, to]);
    const runs = divide(pairs, ([from, to]) => [from.along, to.along], () => false);
    // What is sunk into the track would press on a marble rolling over it.
    const shown = slices.filter(({ along }) => along >= sunk).map(({ ring }) => ring);
    add("support", "off-white", null, solidRibbon(shown), runs.map((run) => drawnRibbon([run[0]![0], ...run.map(([, to]) => to)])));
    if (!grips) continue;
    const away = ({ from }: Link) => length(subtract(from.ring.at, grips.at));
    const nearest = own.reduce((best, link) => (away(link) < away(best) ? link : best));
    addBand("support", "off-white", own, nearest.from.travelled, CLASP);
  }
  if (section.hinge?.axle) {
    const { at, axis, axle } = section.hinge;
    for (const side of [1, -1]) {
      const boss = turnedSolid(at, scale(axis, side), knob(axle.from, axle.from + 0.36, BOSS_RADIUS, 0.05));
      add("axle", section.color, part, boss, [boss]);
      const pin = turnedSolid(at, scale(axis, side), [
        ...knob(axle.from + 0.2, axle.to - 0.1, PIN_RADIUS, 0.02).slice(0, -2),
        ...knob(axle.to - 0.12, axle.to, PIN_RADIUS * 1.55, 0.05).slice(1),
      ]);
      add("axle", "steel", null, pin, [pin]);
    }
  }
  return fittings;
}

/** The profile of a round bar with rounded corners. */
function knob(from: number, to: number, radius: number, corner: number): [number, number][] {
  const start = CORNER.map((a): [number, number] => [
    from + corner * (1 - Math.sin(a)),
    radius - corner * (1 - Math.cos(a)),
  ]);
  const flat = start.at(-1)![1];
  const finish = start.map(([distance, r]): [number, number] => [to - (distance - from), r]);
  return [[from, 0], [from, flat * 0.98], ...start.reverse(), ...finish.reverse(), [to, flat * 0.98], [to, 0]];
}

/** The slice of ribbon that lies so many centimetres along the track. */
function sliceAt(links: readonly Link[], travelled: number): Ring {
  const link = links.find(({ to }) => to.travelled >= travelled) ?? links.at(-1)!;
  const { from, to } = link;
  const t = (travelled - from.travelled) / (to.travelled - from.travelled);
  return between(from.ring, to.ring, Math.min(1, Math.max(0, t)));
}

/**
 * A band around the underside and edges of the track, which leaves the running
 * surface as it is: there it stays just inside the plastic.
 */
function band(links: readonly Link[], at: number, { before, after, thickness }: typeof JOINT): Placed[] {
  const slices: Placed[] = [];
  const add = (offset: number, share: number, lean: number) => {
    const out = (point: OutlinePoint) => {
      const around = Math.min(1, Math.max(0, (0.9 - point.side) / 0.9));
      return -0.04 + around * (0.04 + thickness * share - 0.02 * (1 - share));
    };
    slices.push({ ring: swollen(sliceAt(links, at + offset), out, lean), along: offset + before });
  };
  const corner = thickness * 0.9;
  for (const a of CORNER) add(-before + corner * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a));
  const length = before + after - 2 * corner;
  const count = Math.ceil(length / 0.12);
  for (let i = 1; i < count; i++) add(-before + corner + (length * i) / count, 1, 0);
  for (const a of [...CORNER].reverse()) add(after - corner * (1 - Math.cos(a)), Math.sin(a), Math.cos(a));
  return slices;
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
