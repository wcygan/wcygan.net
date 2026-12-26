/** Only for visits with ?time in the address: says when each step of the start was done and how the film runs, so that a phone can be checked without any tools. Nothing is sent anywhere. */
import { Readings } from "./readings";
import type { Inspect, Scene } from "./scene/index";

const box = document.body.appendChild(document.createElement("pre")),
  seconds = (ms: number) => `${(ms / 1000).toFixed(2).padStart(5)} s  `;
box.style.cssText =
  "position: fixed; pointer-events: none; z-index: 9; left: 10px; bottom: calc(48px + env(safe-area-inset-bottom)); margin: 0; padding: 10px 14px; border-radius: 9px; background: rgb(20 26 34 / .8); color: #fff; font: 13px/1.6 ui-monospace, monospace;";

/** When each step of the start was done. */
const start = () => {
  const marks = performance
      .getEntriesByType("mark")
      .filter((m) => m.name.startsWith("bay ")),
    last = (name: string) =>
      marks.findLast((m) => m.name.startsWith(`bay ${name}`))?.startTime;
  const page = performance.getEntriesByType(
      "navigation",
    )[0] as PerformanceNavigationTiming,
    files = (
      performance.getEntriesByType("resource") as PerformanceResourceTiming[]
    ).filter((f) => /\/assets\//.test(f.name));
  const steps: [string, number | undefined][] = [
    ["connected", page.requestStart],
    ["page arrived", page.responseEnd],
    ["still picture shown", last("still")],
    ["scene code running", last("code")],
    ["all files here", Math.max(...files.map((f) => f.responseEnd))],
    ["shaders ready", last("shaders")],
    ["scene built", last("head start")],
    ["first moving picture", last("first picture")],
    ["running", last("ready")],
  ];
  const kept = files.length > 0 && files.every((f) => f.transferSize === 0); // Safari and Chrome say so for files they had already
  return `${steps
    .filter(([, at]) => at !== undefined && Number.isFinite(at))
    .sort((a, b) => a[1]! - b[1]!)
    .map(([what, at]) => seconds(at!) + what)
    .join(
      "\n",
    )}\n${kept ? "files were kept from an earlier visit" : "files came over the network"}`;
};

/** Tells how this scene runs from now on. */
const follow = (inspect: Inspect) => {
  const readings = new Readings();
  let last = performance.now();
  inspect.watch = (_now, _dt, ms) => {
    last = performance.now();
    readings.add(ms, inspect.stats().goal);
  };
  return () =>
    `\n\n${performance.now() - last > 1_000 ? "resting, before that:" : "last 5 seconds:"}\n${readings.lines(inspect.stats()).join("\n")}`;
};

let began = "",
  over = false,
  scene: Scene | null = null,
  running = () => "";
const show = () => {
  // Once the film runs, the start is over and its times stay as they are.
  if (!over) {
    over = performance.getEntriesByName("bay ready").length > 0;
    began = start();
  }
  // A film that had to start again brings a new scene.
  const now = window.bayFilm?.scene ?? null;
  if (now !== scene) {
    scene = now;
    running = now ? follow(now.inspect) : () => "";
  }
  box.textContent = began + running();
};
setInterval(show, 500);
show();
