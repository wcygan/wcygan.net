/** What is in land.bin: the ground, the shore, trees, houses and piers around the bay. In metres and radians, with colors out of 255. */
import type { Book } from "./book";
import { WIDE, digits, type Coder } from "./coder";
import { map, rows, scatter } from "./lists";
import { mesh } from "./mesh";

export type Rect = [x: number, z: number, width: number, depth: number];
export type V = [x: number, y: number, z: number];
export interface Ground {
  area: Rect;
  /** x, y, z of every corner. */ pos: Float32Array;
  index: Uint16Array | Uint32Array;
}
/** Coded distances to the shore, on a grid. See lake.ts. */
export interface Shoreline {
  area: Rect;
  columns: number;
  data: Uint8Array;
}

export interface LandInfo {
  /** Compass direction and height of the sun the shadows were worked out for. */
  sun: [number, number];
  yerkes: V;
  /** The public footpath around the bay: x, z and height, every 4 metres. */
  walk: number[];
  /** Straight pieces of pier, shore end first: x, z, x, z, width. */
  piers: number[];
  /** Boats seen in their slips: x, z, yaw, length, red, green, blue. */
  slips: number[];
  /** Canopies over boat lifts: x, z, length, width, red, green, blue. */
  covers: number[];
  /** Boats seen on moorings: x, z. */
  moorings: number[];
}
/** Everything but the triangles of the ground. */
export interface Bay extends LandInfo {
  /** The bay, 1,524 metres square with its middle at the origin; and everything around it, out to the lake's south shore. */
  near: { area: Rect };
  far: { area: Rect };
  shoreNear: Shoreline;
  shoreFar: Shoreline;
  /** x, z, yaw, half length, half width, height of the ground, and above it of the eaves and the ridge; the roof's red, green and blue, and a number for the walls. */
  houses: number[];
  /** x, height of the ground, z, height of the tree, and a tint from 0 to 1. */
  trees: Float32Array;
}
export interface Land extends Bay {
  near: Ground;
  far: Ground;
}

/** Steps per metre, radian or part of 255 in each column of the lists. */
const FINE = {
  walk: [10, 10, 10],
  piers: [10, 10, 10, 10, 10],
  slips: [10, 10, 50, 10, 0.25, 0.25, 0.25],
  covers: [10, 10, 10, 10, 0.25, 0.25, 0.25],
  moorings: [1, 1],
  houses: [4, 4, 100, 10, 10, 10, 10, 10, 0.125, 0.125, 0.125, 1],
};
/** The ground's corners lie on a grid: its cell in metres, where it starts, and steps of height per metre. */
const NEAR = { cell: 1, x: 0.5, z: 0.5, rise: 20 },
  FAR = { cell: 12, x: 11, z: 7, rise: 5 };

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

export function land(book: Book, from?: Land): Land {
  const info = book.part((c) =>
    list(
      c,
      Array<number>(19).fill(100),
      from && [
        ...from.near.area,
        ...from.far.area,
        ...from.shoreNear.area.slice(2),
        ...from.shoreFar.area,
        ...from.sun,
        ...from.yerkes,
      ],
    ),
  );
  const terrain = (grid: typeof NEAR, area: Rect, from?: Ground): Ground => {
    const m = book.part((c) =>
      mesh(
        c,
        from && {
          at: Int32Array.from(from.pos, (v, i) =>
            whole(
              i % 3 === 1
                ? v * grid.rise
                : (v - (i % 3 ? grid.z : grid.x)) / grid.cell,
            ),
          ),
          tri: Uint32Array.from(from.index),
        },
      ),
    );
    return {
      area,
      pos: Float32Array.from(m.at, (v, i) =>
        i % 3 === 1 ? v / grid.rise : v * grid.cell + (i % 3 ? grid.z : grid.x),
      ),
      index: m.at.length / 3 < 65536 ? Uint16Array.from(m.tri) : m.tri,
    };
  };
  const near = terrain(NEAR, info.slice(0, 4) as Rect, from?.near),
    far = terrain(FAR, info.slice(4, 8) as Rect, from?.far);
  const shoreline = (area: Rect, from?: Shoreline): Shoreline => ({
    area,
    ...book.part((c) => map(c, from)),
  });
  const shoreNear = shoreline(
      [near.area[0], near.area[1], info[8], info[9]],
      from?.shoreNear,
    ),
    shoreFar = shoreline(info.slice(10, 14) as Rect, from?.shoreFar);
  const lists = Object.fromEntries(
    Object.entries(FINE).map(([name, fine]) => [
      name,
      book.part((c) => list(c, fine, from?.[name as keyof typeof FINE])),
    ]),
  ) as Record<keyof typeof FINE, number[]>;
  return {
    near,
    far,
    shoreNear,
    shoreFar,
    sun: [info[14], info[15]],
    yerkes: info.slice(16, 19) as V,
    ...lists,
    trees: trees(book, near.area, far.area, from?.trees),
  };
}

/** The scanned trees around the bay to a quarter of a metre, and the ones farther out to three quarters. */
function trees(book: Book, near: Rect, far: Rect, from?: Float32Array) {
  const out: number[] = [],
    inside = (i: number) =>
      Math.abs(from![5 * i]) < near[2] / 2 &&
      Math.abs(from![5 * i + 2]) < near[3] / 2;
  for (const [area, cell, rise] of [
    [near, 0.25, 5],
    [far, 0.75, 2],
  ] as [Rect, number, number][])
    book.part((c) => {
      const mine =
        from &&
        Array.from({ length: from.length / 5 }, (_, i) => i).filter(
          (i) => inside(i) === (area === near),
        );
      let y = 0,
        tint = 0;
      scatter(
        c,
        (u, v, k) => {
          const tree = mine && from.subarray(5 * mine[k], 5 * mine[k] + 5);
          y += c.number(
            (20 + Math.min(7, digits(y))) * WIDE,
            tree && Math.round(tree[1] * rise) - y,
          );
          const height =
            20 + c.number(28 * WIDE, tree && Math.round(tree[3] * 2) - 20);
          tint += c.number(29 * WIDE, tree && Math.round(tree[4] * 21) - tint);
          out.push(
            area[0] + u * cell,
            y / rise,
            area[1] + v * cell,
            height / 2,
            tint / 21,
          );
        },
        mine && {
          width: Math.ceil(area[2] / cell) + 1,
          height: Math.ceil(area[3] / cell) + 1,
          places: mine.map((i) => [
            Math.round((from[5 * i] - area[0]) / cell),
            Math.round((from[5 * i + 2] - area[1]) / cell),
          ]),
        },
      );
    });
  return Float32Array.from(out);
}

function whole(n: number) {
  const r = Math.round(n);
  if (Math.abs(n - r) > 0.02) throw new Error(`${n} is off the grid`);
  return r;
}
