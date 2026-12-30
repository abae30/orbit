import { type Vec3, add, cross, fromRotationVector, length, rotate, scale, subtract, unit } from "../simulation/vector";
import { strut } from "./both-sides";
import type { Section, Station, Support, TrackColor } from "./index";
import { post, prop } from "./mainstays";

/** Pieces that a stretch of the full track is put together from, besides its obstacles. */

/** A third of the track, that a marble can start by itself. */
export interface Stretch {
  /** Where the marble waits in its scoop. */
  hollow: Station;
  sections: Section[];
}

/** Where a ribbon passes: a point, the way it heads and which way is up, as x, y and z of each. */
export type Pose = readonly [number, number, number, number, number, number, number, number, number];

export interface Run {
  name: string;
  color: TrackColor;
  steps: number;
  width: number;
  rim: number;
  /** Whether the marble comes back along its other side. */
  twoFaced?: boolean;
}

export const posed = ([x, y, z, ahead, aheadY, aheadZ, up, upY, upZ]: Pose, width: number, rim: number): Station => ({
  at: { x, y, z },
  heading: { x: ahead, y: aheadY, z: aheadZ },
  up: { x: up, y: upY, z: upZ },
  width,
  rim,
});

/**
 * Plain ribbon through the poses. It carries on from a station, whose width and edges turn into
 * its own on the way, or starts by itself where the marble drops on to it.
 */
export function run({ name, color, steps, width, rim, twoFaced }: Run, from: Station | null, poses: readonly Pose[]): Section {
  const back = twoFaced ? { back: [rim, rim] as const } : {};
  const placed = poses.map((pose) => ({ ...posed(pose, width, rim), ...back }));
  const stations: Station[] = from ? [{ ...from, ...back }, ...placed] : placed;
  return { name, color, steps, stations: stations.map((station, i) => ({ ...station, ...swaying(stations, i) })) };
}

/** Lets the ribbon roll over evenly through a station between two others. */
function swaying(stations: readonly Station[], i: number): Pick<Station, "rolling"> {
  const [before, after] = [stations[i - 1], stations[i + 1]];
  if (!before || !after) return {};
  const here = stations[i]!;
  const apart = length(subtract(here.at, before.at)) + length(subtract(after.at, here.at));
  return { rolling: scale(subtract(unit(after.up), unit(before.up)), 1 / apart) };
}

export const endOf = ({ stations }: Section): Station => stations.at(-1)!;

/**
 * The same place with the way on climbing by so many degrees. After a part that tips the marble
 * off, ribbon that starts like this slows it down.
 */
export function rising(end: Station, degrees: number): Station {
  const turn = fromRotationVector(scale(unit(cross(end.heading, end.up)), (degrees * Math.PI) / 180));
  return { ...end, heading: rotate(turn, end.heading), up: rotate(turn, end.up) };
}

/** Where ribbon starts that takes over from the back of another: a hair further on and lower, for that ribbon ends here. */
export function offTheBack(back: Section): Station {
  const { back: _, rims: __, ...end } = endOf(back);
  return { ...end, at: add(end.at, add(scale(end.heading, 0.05), scale(end.up, -0.04))) };
}

type Direction = readonly [x: number, y: number, z: number];

/** Holds the numbered station of a section up from the shell in a direction, or from other track. */
export type Hold =
  | readonly [section: string, station: number, how: "left" | "right" | "under", towards: Direction]
  | readonly [section: string, station: number, how: "left" | "right" | "under", other: Station];

const vector = ([x, y, z]: Direction): Vec3 => ({ x, y, z });

const isDirection = (to: Direction | Station): to is Direction => Array.isArray(to);

function supportOf(on: Station, how: "left" | "right" | "under", to: Direction | Station): Support {
  if (!isDirection(to)) return post(on, how, to);
  return how === "under" ? prop(on, vector(to)) : strut(on, how, vector(to));
}

/** The same sections with supports under them. */
export function held(sections: readonly Section[], holds: readonly Hold[]): Section[] {
  const now = new Map<Section, Section>();
  for (const section of sections) {
    const own = holds.filter(([name]) => name === section.name && !section.behind);
    const supports = own.map(([, station, how, to]) => supportOf(section.stations[station]!, how, to));
    now.set(section, own.length === 0 ? section : { ...section, supports: [...(section.supports ?? []), ...supports] });
  }
  return sections.map((section) => {
    const { behind } = section;
    if (!behind) return now.get(section)!;
    return { ...section, behind: { ...behind, front: now.get(behind.front) ?? behind.front } };
  });
}
