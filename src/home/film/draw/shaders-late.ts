/** The text of the shaders that come after the first picture. The build writes the finished text in here, so nobody has to download its comments, or this work. See scripts/home-film-plugin.ts. */
import { LATE } from "./codes";
import * as glass from "./glass";
import * as glow from "./glow";
import * as shadow from "./shadow";
import { recipes } from "./slim";
import * as spray from "./spray";
import * as surface from "./surface";

export const LATE_SHADERS = recipes(LATE, {
  surface,
  shadow,
  glow,
  glass,
  spray,
});
