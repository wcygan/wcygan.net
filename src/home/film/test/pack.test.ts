/** Checks that what goes into the packed files comes out of them again. */
import { expect, test } from "vitest";
import { close } from "../pack/around";
import { boat, lite } from "../pack/boat";
import { ReadBook, WriteBook, type Book } from "../pack/book";
import { WIDE, type Coder } from "../pack/coder";
import { BLOCK, cornerOf, edge, fine, land } from "../pack/lake";
import { map, picks, rows, scatter } from "../pack/lists";
import { mesh, type Mesh } from "../pack/mesh";
import { unbind } from "../pack/bundle";
import { OPENINGS } from "../openings";
import { TREE_SPAN } from "../scene/grove";
import { mulberry, type Mesh as Drawn } from "../scene/kit";
import { block, file, shoreline, start } from "./world";

/** Writes something with one description, then reads it with the same one. */
function there<T, F>(tell: (c: Coder, from?: F) => T, from: F): [T, number] {
  const book = new WriteBook();
  book.part((c) => tell(c, from));
  const bytes = book.finish();
  return [new ReadBook(bytes).part((c) => tell(c)), bytes.length];
}

test("numbers come back as they were", () => {
  const chance = mulberry(1),
    list = [
      0,
      1,
      -1,
      2 ** 30,
      -(2 ** 30),
      65535,
      ...Array.from(
        { length: 20_000 },
        (_, i) => Math.trunc((chance() - 0.5) * 2 ** (1 + (i % 28))) | 0,
      ),
    ];
  const [back, size] = there(
    (c, from?: number[]) =>
      list.map((_, i) => c.number((i % 7) * WIDE, from?.[i])),
    list,
  );
  expect(back).toEqual(list);
  expect(size).toBeLessThan(20_000 * 2.6); // about 14 bits each on average, plus a little
  const same = Array<number>(20_000).fill(37);
  expect(
    there(
      (c, from?: number[]) => same.map((_, i) => c.number(0, from?.[i])),
      same,
    )[1],
  ).toBeLessThan(500);
});

test("surfaces come back with every triangle, whatever holes and seams they have", () => {
  /** Every triangle by the places of its corners, starting with the smallest, so two surfaces can be compared. */
  const spell = ({ at, tri }: Mesh) =>
    Array.from({ length: tri.length / 3 }, (_, t) => {
      const p = [0, 1, 2].map((k) =>
          Array.from(
            at.subarray(3 * tri[3 * t + k], 3 * tri[3 * t + k] + 3),
          ).join(),
        ),
        first = p.indexOf([...p].sort()[0]);
      return [...p.slice(first), ...p.slice(0, first)].join(" ");
    }).sort();
  for (const [seed, holes, flipped] of [
    [1, 0, 0],
    [2, 0.2, 0],
    [3, 0.6, 0],
    [4, 0.1, 0.3],
  ]) {
    const chance = mulberry(seed),
      n = 40,
      at = new Int32Array(n * n * 3).map((_, i) =>
        i % 3 === 0
          ? ((i / 3) % n) * 25
          : i % 3 === 2
            ? Math.floor(i / 3 / n) * 25
            : Math.round(chance() * 90),
      ),
      tri: number[] = [];
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i;
        for (const t of [
          [a, a + n, a + 1],
          [a + 1, a + n, a + n + 1],
        ])
          if (chance() >= holes)
            tri.push(...(chance() < flipped ? t.reverse() : t));
      }
    const used = [...new Set(tri)],
      number = new Map(used.map((v, i) => [v, i])),
      from: Mesh = {
        at: Int32Array.from(
          used.flatMap((v) => [...at.subarray(3 * v, 3 * v + 3)]),
        ),
        tri: Uint32Array.from(tri, (v) => number.get(v)!),
      };
    expect(spell(there(mesh, from)[0])).toEqual(spell(from));
  }
});

test("tables, places, maps and choices come back", () => {
  const chance = mulberry(9),
    table = Array.from({ length: 300 }, (_, i) => [
      i * 40 + Math.round(chance() * 9),
      Math.round(chance() * 5000) - 2500,
      i * i,
      7,
    ]);
  expect(there(rows, table)[0]).toEqual(table);
  const width = 700,
    height = 300,
    places = Array.from(
      { length: 2000 },
      () =>
        [
          Math.floor(chance() * chance() * width),
          Math.floor(chance() * height),
        ] as [number, number],
    ),
    found: string[] = [];
  there(
    (
      c,
      from?: { width: number; height: number; places: [number, number][] },
    ) => {
      if (!from) found.length = 0;
      scatter(c, (x, y) => found.push(`${x} ${y}`), from);
    },
    { width, height, places },
  );
  expect([...found].sort()).toEqual(places.map((p) => p.join(" ")).sort());
  const picture = {
    columns: 90,
    data: Uint8Array.from(
      { length: 90 * 70 },
      (_, i) =>
        128 + 100 * Math.sin((i % 90) / 9) * Math.cos(i / 900) + chance() * 3,
    ),
  };
  expect(there(map, picture)[0]).toEqual(picture);
  const chosen = Uint8Array.from({ length: 5000 }, () =>
    Math.floor(chance() ** 3 * 40),
  );
  expect(
    there((c, from?: Uint8Array) => picks(c, 5000, from), chosen)[0],
  ).toEqual(chosen);
});

/** Whether two lists of bytes are the same. */
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(a, b) === 0;

test("the lake stays the same when it is read and written again", async () => {
  const lands = [await file("lake/land.bin")];
  for (let n = 0; n < OPENINGS.length; n++)
    for (const tall of [false, true])
      lands.push((await start(n, tall)).find((p) => p.kind === "land")!.bytes);
  for (const bytes of lands) {
    const book = new WriteBook();
    land(book, land(new ReadBook(bytes)));
    expect(same(book.finish(), bytes)).toBe(true);
  }
  for (const n of shoreline(20)) {
    const { bytes } = unbind(await file(`lake/${n}.bin`)).find(
        (p) => p.kind === "shapes",
      )!,
      book = new WriteBook();
    fine(book, n, fine(new ReadBook(bytes), n));
    expect(same(book.finish(), bytes)).toBe(true);
  }
}, 60_000);

test("each block of the shore can be drawn, and fits its neighbors", async () => {
  /** Every corner is somewhere, and every triangle has three of them. */
  const whole = ({ corners, index }: Drawn) => {
    if (!index.length) return; // some blocks have nothing built on them
    const at = new Float32Array(corners);
    let most = 0,
      lost = 0;
    for (const i of index) most = Math.max(most, i);
    for (let i = 0; i < at.length; i += 8)
      for (let k = 0; k < 3; k++) if (!Number.isFinite(at[i + k])) lost++;
    expect(lost).toBe(0);
    expect(most).toBeLessThan(at.length / 8);
    expect(index.length % 3).toBe(0);
  };
  for (const n of shoreline(20)) {
    const { fine, ground, built, trees } = await block(n),
      [x0, z0] = cornerOf(n);
    whole(ground);
    whole(built);
    // The plain ground around a block ends exactly where this one begins.
    expect(2 * edge(fine.ground, n).length).toBe(fine.edge.length);
    // Every tree is in its block, on the ground and above the lake.
    let astray = 0;
    for (let i = 0; i < trees.all.length; i += TREE_SPAN) {
      const [x, y, z, high] = trees.all.subarray(i);
      if (x < x0 || x > x0 + BLOCK || z < z0 || z > z0 + BLOCK) astray++;
      if (!(y > 0 && y < 120 && high > 2 && high < 45)) astray++;
    }
    expect(astray).toBe(0);
  }
}, 60_000);

test("the boat is whole", async () => {
  const { lite: afar, ...turning } = lite(
    new ReadBook(await file("lite.bin")) as Book,
  );
  for (const v of Object.values(turning))
    expect(v.every(Number.isFinite)).toBe(true);
  const close = boat(new ReadBook(await file("baja.bin")) as Book);
  for (const { pos, facing, color, index } of [...Object.values(close), afar]) {
    expect(index.length).toBeGreaterThan(700);
    let last = 0;
    for (const i of index) last = Math.max(last, i);
    expect(last).toBe(pos.length / 4 - 1);
    expect([facing.length, color.length]).toEqual([pos.length, pos.length]);
  }
  // The boat has to look good up close, and still come quickly.
  expect(close.body.index.length / 3).toBeGreaterThan(30_000);
  expect(close.body.index.length / 3).toBeLessThan(50_000);
});

test("a file that ends too early is noticed", async () => {
  const bytes = await file("lake/land.bin");
  expect(() => land(new ReadBook(bytes.subarray(0, bytes.length / 2)))).toThrow(
    "ends too early",
  );
});

test("no picture has see-through parts, because Safari forgets their colors", async () => {
  const pictures = [await file("lake/far.bin"), await file("lake/clouds.bin")];
  for (const n of shoreline(20))
    for (const { kind, bytes } of unbind(await file(`lake/${n}.bin`)))
      if (kind !== "shapes") pictures.push(bytes);
  for (const picture of pictures) {
    const text = Buffer.from(picture).toString("latin1");
    expect(text.slice(4, 12)).toBe("ftypavif");
    expect(text).not.toContain("auxiliary:alpha");
  }
});

test("a picture that goes all the way around has no step where it begins", () => {
  const chance = mulberry(5),
    [width, height, channels] = [200, 40, 4],
    before = Uint8Array.from({ length: width * height * channels }, (_, i) =>
      Math.floor(i / channels) % width < width / 2
        ? 250 - chance() * 30
        : chance() * 30,
    ),
    after = before.slice();
  close(after, width, channels);
  before.forEach((was, i) => {
    const x = Math.floor(i / channels) % width;
    if (x === 0)
      expect(
        Math.abs(after[i] - after[i + (width - 1) * channels]),
      ).toBeLessThan(2);
    if (Math.min(x, width - 1 - x) >= 32) expect(after[i]).toBe(was);
  });
});
