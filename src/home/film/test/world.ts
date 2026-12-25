/** The whole lake, read from the packed files, for tests that need no picture. */
import { readFile } from "node:fs/promises";
import { BEGINNINGS, SHAPES, beginning, startOf } from "../openings";
import { ReadBook } from "../pack/book";
import { unbind, type Kind } from "../pack/bundle";
import * as pack from "../pack/lake";
import { DOTS, makeBlock, type Block } from "../scene/block";
import type { Director } from "../scene/director";
import { Outline, metresOf } from "../scene/outline";
import { Waters } from "../scene/places";
import { HEAD_START, makeFleet } from "../scene/traffic";

/** Every commit runs these tests, so they usually follow only a few visits. FILM=all follows all of them. */
export const visits = (all: number, few: number) =>
  process.env.FILM === "all" ? all : few;

export const file = async (name: string) =>
  new Uint8Array(await readFile(new URL(`../files/${name}`, import.meta.url)));
/** All that a visit begins with. */
export const start = async (opening: number, tall: boolean) =>
  unbind(await file(`lake/${startOf(opening, tall)}`));
const book = (parts: { kind: Kind; bytes: Uint8Array }[], kind: Kind) =>
  new ReadBook(parts.find((p) => p.kind === kind)!.bytes);

export const land = pack.land(new ReadBook(await file("lake/land.bin")));
const outline = new Outline(land.outline),
  charts = new Map<number, Uint8Array>();
/** Metres to the shore, less than nothing on land. */
export function shore(x: number, z: number) {
  const n = pack.blockAt(x, z),
    cell = 4,
    side = pack.BLOCK / cell;
  if (n < 0) return -99;
  const [x0, z0] = pack.cornerOf(n);
  let chart = charts.get(n);
  if (!chart) charts.set(n, (chart = outline.chart(x0, z0, cell, side, side)));
  return metresOf(
    chart[Math.floor((z - z0) / cell) * side + Math.floor((x - x0) / cell)],
  );
}
/** What each opening knows about the lake at first, on a wide window and on a tall one. */
const firsts = await Promise.all(
  Array.from({ length: BEGINNINGS / 2 }, (_, n) =>
    Promise.all(
      [false, true].map(async (tall) =>
        pack.land(book(await start(n, tall), "land")),
      ),
    ),
  ),
);

const known = new Map<number, Block>();
/** The block with that number up close, without its photo and its evening shade. */
export async function block(n: number) {
  let b = known.get(n);
  if (!b) {
    const fine = pack.fine(
      book(unbind(await file(`lake/${n}.bin`)), "shapes"),
      n,
    );
    b = Object.assign(
      makeBlock(
        n,
        fine,
        { width: 1, height: 1, data: new Uint8Array(4) },
        new Uint8Array(DOTS * DOTS),
      ),
      { fine },
    );
    known.set(n, b);
  }
  return b as Block & { fine: pack.Fine };
}
/** The numbers of all blocks that can be seen up close, or of some of them. */
export const shoreline = (few: number) =>
  land.near.filter(
    (_, i) => i % Math.ceil(land.near.length / visits(1e9, few)) === 0,
  );

/** The boats of one visit as its first picture shows them, the way `build` in scene/index.ts sets them out. */
export function visit(seed: number, first = seed % BEGINNINGS, tall = false) {
  const { opening, set } = beginning(first),
    { round, lineups } = firsts[first % firsts.length][+tall],
    waters = new Waters(land.room),
    fleet = makeFleet(waters, round, lineups[set]);
  let t = -HEAD_START.reduce((sum, dt) => sum + dt);
  for (const dt of HEAD_START) fleet.step((t += dt), dt, () => 0);
  fleet.depart(seed);
  fleet.learn(land.round);
  const { baja } = fleet;
  let next = 1;
  return {
    opening,
    fleet,
    waters,
    /** The shape of the window. */ wide: SHAPES[tall ? "tall" : "wide"],
    /** What the film does besides, once a second: boats that were left behind turn up near the Baja, but not within 420 metres, where the picture may show them. */
    tend(t: number, camera?: Pick<Director, "arrived" | "choosing" | "holds">) {
      if (t < next || camera?.choosing || camera?.arrived(t) === false) return;
      next = t + 1;
      fleet.gather(
        baja,
        (x, z, wide) =>
          Math.hypot(x - baja.x, z - baja.z) < 420 + wide ||
          !!camera?.holds(x, z, wide),
      );
    },
  };
}
