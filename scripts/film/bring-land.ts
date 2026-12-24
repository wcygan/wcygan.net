/**
 * Brings the land from the workshop into src/home/film/files/bay.bin, and finds the woods behind the shore in its photo, as a map of where stands of trees grow.
 * The laser scan covers only the trees near the bay and along the shores.
 * Run it again when the workshop's land.bin or far.avif has changed. With --picture=FILE.png it also draws what it found on the photo.
 * Usage: bun scripts/film/bring-land.ts ../baja-boat-236
 */
import { join, resolve } from "node:path";
import sharp from "sharp";
import { WriteBook } from "../../src/home/film/pack/book";
import { STAND, land, woods, type Land } from "../../src/home/film/pack/land";
import { Lake } from "../../src/home/film/scene/lake";
import { replace } from "./bay";

const workshop = process.argv[2];
if (!workshop)
  throw new Error("Say where the workshop is, such as ../baja-boat-236");
const from = resolve(workshop, "bay-view/src"),
  far = join(from, "files/far.avif");

/** The workshop packs its files a little differently, so its own code has to read them. Its trees come in one list, with the height of the ground below each. */
async function brought(): Promise<Land> {
  const { ReadBook } = await import(join(from, "pack/book.ts")),
    { land } = await import(join(from, "pack/land.ts")),
    { trees, ...bay } = land(
      new ReadBook(await Bun.file(join(from, "files/land.bin")).bytes()),
    ) as Omit<Land, "trees"> & { trees: Float32Array },
    half = bay.near.area[2] / 2,
    near: number[] = [],
    beyond: number[] = [];
  for (let i = 0; i < trees.length; i += 5) {
    const [x, , z, height, tint] = trees.subarray(i, i + 5);
    (Math.abs(x) < half && Math.abs(z) < half ? near : beyond).push(
      x,
      z,
      height,
      tint,
    );
  }
  return {
    ...bay,
    trees: { near: Float32Array.from(near), far: Float32Array.from(beyond) },
  };
}

const bay = await brought(),
  [left, top, wide, deep] = bay.far.area,
  photo = await sharp(far)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true }),
  { width, height } = photo.info,
  columns = Math.ceil(wide / STAND),
  count = Math.ceil(deep / STAND),
  lake = new Lake(bay.shoreNear, bay.shoreFar);

/** Places that have scanned trees already, in squares as wide as a stand. */
const scanned = new Set<number>(),
  square = (x: number, z: number) =>
    Math.floor((z - top) / STAND) * columns + Math.floor((x - left) / STAND);
for (const list of Object.values(bay.trees))
  for (let i = 0; i < list.length; i += 4)
    scanned.add(square(list[i], list[i + 1]));

const half = bay.near.area[2] / 2,
  /** The bay itself, where every tree was scanned. */
  inBay = (x: number, z: number) => Math.abs(x) < half && Math.abs(z) < half,
  data = new Uint8Array(columns * count);
for (let j = 0; j < count; j++)
  for (let i = 0; i < columns; i++) {
    const x = left + (i + 0.5) * STAND,
      z = top + (j + 0.5) * STAND;
    if (scanned.has(square(x, z)) || inBay(x, z) || lake.shore(x, z) > -40)
      continue;
    // Woods are dark green with darker gaps between the crowns. Fields and other lakes are smooth.
    let dark = 0,
      rough = 0,
      all = 0;
    const x0 = Math.floor(((i * STAND) / wide) * width),
      x1 = Math.min(width - 1, Math.ceil((((i + 1) * STAND) / wide) * width)),
      y0 = Math.floor(((j * STAND) / deep) * height),
      y1 = Math.min(height - 1, Math.ceil((((j + 1) * STAND) / deep) * height));
    const light = (u: number, v: number) => {
      const k = 3 * (v * width + u);
      return (
        0.3 * photo.data[k] +
        0.59 * photo.data[k + 1] +
        0.11 * photo.data[k + 2]
      );
    };
    for (let v = y0; v < y1; v++)
      for (let u = x0; u < x1; u++) {
        const here = light(u, v);
        all++;
        rough +=
          Math.abs(here - light(u + 1, v)) + Math.abs(here - light(u, v + 1));
        if (here < 84) dark++;
      }
    data[j * columns + i] = dark / all > 0.42 && rough / all > 7 ? 1 : 0;
  }

// Around the scanned trees the photo fades into plain grass. The woods reach on through that.
const beside = (k: number, far: number, is: (k: number) => unknown) => {
  let many = 0;
  for (let dj = -far; dj <= far; dj++)
    for (let di = -far; di <= far; di++) if (is(k + dj * columns + di)) many++;
  return many;
};
for (let round = 0; round < 3; round++) {
  const now = data.slice();
  now.forEach((grows, k) => {
    const x = left + ((k % columns) + 0.5) * STAND,
      z = top + (Math.floor(k / columns) + 0.5) * STAND;
    if (
      !grows &&
      !scanned.has(k) &&
      !inBay(x, z) &&
      lake.shore(x, z) < -60 &&
      beside(k, 3, (at) => scanned.has(at)) &&
      beside(k, 1, (at) => now[at]) > 1
    )
      data[k] = 1;
  });
}

const book = new WriteBook();
land(book, bay);
woods(book, { columns, data });
await replace({ land: book.finish() });
console.log(
  `${data.reduce((sum, v) => sum + v, 0)} stands of trees in ${book.sizes.at(-1)} bytes`,
);

const picture = process.argv.find((a) => a.startsWith("--picture="));
if (picture) {
  const dots = Array.from(data)
    .map((v, k) =>
      v
        ? `<circle cx="${((((k % columns) + 0.5) * STAND) / wide) * width}" cy="${((((k / columns) | 0) + 0.5) * STAND * height) / deep}" r="2.6" fill="#ff5040"/>`
        : "",
    )
    .join("");
  await sharp(far)
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${dots}</svg>`,
        ),
      },
    ])
    .png()
    .toFile(picture.slice(10));
}
