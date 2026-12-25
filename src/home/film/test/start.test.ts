/** What the page's HTML does before any other code has arrived. The build writes these functions into it as they stand, so they are also run that way here. */
import { expect, test } from "vitest";
import { early, type Job } from "../load/early";
import { SHAPES, SKETCH, openingHeight } from "../openings";
import { PACKED, bind, unbind, type Packed } from "../pack/bay";
import { mulberry } from "../scene/kit";
import { DOTS } from "../sketch";
import { STILLS, TOOLS, calm, choose, place } from "../still";
import SKETCHES from "../stills/sketches.json";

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
  parts = Object.fromEntries(
    PACKED.map((name, n) => [
      name,
      Uint8Array.from({ length: 1 + 70_000 * n }, () => chance() * 256),
    ]),
  ) as Record<Packed, Uint8Array>,
  all = bind(parts);

test("the parts of the first file come out as they went in", () => {
  const out = unbind(all);
  expect(Object.keys(out)).toEqual([...PACKED]);
  for (const name of PACKED) expect(same(out[name], parts[name])).toBe(true);
});

test("each part goes to its worker once, however the file arrives", async () => {
  const jobs = PACKED.map((name, n): Job => [name, n % 3]),
    workers: { begun: Promise<string>; got: [Packed, ArrayBuffer][] }[] = [];
  let whole = false;
  const e = alone(early, {
    location: { href: "https://wcygan.net/" },
    URL: class extends URL {
      static createObjectURL = ((code: Blob) =>
        code) as unknown as typeof URL.createObjectURL;
    },
    Worker: class {
      got: [Packed, ArrayBuffer][] = [];
      begun: Promise<string>;
      constructor(code: Blob) {
        this.begun = code.text();
        workers.push(this);
      }
      postMessage(job: [Packed, ArrayBuffer]) {
        this.got.push(job);
      }
    },
    // The first time, the connection breaks off after two thirds.
    fetch: async () => {
      let at = 0;
      const read = async () => {
        if (!whole && at > (all.length * 2) / 3)
          throw new Error("the connection broke");
        const value = all.slice(at, (at += Math.ceil(chance() ** 3 * 60_000)));
        return value.length ? { value } : { done: true };
      };
      return { ok: true, body: { getReader: () => ({ read }) } };
    },
  })("/worker.js", "/bay.bin", jobs, [["trees", 1]]);
  await expect(e.coming).rejects.toThrow("the connection broke");
  const before = workers.flatMap(({ got }) => got).length;
  expect(before).toBeGreaterThan(2);
  expect(before).toBeLessThan(PACKED.length);
  whole = true;
  e.begin();
  await e.coming;
  expect(e.share).toBe(1);
  expect(await Promise.all(workers.map(({ begun }) => begun))).toEqual(
    [[], [["trees", 1]], []].map((mine) =>
      expect.stringContaining(
        `bayJobs=${JSON.stringify(mine)};onmessage=e=>bayJobs.push(e.data);import("https://wcygan.net/worker.js")`,
      ),
    ),
  );
  workers.forEach(({ got }, n) => {
    expect(got.map(([name]) => name)).toEqual(
      jobs.filter(([, w]) => w === n).map(([name]) => name),
    );
    for (const [name, part] of got) expect(same(part, parts[name])).toBe(true);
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
    seen = Array.from({ length: 300 }, () => pick(STILLS, SKETCHES).n);
  expect(new Set(seen).size).toBe(32);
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
    expect(alone(choose, tab(`?seed=${seed}`))(STILLS, SKETCHES).n).toBe(n);
  // Without its still, the picture falls back to the still's own address.
  const { tall, picture, sketch } = alone(choose, tab("?seed=23", 1440))(
    STILLS,
    SKETCHES,
  );
  expect(tall).toBe(false);
  expect(await picture).toBe(STILLS[23][1]);
  expect(sketch).toBe(SKETCHES[7]);
});

test("the sketch is there at once, and as large as the live picture needs, like the still that follows", async () => {
  for (const [clientWidth, clientHeight] of [
    [390, 844],
    [402, 814],
    [768, 1024],
    [1000, 1000],
    [1440, 900],
    [2560, 1080],
  ]) {
    const drawn: ImageData[] = [],
      said: string[] = [],
      canvas = {
        ...DOTS,
        style: { height: "" },
        getContext: () => ({
          createImageData: (width: number, height: number) => ({
            data: new Uint8ClampedArray(4 * width * height),
          }),
          putImageData: (picture: ImageData) => drawn.push(picture),
        }),
      },
      img = {
        parentElement: { clientWidth, clientHeight },
        previousElementSibling: canvas,
        style: { height: "" },
        src: "",
        naturalWidth: 1200,
        decode: async () => said.push(`decoded ${img.src}`),
        classList: { add: (name: string) => said.push(name) },
      },
      strip = { style: { backgroundColor: "" } },
      wide = clientWidth / clientHeight,
      tall = wide <= SHAPES.tall.until,
      up = Math.tan((openingHeight(wide) * Math.PI) / 360);
    alone(place, { performance, document: { querySelector: () => strip } })(
      img as unknown as HTMLImageElement,
      {
        n: 0,
        sketch: SKETCHES[0],
        picture: Promise.resolve("the still"),
        tall,
        sky: 0.5,
      },
      { waves: alone(TOOLS.waves, {}), draw: alone(TOOLS.draw, {}) },
    );
    expect(drawn).toHaveLength(1);
    expect(strip.style.backgroundColor).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    expect(parseFloat(canvas.style.height)).toBeCloseTo(
      (100 * SKETCH.up) / up,
      6,
    );
    expect(parseFloat(img.style.height)).toBeCloseTo(
      (100 * SHAPES[tall ? "tall" : "wide"].up) / up,
      6,
    );
    // The still only shows once the browser can draw all of it.
    await new Promise((done) => setTimeout(done));
    expect(said).toEqual(["decoded the still", "bay-shown"]);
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
