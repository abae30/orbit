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
import { type Bowl, type BowlLook, buildBowl } from "./bowl";
import { type OutlinePoint, type Ring, type Station, between, sweep, swollen } from "./ribbon";
import { type Rods, runningOnRods, twoRods } from "./rods";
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

export type { Bowl } from "./bowl";
export type { Station } from "./ribbon";
export type { Rods } from "./rods";
export type { Mesh } from "./shapes";

export type TrackColor = "coral" | "teal" | "marigold" | "off-white";

/** One stretch of the track. Positions are in centimetres, in the maze ball's own axes. */
export interface Section {
  name: string;
  color: TrackColor;
  /**
   * How many steps it covers, sharing its length equally. With 0 it belongs to the
   * step before it, and wears no number.
   */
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
  /** Parts that swing over or beside it and are no part of the route, such as a gate. */
  flaps?: readonly Flap[];
  /**
   * What the marble runs on, when that is not a ribbon. Nothing joins on to it, so
   * let its ends reach into its neighbours' plastic. Not for a moving part.
   */
  form?: Rods | Bowl;
  /**
   * Ribbons moulded on to it that are no part of the route, such as the hoops of a
   * tunnel. They are solid. Their ends are not rounded, so sink them into something.
   */
  trim?: readonly (readonly Station[])[];
  /** Its ribbon starts as a tongue that lies against the shell, with a round tip instead of a square end. */
  tongue?: boolean;
  /** Its start lies hidden in other plastic, so it is left square, which takes fewer triangles than rounding it off. */
  tucked?: boolean;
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
   * Friction on the axle: the share of its swinging speed lost per second. A part
   * that hangs well below its axle needs some, or it swings to and fro for ages.
   */
  drag?: number;
  /**
   * Shows what it turns on: on each side, a round boss on the section from `from`
   * centimetres off the hinge's middle, and a steel pin from it out to `to`.
   */
  axle?: {
    from: number;
    to: number;
    /** Drawn with half the triangles, which shows only at the closest zoom. */
    light?: boolean;
  };
  /** Ribbons that swing with it but are no part of the route, such as the arms it hangs by. */
  bars?: readonly (readonly Station[])[];
}

/** A moving part made of its hinge's bars alone. */
export interface Flap extends Hinge {
  color: TrackColor;
}

export interface Track {
  /** Where the marble's centre rests at the start, in the maze ball's own axes. */
  start: Vec3;
  /** How the maze ball is turned when play begins. Defaults to its own axes lying along the screen's. */
  opening?: Quat;
  /** In playing order. Steps are numbered from 1 through the whole list. */
  sections: readonly Section[];
}

/** One step's length of track, or something that holds it, as a shape for drawing. */
export interface Piece extends Shape {
  section: string;
  /** What it is, unless it is a length of the track itself. */
  fitting: "joint" | "support" | "axle" | "trim" | "bar" | null;
  color: TrackColor | "steel";
  step: number;
  /** Which of the track's moving parts it belongs to, if any, as an index. */
  part: number | null;
  /** The number of its step, if it wears it. */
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

/** From the middle of one digit to the next, as a share of their height. */
export const DIGIT_PITCH = 0.72;

/** How far a number reaches along the track, as a share of its height. */
function numberWidth(value: number): number {
  return (String(value).length - 1) * DIGIT_PITCH + 0.64;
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

/** A section on a hinge, or a flap. Its shape is in the maze ball's axes, in its starting pose. */
export interface MovingPart {
  hinge: Hinge;
  solid: Mesh;
}

export interface BuiltTrack {
  /** Everything fixed that the marble can touch. The route in it has no internal seams. */
  solid: Mesh;
  /** The hinged sections and the flaps, in playing order. */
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
/** From the start of a step to the middle of its number, unless three digits need more. */
const NUMBER_AT = 1;
/** From the start of a step to a long number's first digit. */
const NUMBER_FROM = 0.2;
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
/** The roundness of an axle that is to be light. */
const LIGHT = { corner: [CORNER[0]!, CORNER.at(-1)!], sides: 16 };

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

const builtBefore = new WeakMap<readonly Section[], BuiltTrack>();

/**
 * Works out every shape of a track from its one description, which must not change
 * afterwards. A long track takes a while, so whoever asks for the same one again,
 * such as a reset, shares the first answer.
 */
export function buildTrack(sections: readonly Section[]): BuiltTrack {
  let built = builtBefore.get(sections);
  if (!built) builtBefore.set(sections, (built = build(sections)));
  return built;
}

function build(sections: readonly Section[]): BuiltTrack {
  const { links, starts } = linkUp(sections);
  const fixed = links.filter(({ part }) => part === null);
  const hinges = sections.flatMap(({ hinge, flaps = [] }): Hinge[] => (hinge ? [hinge, ...flaps] : [...flaps]));
  const moving = hinges.map((_, i) => links.filter(({ part }) => part === i));

  const pieces: Piece[] = [];
  const fittings: { part: number | null; solid: Mesh }[] = [];
  let hinged = 0;
  const bowls: BowlLook[] = [];
  for (const section of sections) {
    if (section.hinge) hinged++;
    const firstFlap = hinged;
    hinged += section.flaps?.length ?? 0;
    const own = links.filter(({ from }) => from.section === section);
    const start = starts.get(section)!;
    if (section.form?.kind === "bowl") {
      const { solid, drawn, number, look } = buildBowl(section.stations[0]!, section.form);
      bowls.push((marble) => {
        const spot = look(marble);
        return spot && { ...spot, step: start.step, travelled: start.travelled + spot.travelled };
      });
      fittings.push({ part: null, solid });
      pieces.push({
        ...drawn,
        section: section.name,
        fitting: null,
        color: section.color,
        step: start.step,
        part: null,
        number: section.steps > 0 ? { value: start.step, ...number } : null,
        seams: [false, false],
      });
    } else if (own.length === 0) continue;
    else pieces.push(...drawnTrack(own));
    for (const { solid, ...piece } of fittingsOf(section, start.step, own, fixed, firstFlap)) {
      pieces.push(...piece.drawn);
      fittings.push({ part: piece.part, solid });
    }
  }
  const solidMesh = (links: readonly Link[], part: number | null) =>
    together([
      ...ribbons(links).flatMap((ribbon) => {
        const rings = [ribbon[0]!.from, ...ribbon.map(({ to }) => to)].map(({ ring }) => ring);
        return strandsOf(ribbon[0]!.from.section, rings).map(solidRibbon);
      }),
      ...fittings.filter((fitting) => fitting.part === part).map(({ solid }) => solid),
    ]);
  const lookBelow = finder(fixed);
  const lookBelowPart = moving.map(finder);
  return {
    solid: solidMesh(fixed, null),
    parts: hinges.map((hinge, i) => ({ hinge, solid: solidMesh(moving[i]!, i) })),
    pieces,
    below(marble, parts) {
      let best = lookBelow(marble);
      for (const look of bowls) {
        const spot = look(marble);
        if (spot && !(best && best.gap <= spot.gap)) best = { ...spot, finish: false };
      }
      lookBelowPart.forEach((look, i) => {
        const pose = parts?.[i];
        const spot = look(pose ? seenFrom(pose, marble) : marble);
        if (!spot || (best && best.gap <= spot.gap)) return;
        best = pose ? carried(spot, pose) : spot;
      });
      return best;
    },
  };
}

/** The closed shapes that a section's slices make up: the ribbon itself, or two rods. */
function strandsOf({ form }: Section, rings: readonly Ring[]): Ring[][] {
  return form?.kind === "rods" ? twoRods(rings, form) : [[...rings]];
}

/** Whether a section carries on the ribbon of the one before it. Nothing joins on to a moving part, a bowl or rods. */
function joins(section: Section | undefined, previous: Section | undefined): boolean {
  if (!section || !previous || section.hinge || previous.hinge || section.form || previous.form) return false;
  const start = section.stations[0]?.at;
  const end = previous.stations.at(-1)?.at;
  return !!start && !!end && length(subtract(start, end)) < 1e-6;
}

function linkUp(sections: readonly Section[]) {
  const links: Link[] = [];
  /** The step each section begins with, and how far along the track it begins. */
  const starts = new Map<Section, { step: number; travelled: number }>();
  let step = 1;
  let travelled = 0;
  let parts = 0;
  sections.forEach((section, index) => {
    const joined = joins(section, sections[index - 1]);
    const goesOn = joins(sections[index + 1], section);
    const { form } = section;
    const swept = sweep(section.stations);
    const rings = form?.kind === "rods" ? swept.map((ring) => runningOnRods(ring, form)) : swept;
    const spans = rings.slice(1).map((ring, i) => length(subtract(ring.at, rings[i]!.at)));
    const total = spans.reduce((sum, span) => sum + span, 0);
    const start = travelled;
    starts.set(section, { step: section.steps === 0 ? step - 1 : step, travelled });
    if (form?.kind === "bowl") travelled += form.length;
    const slice = (ring: Ring): Slice => {
      const share = Math.floor(((travelled - start) / total) * section.steps);
      return { ring, section, travelled, step: step + (section.steps === 0 ? -1 : Math.min(section.steps - 1, share)) };
    };

    const part = section.hinge ? parts++ : null;
    let from = rings[0] && slice(rings[0]);
    rings.slice(1).forEach((ring, i) => {
      travelled += spans[i]!;
      const to = slice(ring);
      links.push({ from: from!, to, startsRibbon: i === 0 && !joined, endsRibbon: i === spans.length - 1 && !goesOn, part });
      from = to;
    });
    parts += section.flaps?.length ?? 0;
    step += section.steps;
  });
  return { links, starts };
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

/** One section's own ribbon, in a piece for every step. */
function drawnTrack(links: readonly Link[]): Piece[] {
  const runs: Link[][] = [];
  for (const link of links) {
    if (runs.at(-1)?.[0]!.from.step === link.from.step) runs.at(-1)!.push(link);
    else runs.push([link]);
  }
  return runs.flatMap((run, i): Piece[] => {
    const start = run[0]!.from;
    const { section, step } = start;
    const startsRibbon = run[0]!.startsRibbon;
    const endsRibbon = run.at(-1)!.endsRibbon;
    const width = sliceAt(links, start.travelled + NUMBER_AT).outline.reduce((most, { x }) => Math.max(most, 2 * x), 0);
    // Rods are too thin to print on.
    const numbered = section.steps > 0 && !section.form;
    const long = run.at(-1)!.to.travelled - start.travelled;
    let size = Math.min(NUMBER_SIZE.most, NUMBER_SIZE.share * width);
    if (NUMBER_FROM + numberWidth(step) * size > long) size = (long - NUMBER_FROM) / numberWidth(step);
    const own = [start, ...run.map((link) => link.to)];
    const strands = strandsOf(section, own.map(({ ring }) => ring)).map((rings) => {
      let slices = rings.map((ring, j): Placed => ({ ring, along: own[j]!.travelled - start.travelled }));
      if (startsRibbon) slices = section.tongue ? tongued(slices) : section.tucked ? slices : rounded(slices);
      if (endsRibbon) slices = rounded(slices, true);
      return slices;
    });
    const reach = (numberWidth(step) / 2) * size;
    // A step too short for that has its number in the middle.
    const along = Math.min(Math.max(NUMBER_AT, NUMBER_FROM + reach), Math.max(long - reach - NUMBER_FROM / 2, long / 2));
    return strands.map((slices) => ({
      ...drawnRibbon(slices, {
        closed: [startsRibbon, endsRibbon],
        ...(numbered && { print: [along - reach, along + reach] as const }),
      }),
      section: section.name,
      fitting: null,
      color: section.color,
      step,
      part: run[0]!.part,
      number: numbered ? { value: step, along, size } : null,
      seams: [i === 0 && !startsRibbon, i + 1 === runs.length && !endsRibbon],
    }));
  });
}

interface Fitting {
  part: number | null;
  solid: Mesh;
  drawn: Piece[];
}

/** Everything on a section besides its ribbon: the joint at its start, its trim, its supports and what swings on hinges. */
function fittingsOf(section: Section, step: number, own: readonly Link[], fixed: readonly Link[], firstFlap: number): Fitting[] {
  const part = own[0]?.part ?? null;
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
    add(fitting, color, part, openBand(slices.map(({ ring }) => ring)), [drawnRibbon(slices, { closed: [false, false], hides: sunken })]);
  };

  if (part === null && own[0] && !own[0].startsRibbon) {
    addBand("joint", section.color, fixed, own[0].from.travelled, JOINT);
  }
  for (const stations of section.trim ?? []) {
    const slices = spaced(sweep(stations));
    const solid = solidRibbon(slices.map(({ ring }) => ring));
    add("trim", section.color, part, solid, [drawnRibbon(slices, { closed: [false, false], coarse: "trim" })]);
  }
  for (const { stations, grips, sunk = 0, stands } of section.supports ?? []) {
    const slices = spaced(sweep(stations));
    // The marble cannot reach where the foot spreads, so only the drawing has it.
    const drawn = stands ? footed(slices) : slices;
    // What is sunk into the track would press on a marble rolling over it.
    const shown = slices.filter(({ along }) => along >= sunk).map(({ ring }) => ring);
    add("support", "off-white", null, solidRibbon(shown), [drawnRibbon(drawn, { closed: [sunk === 0, true], coarse: "support" })]);
    if (!grips || own.length === 0) continue;
    const away = ({ from }: Link) => length(subtract(from.ring.at, grips.at));
    const nearest = own.reduce((best, link) => (away(link) < away(best) ? link : best));
    addBand("support", "off-white", own, nearest.from.travelled, CLASP);
  }
  const addHinge = ({ at, axis, axle, bars = [] }: Hinge, color: TrackColor, part: number | null) => {
    for (const stations of bars) {
      const slices = spaced(sweep(stations));
      add("bar", color, part, solidRibbon(slices.map(({ ring }) => ring)), [
        drawnRibbon(rounded(rounded(slices), true), { closed: [true, true], coarse: "support" }),
      ]);
    }
    if (!axle) return;
    const corner = axle.light ? LIGHT.corner : CORNER;
    const sides = axle.light ? LIGHT.sides : undefined;
    for (const side of [1, -1]) {
      const boss = turnedSolid(at, scale(axis, side), knob(axle.from, axle.from + 0.36, BOSS_RADIUS, 0.05, corner), sides);
      add("axle", color, part, boss, [boss]);
      const pin = turnedSolid(at, scale(axis, side), [
        ...knob(axle.from + 0.2, axle.to - 0.1, PIN_RADIUS, 0.02, corner).slice(0, -2),
        ...knob(axle.to - 0.12, axle.to, PIN_RADIUS * 1.55, 0.05, corner).slice(1),
      ], sides);
      add("axle", "steel", null, pin, [pin]);
    }
  };
  if (section.hinge) addHinge(section.hinge, section.color, part);
  section.flaps?.forEach((flap, i) => addHinge(flap, flap.color, firstFlap + i));
  return fittings;
}

/** Slices of something nothing rolls along, so that can do without the track's finest ones. */
function spaced(rings: readonly Ring[]): Placed[] {
  const slices: Placed[] = [];
  rings.forEach((ring, i) => {
    const last = slices.at(-1);
    const gap = last ? length(subtract(ring.at, last.ring.at)) : 0;
    if (!last || gap > SUPPORT_SPACING || i === rings.length - 1) slices.push({ ring, along: (last?.along ?? 0) + gap });
  });
  return slices;
}

/** The profile of a round bar with rounded corners. */
function knob(from: number, to: number, radius: number, corner: number, angles = CORNER): [number, number][] {
  const start = angles.map((a): [number, number] => [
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

/** Where a band lies inside the plastic it goes around, all along it. */
const sunken = ({ side }: OutlinePoint) => side > 0.8;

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

/** Width in centimetres of the cells into which the space around a track is divided. */
const CELL = 1.5;

/**
 * Finds the running surface beneath a marble, which happens at every step of the
 * physics. However long the track, only what is within reach of the marble's cell
 * is looked through. Each cell's list is made the first time a marble enters it.
 */
function finder(links: readonly Link[]): (marble: Vec3) => Spot | null {
  const cells = new Map<number, Link[]>();
  const reach = REACH + (CELL * Math.sqrt(3)) / 2;
  return (marble) => {
    const [x, y, z] = [marble.x, marble.y, marble.z].map((v) => Math.floor(v / CELL)) as [number, number, number];
    // A marble cannot be a thousand cells away.
    const key = ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
    let near = cells.get(key);
    if (!near) {
      const middle = scale({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, CELL);
      near = links.filter(({ from }) => length(subtract(from.ring.at, middle)) <= reach);
      cells.set(key, near);
    }
    return findBelow(near, marble);
  };
}

function findBelow(links: readonly Link[], marble: Vec3): Spot | null {
  let best: Spot | null = null;
  for (const { from, to } of links) {
    const a = from.ring;
    const b = to.ring;
    const offset = subtract(marble, a.at);
    if (dot(offset, offset) > REACH * REACH) continue;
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
