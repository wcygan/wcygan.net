/** What to prepare once the first picture is there. */
import { FIRST, LATE, type ShaderName } from "./codes";
import type { Recipe } from "./kindle";
import { LATE_SHADERS } from "./shaders-late";

/** A shader with what it has between #ifdef `word` and #else or #endif. */
const variant = ([vertex, fragment, use]: Recipe, word: string): Recipe => {
  const [a, b] = [vertex, fragment].map((code) =>
    code.replace("\n", `\n#define ${word}\n`),
  );
  return [a, b, use];
};

/** All of them, those that are missed most first. Two of the `first` come once more: solid things now with all details, and trees as the lake mirrors them. Opacity says something else there, so it must not take away samples. */
export function lateRecipes(first: readonly Recipe[]): [ShaderName, Recipe][] {
  const again = (name: (typeof FIRST)[number], word: string) =>
      variant(first[FIRST.indexOf(name)], word),
    [vertex, fragment, { layouts }] = again("leaf", "MIRRORED"),
    [surface, ...others] = LATE.map((name, n): [ShaderName, Recipe] => [
      name,
      LATE_SHADERS[n],
    ]);
  return [
    surface,
    ["solid", again("solid", "FINE")],
    ...others,
    ["leaf", [vertex, fragment, { on: "drawing", layouts }]],
  ];
}
