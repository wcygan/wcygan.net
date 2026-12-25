/**
 * What the page does before any of its code has arrived. Preparing the shaders
 * and fetching the scene take the longest, so scripts in the HTML begin with
 * both. The rest of the page follows when the film no longer needs the
 * connection and the processor for itself. Only the build uses this file: it
 * writes these functions into the page as they stand here and in their own
 * files, so none may use anything from outside of itself.
 */
import { film, page, worker } from "virtual:home-film";
import { LAKE, STILLS } from "virtual:home-film-files";
import { kindle, link, openCard, tryOut, workshop } from "./draw/kindle";
import { SHADERS } from "./draw/shaders";
import TOPS from "./blur.json";
import { early } from "./load/early";
import { OTHERS } from "./load/index";
import { BEGINNINGS, OPENINGS, SKY, startOf } from "./openings";
import { calm, choose, place } from "./still";

declare global {
  interface Window {
    /** Fetches the rest of the page, which makes the menu and the buttons work, or also runs it. While developing it is simply there. */
    bayPage?: (run: boolean) => void;
  }
}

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
      words.textContent = "The lake didn’t load. Reload to try again.";
  });
}

/** Runs the film's code, and tells what it needs to run the rest of the page. In both lists the first file is the one to run. */
function run(
  load: (file: string) => Promise<{ play?: () => void }>,
  film: string[],
  page: string[],
  waits: boolean,
) {
  const fetchSoon = (files: string[]) => {
      for (const href of files)
        document.head.append(
          Object.assign(document.createElement("link"), {
            rel: "modulepreload",
            href,
            crossOrigin: "anonymous",
            fetchPriority: "low",
          }),
        );
    },
    rest = (window.bayPage = (run) => {
      if (!page[0]) return;
      const early = document.readyState === "loading";
      if (!run || early) fetchSoon(page);
      if (!run) return;
      const go = () => void load(page[0]);
      // React can't take over a page of which only the beginning has arrived.
      if (early)
        document.addEventListener("DOMContentLoaded", go, { once: true });
      else go();
    });
  if (waits) {
    rest(true);
    return;
  }
  // With this, the still comes before the film's code. Safari would turn that around for code that is only asked to run.
  fetchSoon(film);
  load(film[0]).then(
    ({ play }) => play!(),
    () => rest(true),
  );
  // In case the film gets stuck.
  setTimeout(rest, 15_000, true);
}

/** Asks for the file that a visit begins with. It is long, so whatever makes use of it goes first. Safari shares the connection between all it has asked for, so there it waits until the still has come. */
function begin() {
  const go = () => window.bayEarly?.begin();
  if (/Apple/.test(navigator.vendor)) void window.bayStill!.picture.then(go);
  else go();
}

/** Data that can stand in a script without ending it. */
const data = (value: unknown) =>
  JSON.stringify(value).replaceAll("<", "\\u003c");

/** Goes before everything else in the page. Whoever only gets the still for now is spared the rest. */
export const firstScript = () =>
  `(${admit})();if(!(${moved})()){window.bayStill=(${choose})(${data(STILLS)},${BEGINNINGS});const waits=(${calm})();if(!waits)window.bayEarly=(${early})(${data(worker)},${data(LAKE)}+(${startOf})(bayStill.n%${OPENINGS.length},bayStill.tall),${data(OTHERS)});(${run})(file=>import(file),${data(film)},${data(page)},waits);(${begin})()}`;

/** Goes into the box for the stills, before them, so that they are never seen anywhere else. */
export const stillScript = () =>
  `if(window.bayStill)(${place})(document.currentScript.parentElement,window.bayStill,${SKY},${data(TOPS)})`;

/** What visitors without JavaScript see: one of the stills, and nothing that only a script can finish. */
export const lonelyStyle = () =>
  `.bay-loading, .bay-blur { display: none } .bay-still { inset: 0; background: url(${STILLS}00-wide.avif) center / cover }`;

/** Goes after everything that is to be seen, because it is long. Each shader has a script of its own, so work on the first ones begins while the others are still arriving. */
export const shaderScripts = () =>
  [
    `if(window.bayEarly)window.bayKindled=(${kindle})({openCard:${openCard},link:${link},tryOut:${tryOut},workshop:${workshop}})`,
    "window.bayShaders=[];function shader(recipe){bayShaders.push(recipe);window.bayKindled?.add(recipe)}",
    ...SHADERS.map((recipe) => `shader(${data(recipe)})`),
  ]
    .map((script) => `<script>${script}</script>`)
    .join("");
