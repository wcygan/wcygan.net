/** The whole lake as it looks from far away, and what is known about all of it. */
import { MADE } from "../draw/codes";
import {
  ACROSS,
  BLOCK,
  DOWN,
  NORTH,
  WEST,
  blockAt,
  type Chart,
  type Land,
  type Lineup,
  type Round,
  type Things,
} from "../pack/lake";
import { woods, type Woods } from "./grove";
import { wideGround, type Wide } from "./ground";
import { HeightMap, heightsOf, type Heights } from "./heights";
import { houses, observatory } from "./houses";
import { Shape, join, type Mesh } from "./kit";
import type { Outline } from "./outline";
import { deck } from "./piers";
import { YERKES } from "./places";

/** Metres from one place to the next on the maps of the whole lake: of its heights, and of the distance to its shore. */
const STEP = 24;
export const WORLD = {
  x: WEST,
  z: NORTH,
  cell: STEP,
  columns: (ACROSS * BLOCK) / STEP,
  rows: (DOWN * BLOCK) / STEP,
};

export interface World {
  /** Blocks that have a fine version. In the file that a visit begins with, those that come along. */
  near: number[];
  room: Chart;
  round: Round;
  lineups: Lineup[];
  ground: Wide;
  /** Houses and piers. */ built: Wide;
  observatory: Mesh;
  woods: Woods;
  heights: Heights;
  /** Coded distances to the shore on the grid of WORLD, once the lake's outline is known. */
  shore: Uint8Array | null;
}

export function makeWorld(land: Land, outline: Outline | null): World {
  const { plain, near, room, round, lineups } = land,
    heights = heightsOf(
      plain.ground,
      WEST,
      NORTH,
      STEP,
      WORLD.columns + 1,
      WORLD.rows + 1,
    );
  return {
    near,
    room,
    round,
    lineups,
    ground: wideGround(
      plain.ground,
      plain.blocks,
      plain.starts,
      new Set(near),
      MADE.hills,
    ),
    built: build(plain),
    observatory: observatory(YERKES),
    woods: woods(plain.trees, land.stands, new HeightMap(heights)),
    heights,
    shore:
      outline?.chart(WORLD.x, WORLD.z, WORLD.cell, WORLD.columns, WORLD.rows) ??
      null,
  };
}

/** Houses and piers without anything that nobody would see from afar, block by block. */
function build({ houses: homes, piers }: Things): Wide {
  const all = ACROSS * DOWN,
    starts = new Uint32Array(all + 1),
    lists = Array.from({ length: all }, () => ({
      homes: [] as number[],
      piers: [] as number[],
    })),
    parts: Mesh[] = [];
  for (let i = 0; i < homes.length; i += 12)
    lists[blockAt(homes[i], homes[i + 1])]?.homes.push(
      ...homes.slice(i, i + 12),
    );
  for (let i = 0; i < piers.length; i += 5)
    lists[blockAt(piers[i], piers[i + 1])]?.piers.push(
      ...piers.slice(i, i + 5),
    );
  lists.forEach(({ homes, piers }, n) => {
    starts[n + 1] = starts[n];
    if (!homes.length && !piers.length) return;
    const wood = new Shape(),
      { lakeside, inland } = houses(homes, n, false);
    for (let i = 0; i < piers.length; i += 5)
      deck(wood, piers.slice(i, i + 5), i);
    for (const part of [wood.mesh(MADE.boards), lakeside, inland]) {
      parts.push(part);
      starts[n + 1] += part.index.length;
    }
  });
  return { ...join(...parts), starts };
}
