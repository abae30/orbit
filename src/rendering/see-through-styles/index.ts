import type { SeeThroughStyle } from "../see-through";
import { style as style1 } from "./style-1";
import { style as style2 } from "./style-2";
import { style as style3 } from "./style-3";

/** Ways to show the marble behind track that the player can choose between. The first is the default. */
export const STYLES: readonly SeeThroughStyle[] = [style1, style2, style3];
