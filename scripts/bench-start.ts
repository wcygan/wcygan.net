/**
 * Tells whether a change made the film on the home page start later: it opens the built page of the working copy and of a commit in turn, each time as a first
 * visit over a phone's connection. See "Does it start later now?" in src/home/film/README.md.
 */
import type { ChildProcess } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  CONNECTIONS,
  Pipe,
  keys,
  serveBuilt,
  type Sent,
} from "./bench-connection";
import { median } from "./bench-film-compare";
import { output, unpack } from "./bench-film";
import { CdpConnection, findChrome, startBrowser } from "./benchmark-browser";

const USAGE = `Usage: bun run bench:start [--against=HEAD] [--visits=12] [--connection=phone] [--shape=phone]

Compares how soon the built home page of the working copy and of a commit show something. Run "bun run build" first.
  --against     the commit, branch or tag to compare with, or the folder of a site that is built already
  --visits      how often each is opened; more visits find smaller changes
  --connection  phone (9 Mbit/s, 60 ms), cable (60 Mbit/s, 20 ms) or none (as fast as it goes)
  --shape       phone (390 × 844, 3x) or desk (1440 × 900, 2x)
  --slower      how many times slower than this computer the page runs, such as 4 for a phone that is a few years old
  --every       list every step of the start, not only the main ones, and the files of the last visit`;

const SHAPES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  desk: { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false },
};
/** What is measured, by the names that the page gives these moments. */
const MOMENTS = [
  ["first paint", "paint"],
  ["still picture", "bay still"],
  ["film's code runs", "bay code"],
  ["shaders ready", "bay shaders"],
  ["scene built", "bay head start"],
  ["all parts here", "bay go"],
  ["first live picture", "bay first picture"],
  ["film runs", "bay ready"],
] as const;
type Moments = Record<string, number>;

/** What came through the connection before the film ran, in milliseconds since the visit began. */
const list = (name: string, files: Sent[]) =>
  [
    `${name.padEnd(38)}asked   first    last    bytes`,
    ...files.map(
      ({ name, asked, first, last, size }) =>
        name.replace("/assets/", "").slice(0, 36).padEnd(36) +
        [asked, first, last].map((n) => n.toFixed(0).padStart(7)).join(" ") +
        size.toLocaleString("en").padStart(9),
    ),
  ].join("\n");

/** One first visit, in a window that knows nothing of any other. */
async function visit(
  browser: CdpConnection,
  port: number,
  url: string,
  shape: (typeof SHAPES)[keyof typeof SHAPES],
  slower: number,
): Promise<Moments> {
  const { browserContextId } = await browser.call<{ browserContextId: string }>(
      "Target.createBrowserContext",
      { disposeOnDetach: true },
    ),
    { targetId } = await browser.call<{ targetId: string }>(
      "Target.createTarget",
      { url: "about:blank", browserContextId },
    ),
    page = await CdpConnection.connect(
      `ws://127.0.0.1:${port}/devtools/page/${targetId}`,
    );
  try {
    await page.call("Page.enable");
    await page.call("Runtime.enable");
    await page.call("Emulation.setDeviceMetricsOverride", shape);
    if (shape.mobile)
      await page.call("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 5,
      });
    await page.call("Emulation.setCPUThrottlingRate", { rate: slower });
    await page.call("Page.navigate", { url });
    for (const end = Date.now() + 40_000; Date.now() < end; ) {
      await Bun.sleep(80);
      const found = await page
        .evaluate<Moments | null>(
          `(() => {
            const at = {};
            for (const m of performance.getEntriesByType("mark")) at[m.name] ??= m.startTime;
            at.paint = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
            return at["bay ready"] === undefined ? null : at;
          })()`,
        )
        .catch(() => null);
      if (found) return found;
    }
    throw new Error(`The film at ${url} didn't start.`);
  } finally {
    page.close();
    await browser.call("Target.disposeBrowserContext", { browserContextId });
  }
}

function options(args: string[]) {
  const chosen = {
    against: "HEAD",
    visits: 12,
    connection: "phone" as keyof typeof CONNECTIONS,
    shape: "phone" as keyof typeof SHAPES,
    slower: 1,
    every: false,
  };
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === "--every") {
      chosen.every = true;
      continue;
    }
    const [, name, value] =
      /^--(against|visits|connection|shape|slower)=(.+)$/.exec(arg) ?? [];
    if (name === "against") chosen.against = value;
    else if (name === "visits" && +value > 0) chosen.visits = Math.ceil(+value);
    else if (name === "slower" && +value >= 1) chosen.slower = +value;
    else if (name === "connection" && value in CONNECTIONS)
      chosen.connection = value as keyof typeof CONNECTIONS;
    else if (name === "shape" && value in SHAPES)
      chosen.shape = value as keyof typeof SHAPES;
    else throw new Error(`Unknown option: ${arg}\n\n${USAGE}`);
  }
  return chosen;
}

const isBuilt = (folder: string) =>
  readdir(folder).then(
    (files) => files.includes("index.html"),
    () => false,
  );

async function main() {
  const { against, visits, connection, shape, slower, every } = options(
      process.argv.slice(2),
    ),
    started = performance.now(),
    here = resolve(".output/public"),
    folder = await mkdtemp(join(tmpdir(), "bench-start-")),
    programs: ChildProcess[] = [],
    stops: (() => void)[] = [];
  try {
    if (!(await isBuilt(here)))
      throw new Error('Nothing is built here. Run "bun run build" first.');
    let old = resolve(against);
    if (!(await isBuilt(old))) {
      console.log(`Building ${against}…`);
      const copy = join(folder, "before");
      await unpack(against, copy);
      await output([process.execPath, "run", "build"], copy);
      old = join(copy, ".output/public");
    }
    const pipe = new Pipe(CONNECTIONS[connection]),
      { pem, flag } = await keys(folder),
      sites = await Promise.all(
        [old, here].map((site) => serveBuilt(site, pipe, pem)),
      ),
      { browser, port } = await startBrowser(
        await findChrome(),
        join(folder, "chrome"),
        [flag],
      ),
      { webSocketDebuggerUrl } = (await (
        await fetch(`http://127.0.0.1:${port}/json/version`)
      ).json()) as { webSocketDebuggerUrl: string },
      control = await CdpConnection.connect(webSocketDebuggerUrl);
    programs.push(browser);
    stops.push(...sites.map((site) => site.stop));

    const seen: Moments[][] = [[], []],
      files: Sent[][] = [];
    for (let n = -1; n < visits; n++)
      // Take turns at going first, so that neither gains from it. The first pair only warms Chrome up.
      for (const i of n % 2 ? [1, 0] : [0, 1]) {
        await sites[i].next();
        const at = await visit(
          control,
          port,
          `${sites[i].url}?seed=${(n + 32) * 5}`,
          SHAPES[shape],
          slower,
        );
        at.bytes = pipe.bytes;
        if (n >= 0) seen[i].push(at);
        files[i] = pipe.files.filter((f) => f.last < at["bay ready"]);
      }

    const ms = (n: number) => `${n.toFixed(0)} ms`,
      row = (name: string, key: string, show = ms) => {
        const [before, after] = seen.map((s) => s.map((at) => at[key])),
          changes = after.map((b, i) => b - before[i]),
          middle = median(changes),
          // The middle of so many differences is itself uncertain by about this much.
          give =
            (1.4826 *
              median(changes.map((c) => Math.abs(c - middle))) *
              1.2533 *
              1.96) /
            Math.sqrt(changes.length);
        return [
          name.padEnd(20),
          show(median(before)).padStart(10),
          show(median(after)).padStart(14),
          `${middle < 0 ? "−" : "+"}${show(Math.abs(middle))}`.padStart(11),
          `± ${show(give)}`.padStart(10),
        ].join("");
      };
    const main = MOMENTS.map(([, key]) => key as string),
      others = Object.keys(seen[1][0])
        .filter((key) => key.startsWith("bay ") && !main.includes(key))
        .map((key) => [key.slice(4), key] as const),
      moments = [...MOMENTS, ...(every ? others : [])]
        .filter(([, key]) =>
          seen.every((s) => s.every((at) => at[key] !== undefined)),
        )
        .sort((a, b) => seen[1][0][a[1]] - seen[1][0][b[1]]);
    console.log(`
${"".padEnd(20)}${"before".padStart(10)}${"working copy".padStart(14)}${"change".padStart(11)}
${moments.map(([name, key]) => row(name, key)).join("\n")}
${row("sent until then", "bytes", (n) => `${(n / 1000).toFixed(0)} kB`)}

${every ? `${["before", "working copy"].map((name, i) => list(name, files[i])).join("\n\n")}\n\n` : ""}${visits} first visits to each, ${connection} connection, ${shape}'s screen${slower > 1 ? `, ${slower} times slower` : ""}, in ${((performance.now() - started) / 1000).toFixed(0)} s`);
  } finally {
    for (const stop of stops) stop();
    for (const program of programs) program.kill("SIGKILL");
    await Bun.sleep(200);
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
