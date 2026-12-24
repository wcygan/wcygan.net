import type { ShaderName } from "./codes";
import type { Recipe } from "./kindle";
import { USES } from "./uses";

/** Comments, spaces and needless zeros don't have to travel to the browser. Only lines that begin with # have to stay lines. */
const slim = (code: string) =>
  code
    .replace(/\/\*[^]*?\*\/|\/\/.*/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .reduce((all, line) =>
      line.startsWith("#") || /(^|\n)#.*$/.test(all)
        ? `${all}\n${line}`
        : `${all} ${line}`,
    )
    .replace(/ *([*/=<>!&|?:;,(){}[\]]) */g, "$1")
    .replace(/(?<![-+]) ?([-+]) ?(?![-+])/g, "$1")
    .replace(/\b0+(\.\d)/g, "$1")
    .replace(/(\d\.)0+\b/g, "$1")
    .replace(/(\.\d*[1-9])0+\b/g, "$1");

/** What it takes to prepare each shader, in the order of `names`. */
export const recipes = <N extends ShaderName>(
  names: readonly N[],
  shaders: Record<N, { vertex: string; fragment: string }>,
): Recipe[] =>
  names.map((name) => [
    slim(shaders[name].vertex),
    slim(shaders[name].fragment),
    USES[name],
  ]);
