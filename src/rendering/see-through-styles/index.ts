import type { SeeThroughStyle } from "../see-through";
import { style as style1 } from "./style-1";
import { style as style2 } from "./style-2";
import { style as style3 } from "./style-3";
import { style as style4 } from "./style-4";
import { style as style5 } from "./style-5";

/** Ways to show the marble behind track, for the owner to choose between. All but one will go. */
export const STYLES: readonly SeeThroughStyle[] = [style1, style2, style3, style4, style5];
