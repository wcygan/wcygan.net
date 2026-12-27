/**
 * Brings the whole lake from the workshop into src/home/film/files/lake: a file for each block of the shore, and what is seen from far away: the land, the photo of it and the clouds.
 * Run it again when something in the workshop has changed, and after it starts.ts and stills.ts.
 * Usage: bun scripts/film/bring-lake.ts ../baja-boat-236
 */
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { WriteBook } from "../../src/home/film/pack/book";
import { bind } from "../../src/home/film/pack/bundle";
import {
  ACROSS,
  BLOCK,
  DOWN,
  SPARE,
  STAND,
  blockAt,
  cornerOf,
  fine,
  land,
  type Fine,
  type Land,
} from "../../src/home/film/pack/lake";
import { BEACHES } from "../../src/home/film/scene/places";
import { FILES, avif, say } from "./files";
import { sky } from "./sky";

const workshop = process.argv[2];
if (!workshop)
  throw new Error("Say where the workshop is, such as ../baja-boat-236");
const from = join(workshop, ".local/lake/site");

/** Corners as x, height, z in whole steps, and triangles. */
type Cut = [corners: number[], triangles: number[]];
interface Block {
  n: number;
  coarse?: Cut;
  fine?: Cut;
  edge?: number[][];
  /** x, z, height, tint, height of the ground, metres from the water. */
  trees: number[][];
  /** The twelve columns of the film's own list, metres from the water, and the area of the building in square metres. */
  houses: number[][];
  piers: number[][];
  slips: number[][];
  covers: number[][];
  moorings: number[][];
  rafts: number[][];
  walk: number[][];
}
/** Every second place of the workshop's way for the mail boat is enough. */
const EVERY = 2;
const mail: { step: number; way: number[][]; stops: number[][] } =
  await Bun.file(join(from, "mail.json")).json();
/** The workshop's piers with mail, as the film lists them. */
const stops = mail.stops.map(([s, x, z, u, v, a, b]) => [
  s,
  x,
  z,
  Math.atan2(-u, -v),
  a,
  b,
]);
const site: { shore: number[][]; stands: [number, number][]; blocks: Block[] } =
    await Bun.file(join(from, "lake.json")).json(),
  room: {
    x: number;
    z: number;
    cell: number;
    columns: number;
    data: number[];
  } = await Bun.file(join(from, "room.json")).json();

/** The first columns of some rows, one after the other. */
const columns = (rows: number[][], many: number) =>
  rows.flatMap((row) => row.slice(0, many));
/** Places in the world. `cell` and `rise` are the steps of the workshop's whole numbers, in metres. */
function places([corners]: Cut, n: number, cell: number, rise: number) {
  const [x0, z0] = cornerOf(n);
  return corners.map((v, i) =>
    i % 3 === 1 ? v * rise : v * cell + (i % 3 ? z0 : x0),
  );
}

await rm(FILES, { recursive: true, force: true });
await mkdir(FILES, { recursive: true });

// ---- Up close
let total = 0;
await Promise.all(
  site.blocks.map(async (b) => {
    if (!b.fine) return;
    const book = new WriteBook(),
      all: Fine = {
        ground: {
          pos: Float32Array.from(places(b.fine, b.n, 1, 0.05)),
          index: Uint32Array.from(b.fine[1]),
        },
        edge: b.edge!.flat().map((v) => v / 100),
        trees: Float32Array.from(columns(b.trees, 4)),
        houses: columns(b.houses, 12),
        piers: columns(b.piers, 5),
        slips: columns(b.slips, 7),
        covers: columns(b.covers, 8),
        moorings: columns(b.moorings, 2),
        rafts: columns(b.rafts, 2),
        walk: b.walk.flat(),
        mail: stops
          .filter(([, , , , x, z]) => blockAt(x, z) === b.n)
          .flatMap(([, ...pier]) => pier),
      };
    fine(book, b.n, all);
    const picture = (name: string) =>
        sharp(join(from, `pictures/${b.n}${name}.png`)),
      file = bind([
        { kind: "shapes", n: b.n, bytes: book.finish() },
        { kind: "photo", n: b.n, bytes: await avif(picture(""), 30) },
        { kind: "shade", n: b.n, bytes: await avif(picture("-shade"), 45) },
      ]);
    total += file.length;
    await Bun.write(join(FILES, `${b.n}.bin`), file);
  }),
);
const blocks = (await readdir(FILES)).length;
say(`${blocks} blocks`, total);

// ---- From far away
/** Metres from the water within which trees stand alone, and piers that are long enough to see. */
const LONE = 105,
  LONG = 10;
const pos: number[] = [],
  index: number[] = [],
  trees: number[] = [],
  houses: number[] = [],
  piers: number[] = [],
  numbers: number[] = [],
  starts = [0];
for (const b of site.blocks) {
  if (!b.coarse) continue;
  const first = pos.length / 3;
  pos.push(...places(b.coarse, b.n, 12, 0.5));
  index.push(...b.coarse[1].map((i) => first + i));
  numbers.push(b.n);
  starts.push(index.length / 3);
  trees.push(
    ...columns(
      b.trees.filter(([, , , , , away]) => away < LONE),
      4,
    ),
  );
  houses.push(
    ...columns(
      b.houses.filter(
        ([, , , , , , , , , , , , away, area]) => area > 60 && away < 400,
      ),
      12,
    ),
  );
  piers.push(
    ...columns(
      b.piers.filter(([x, z, u, v]) => Math.hypot(u - x, v - z) > LONG),
      5,
    ),
  );
}
const across = Math.ceil((ACROSS * BLOCK) / STAND),
  stands = new Uint8Array(across * Math.ceil((DOWN * BLOCK) / STAND));
for (const [j, i] of site.stands) if (i < across) stands[j * across + i] = 1;

/** Circles that keep boats away from the ropes around the water at the beaches: x, z and metres. */
const ropes = BEACHES.flatMap(({ from: [ax, az], to: [bx, bz], big }) => {
  const wide = Math.hypot(bx - ax, bz - az),
    out = big ? 39 : 14,
    n = Math.ceil(wide / 15);
  return Array.from({ length: n + 1 }, (_, i) => [
    ax + ((bx - ax) * i) / n + ((bz - az) / wide) * out,
    az + ((bz - az) * i) / n - ((bx - ax) / wide) * out,
    34,
  ]);
});
/** Every second place of the chart, in steps of two metres. More room than this makes no difference to a boat. */
const PLENTY = 170,
  wide = Math.floor(room.columns / 2),
  high = Math.floor(room.data.length / room.columns / 2);
const all: Land = {
    near: site.blocks.filter((b) => b.fine).map(({ n }) => n),
    room: {
      x: room.x,
      z: room.z,
      cell: room.cell * 2,
      columns: wide,
      data: Uint8Array.from({ length: wide * high }, (_, k) => {
        const i = k % wide,
          j = Math.floor(k / wide),
          x = room.x + 2 * i * room.cell,
          z = room.z + 2 * j * room.cell,
          spare = Math.min(
            PLENTY,
            room.data[2 * j * room.columns + 2 * i],
            ...ropes.map(
              ([u, v, away]) => Math.hypot(u - x, v - z) - away + SPARE,
            ),
          );
        return Math.round(Math.max(0, spare) / 2);
      }),
    },
    stands: { columns: across, data: stands },
    plain: {
      blocks: numbers,
      starts,
      ground: { pos: Float32Array.from(pos), index: Uint32Array.from(index) },
      trees: Float32Array.from(trees),
      houses,
      piers,
    },
    outline: site.shore.flat(),
    round: {
      cell: mail.step * EVERY,
      from: 0,
      all: mail.way.length / EVERY,
      way: mail.way.filter((_, i) => i % EVERY === 0).flat(),
      stops: stops.flat(),
    },
    lineups: [],
  },
  book = new WriteBook();
land(book, all);
for (const [name, bytes] of [
  ["land", book.finish()],
  ["far", await avif(sharp(join(from, "far.png")), 25)],
  ["clouds", await sky(workshop)],
] as const) {
  say(name, bytes.length);
  await Bun.write(join(FILES, `${name}.bin`), bytes);
}
