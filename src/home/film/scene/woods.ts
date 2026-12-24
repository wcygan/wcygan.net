/** The trees around the bay and the woods behind the shore. Nobody gets close to the woods, so each square of 40 metres holds one picture of a whole stand of trees. */
import { STAND, type Bay, type Ground, type Shoreline } from "../pack/land";
import type { HeightMap } from "./heights";
import { mulberry } from "./kit";

/** x, height of the ground, z, height and tint of each scanned tree, and then of each stand of the woods. */
export interface Woods {
  all: Float32Array;
  /** How many of them are single trees. */
  single: number;
}

export function plant(
  { trees, far }: Pick<Bay, "trees"> & { far: Ground },
  { columns, data }: Pick<Shoreline, "columns" | "data">,
  /** The ground around the bay, and that of everything around it. */
  ground: { near: HeightMap; far: HeightMap },
): Woods {
  const random = mulberry(29),
    [left, top] = far.area,
    single = (trees.near.length + trees.far.length) / 4,
    all = new Float32Array(
      5 * (single + data.reduce((sum, grows) => sum + grows, 0)),
    );
  let o = 0;
  const put = (
    x: number,
    y: number,
    z: number,
    height: number,
    tint: number,
  ) => {
    all[o++] = x;
    all[o++] = y;
    all[o++] = z;
    all[o++] = height;
    all[o++] = tint;
  };
  for (const [list, map] of [
    [trees.near, ground.near],
    [trees.far, ground.far],
  ] as const)
    for (let i = 0; i < list.length; i += 4) {
      const x = list[i],
        z = list[i + 1];
      put(
        x,
        Math.max(0.4, map.at(x, z)),
        z,
        list[i + 2] + (random() - 0.5) * 2,
        list[i + 3],
      ); // some lean out over the water
    }
  data.forEach((grows, k) => {
    if (!grows) return;
    const x = left + ((k % columns) + 0.5 + (random() - 0.5) * 0.7) * STAND,
      z = top + (((k / columns) | 0) + 0.5 + (random() - 0.5) * 0.7) * STAND,
      y = ground.far.at(x, z);
    // A few lie past the edge of the land and have no ground.
    if (y > 0) put(x, y, z, 17 + random() * 6, 0.25 + random() * 0.5);
  });
  return { all: all.slice(0, o), single };
}
