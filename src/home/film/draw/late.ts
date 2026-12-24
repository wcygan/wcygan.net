/** What to prepare once the first picture is there. */
import { FIRST, LATE, type ShaderName } from "./codes";
import type { Recipe } from "./kindle";
import { LATE_SHADERS } from "./shaders-late";

/** Whatever a shader has between #ifdef FINE and #endif. */
const fine = (code: string) => code.replace("\n", "\n#define FINE\n");

/** All of them, those that are missed most first. One of the `first` comes once more, now with all details. */
export function lateRecipes(first: readonly Recipe[]): [ShaderName, Recipe][] {
  const [vertex, fragment, use] = first[FIRST.indexOf("solid")],
    [surface, ...others] = LATE.map((name, n): [ShaderName, Recipe] => [
      name,
      LATE_SHADERS[n],
    ]);
  return [surface, ["solid", [fine(vertex), fine(fragment), use]], ...others];
}
