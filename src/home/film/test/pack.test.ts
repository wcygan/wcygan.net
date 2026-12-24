/** Checks that what goes into the packed files comes out of them again. */
import { expect, test } from "vitest";
import { heightsOf } from "../load/heights";
import { close } from "../pack/around";
import { boat, lite } from "../pack/boat";
import { ReadBook, WriteBook, type Book } from "../pack/book";
import { WIDE, type Coder } from "../pack/coder";
import { land, woods } from "../pack/land";
import { map, picks, rows, scatter } from "../pack/lists";
import { mesh, type Mesh } from "../pack/mesh";
import { HeightMap } from "../scene/heights";
import { mulberry } from "../scene/kit";
import { plant } from "../scene/woods";
import { bay, file } from "./world";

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

test("the land stays the same when it is read and written again, and the boat is whole", async () => {
  const bytes = bay.land,
    from = new ReadBook(bytes),
    book = new WriteBook(),
    read = land(from),
    map = woods(from);
  land(book, read);
  woods(book, map);
  expect(Buffer.compare(book.finish(), bytes)).toBe(0);
  // Every tree is on the ground and above the lake.
  const { all, single } = plant(read, map, {
    near: new HeightMap(heightsOf(read.near, 2)),
    far: new HeightMap(heightsOf(read.far, 12)),
  });
  expect(single).toBe((read.trees.near.length + read.trees.far.length) / 4);
  expect(all.length / 5 - single).toBeGreaterThan(5000);
  for (let i = 0; i < all.length; i += 5) {
    expect(all[i + 1]).toBeGreaterThan(0);
    expect(all[i + 1]).toBeLessThan(120);
    expect(all[i + 3]).toBeGreaterThan(0);
  }
  const { lite: afar, ...turning } = lite(new ReadBook(bay.lite) as Book);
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

test("a file that ends too early is noticed", () => {
  const bytes = bay.land;
  expect(() => land(new ReadBook(bytes.subarray(0, bytes.length / 2)))).toThrow(
    "ends too early",
  );
});

test("no picture has see-through parts, because Safari forgets their colors", () => {
  for (const name of ["near", "far", "shade", "clouds"] as const) {
    const text = Buffer.from(bay[name]).toString("latin1");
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
