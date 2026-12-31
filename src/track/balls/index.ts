import type { Track } from "../index";
import * as original from "./ball-1";
import * as tower from "./ball-2";
import * as plates from "./ball-3";
import * as machine from "./ball-4";
import * as coaster from "./ball-5";
import * as clockwork from "./ball-6";
import * as gauntlet from "./ball-7";
import * as nest from "./ball-8";
import * as cliffs from "./ball-9";
import * as fairground from "./ball-10";

/**
 * All the mazes a player can choose from, the easiest first and the hardest last. Players know
 * them by their place in this row; the numbers of the files only say in which order they were made.
 */
export const BALLS: readonly { name: string; ball: Track }[] = [
  tower,
  machine,
  fairground,
  plates,
  nest,
  clockwork,
  original,
  coaster,
  gauntlet,
  cliffs,
];
