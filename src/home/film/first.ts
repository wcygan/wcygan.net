/**
 * What the page does before any of its code has arrived. Preparing the shaders
 * and fetching the scene take the longest, so scripts in the HTML begin with
 * both. Only the build uses this file: it writes these functions into the page
 * as they stand here and in their own files, so none may use anything from
 * outside of itself.
 */
import { scene, worker } from "virtual:home-film";
import { kindle, openCard } from "./draw/kindle";
import { SHADERS } from "./draw/shaders";
import { early } from "./load/early";
import { JOBS } from "./load/index";
import { calm } from "./still";

/** The list of articles was on this page once, at #writing. */
function moved() {
  const old = location.hash === "#writing";
  if (old) location.replace("/writing/#writing");
  return old;
}

/** Says so if the page's own code never arrives. The links work without it. */
function admit() {
  window.addEventListener("unhandledrejection", ({ reason }) => {
    const words = document.querySelector(".bay-loading span");
    if (words && /import|module/i.test(String(reason)))
      words.textContent = "The bay didn’t load. Reload to try again.";
  });
}

/** Asks for the scene's code before the page's own code does. */
function hurry(codes: string[]) {
  for (const href of codes)
    document.head.append(
      Object.assign(document.createElement("link"), {
        rel: "modulepreload",
        href,
        crossOrigin: "anonymous",
        fetchPriority: "low",
      }),
    );
}

/** Data that can stand in a script without ending it. */
const data = (value: unknown) =>
  JSON.stringify(value).replaceAll("<", "\\u003c");

/**
 * There are two, because the second is long, and the first need not wait until
 * all of that has arrived. Whoever only gets the still for now is spared both.
 */
export const firstScripts = () => [
  `(${admit})();if(!(${moved})()&&!(${calm})()){(${hurry})(${data(scene)});window.bayEarly=(${early})(${data(worker)},${data(JOBS)});window.bayCard=(${openCard})()}`,
  `if("bayCard"in window)window.bayKindled=(${kindle})(window.bayCard,${data(SHADERS)})`,
];
