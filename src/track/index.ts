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
  unit,
} from "../simulation/vector";
import { type Bowl, type BowlLook, buildBowl } from "./bowl";
import { type Dish, buildDish } from "./dish";
import type { Moulding } from "./mouldings";
import { type Edges, type OutlinePoint, type Ring, type Station, THICKNESS, behind, between, sweep, swollen } from "./ribbon";
import { type Rods, runningOnRods, twoRods } from "./rods";
import {
  type Mesh,
  type Placed,
  type Shape,
  type Stretch,
  CORNER,
  drawnRibbon,
  drawnSlices,
  footed,
  openBand,
  rounded,
  solidRibbon,
  together,
  tongued,
  turnedSolid,
} from "./shapes";

export type { Bowl } from "./bowl";
export type { Dish } from "./dish";
export type { Moulding } from "./mouldings";
export type { Edges, Station } from "./ribbon";
export type { Rods } from "./rods";
export type { Mesh } from "./shapes";

export type TrackColor = "coral" | "teal" | "marigold" | "off-white" | "yellow" | "orange" | "lime" | "purple";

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
   * Its running surface is plain plastic, no part of the route, though its back may be.
   * Lying on it is a fall. Give it 0 steps.
   */
  bare?: boolean;
  /**
   * Makes the section the back of another one's ribbon, for a marble to run along
   * once the maze ball is turned over. It adds no plastic. Make it with `backOf`.
   */
  behind?: Behind;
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
  form?: Rods | Bowl | Dish;
  /** Plates, fences, hoops and rivets that belong with it. On a moving part, they move along. */
  mouldings?: readonly Moulding[];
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

export interface Behind {
  /** The section whose ribbon it is, which comes earlier in the track. */
  front: Section;
  /** Whether it is travelled from that section's end to its start. */
  backwards: boolean;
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
  /** Defaults to off-white. */
  color?: TrackColor;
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

export interface Opening {
  /** Where the marble's centre rests at the start, in the maze ball's own axes. */
  start: Vec3;
  /** How the maze ball is turned when play begins. Defaults to its own axes lying along the screen's. */
  opening?: Quat;
}

export interface Track extends Opening {
  /** Scoops further on that play begins from again once the marble has been in them, each on the step of that number. */
  later?: readonly (Opening & { step: number })[];
  /** The color of the solid band around the outside of the shell, where its halves meet, if it has one. It lies level in the maze ball's own axes: around y. */
  ring?: TrackColor;
  /** In playing order. Steps are numbered from 1 through the whole list. */
  sections: readonly Section[];
}

/** One step's length of track, or something that holds it, as a shape for drawing. */
export interface Piece extends Shape {
  section: string;
  /** What it is, unless it is a length of the track itself. */
  fitting: "joint" | "support" | "axle" | "trim" | "bar" | "moulding" | null;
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
   *
   * A ribbon's two faces look opposite ways, so a marble is only ever over one of
   * them, and beyond its edges over neither. Between two ribbons it may be over both:
   * then the nearer counts. With `past`, only what lies further along the track does.
   */
  below(marble: Vec3, parts?: readonly Pose[], past?: number): Spot | null;
}

/** How far from the middle of the running surface to look for a marble. */
const REACH = 3;
/** From the start of a step to the middle of its number, unless three digits need more. */
const NUMBER_AT = 0.6;
/** From the start of a step to a long number's first digit. */
const NUMBER_FROM = 0.2;
/** Most of a number's height, and the most of the track's width that it takes up. */
const NUMBER_SIZE = { most: 0.46, share: 0.32 };

/** Where two sections meet, the second reaches back around the first like a socket. */
const JOINT = { before: 0.42, after: 0.3, thickness: 0.075 };
/** The band by which a support holds the track. Its edges are worn rounder than they are deep. */
const CLASP = { before: 0.32, after: 0.32, thickness: 0.085, corner: 0.17 };
/** Around the edge of a clasp, finer than elsewhere because it is off-white against a color. */
const CLASP_EDGE = [0, 20, 42, 66, 90].map((degrees) => (degrees * Math.PI) / 180);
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
  /** Like `travelled`, but it counts bare plastic too, so it tells any two slices apart. */
  along: number;
}

/** A pair of neighbouring slices and the ribbon between them. */
interface Link {
  from: Slice;
  to: Slice;
  startsRibbon: boolean;
  endsRibbon: boolean;
  part: number | null;
  /** Whether both faces of the ribbon are run along here, so that nothing may lie across either. */
  twoFaced: boolean;
  /** The link whose back it is, for a section behind another. */
  behind?: Link;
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
  const ribbon = links.filter(({ behind }) => !behind);
  const fixed = ribbon.filter(({ part }) => part === null);
  const hinges = sections.flatMap(({ hinge, flaps = [] }): Hinge[] => (hinge ? [hinge, ...flaps] : [...flaps]));
  const moving = hinges.map((_, i) => ribbon.filter(({ part }) => part === i));

  const pieces: Piece[] = [];
  const fittings: { part: number | null; solid: Mesh }[] = [];
  let hinged = 0;
  const bowls: BowlLook[] = [];
  for (const section of sections) {
    if (section.hinge) hinged++;
    const firstFlap = hinged;
    hinged += section.flaps?.length ?? 0;
    const own = links.filter(({ from }) => from.section === section);
    const backs = links.filter(({ behind }) => behind?.from.section === section);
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
    } else if (section.form?.kind === "dish") {
      const { mouldings, number, look } = buildDish(section.stations[0]!, section.form, section.color);
      bowls.push((marble) => {
        const spot = look(marble);
        return spot && { ...spot, step: start.step, travelled: start.travelled + spot.travelled };
      });
      mouldings.forEach(({ color, shape }, i) => {
        fittings.push({ part: null, solid: shape });
        pieces.push({
          ...shape,
          section: section.name,
          fitting: i === 0 ? null : "moulding",
          color,
          step: start.step,
          part: null,
          number: i === 0 && section.steps > 0 ? { value: start.step, ...number } : null,
          seams: [false, false],
        });
      });
    } else if (own.length === 0 && !section.mouldings) continue;
    // The back of a ribbon is drawn along with its front.
    else if (backs.length > 0) pieces.push(...drawnFaces(own, backs));
    else if (!section.behind && own.length > 0) pieces.push(...drawnTrack(own));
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
  const route = links.filter(({ from }) => !from.section.bare);
  const lookBelow = finder(route.filter(({ part }) => part === null));
  const lookBelowPart = hinges.map((_, i) => finder(route.filter(({ part }) => part === i)));
  return {
    solid: solidMesh(fixed, null),
    parts: hinges.map((hinge, i) => ({ hinge, solid: solidMesh(moving[i]!, i) })),
    pieces,
    below(marble, parts, past = -Infinity) {
      let best = lookBelow(marble, past);
      for (const look of bowls) {
        const spot = look(marble);
        if (spot && spot.travelled > past && !(best && best.gap <= spot.gap)) best = { ...spot, finish: false };
      }
      lookBelowPart.forEach((look, i) => {
        const pose = parts?.[i];
        const spot = look(pose ? seenFrom(pose, marble) : marble, past);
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
  if (section.behind || previous.behind) return false;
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
  let along = 0;
  let parts = 0;
  sections.forEach((section, index) => {
    const joined = joins(section, sections[index - 1]);
    const goesOn = joins(sections[index + 1], section);
    const { behind: back, form } = section;
    const fronts = back ? links.filter(({ from }) => from.section === back.front) : [];
    if (back && fronts.length === 0) throw new Error(`${section.name} must come after the section it is behind`);
    if (back?.front.form) throw new Error(`${section.name} can only be behind a ribbon`);
    if (back?.backwards) fronts.reverse();
    for (const front of fronts) front.twoFaced = true;
    const swept = back ? ringsBehind(fronts, back.backwards) : sweep(section.stations);
    const rings = form?.kind === "rods" ? swept.map((ring) => runningOnRods(ring, form)) : swept;
    const spans = rings.slice(1).map((ring, i) => length(subtract(ring.at, rings[i]!.at)));
    const total = spans.reduce((sum, span) => sum + span, 0);
    const start = travelled;
    starts.set(section, { step: section.steps === 0 ? step - 1 : step, travelled });
    if (form?.kind === "bowl") travelled += form.length;
    if (form?.kind === "dish") travelled += 2 * form.radius;
    const slice = (ring: Ring): Slice => {
      const share = Math.floor(((travelled - start) / total) * section.steps);
      const within = section.steps === 0 ? -1 : Math.min(section.steps - 1, share);
      return { ring, section, travelled, along, step: step + within };
    };

    const part = back ? fronts[0]!.part : section.hinge ? parts++ : null;
    let from = rings[0] && slice(rings[0]);
    rings.slice(1).forEach((ring, i) => {
      along += spans[i]!;
      if (!section.bare) travelled += spans[i]!;
      const to = slice(ring);
      links.push({
        from: from!,
        to,
        startsRibbon: i === 0 && !joined,
        endsRibbon: i === spans.length - 1 && !goesOn,
        part,
        twoFaced: back !== undefined,
        ...(back && { behind: fronts[i]! }),
      });
      from = to;
    });
    parts += section.flaps?.length ?? 0;
    step += section.steps;
  });
  return { links, starts };
}

/** The slices of a ribbon as a marble on its back meets them, given its links in that order. */
function ringsBehind(fronts: readonly Link[], backwards: boolean): Ring[] {
  const [first, last]: ["from" | "to", "from" | "to"] = backwards ? ["to", "from"] : ["from", "to"];
  return [fronts[0]![first], ...fronts.map((link) => link[last])].map(({ ring }) => behind(ring, backwards));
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
    const numbered = section.steps > 0 && !section.form;
    const { print, ...number } = numberOn(links, start, run.at(-1)!.to);
    const own = [start, ...run.map((link) => link.to)];
    const strands = strandsOf(section, own.map(({ ring }) => ring)).map((rings) => {
      let slices = rings.map((ring, j): Placed => ({ ring, along: own[j]!.along - start.along }));
      if (startsRibbon) slices = section.tongue ? tongued(slices) : section.tucked ? slices : rounded(slices);
      if (endsRibbon) slices = rounded(slices, true);
      return slices;
    });
    return strands.map((slices) => ({
      ...drawnRibbon(slices, { closed: [startsRibbon, endsRibbon], ...(numbered && { print }) }),
      section: section.name,
      fitting: null,
      color: section.color,
      step,
      part: run[0]!.part,
      number: numbered ? number : null,
      seams: [i === 0 && !startsRibbon, i + 1 === runs.length && !endsRibbon],
    }));
  });
}

/** The number of a step that runs from one slice to another, and the stretch of the step that it takes up. */
function numberOn(links: readonly Link[], { along: from, step }: Slice, { along: to }: Slice): StepNumber & { print: Stretch } {
  const width = sliceAt(links, from + NUMBER_AT).outline.reduce((most, { x }) => Math.max(most, 2 * x), 0);
  const long = to - from;
  let size = Math.min(NUMBER_SIZE.most, NUMBER_SIZE.share * width);
  if (NUMBER_FROM + numberWidth(step) * size > long) size = (long - NUMBER_FROM) / numberWidth(step);
  const reach = (numberWidth(step) / 2) * size;
  // A step too short for that has its number in the middle.
  const along = Math.min(Math.max(NUMBER_AT, NUMBER_FROM + reach), Math.max(long - reach - NUMBER_FROM / 2, long / 2));
  return { value: step, along, size, print: [along - reach, along + reach] };
}

/**
 * One section's own ribbon where its back is part of the route too. Each face has a
 * piece for every step of its own, and the pieces meet around the middle of the edges,
 * where the two halves of a mould would. They share their slices, so no crack shows.
 */
function drawnFaces(fronts: readonly Link[], backs: readonly Link[]): Piece[] {
  const { section, along: origin } = fronts[0]!.from;
  const backOf = new Map(backs.map((link) => [link.behind!, link]));
  const { backwards } = backs[0]!.from.section.behind!;
  const total = fronts.at(-1)!.to.along - origin;
  const backStart = backs[0]!.from.along;
  /** A place by its distance along the back, as a distance along the front, or the other way around. */
  const across = (along: number) => (backwards ? total - along : along);

  /** Stretches of ribbon over which neither face changes its step. */
  const runs: { front: Link[]; back: Link[]; slices: Placed[] }[] = [];
  for (const link of fronts) {
    const back = backOf.get(link)!;
    const run = runs.at(-1);
    if (run && run.front[0]!.from.step === link.from.step && run.back[0]!.from.step === back.from.step) {
      run.front.push(link);
      run.back.push(back);
    } else runs.push({ front: [link], back: [back], slices: [] });
  }

  /** Where each step of a face starts, in the order it is travelled. */
  const starts = (links: readonly Link[]) =>
    links.filter((link, i) => i === 0 || links[i - 1]!.from.step !== link.from.step).map(({ from }) => from);
  const numbersOn = (links: readonly Link[]) =>
    new Map(
      starts(links).map((start, i, all) => [
        start.step,
        { start, ...numberOn(links, start, all[i + 1] ?? links.at(-1)!.to) },
      ]),
    );
  const frontNumbers = numbersOn(fronts);
  const backNumbers = numbersOn(backs);
  const prints: Stretch[] = [];
  if (section.steps > 0) {
    for (const { start, print } of frontNumbers.values()) {
      prints.push([start.along - origin + print[0], start.along - origin + print[1]]);
    }
  }
  for (const { start, print } of backNumbers.values()) {
    const ends = print.map((along) => across(start.along - backStart + along)).sort((a, b) => a - b);
    prints.push([ends[0]!, ends[1]!]);
  }

  const startsRibbon = fronts[0]!.startsRibbon;
  const endsRibbon = fronts.at(-1)!.endsRibbon;
  for (const run of runs) {
    let slices = [run.front[0]!.from, ...run.front.map(({ to }) => to)].map(
      ({ ring, along }): Placed => ({ ring, along: along - origin }),
    );
    if (run === runs[0] && startsRibbon) slices = rounded(slices);
    if (run === runs.at(-1) && endsRibbon) slices = rounded(slices, true);
    run.slices = drawnSlices(slices, prints);
  }

  const face = (half: "front" | "back"): Piece[] => {
    const numbers = half === "front" ? frontNumbers : backNumbers;
    const own = half === "front" ? section : backs[0]!.from.section;
    const reversed = half === "back" && backwards;
    return [...numbers.values()].map(({ start, print: _, ...number }, i): Piece => {
      const slices = runs
        .filter((run) => run[half][0]!.from.step === start.step)
        // Each stretch starts with the slice that the one before it ended with.
        .flatMap((run, j) => (j === 0 ? run.slices : run.slices.slice(1)))
        .map(({ ring, along }): Placed =>
          half === "front"
            ? { ring, along: along - (start.along - origin) }
            : { ring: behind(ring, backwards), along: across(along) - (start.along - backStart) },
        );
      if (reversed) slices.reverse();
      const [first, last] = [i === 0, i === numbers.size - 1];
      const [starts, ends] = reversed ? [endsRibbon, startsRibbon] : [startsRibbon, endsRibbon];
      return {
        ...drawnRibbon(slices, { closed: [first && starts, last && ends], half }),
        section: own.name,
        fitting: null,
        color: section.color,
        step: start.step,
        part: fronts[0]!.part,
        number: own.steps > 0 ? number : null,
        seams: [first && !starts, last && !ends],
      };
    });
  };
  return [...face("front"), ...face("back")];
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
    const twoFaced = links.some(
      (link) => link.twoFaced && link.to.along > at - size.before && link.from.along < at + size.after,
    );
    // A face that the marble runs along stays as it is.
    const side = (point: OutlinePoint) => (twoFaced ? Math.abs(point.side) : point.side);
    const slices = band(links, at, size, side);
    const solid = openBand(slices.map(({ ring }) => ring), (point) => side(point) >= 0.6);
    add(fitting, color, part, solid, [drawnRibbon(slices, { closed: [false, false], hides: (point) => side(point) > 0.8 })]);
  };

  if (part === null && own[0] && !own[0].startsRibbon) {
    addBand("joint", section.color, fixed, own[0].from.along, JOINT);
  }
  for (const stations of section.trim ?? []) {
    const slices = spaced(sweep(stations));
    const solid = solidRibbon(slices.map(({ ring }) => ring));
    add("trim", section.color, part, solid, [drawnRibbon(slices, { closed: [false, false], coarse: "trim" })]);
  }
  for (const { color, shape } of section.mouldings ?? []) add("moulding", color, part, shape, [shape]);
  for (const { stations, grips, sunk = 0, stands, color = "off-white" } of section.supports ?? []) {
    const slices = spaced(sweep(stations));
    // The marble cannot reach where the foot spreads, so only the drawing has it.
    const drawn = stands ? footed(slices) : slices;
    // What is sunk into the track would press on a marble rolling over it.
    const shown = slices.filter(({ along }) => along >= sunk).map(({ ring }) => ring);
    add("support", color, null, solidRibbon(shown), [drawnRibbon(drawn, { closed: [sunk === 0, true], coarse: "support" })]);
    if (!grips || own.length === 0) continue;
    const away = ({ from }: Link) => length(subtract(from.ring.at, grips.at));
    const nearest = own.reduce((best, link) => (away(link) < away(best) ? link : best));
    addBand("support", color, own, nearest.from.along, CLASP);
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

/** The slice of ribbon that lies so many centimetres along the track, bare plastic included. */
function sliceAt(links: readonly Link[], along: number): Ring {
  const link = links.find(({ to }) => to.along >= along) ?? links.at(-1)!;
  const { from, to } = link;
  const t = (along - from.along) / (to.along - from.along);
  return between(from.ring, to.ring, Math.min(1, Math.max(0, t)));
}

/**
 * A band around the underside and edges of the track, which leaves the running
 * surface as it is: there it stays just inside the plastic. `side` is how much a
 * point belongs to a running surface, from 1 on it to 0 or less off it.
 */
function band(
  links: readonly Link[],
  at: number,
  { before, after, thickness, corner = thickness * 0.9 }: typeof JOINT & { corner?: number },
  side: (point: OutlinePoint) => number,
): Placed[] {
  const slices: Placed[] = [];
  const add = (offset: number, share: number, lean: number) => {
    const out = (point: OutlinePoint) => {
      const around = Math.min(1, Math.max(0, (0.9 - side(point)) / 0.9));
      return -0.04 + around * (0.04 + thickness * share - 0.02 * (1 - share));
    };
    slices.push({ ring: swollen(sliceAt(links, at + offset), out, lean), along: offset + before });
  };
  const edge = corner > thickness ? CLASP_EDGE : CORNER;
  for (const a of edge) add(-before + corner * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a));
  const length = before + after - 2 * corner;
  const count = Math.ceil(length / 0.12);
  for (let i = 1; i < count; i++) add(-before + corner + (length * i) / count, 1, 0);
  for (const a of [...edge].reverse()) add(after - corner * (1 - Math.cos(a)), Math.sin(a), Math.cos(a));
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
function finder(links: readonly Link[]): (marble: Vec3, past?: number) => Spot | null {
  const cells = new Map<number, Link[]>();
  const reach = REACH + (CELL * Math.sqrt(3)) / 2;
  return (marble, past = -Infinity) => {
    const [x, y, z] = [marble.x, marble.y, marble.z].map((v) => Math.floor(v / CELL)) as [number, number, number];
    // A marble cannot be a thousand cells away.
    const key = ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
    let near = cells.get(key);
    if (!near) {
      const middle = scale({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, CELL);
      near = links.filter(({ from }) => length(subtract(from.ring.at, middle)) <= reach);
      cells.set(key, near);
    }
    return findBelow(near, marble, past);
  };
}

function findBelow(links: readonly Link[], marble: Vec3, past: number): Spot | null {
  let best: Spot | null = null;
  for (const { from, to } of links) {
    if (to.travelled <= past) continue;
    const a = from.ring;
    const b = to.ring;
    const offset = subtract(marble, a.at);
    if (dot(offset, offset) > REACH * REACH) continue;
    // Between the two slices, allowing for them not being parallel.
    const beyond = dot(offset, a.heading);
    const short = -dot(subtract(marble, b.at), b.heading);
    if (beyond < -1e-6 || short < -1e-6) continue;
    const t = beyond + short < 1e-9 ? 0 : beyond / (beyond + short);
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

/**
 * The back of a section's ribbon, as a section to list after it. Its steps, name and
 * supports are its own; its shape and color follow from the ribbon. Give the ribbon's
 * stations `back` edges, or it is a ridge that falls away to both sides.
 */
export function backOf(
  front: Section,
  { backwards = true, ...own }: Pick<Section, "name" | "steps" | "supports" | "finish"> & { backwards?: boolean },
): Section {
  const stations = front.stations.map((station): Station => {
    const heading = unit(station.heading);
    const up = unit(subtract(station.up, scale(heading, dot(station.up, heading))));
    const { thickness = THICKNESS, rim, rims = [rim, rim], back = [-rims[0], -rims[1]] } = station;
    const turned = ([left, right]: Edges): Edges => (backwards ? [left, right] : [right, left]);
    return {
      ...station,
      at: subtract(station.at, scale(up, thickness)),
      heading: scale(heading, backwards ? -1 : 1),
      up: scale(up, -1),
      ...(station.rolling && !backwards && { rolling: scale(station.rolling, -1) }),
      rims: turned(back),
      back: turned(rims),
    };
  });
  if (backwards) stations.reverse();
  return { ...own, color: front.color, stations, behind: { front, backwards } };
}

/** The marble's centre when it sits on the middle of the surface at a station. */
export function restingOn(station: Station): Vec3 {
  return add(station.at, scale(station.up, MARBLE_RADIUS));
}
