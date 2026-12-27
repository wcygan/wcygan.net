/** What comes with a block besides its triangles: people, boats, buoys and flags, as lists of numbers. Workers write them, and the page brings them to life. */
import type { V3 } from "./kit";

/** People by what they do. */
export const WHO = {
  /** With their feet over an edge. */ dangles: 0,
  /** In a chair. */ sits: 1,
  fishes: 2,
  looks: 3,
  /** On their back in the sun, or face down. */ rests: 4,
  sleeps: 5,
  /** On a towel. */ lounges: 6,
  /** Children at the water's edge. */ wades: 7,
  /** High up on the lifeguard's chair. */ guards: 8,
  swims: 9,
  /** Swims there and back, `more` metres along. */ laps: 10,
  /** Runs and jumps in. `more` is their turn among three. */ jumps: 11,
} as const;
/** What rocks on the water, by its number in the lists. */
export const FLOATS = ["nowake", "mooring", "raft"] as const;
/** The three shapes of the boats at piers, by their number. */
export const HARBOR = ["harbor-0", "harbor-1", "harbor-2"] as const;

/** Lists with a fixed number of columns. */
export interface Cast {
  /** Who, x, y, z, yaw, more. */ people: number[];
  /** Shape, x, y, z, yaw, length in metres, and color. */ boats: number[];
  /** Which float, x, z. */ floats: number[];
  /** The top of the pole, x, y, z, the picture on the flag, and its width in metres. */ flags: number[];
  /** Tops of pilings, for gulls: x, y, z. */ perches: number[];
}
export const nobody = (): Cast => ({
  people: [],
  boats: [],
  floats: [],
  flags: [],
  perches: [],
});
export const COLUMNS: Record<keyof Cast, number> = {
  people: 6,
  boats: 7,
  floats: 3,
  flags: 5,
  perches: 3,
};
/** Goes through a list row by row. */
export function each(
  list: ArrayLike<number>,
  columns: number,
  act: (row: number[], n: number) => void,
) {
  for (let i = 0; i < list.length; i += columns)
    act(
      Array.from({ length: columns }, (_, c) => list[i + c]),
      i / columns,
    );
}

/** A place that has a front: `u` metres to the right of it and `v` behind it, when one looks out over the water. */
export interface Frame {
  at: (u: number, v: number) => readonly [x: number, z: number];
  /** The yaw of someone who looks out over the water. */ yaw: number;
}
/** `x` and `z` are its middle, and `ox` and `oz` point out over the water. */
export const frame = (x: number, z: number, ox: number, oz: number): Frame => ({
  at: (u, v) => [x - oz * u - ox * v, z + ox * u - oz * v],
  yaw: Math.atan2(-ox, -oz),
});

/** Where a hand of someone fishing is, or the end of the rod: metres to the right, up and ahead. */
export const reachOf = (
  [x, y, z]: V3,
  yaw: number,
  right: number,
  up: number,
  ahead: number,
): V3 => {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x + right * c - ahead * s, y + up, z - right * s - ahead * c];
};
