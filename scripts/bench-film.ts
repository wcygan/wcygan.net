/**
 * Tells whether a change made the film on the home page slower to draw: it has the working copy and a commit draw the
 * same visit in turn, as fast as they can. See "Is it slower now?" in src/home/film/README.md.
 */
import type { ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NOTICEABLE, compare, type Pair } from "./bench-film-compare";
import {
  findChrome,
  navigate,
  serve,
  startBrowser,
  type CdpConnection,
} from "./benchmark-browser";

/**
 * What the film is drawn for. A phone's graphics card is ten or twenty times slower than a computer's, so there it's the number of dots that takes the time. To feel
 * the same here, the phone's picture gets `more` times as many dots in each direction.
 */
const SHAPES = {
  desk: {
    screen: { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false },
    more: 1,
  },
  phone: {
    screen: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
    more: 3,
  },
};
type Shape = (typeof SHAPES)[keyof typeof SHAPES];
/** Pictures drawn between two measurements, each a 60th of a second of film. */
const STRETCH = 60;
const USAGE = `Usage: bun run bench:film [--against=HEAD] [--shape=desk] [--visit=7] [--rounds=3] [--seconds=15]

Compares how long the working copy and a commit take to draw the film.
  --against  the commit, branch or tag to compare with
  --shape    desk (1440 × 900, 2x) or phone (390 × 844, with so many dots that they take most of the time, as on a phone)
  --visit    which visit to draw, as with ?seed=7 in the address
  --rounds   how often both are loaded afresh; more rounds find smaller changes
  --seconds  how much of the film is drawn in every round`;

/** Runs in the page before anything else. Once the film is ready, its clock stands still until the benchmark moves it. */
const TAKE_THE_CLOCK = `(() => {
  const request = requestAnimationFrame.bind(window), cancel = cancelAnimationFrame.bind(window),
    mark = performance.mark.bind(performance), waiting = new Map();
  let taken = false, id = 1e9, tick = null, now = 0;
  performance.mark = (name, options) => {
    if (name === "bay ready") { taken = true; now = performance.now(); }
    return mark(name, options);
  };
  window.requestAnimationFrame = (f) => taken ? (waiting.set(++id, f), id) : request(f);
  window.cancelAnimationFrame = (n) => { if (!waiting.delete(n)) cancel(n); };
  const frame = (rate = 60) => {
    now += 1000 / rate;
    for (const [n, f] of [...waiting]) {
      // The moving icons ask for pictures too. Only the film counts here.
      if (tick && f !== tick) continue;
      waiting.delete(n);
      let drew = false;
      window.bay.inspect.watch = () => { drew = true; };
      f(now);
      if (drew) { tick = f; return; }
    }
    throw new Error("The film stopped drawing.");
  };
  window.checkPacing = () => {
    // Loading scenery can wake the film during a frame. Extra loops would hide
    // here because the benchmark advances just one callback at a time.
    const pending = [...waiting.values()].filter(f => f === tick).length;
    if (pending !== 1) throw new Error("The film queued " + pending + " frames instead of one.");
    // A phone offered 120 refreshes should draw on all of them. This checks
    // scheduling only, outside the timed run, at the ordinary picture size.
    window.bay.inspect.hold(null);
    for (let i = 0; i < 120; i++) frame(120);
    const rate = Math.round(1000 / window.bay.inspect.stats().goal);
    if (rate !== 120) throw new Error("The film aimed for " + rate + " fps at 120 Hz.");
  };
  window.benchFilm = async (pictures) => {
    const gl = document.querySelector("canvas[role=img]").getContext("webgl2"), pixel = new Uint8Array(4),
      finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    // The first pictures after a rest are slower.
    for (let i = 0; i < 5; i++) frame();
    finish();
    let script = 0;
    const start = performance.now();
    for (let i = 0; i < pictures; i++) {
      const a = performance.now();
      frame();
      script += performance.now() - a;
      if (i % 10 === 9) finish();
    }
    finish();
    const all = performance.now() - start;
    if (gl.isContextLost()) throw new Error("The graphics card was lost.");
    return { all: all / pictures, script: script / pictures };
  };
})()`;

interface Cost {
  all: number;
  script: number;
}

function options(args: string[]) {
  const chosen = {
    against: "HEAD",
    shape: "desk" as keyof typeof SHAPES,
    visit: 7,
    rounds: 3,
    seconds: 15,
  };
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    }
    const [, name, value] =
      /^--(against|shape|visit|rounds|seconds)=(.+)$/.exec(arg) ?? [];
    if (name === "against") chosen.against = value;
    else if (name === "shape" && value in SHAPES)
      chosen.shape = value as keyof typeof SHAPES;
    else if (name && Number.isInteger(+value) && +value >= +(name !== "visit"))
      chosen[name as "visit" | "rounds" | "seconds"] = +value;
    else throw new Error(`Unknown option: ${arg}\n\n${USAGE}`);
  }
  return chosen;
}

export async function output(
  command: string[],
  cwd = process.cwd(),
): Promise<string> {
  const run = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" }),
    [text, problem] = await Promise.all([
      new Response(run.stdout).text(),
      new Response(run.stderr).text(),
    ]);
  if (await run.exited)
    throw new Error(problem.trim() || `${command[0]} failed.`);
  return text.trim();
}

/** Writes the commit's files and its packages into a folder. Vite doesn't serve packages through a link, but Bun has copies at hand. */
export async function unpack(commit: string, folder: string) {
  await mkdir(folder);
  const archive = `${folder}.tar`;
  await output(["git", "archive", `--output=${archive}`, commit]);
  await output(["tar", "-xf", archive, "-C", folder]);
  await rm(archive);
  await output(
    [process.execPath, "install", "--frozen-lockfile", "--ignore-scripts"],
    folder,
  );
}

async function prepare(page: CdpConnection, { screen }: Shape) {
  await page.call("Page.enable");
  await page.call("Runtime.enable");
  await page.call("Emulation.setDeviceMetricsOverride", screen);
  if (screen.mobile)
    await page.call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.call("Page.addScriptToEvaluateOnNewDocument", {
    source: TAKE_THE_CLOCK,
  });
}

async function load(
  page: CdpConnection,
  url: string,
  visit: number,
  { more }: Shape,
) {
  await navigate(page, `${url}?seed=${visit}`);
  return page.evaluate<string>(`(async () => {
    // Shaders and details still come after the first picture. Not every version has the same ones, so wait until nothing new has arrived for a while.
    for (let end = performance.now() + 20000, many = 0, since = 0; ; await new Promise((r) => setTimeout(r, 20))) {
      const now = performance.now(), marks = performance.getEntriesByType("mark").length;
      if (marks !== many) { many = marks; since = now; }
      if (window.bay && performance.getEntriesByName("bay baja").length && now - since > 300) break;
      if (now > end) throw new Error("The film didn't start.");
    }
    window.bay.inspect.hold(0);
    // Every picture is followed by a little of the work on what has arrived.
    await window.benchFilm(100);
    if (${more} > 1) {
      const { painter } = window.bay.inspect, { picture, mirror, sharpen } = painter;
      painter.resize(...[picture, mirror].map((s) => [${more} * s.width, ${more} * s.height]), sharpen);
    }
    const gl = document.querySelector("canvas[role=img]").getContext("webgl2"),
      info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  })()`);
}

async function main() {
  const { against, visit, rounds, seconds, ...rest } = options(
      process.argv.slice(2),
    ),
    shape = SHAPES[rest.shape],
    started = performance.now(),
    commit = await output([
      "git",
      "rev-parse",
      "--verify",
      "--short",
      `${against}^{commit}`,
    ]).catch(() => {
      throw new Error(`Git knows no commit called ${against}.`);
    }),
    chrome = await findChrome(),
    folder = await mkdtemp(join(tmpdir(), "bench-film-")),
    programs: ChildProcess[] = [];
  let stopped = false;
  /** Whatever still runs then fails, and the folder is cleared as after any other failure. */
  const stop = () => {
    stopped = true;
    for (const program of programs) program.kill("SIGKILL");
  };
  process.once("SIGINT", stop);

  try {
    console.log(`Comparing the working copy with ${against} (${commit})…`);
    const old = join(folder, "before");
    await unpack(commit, old);
    if (stopped) throw new Error("Stopped.");
    // Each version has a Chrome of its own, because a tab behind another one doesn't draw.
    const open = async (name: string) => {
      const { browser, connection } = await startBrowser(
        chrome,
        join(folder, `chrome-${name}`),
      );
      programs.push(browser);
      await prepare(connection, shape);
      return connection;
    };
    const [before, after, ...pages] = await Promise.all([
        serve(old, programs),
        serve(process.cwd(), programs),
        open("before"),
        open("after"),
      ]),
      urls = [before, after];
    // The first visit prepares the code and the shaders. It doesn't count.
    const [graphics] = await Promise.all(
      pages.map((page, i) => load(page, urls[i], visit, shape)),
    );
    if (/swiftshader|llvmpipe|software/i.test(graphics))
      throw new Error(
        `Chrome draws without a graphics card here (${graphics}), so the times would mean nothing.`,
      );

    const all: Pair[][] = [],
      script: Pair[][] = [];
    for (let round = 0; round < rounds; round++) {
      await Promise.all(
        pages.map((page, i) => load(page, urls[i], visit, shape)),
      );
      all.push([]);
      script.push([]);
      for (let s = 0; s < seconds; s++) {
        // Take turns at going first, so that neither gains from it.
        const costs: Cost[] = [];
        for (const i of (s + round) % 2 ? [1, 0] : [0, 1])
          costs[i] = await pages[i].evaluate<Cost>(`benchFilm(${STRETCH})`);
        all[round].push({ before: costs[0].all, after: costs[1].all });
        script[round].push({ before: costs[0].script, after: costs[1].script });
      }
    }

    await pages[1].evaluate("checkPacing()");

    const signed = (n: number) =>
        `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}%`,
      row = (name: string, rounds: Pair[][], noticeable: number) => {
        const { before, after, change, least, most, verdict } = compare(
          rounds,
          noticeable,
        );
        return [
          name.padEnd(14),
          `${before.toFixed(2)} ms`.padStart(9),
          `${after.toFixed(2)} ms`.padStart(14),
          signed(change).padStart(9),
          `${signed(least)} to ${signed(most)}`.padStart(19),
          `   ${verdict}`,
        ].join("");
      },
      took = ((performance.now() - started) / 1000).toFixed(0);
    console.log(`
${"per picture".padEnd(14)}${commit.padStart(9)}${"working copy".padStart(14)}${"change".padStart(9)}${"rounds".padStart(19)}
${row("all", all, NOTICEABLE.all)}
${row("script only", script, NOTICEABLE.script)}

${rounds} × ${seconds} seconds of film at ${shape.screen.width} × ${shape.screen.height}${shape.more > 1 ? `, ${shape.more} × ${shape.more} times the dots` : `, ${shape.screen.deviceScaleFactor}x`}, in ${took} s
${graphics}`);
  } finally {
    if (stopped) console.error("Stopped.");
    stop();
    // They write to the folder until they are gone.
    await Promise.all(
      programs.map(
        (p) =>
          p.exitCode !== null ||
          p.signalCode !== null ||
          new Promise((done) => p.once("exit", done)),
      ),
    );
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

if (import.meta.main) {
  try {
    await main();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
