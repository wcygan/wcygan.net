/**
 * Still pictures of the first live frame. They are small, so one fills the screen as soon as the page arrives, and the scene later comes alive
 * in exactly the same place. The README says how to make them again.
 */
import { OPENINGS } from "./openings";
import { draw, waves } from "./sketch";
import SKETCHES from "./stills/sketches.json";

/** Two shapes of one still, and where its horizon is, from 0 in the middle to 1 at the top. */
export type Still = [tall: string, wide: string, sky: number];
const files = import.meta.glob<string>("./stills/*.avif", {
  eager: true,
  query: "?url",
  import: "default",
});
/** One for each beginning. */
export const STILLS = Object.keys(files)
  .filter((name) => name.endsWith("-tall.avif"))
  .sort()
  .map(
    (name, n): Still => [
      files[name],
      files[name.replace("-tall", "-wide")],
      OPENINGS[n % OPENINGS.length].sky,
    ],
  );

/** How this visit begins, and its still, which is already on its way. */
export interface Chosen {
  /** The number of the beginning. */
  n: number;
  /** What to show until the still is here. */
  sketch: string;
  /** An address for the still, once it has arrived. */
  picture: Promise<string>;
  /** It has the tall shape. */
  tall: boolean;
  sky: number;
}
declare global {
  interface Window {
    bayStill?: Chosen;
  }
}

// The source of the functions below is also written into the page's HTML, to run before any other script has arrived, so they must not use anything from outside.

/** Picks how this visit begins, and asks for the still of it. With ?seed=7 in the address, every visit is the same. */
export function choose(stills: Still[], sketches: string[]): Chosen {
  const key = "bay-view-openings",
    places = sketches.length,
    seed = new URLSearchParams(location.search).get("seed");
  // Whatever the address says, this has to be the number of a still.
  let n = Math.abs(Math.trunc(Number(seed) % stills.length)) || 0;
  if (!seed) {
    // The places this tab saw last don't come again until half of them have been seen, so reloading always shows something else.
    let seen: number[] = [];
    try {
      const old = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(old)) seen = old;
    } catch {
      /* storage is blocked, so chance alone decides */
    }
    do n = Math.floor(Math.random() * stills.length);
    while (seen.includes(n % places));
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify([n % places, ...seen].slice(0, places >> 1)),
      );
    } catch {
      /* as above */
    }
  }
  n %= stills.length;
  const [upright, wide, sky] = stills[n],
    tall = innerWidth / innerHeight <= 0.8,
    file = tall ? upright : wide;
  return {
    n,
    sketch: sketches[n % places],
    // Safari would let the film's code go before a picture, whatever its priority, but not before this.
    picture: fetch(file, { priority: "high" })
      .then((answer) => answer.blob())
      .then(
        (still) => URL.createObjectURL(still),
        () => file,
      ),
    tall,
    sky,
  };
}

/** Shows the sketch at once, and then the still, both exactly where the live picture will be. The sketch goes onto the canvas before the still. */
export function place(
  img: HTMLImageElement,
  { sketch, picture, tall, sky }: Chosen,
  { waves, draw }: typeof TOOLS,
) {
  const canvas = img.previousElementSibling as HTMLCanvasElement,
    { clientWidth, clientHeight } = img.parentElement!,
    // Half the height of what the live camera sees, as a tangent. `openingHeight` says the same.
    u = Math.min(
      1,
      Math.max(0, (1.45 - (clientWidth / clientHeight || 1.6)) / 0.95),
    ),
    up = Math.tan(((44 + 13 * u * u * (3 - 2 * u)) * Math.PI) / 360),
    eye = clientHeight / 2 / up,
    /** Both have some room to spare. `whole` is half their height, as `SHAPES` and `SKETCH` say. */
    fit = ({ style }: HTMLElement, whole: number) => {
      // Because it sees more, it looks down a little more to have its horizon in the same place. Turning it around the eye makes up for that.
      const turn = Math.atan(sky * whole) - Math.atan(sky * up);
      style.height = `${(whole / up) * 100}%`;
      style.transform = `translate(-50%, -50%) perspective(${eye}px) translateZ(${eye}px) rotateX(${turn}rad) translateZ(${-eye}px)`;
    },
    // It comes up softly over the sketch. Without it, the sketch stays.
    show = () => {
      if (img.naturalWidth) img.classList.add("bay-shown");
    };
  fit(canvas, 0.543);
  const color = draw(canvas, sketch, waves()),
    // On an iPhone this strip colors the top of the screen. `onSky` in play.ts goes on with it.
    strip = document.querySelector<HTMLElement>(".home-sky");
  if (strip) strip.style.backgroundColor = color;
  fit(img, tall ? 0.543 : 0.5085);
  img.onload = () => performance.mark("bay still");
  void picture.then((still) => {
    img.src = still;
    img.decode().then(show, show);
  });
}

/** Whether to load nothing more until someone presses play: for people who prefer less motion, save data, or have a very slow connection. */
export function calm() {
  const line = (
    navigator as { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    line?.saveData === true ||
    /2g/.test(line?.effectiveType ?? "")
  );
}

/** What `place` needs to draw a sketch. */
export const TOOLS = { waves, draw };

/** All of the above, for whoever has loaded this file. */
export const placeHere = (img: HTMLImageElement) =>
  place(img, (window.bayStill ??= choose(STILLS, SKETCHES)), TOOLS);
