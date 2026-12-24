/**
 * Still pictures of the first live frame. They are small, so one fills the screen as soon as the page arrives, and the scene later comes alive
 * in exactly the same place. The README says how to make them again.
 */
import { OPENINGS } from "./openings";

/** Two shapes of one still, and where its horizon is, in percent from the top. */
export type Still = [tall: string, wide: string, horizon: number];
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
      50 - 50 * OPENINGS[n % OPENINGS.length].sky,
    ],
  );

/**
 * Picks how this visit begins and shows the still of it, exactly where the live picture will be. Returns the number of the beginning.
 * Its source is also written into the page's HTML, to run before any other script has arrived, so it must not use anything from outside.
 */
export function begin(img: HTMLImageElement, stills: Still[], seed?: number) {
  const key = "bay-view-openings",
    openings = stills.length / 2,
    box = img.parentElement!.getBoundingClientRect(),
    wide = box.width / box.height || 1.6;
  let n = seed ?? 0;
  if (seed === undefined) {
    // The openings this tab saw last don't come again until half of them have been seen, so reloading always shows something else.
    let seen: number[] = [];
    try {
      const old = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(old)) seen = old;
    } catch {
      /* storage is blocked, so chance alone decides */
    }
    do n = Math.floor(Math.random() * stills.length);
    while (seen.includes(n % openings));
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify([n % openings, ...seen].slice(0, openings >> 1)),
      );
    } catch {
      /* as above */
    }
  }
  n %= stills.length;
  const [tall, broad, horizon] = stills[n] ?? ["", "", 43],
    upright = wide <= 0.8;
  // `openingHeight` and SHAPES say the same.
  const u = Math.min(1, Math.max(0, (1.45 - wide) / 0.95)),
    up = Math.tan(((44 + 13 * u * u * (3 - 2 * u)) * Math.PI) / 360),
    { style } = img;
  style.height = `${(upright ? 54.3 : 50.85) / up}%`;
  style.top = `${horizon}%`;
  style.transform = `translate(-50%, -${horizon}%)`;
  img.dataset.beginning = String(n);
  img.onerror = () => img.removeAttribute("src");
  img.src = upright ? tall : broad;
  return n;
}

/** Whether to load nothing more until someone presses play: for people who prefer less motion, save data, or have a very slow connection. Also written into the page's HTML. */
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
