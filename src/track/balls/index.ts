import type { Track } from "../index";
import * as one from "./ball-1";
import * as two from "./ball-2";
import * as three from "./ball-3";
import * as four from "./ball-4";
import * as five from "./ball-5";
import * as six from "./ball-6";
import * as seven from "./ball-7";
import * as eight from "./ball-8";
import * as nine from "./ball-9";
import * as ten from "./ball-10";

/** Mazes that the owner is choosing between. All but one will go. The first five are kept from the batch before. */
export const BALLS: readonly { name: string; ball: Track }[] = [one, two, three, four, five, six, seven, eight, nine, ten];
/** Which of them are the latest, by number from 1. */
export const LATEST = { from: 6, to: 10 };
