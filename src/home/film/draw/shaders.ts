/** The text of the three shaders. It travels in the page's HTML, so that work on them begins before any other code has arrived. */
import * as lake from "./lake";
import * as leaf from "./leaf";
import * as solid from "./solid";

/** Comments, spaces and needless zeros don't have to travel to the browser. */
const slim = (code: string) =>
  code
    .replace(/\/\*[^]*?\*\/|\/\/.*/g, "")
    .replace(/^\s+|\s+$/gm, "")
    .replace(/\n(?!#|precision)/g, " ")
    .replace(/ *([*/=<>!&|?:;,(){}[\]]) */g, "$1")
    .replace(/(?<![-+]) ([-+]) (?![-+])/g, "$1")
    .replace(/\b0+(\.\d)/g, "$1")
    .replace(/(\d\.)0+\b/g, "$1")
    .replace(/(\.\d*[1-9])0+\b/g, "$1")
    .trim();
/** The vertex and the fragment shader of each. */
export const SHADERS = [solid, leaf, lake].map(({ vertex, fragment }) => [
  slim(vertex),
  slim(fragment),
]);
