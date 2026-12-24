/** The text of the shaders that the first picture needs. It travels in the page's HTML, so that work on them begins before any other code has arrived. */
import { FIRST } from "./codes";
import * as finish from "./finish";
import * as lake from "./lake";
import * as leaf from "./leaf";
import { recipes } from "./slim";
import * as solid from "./solid";

export const SHADERS = recipes(FIRST, { solid, lake, leaf, finish });
