/** What the page's HTML does before any other code has arrived. The build writes these functions into it as they stand, so they are also run that way here. */
import { expect, test, vi } from "vitest";
import TOPS from "../blur.json";
import { early } from "../load/early";
import type { Work } from "../load/worker";
import { BEGINNINGS, SHAPES, SKY, openingHeight } from "../openings";
import { KINDS, bind, unbind, type Part } from "../pack/bundle";
import { mulberry } from "../scene/kit";
import { calm, choose, place } from "../still";

/** A function made from its source alone. Anything it uses from outside, except for what a browser has, is missing. */
const alone = <A extends unknown[], R>(
  f: (...a: A) => R,
  browser: Record<string, unknown>,
): ((...a: A) => R) =>
  new Function(...Object.keys(browser), `"use strict"; return (${f})`)(
    ...Object.values(browser),
  );

/** Comparing long lists number by number takes slow computers many seconds. */
const same = (a: Uint8Array | ArrayBuffer, b: Uint8Array) =>
  Buffer.from(a instanceof ArrayBuffer ? new Uint8Array(a) : a).equals(b);
const chance = mulberry(3),
  parts: Part[] = KINDS.map((kind, i) => ({
    kind,
    n: i * 101,
    worker: i % 3,
    bytes: Uint8Array.from({ length: 1 + 40_000 * i }, () => chance() * 256),
  })),
  all = bind(parts);

test("the parts of a file come out as they went in", () => {
  const out = unbind(all);
  expect(out.map(({ kind, n, worker }) => [kind, n, worker])).toEqual(
    parts.map(({ kind, n, worker }) => [kind, n, worker]),
  );
  out.forEach(({ bytes }, i) => expect(same(bytes, parts[i].bytes)).toBe(true));
});

test("each part goes to its worker once, however the file arrives", async () => {
  const workers: { begun: Promise<string>; got: (Work | string)[] }[] = [],
    others: Work[][] = [[], [["trees"]], [["shapes"]]];
  let whole = false;
  const e = alone(early, {
    navigator: { vendor: "Apple Computer, Inc." },
    URL: { createObjectURL: (code: Blob) => code },
    Worker: class {
      got: (Work | string)[] = [];
      begun: Promise<string>;
      constructor(code: Blob) {
        this.begun = code.text();
        workers.push(this);
      }
      postMessage(work: Work | string) {
        this.got.push(work);
      }
    },
    // Nobody looks at the page yet, so the workers begin only when their code is there. The first parts come before that.
    requestAnimationFrame() {},
    // The first time, the connection breaks off after two thirds.
    fetch: async (file: string) => {
      if (file === "/worker.js")
        return {
          ok: true,
          text: () => new Promise((done) => setTimeout(done, 9, "the code")),
        };
      let at = 0;
      const read = async () => {
        if (!whole && at > (all.length * 2) / 3)
          throw new Error("the connection broke");
        const value = all.slice(at, (at += Math.ceil(chance() ** 3 * 60_000)));
        return value.length ? { value } : { done: true };
      };
      return { ok: true, body: { getReader: () => ({ read }) } };
    },
  })("/worker.js", "/start.bin", others);
  expect(e.coming).toBeUndefined();
  e.begin();
  await expect(e.coming).rejects.toThrow("the connection broke");
  expect(workers).toHaveLength(0);
  await vi.waitFor(() => expect(workers.at(-1)?.got).toContain("the code"));
  // Each has been given its code, once.
  for (const w of workers) {
    expect(w.got.filter((g) => typeof g === "string")).toEqual(["the code"]);
    w.got = w.got.filter((g) => typeof g !== "string");
  }
  const before = workers.flatMap(({ got }) => got).length;
  expect(before).toBeGreaterThan(2);
  expect(before).toBeLessThan(parts.length);
  whole = true;
  e.begin();
  await e.coming;
  expect(e.share).toBe(1);
  expect(await Promise.all(workers.map(({ begun }) => begun))).toEqual(
    others.map((mine) =>
      expect.stringContaining(`self.bayJobs=${JSON.stringify(mine)};`),
    ),
  );
  workers.forEach(({ got }, w) => {
    const mine = parts.filter(({ worker }) => worker === w);
    const works = got as Work[];
    expect(works.map(([kind, n]) => [KINDS[kind as number], n])).toEqual(
      mine.map(({ kind, n }) => [kind, n]),
    );
    works.forEach(([, , part], i) =>
      expect(same(part!, mine[i].bytes)).toBe(true),
    );
  });
});

/** What `choose` finds in a browser whose tab remembers what it has seen. */
const tab = (search = "", wide = 390) => {
  const kept = new Map<string, string>();
  return {
    location: { search },
    innerWidth: wide,
    innerHeight: 844,
    sessionStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    },
    fetch: () => Promise.reject(new Error("offline")),
  };
};

test("no visit begins where one of the last eight did, unless the address asks for it", async () => {
  const pick = alone(choose, tab()),
    seen = Array.from({ length: 300 }, () => pick("/stills/", BEGINNINGS).n);
  expect(new Set(seen).size).toBe(BEGINNINGS);
  seen.forEach((n, i) =>
    expect(seen.slice(Math.max(0, i - 8), i).map((m) => m % 16)).not.toContain(
      n % 16,
    ),
  );
  for (const [seed, n] of [
    ["0", 0],
    ["7", 7],
    ["39", 7],
    ["-1", 1],
    ["1.5", 1],
    ["Infinity", 0],
    ["bay", 0],
  ] as const)
    expect(alone(choose, tab(`?seed=${seed}`))("/stills/", BEGINNINGS).n).toBe(
      n,
    );
  // Without its still, the picture falls back to the still's own address.
  const { tall, picture } = alone(choose, tab("?seed=7", 1440))(
    "/stills/",
    BEGINNINGS,
  );
  expect(tall).toBe(false);
  expect(await picture).toBe("/stills/07-wide.avif");
});

test("a still is as large as the live picture needs, whatever the window's shape", () => {
  for (const [clientWidth, clientHeight] of [
    [390, 844],
    [402, 814],
    [768, 1024],
    [1000, 1000],
    [1440, 900],
    [2560, 1080],
  ]) {
    const style = { height: "", aspectRatio: "", setProperty: () => {} },
      box = { parentElement: { clientWidth, clientHeight }, style },
      strip = { style: { backgroundColor: "" } },
      wide = clientWidth / clientHeight,
      shape = SHAPES[wide <= SHAPES.tall.until ? "tall" : "wide"];
    alone(place, { performance, document: { querySelector: () => strip } })(
      box as unknown as HTMLElement,
      { n: 18, picture: new Promise(() => {}), tall: shape === SHAPES.tall },
      SKY,
      TOPS,
    );
    expect(strip.style.backgroundColor).toBe(TOPS[2]);
    expect(Number(style.aspectRatio)).toBe(shape.wide);
    expect(parseFloat(style.height)).toBeCloseTo(
      (100 * shape.up) / Math.tan((openingHeight(wide) * Math.PI) / 360),
      6,
    );
  }
});

test("nothing moves by itself for people who don't want that, or can't afford it", () => {
  const here = (matches: boolean, connection?: object) =>
    alone(calm, { matchMedia: () => ({ matches }), navigator: { connection } });
  expect(here(false)()).toBe(false);
  expect(here(false, { effectiveType: "4g", saveData: false })()).toBe(false);
  expect(here(true)()).toBe(true);
  expect(here(false, { saveData: true })()).toBe(true);
  expect(here(false, { effectiveType: "slow-2g" })()).toBe(true);
});
