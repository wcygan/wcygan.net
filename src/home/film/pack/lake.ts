/**
 * What the files of the lake hold. It lies in blocks 384 metres wide. All of them have a plain version, for when they are far away, and those on the shore also a
 * fine one, each in its own file. Everything is in metres and radians, with colors out of 255. x runs east, z south and y up from the lake.
 */
import type { Book } from "./book";
import { WIDE, digits, type Coder } from "./coder";
import { map, rows, scatter } from "./lists";
import { mesh } from "./mesh";

/** Width of a block, how many there are from west to east and from north to south, and where the first one begins. */
export const BLOCK = 384,
  ACROSS = 36,
  DOWN = 20,
  WEST = -3840,
  NORTH = -3072,
  /** Width of the squares of woods that are drawn as one stand of trees. */
  STAND = 40;

/** x and z of a block's northwest corner. */
export const cornerOf = (n: number) =>
  [WEST + (n % ACROSS) * BLOCK, NORTH + Math.floor(n / ACROSS) * BLOCK] as [
    x: number,
    z: number,
  ];
/** The block at a place, or -1 outside the world. */
export function blockAt(x: number, z: number) {
  const i = Math.floor((x - WEST) / BLOCK),
    j = Math.floor((z - NORTH) / BLOCK);
  return i < 0 || j < 0 || i >= ACROSS || j >= DOWN ? -1 : j * ACROSS + i;
}
/** How far a place is from the nearest side of a block. */
export function awayFrom(n: number, x: number, z: number) {
  const [x0, z0] = cornerOf(n);
  return Math.hypot(
    Math.max(x0 - x, 0, x - x0 - BLOCK),
    Math.max(z0 - z, 0, z - z0 - BLOCK),
  );
}

export interface Ground {
  /** x, y, z of every corner. */ pos: Float32Array;
  index: Uint32Array;
}
/** What stands on the ground, in lists with a fixed number of columns. */
export interface Things {
  /**
   * x, z, yaw, half length, half width, height of the ground, and above it of the eaves and the ridge; the roof's red, green and blue. Then a number: which walls from 0 to 7,
   * plus 8 if the porch is on the south side at yaw 0, plus 16 for each step away from the water: at 75 and at 110 metres.
   */
  houses: number[];
  /** Straight pieces of pier, shore end first: x, z, x, z, width. */
  piers: number[];
}
/** One block up close. */
export interface Fine extends Things {
  ground: Ground;
  /** Which way the ground faces along the block's edge, so the light doesn't change there: x and z of that for each place in `edge`. */
  edge: number[];
  /** x, z, height, and a tint from 0 to 1. */
  trees: Float32Array;
  /** Boats seen beside a pier: x, z, yaw, length, red, green, blue. */
  slips: number[];
  /** Fabric roofs over boat lifts: x, z, yaw, length, width, red, green, blue. */
  covers: number[];
  /** Boats seen on moorings, and rafts to swim from: x, z. */
  moorings: number[];
  rafts: number[];
  /** The public footpath: x and z every 5 metres. A piece ends where the next one is farther away than that. */
  walk: number[];
  /** Piers that get mail: x and z of the end, the yaw it points in, and x and z of the mailbox. */
  mail: number[];
}
/** The way of the mail boat around the lake and back to where it began, or a part of it. */
export interface Round {
  /** x and z of places `cell` metres apart, from place number `from` on. The whole way has `all` of them. */
  way: number[];
  cell: number;
  from: number;
  all: number;
  /** The piers it passes: metres along the way, and then as in `Fine`. */
  stops: number[];
}
/** Where the boats are when a visit begins. */
export interface Lineup {
  /** Makes all the small differences between one set of boats and another. */
  seed: number;
  /** The Baja: x, z and yaw. */
  baja: [x: number, z: number, yaw: number];
  /** Metres that the mail boat has come on its way. */
  mail: number;
  /** x and z of the middle of each group of boats, in the order of GROUPS in scene/groups.ts. */
  homes: number[];
}
/** Whole numbers from 0 to 255 on a grid of places `cell` metres apart, from the first one at x and z. */
export interface Chart {
  x: number;
  z: number;
  cell: number;
  columns: number;
  data: Uint8Array;
}
/** What is known about the lake as a whole, or about the part of it that a visit begins with. */
export interface Land {
  /** The blocks whose fine versions come in the same file. */
  near: number[];
  /** Metres to spare for a boat at speed, plus SPARE, in steps of two. */
  room: Chart;
  /** Where stands of trees grow, square by square, along the rows from the northwest corner. */
  stands: { columns: number; data: Uint8Array };
  plain: Plain;
  /** x and z of the corners of the lake's outline. */
  outline: number[];
  round: Round;
  /** The sets of boats that a visit can begin with. */
  lineups: Lineup[];
}
/** What a chart of the room adds, so that it need not go below 0. */
export const SPARE = 20;
/** Some or all blocks from far away. */
export interface Plain extends Things {
  /** Their numbers, and where the triangles of each begin in `ground`, with the end of the last one. */
  blocks: number[];
  starts: number[];
  ground: Ground;
  trees: Float32Array;
}

/** Steps per metre, radian or part of 255 in each column of the lists. */
const FINE = {
    houses: [4, 4, 100, 10, 10, 10, 10, 10, 0.125, 0.125, 0.125, 1],
    piers: [10, 10, 10, 10, 10],
    slips: [5, 5, 50, 5, 0.125, 0.125, 0.125],
    covers: [5, 5, 50, 5, 5, 0.125, 0.125, 0.125],
    moorings: [1, 1],
    rafts: [1, 1],
    walk: [2, 2],
    mail: [20, 20, 200, 20, 20],
  },
  PLAIN = {
    houses: [1, 1, 20, 2, 2, 2, 2, 2, 0.0625, 0.0625, 0.0625, 1],
    piers: [1, 1, 1, 1, 2],
  };

function list(c: Coder, fine: readonly number[], from?: ArrayLike<number>) {
  const w = fine.length,
    told = rows(
      c,
      from &&
        Array.from({ length: from.length / w }, (_, i) =>
          fine.map((k, j) => Math.round(from[w * i + j] * k)),
        ),
    );
  return told.flatMap((row) => row.map((v, j) => v / fine[j]));
}

/** Corners on a grid: `cell` metres apart, with `rise` steps of height to a metre, from a place on. */
function ground(
  book: Book,
  [x0, z0]: readonly number[],
  cell: number,
  rise: number,
  from?: Ground,
): Ground {
  const m = book.part((c) =>
    mesh(
      c,
      from && {
        at: Int32Array.from(from.pos, (v, i) =>
          Math.round(i % 3 === 1 ? v * rise : (v - (i % 3 ? z0 : x0)) / cell),
        ),
        tri: from.index,
      },
    ),
  );
  return {
    pos: Float32Array.from(m.at, (v, i) =>
      i % 3 === 1 ? v / rise : v * cell + (i % 3 ? z0 : x0),
    ),
    index: m.tri,
  };
}

/** Trees, in squares of `cell` metres. Heights come in steps of two metres and tints in steps of a seventh: every tree gets a little of its own anyway. */
function trees(
  book: Book,
  [x0, z0]: readonly number[],
  wide: number,
  deep: number,
  cell: number,
  from?: Float32Array,
) {
  const out: number[] = [];
  book.part((c) => {
    let tint = 0,
      change = 0,
      high = 0;
    scatter(
      c,
      (u, v, k) => {
        const tree = from?.subarray(4 * k, 4 * k + 4),
          height =
            9 +
            c.number(
              (24 + Math.min(3, digits(high))) * WIDE,
              tree && Math.round(tree[2] / 2) - 9,
            );
        high = height - 9;
        change = c.number(
          (29 + digits(change)) * WIDE,
          tree && Math.round(tree[3] * 7) - tint,
        );
        tint += change;
        out.push(
          x0 + (u + 0.5) * cell,
          z0 + (v + 0.5) * cell,
          height * 2,
          tint / 7,
        );
      },
      from && {
        width: wide / cell,
        height: deep / cell,
        places: Array.from({ length: from.length / 4 }, (_, i) => [
          Math.floor((from[4 * i] - x0) / cell),
          Math.floor((from[4 * i + 1] - z0) / cell),
        ]),
      },
    );
  });
  return Float32Array.from(out);
}

/** Lists that are often empty share one part. */
function lists<T extends Record<string, readonly number[]>>(
  book: Book,
  kinds: T,
  from?: Record<keyof T, ArrayLike<number>>,
) {
  return Object.fromEntries(
    Object.entries(kinds).map(([name, steps]) => [
      name,
      book.part((c) => list(c, steps, from?.[name])),
    ]),
  ) as Record<keyof T, number[]>;
}

export function fine(book: Book, n: number, from?: Fine): Fine {
  const at = cornerOf(n);
  return {
    ground: ground(book, at, 1, 10, from?.ground),
    edge: book.part((c) => list(c, [100, 100], from?.edge)),
    trees: trees(book, at, BLOCK, BLOCK, 1.5, from?.trees),
    ...lists(book, FINE, from),
  };
}

export function plain(book: Book, from?: Plain): Plain {
  const ends = book.part((c) =>
      rows(
        c,
        from?.blocks.map((n, i) => [n, from.starts[i + 1] - from.starts[i]]),
      ),
    ),
    starts = [0];
  for (const [, many] of ends) starts.push(starts[starts.length - 1] + many);
  return {
    blocks: ends.map(([n]) => n),
    starts,
    ground: ground(book, [WEST, NORTH], 12, 2, from?.ground),
    trees: trees(
      book,
      [WEST, NORTH],
      ACROSS * BLOCK,
      DOWN * BLOCK,
      8,
      from?.trees,
    ),
    ...lists(book, PLAIN, from),
  };
}

function round(book: Book, from?: Round): Round {
  return book.part((c) => {
    const [[many, first, wide]] = rows(
        c,
        from && [[from.all, from.from, Math.round(from.cell * 1000)]],
      ),
      way = list(c, [8, 8], from?.way);
    return {
      all: many,
      from: first,
      cell: wide / 1000,
      way,
      stops: list(c, [10, ...FINE.mail], from?.stops),
    };
  });
}

const lineups = (book: Book, from?: Lineup[]): Lineup[] =>
  book
    .part((c) =>
      rows(
        c,
        from?.map(({ seed, baja: [x, z, yaw], mail, homes }) =>
          [seed, x * 4, z * 4, yaw * 500, mail * 2, ...homes].map(Math.round),
        ),
      ),
    )
    .map(([seed, x, z, yaw, mail, ...homes]) => ({
      seed,
      baja: [x / 4, z / 4, yaw / 500],
      mail: mail / 2,
      homes,
    }));

export function land(book: Book, from?: Land): Land {
  const { x, z, cell, columns, data } = from?.room ?? ({} as Partial<Chart>),
    [near, [west, north, wide]] = book.part((c) => [
      rows(
        c,
        from?.near.map((n) => [n]),
      ).flat(),
      rows(c, from && [[x!, z!, cell!]])[0],
    ]),
    room = book.part((c) => map(c, from && { columns: columns!, data: data! }));
  return {
    near,
    room: { x: west, z: north, cell: wide, ...room },
    stands: book.part((c) => map(c, from?.stands)),
    plain: plain(book, from?.plain),
    // To half a metre.
    outline: book.part((c) => list(c, [2, 2], from?.outline)),
    round: round(book, from?.round),
    lineups: lineups(book, from?.lineups),
  };
}

/** The places on a block's edge, as numbers of its corners, in the order in which both the film and the workshop go through them: the north side, the south side, the west and the east. */
export function edge({ pos }: Ground, n: number) {
  const [x0, z0] = cornerOf(n),
    count = pos.length / 3,
    side = (k: 0 | 2, at: number) =>
      Array.from({ length: count }, (_, i) => i)
        .filter((i) => Math.abs(pos[3 * i + k] - at) < 0.01)
        .sort((a, b) => pos[3 * a + 2 - k] - pos[3 * b + 2 - k]);
  return [
    ...side(2, z0),
    ...side(2, z0 + BLOCK),
    ...side(0, x0),
    ...side(0, x0 + BLOCK),
  ];
}
