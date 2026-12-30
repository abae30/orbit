import type { Track } from "../index";
import * as one from "./ball-1";
import * as two from "./ball-2";
import * as three from "./ball-3";
import * as four from "./ball-4";
import * as five from "./ball-5";

/** Mazes that the owner is choosing between. All but one will go. */
export const BALLS: readonly { name: string; ball: Track }[] = [one, two, three, four, five];
