/** Every tree and every stand of trees, with all that the graphics card needs to draw it. */
import { SUN } from "../draw/sun";
import { TREE_BYTES } from "../draw/uses";
import {
  ACROSS,
  BLOCK,
  DOWN,
  NORTH,
  STAND,
  WEST,
  blockAt,
  cornerOf,
  type Land,
} from "../pack/lake";
import { BROAD, BUSH, FIR, FIRS, HABITS, STANDS, YOUNG } from "./crowns";
import type { HeightMap } from "./heights";
import { clamp, mulberry } from "./kit";

/** Numbers for each tree: x, height of the ground, z, height; width, kind, tint, how much of it shows; and the height above the lake at which the sun clears whatever stands sunward of it. */
export const TREE_SPAN = TREE_BYTES / 4;
/** Numbers for each square of trees: the middle of a ball around them, its radius, their greatest height, and the first and the last one. */
export const SQUARE_SPAN = 7;
/** Trees on their own shine this much through whatever they are drawn over. At 1 and above they would count as drawn whole. */
export const SHOWN = 0.99;
/** Where nothing hides the sun. */
const OPEN = -60;

/** The trees of one block, square by square. */
export interface Grove {
  all: Float32Array;
  squares: Float32Array;
}
/** Trees that are never sorted, block by block. */
export interface Woods {
  all: Float32Array;
  /** Where the trees of each block begin, and the end of the last ones. */ starts: Uint32Array;
}

const flat = Math.hypot(SUN[0], SUN[2]);

/** One tree. Its kind follows from its height and its tint, so it is the same from far away and up close. The rest follows from its place, so it doesn't matter which others there are. */
function put(
  to: Float32Array,
  i: number,
  x: number,
  y: number,
  z: number,
  high: number,
  tint: number,
  shade?: (x: number, z: number) => number,
) {
  const random = mulberry(Math.round(x * 2) * 65537 + Math.round(z * 2)),
    own = mulberry(Math.round(high) * 16 + Math.round(tint * 7)),
    evergreen = own() < 0.07 && high > 7,
    kind = evergreen
      ? FIR + Math.floor(own() * FIRS)
      : high < 5.5
        ? YOUNG
        : Math.floor(own() * HABITS.length),
    h = Math.max(3, high + (random() - 0.5) * 2),
    wide =
      (evergreen
        ? clamp(h * 0.4, 2.4, 8)
        : h * (kind === YOUNG ? BUSH : HABITS[kind]).wide) *
      (0.88 + random() * 0.32),
    aside = wide * 0.5 + 3;
  to.set(
    [
      x,
      Math.max(0.4, y) - 0.25, // some lean out over the water
      z,
      h,
      wide,
      kind,
      clamp(tint + (random() - 0.5) * 0.7),
      SHOWN,
      shade
        ? shade(x + (SUN[0] / flat) * aside, z + (SUN[2] / flat) * aside) -
          (aside * SUN[1]) / flat
        : OPEN,
    ],
    TREE_SPAN * i,
  );
}

/** A ball around trees `from` up to `to`, and the greatest height among them. */
function around(all: Float32Array, from: number, to: number) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  let tall = 0;
  for (let i = from; i < to; i++) {
    const o = TREE_SPAN * i,
      h = all[o + 3];
    tall = Math.max(tall, h);
    for (let a = 0; a < 3; a++) {
      const v = all[o + a] + (a === 1 ? h * 0.5 : 0);
      low[a] = Math.min(low[a], v);
      high[a] = Math.max(high[a], v);
    }
  }
  return to > from
    ? [
        ...low.map((v, a) => (v + high[a]) / 2),
        Math.hypot(...low.map((v, a) => high[a] - v)) / 2,
        tall,
      ]
    : [0, 0, 0, -1, 0];
}

/** The trees of block `n` up close. `list` is as in `Fine`, and `shade` gives the height below which the shore hides the sun. */
export function grove(
  list: Float32Array,
  n: number,
  ground: HeightMap,
  shade: (x: number, z: number) => number,
): Grove {
  const [x0, z0] = cornerOf(n),
    side = 3,
    cells: number[][] = Array.from({ length: side * side }, () => []),
    all = new Float32Array((list.length / 4) * TREE_SPAN),
    squares: number[] = [],
    cell = (v: number) => clamp(Math.floor((v * side) / BLOCK), 0, side - 1);
  for (let i = 0; i < list.length; i += 4)
    cells[cell(list[i + 1] - z0) * side + cell(list[i] - x0)].push(i);
  let many = 0;
  for (const cell of cells) {
    const from = many;
    for (const i of cell) {
      const x = list[i],
        z = list[i + 1];
      put(all, many++, x, ground.at(x, z), z, list[i + 2], list[i + 3], shade);
    }
    if (many > from) squares.push(...around(all, from, many), from, many);
  }
  return { all, squares: Float32Array.from(squares) };
}

/** All trees as they look from far away: those by the water, and behind them the woods. Nobody gets close to those, so each square of them holds one picture of a whole stand of trees. */
export function woods(
  list: Float32Array,
  { columns, data }: Land["stands"],
  ground: HeightMap,
): Woods {
  /** x, height of the ground, z, height and tint of each, and whether it is a whole stand. */
  const found: number[][] = [];
  for (let i = 0; i < list.length; i += 4) {
    const [x, z, high, tint] = list.subarray(i, i + 4);
    found.push([x, ground.at(x, z), z, high, tint, 0]);
  }
  data.forEach((grows, k) => {
    // They stay where they are, whichever of the others are there.
    const own = mulberry(k),
      x = WEST + ((k % columns) + 0.5 + (own() - 0.5) * 0.7) * STAND,
      z = NORTH + (Math.floor(k / columns) + 0.5 + (own() - 0.5) * 0.7) * STAND;
    if (!grows) return;
    const y = ground.at(x, z);
    // A few lie past the edge of the land and have no ground.
    if (y > 0) found.push([x, y - 1, z, 17 + own() * 6, 0.25 + own() * 0.5, 1]);
  });
  const starts = new Uint32Array(ACROSS * DOWN + 1),
    blocks = found.map(([x, , z]) => blockAt(x, z));
  for (const n of blocks) if (n >= 0) starts[n + 1]++;
  for (let n = 0; n < ACROSS * DOWN; n++) starts[n + 1] += starts[n];
  const all = new Float32Array(starts[ACROSS * DOWN] * TREE_SPAN),
    next = starts.slice();
  found.forEach(([x, y, z, high, tint, stand], i) => {
    if (blocks[i] < 0) return;
    const k = next[blocks[i]]++;
    if (stand)
      all.set(
        [x, y, z, high, high * BROAD, STANDS, tint, SHOWN, OPEN],
        TREE_SPAN * k,
      );
    else put(all, k, x, y, z, high, tint);
  });
  return { all, starts };
}
