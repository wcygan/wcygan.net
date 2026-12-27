/** Puts the still where it belongs in a page that has lost what the first script did. */
import { STILLS } from "virtual:home-film-files";
import TOPS from "./blur.json";
import { BEGINNINGS, SKY } from "./openings";
import { choose, place } from "./still";

export const again = (box: HTMLElement) =>
  place(box, (window.bayStill ??= choose(STILLS, BEGINNINGS)), SKY, TOPS);
