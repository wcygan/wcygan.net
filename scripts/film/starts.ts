/**
 * Makes the one file that a visit begins with, for every opening and both shapes of the picture. It holds only what the first picture shows. The rest of the
 * lake, the photo and the sky are there too, but plain, because land.bin, far.bin and clouds.bin bring all of that a moment later.
 * Run it again after bring-lake.ts, pack-boat.ts, or a change of an opening, and then make the stills again.
 * Usage: bun scripts/film/starts.ts
 */
import { join } from "node:path";
import sharp from "sharp";
import { GAP } from "../../src/home/film/draw/codes";
import { View } from "../../src/home/film/draw/view";
import { ReadBook, WriteBook } from "../../src/home/film/pack/book";
import { bind, type Part } from "../../src/home/film/pack/bundle";
import {
  ACROSS,
  BLOCK,
  DOWN,
  NORTH,
  STAND,
  WEST,
  awayFrom,
  blockAt,
  cornerOf,
  land,
  type Land,
  type Round,
} from "../../src/home/film/pack/lake";
import {
  OPENINGS,
  SHAPES,
  cloudsAt,
  startOf,
  type Opening,
} from "../../src/home/film/openings";
import { FILES, avif, say } from "./files";
import { lineups, overlook } from "./lineups";

const load = (name: string) => Bun.file(join(FILES, name)).bytes(),
  lite = await load("../lite.bin"),
  all = land(new ReadBook(await load("land.bin"))),
  pixels = (bytes: Uint8Array) =>
    sharp(bytes).raw().toBuffer({ resolveWithObject: true }),
  far = await pixels(await load("far.bin")),
  clouds = await pixels(await load("clouds.bin")),
  boats = await lineups();

/** Blocks closer than this to where the camera looks, and to the camera itself, come with everything on them. */
const CLOSE = 620,
  BESIDE = 1000,
  /** Metres around the start within which the Baja may look for its way before the rest arrives. */
  AROUND = 1300,
  /** The photo of everything far away is this many times as coarse at first. */
  COARSER = 2,
  /** How far down in the picture of the clouds the part begins that the camera sees: about 16 degrees above the horizon. */
  HORIZON = 0.4;

/** What a picture shows, with some room for a window that is wider than its still. */
function seen(opening: Opening, shape: keyof typeof SHAPES) {
  const { up, wide } = SHAPES[shape];
  return new View().set(
    overlook(opening, up, wide * 1.12).clip.elements,
    ...opening.eye,
  );
}

/** Blurs whatever nobody sees yet, which then takes next to no room. `share` is how much of a dot shows, from 0 to 1. */
async function calm(
  { data, info: { width, height, channels } }: typeof far,
  radius: number,
  share: (x: number, y: number) => number,
) {
  const raw = { raw: { width, height, channels } } as const,
    soft = await sharp(data, raw).blur(radius).raw().toBuffer(),
    mask = await sharp(
      Uint8Array.from({ length: width * height }, (_, k) =>
        Math.round(255 * share(k % width, Math.floor(k / width))),
      ),
      { raw: { width, height, channels: 1 } },
    )
      .blur(6)
      .toColourspace("b-w")
      .raw()
      .toBuffer(),
    out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) {
    const k = mask[Math.floor(i / channels)] / 255;
    out[i] = data[i] * k + soft[i] * (1 - k);
  }
  return sharp(out, raw);
}

/** Only the part of the mail boat's way that it may be on before the rest arrives. */
function part(round: Round, at: number[]): Round {
  const { cell, all, way, stops } = round,
    length = cell * all,
    // Both sets of boats begin along the same stretch, which may go past the end of the list.
    first = Math.min(...at),
    last = Math.max(...at),
    across = last - first > length / 2,
    [a, b] = across ? [last, first + length] : [first, last],
    from = Math.floor((a - 200) / cell),
    many = Math.min(all, Math.ceil((b + 900) / cell) - from),
    n = (k: number) => ((k % all) + all) % all;
  return {
    cell,
    all,
    from: n(from),
    way: Array.from({ length: many }, (_, i) => n(from + i)).flatMap((k) => [
      way[2 * k],
      way[2 * k + 1],
    ]),
    stops: Array.from({ length: stops.length / 6 }, (_, i) =>
      stops.slice(6 * i, 6 * i + 6),
    )
      .filter(([s]) => n(Math.round(s / cell) - from) < many)
      .flat(),
  };
}

async function begin(opening: Opening, shape: keyof typeof SHAPES) {
  const view = seen(opening, shape),
    { eye, toward } = opening,
    n = OPENINGS.indexOf(opening),
    sees = (x: number, z: number, wide: number) =>
      view.sees(x, 15, z, wide * 0.71 + 15),
    { plain } = all,
    fine: number[] = [],
    kept: Land = {
      ...all,
      near: fine,
      plain: {
        blocks: [],
        starts: [0],
        ground: { pos: new Float32Array(), index: new Uint32Array() },
        trees: new Float32Array(),
        houses: [],
        piers: [],
      },
      outline: [],
      lineups: boats[shape][n],
    };
  kept.round = part(
    all.round,
    kept.lineups.map((l) => l.mail),
  );
  // ---- Blocks with everything on them, nearest first
  for (let k = 0; k < ACROSS * DOWN; k++) {
    const [x0, z0] = cornerOf(k);
    if (
      sees(x0 + BLOCK / 2, z0 + BLOCK / 2, BLOCK) &&
      awayFrom(k, ...toward) < CLOSE &&
      awayFrom(k, eye[0], eye[2]) < BESIDE &&
      (await Bun.file(join(FILES, `${k}.bin`)).exists())
    )
      fine.push(k);
  }
  fine.sort(
    (a, b) => awayFrom(a, eye[0], eye[2]) - awayFrom(b, eye[0], eye[2]),
  );

  // ---- The rest of the land in view
  const pos: number[] = [],
    index: number[] = [],
    rest = (x: number, z: number, wide = 0) =>
      sees(x, z, wide) && !fine.includes(blockAt(x, z));
  plain.blocks.forEach((k, i) => {
    const [x0, z0] = cornerOf(k);
    if (fine.includes(k) || !sees(x0 + BLOCK / 2, z0 + BLOCK / 2, BLOCK))
      return;
    const known = new Map<number, number>();
    for (let t = 3 * plain.starts[i]; t < 3 * plain.starts[i + 1]; t++) {
      const v = plain.ground.index[t];
      let at = known.get(v);
      if (at === undefined) {
        known.set(v, (at = pos.length / 3));
        pos.push(...plain.ground.pos.subarray(3 * v, 3 * v + 3));
      }
      index.push(at);
    }
    kept.plain.blocks.push(k);
    kept.plain.starts.push(index.length / 3);
  });
  const some = (list: ArrayLike<number>, columns: number) =>
    Array.from({ length: list.length / columns }, (_, i) =>
      Array.from({ length: columns }, (_, c) => list[i * columns + c]),
    )
      .filter(([x, z]) => rest(x, z))
      .flat();
  kept.plain.ground = {
    pos: Float32Array.from(pos),
    index: Uint32Array.from(index),
  };
  kept.plain.trees = Float32Array.from(some(plain.trees, 4));
  kept.plain.houses = some(plain.houses, 12);
  kept.plain.piers = some(plain.piers, 5);
  const { columns } = all.stands;
  kept.stands = {
    columns,
    data: all.stands.data.map((grows, k) =>
      grows &&
      rest(
        WEST + ((k % columns) + 0.5) * STAND,
        NORTH + (Math.floor(k / columns) + 0.5) * STAND,
        STAND,
      )
        ? 1
        : 0,
    ),
  };
  const { room } = all;
  kept.room = {
    ...room,
    data: room.data.map((v, k) =>
      Math.hypot(
        room.x + (k % room.columns) * room.cell - toward[0],
        room.z + Math.floor(k / room.columns) * room.cell - toward[1],
      ) < AROUND
        ? v
        : 0,
    ),
  };

  // ---- Pictures
  const small = await sharp(far.data, { raw: far.info })
      .resize(far.info.width / COARSER)
      .raw()
      .toBuffer({ resolveWithObject: true }),
    metres = (ACROSS * BLOCK) / small.info.width,
    ground = await calm(small, 24, (x, y) =>
      rest(WEST + (x + 0.5) * metres, NORTH + (y + 0.5) * metres, 60) ? 1 : 0,
    ),
    turn = cloudsAt(n),
    { width, height } = clouds.info,
    heading = Math.atan2(toward[0] - eye[0], eye[2] - toward[1]),
    half = Math.atan(SHAPES[shape].up * SHAPES[shape].wide * 1.12) + 0.06,
    /** The sky seen behind the shore, and above it what the lake mirrors. */
    air = await calm(clouds, 36, (x, y) => {
      // The way that a column of the picture is in: the shader has the same sum the other way around.
      const way = ((x + 0.5) / width - 0.5 + GAP) * 2 * Math.PI - turn,
        off = Math.abs(
          Math.atan2(Math.sin(way - heading), Math.cos(way - heading)),
        );
      return off > half ? 0 : y > height * HORIZON ? 1 : 0.25;
    }),
    book = new WriteBook();
  land(book, kept);
  // The first worker also has the land, the second one the trees, and the third one the shapes of everything that moves. See OTHERS in load/index.ts.
  const parts: Part[] = [
    { kind: "land", n: 0, worker: 0, bytes: book.finish() },
    { kind: "lite", n: 0, worker: 2, bytes: lite },
    { kind: "far", n: 0, worker: 1, bytes: await avif(ground, 25) },
    { kind: "clouds", n: 0, worker: 0, bytes: await avif(air, 40, true) },
  ];
  // The page builds everything else before these.
  for (const [i, k] of fine.entries())
    parts.push({
      kind: "block",
      n: k,
      worker: (i + 1) % 3,
      bytes: await Bun.file(join(FILES, `${k}.bin`)).bytes(),
    });
  const file = bind(parts);
  await Bun.write(join(FILES, startOf(n, shape === "tall")), file);
  return { n, shape, fine, file, parts };
}

const made = await Promise.all(
  OPENINGS.flatMap((o) =>
    (Object.keys(SHAPES) as (keyof typeof SHAPES)[]).map((shape) =>
      begin(o, shape),
    ),
  ),
);
for (const { n, shape, fine, file, parts } of made) {
  const sizes: Record<string, number> = {};
  for (const { kind, bytes } of parts)
    sizes[kind] = (sizes[kind] ?? 0) + bytes.length;
  console.log(
    `${OPENINGS[n].id}, ${shape}: ${file.length} bytes with ${fine.length} blocks`,
    JSON.stringify(sizes),
  );
}
for (const shape of Object.keys(SHAPES)) {
  const of = made.filter((m) => m.shape === shape);
  say(
    `${shape}, on average`,
    Math.round(of.reduce((sum, m) => sum + m.file.length, 0) / of.length),
  );
}
