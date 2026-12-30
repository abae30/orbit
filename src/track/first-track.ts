import { conjugate, fromRotationVector, fromUpTo, multiply, rotate, unit } from "../simulation/vector";
import { type Opening, type Section, type Station, type Track, restingOn } from "./index";
import type { Stretch } from "./run";
import { stretchOne } from "./stretch-one";
import { stretchThree } from "./stretch-three";
import { stretchTwo } from "./stretch-two";

/** Which way a scoop faces at the start, in radians to the right of the player. */
const FRONT = -0.45;

/**
 * The layout: a hundred steps in three stretches that loop past one another all through the
 * shell, on both faces of their ribbons. Each stretch opens with a scoop at the shell, which a
 * loose marble can be rolled back into, and ends by dropping the marble into the next one; the
 * last ends in the finish cup. To change the length, leave a stretch out or add one.
 *
 * Everything keeps a marble's room from everything else, and 0.5 cm from the shell. Whatever
 * is moved must be checked again for that: `tests/full-*.test.ts` do.
 */
const stretches: Stretch[] = [stretchOne(), stretchTwo(), stretchThree()];

export interface Scoop {
  section: Section;
  /** The number of its step. */
  first: number;
  /** Where the marble waits in it. */
  hollow: Station;
}

/** The scoops, in the order that the marble comes to them. */
export const scoops: Scoop[] = [];
let steps = 0;
for (const { hollow, sections } of stretches) {
  scoops.push({ section: sections[0]!, first: steps + 1, hollow });
  for (const section of sections) steps += section.steps;
}

/** Held so that the marble waits at the bottom of a scoop, and so that the scoop is in front, a little to the left. */
function openingAt({ hollow, section }: Scoop): Opening {
  const level = conjugate(fromUpTo(unit(hollow.up)));
  const mouth = rotate(level, section.stations[0]!.at);
  const facing = fromRotationVector({ x: 0, y: FRONT - Math.atan2(mouth.x, mouth.z), z: 0 });
  return { start: restingOn(hollow), opening: multiply(facing, level) };
}

export const firstTrack: Track = {
  ...openingAt(scoops[0]!),
  later: scoops.slice(1).map((scoop) => ({ ...openingAt(scoop), step: scoop.first })),
  sections: stretches.flatMap(({ sections }) => sections),
};
