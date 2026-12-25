/** Everything about one block of the shore up close, made from its file. */
import { MADE } from "../draw/codes";
import type { Pixels } from "../draw/painter";
import { BLOCK, cornerOf, type Fine } from "../pack/lake";
import { beach } from "./beach";
import { WHO, each, nobody, type Cast } from "./cast";
import { closeGround } from "./ground";
import { grove, type Grove } from "./grove";
import { harbor } from "./harbor";
import { HeightMap, heightsOf, type Heights } from "./heights";
import { houses } from "./houses";
import { Shape, join, mulberry, type Mesh } from "./kit";
import { piers } from "./piers";
import { BEACHES, mailStops } from "./places";

/** Metres from one height of the ground to the next, and from one dot of the maps of the shore and its shade to the next. All of them begin in the northwest. */
const STEP = 2;
/** So many dots each map of a block has from side to side. */
export const DOTS = BLOCK / STEP;

export interface Block extends Cast {
  n: number;
  ground: Mesh;
  /** The aerial photo that lies on it. */ photo: Pixels;
  /** Piers with all that is on them, then the houses that the lake mirrors, then the other ones. */
  built: Mesh;
  /** How many corners of triangles in `built` are piers, and how many are there with the first houses. */
  ends: [piers: number, lakeside: number];
  trees: Grove;
  heights: Heights;
  /** For each house x, z, cosine and sine of its yaw, half its length and width, and the height of its top. */
  roofs: Float32Array;
  /** For every place the height below which the shore hides the sun: 0 is 12 metres below the lake, and every step is 36 centimetres. */
  shade: Uint8Array;
  /** Boats on moorings, x and z, and the footpath as in `Fine`. */
  moorings: number[];
  walk: number[];
}
export const shadeHeight = (v: number) => v * 0.36 - 12;

export function makeBlock(
  n: number,
  fine: Fine,
  photo: Pixels,
  shade: Uint8Array,
): Block {
  const [x0, z0] = cornerOf(n),
    heights = heightsOf(fine.ground, x0, z0, STEP, DOTS + 1, DOTS + 1),
    ground = new HeightMap(heights),
    random = mulberry(n * 7 + 41),
    cast = nobody(),
    wood = new Shape(),
    things = new Shape(),
    dot = (v: number) => Math.min(DOTS - 1, Math.max(0, Math.floor(v / STEP)));
  piers(fine.piers, mailStops(fine.mail), ground, random, wood, things, cast);
  harbor(fine, random, things, cast);
  BEACHES.forEach((b, i) => beach(b, n, i, ground, things, cast));
  each(fine.rafts, 2, ([x, z], i) => {
    cast.floats.push(2, x, z);
    if (i % 2) cast.people.push(WHO.rests, x, 0.46, z, random() * 6, 0);
  });
  const homes = houses(fine.houses, n * 13 + 12, true),
    decks = wood.mesh(MADE.boards),
    rest = things.mesh(),
    first = decks.index.length + rest.index.length,
    roofs: number[] = [];
  for (let i = 0; i < fine.houses.length; i += 12) {
    const [x, z, yaw, l, w, base, , ridge] = fine.houses.slice(i, i + 8);
    roofs.push(x, z, Math.cos(yaw), Math.sin(yaw), l, w, base + ridge);
  }
  return {
    ...cast,
    n,
    ground: closeGround(fine.ground, n, fine.edge, MADE.lawn),
    photo,
    built: join(decks, rest, homes.lakeside, homes.inland),
    ends: [first, first + homes.lakeside.index.length],
    trees: grove(fine.trees, n, ground, (x, z) =>
      shadeHeight(shade[dot(z - z0) * DOTS + dot(x - x0)]),
    ),
    heights,
    roofs: Float32Array.from(roofs),
    shade,
    moorings: fine.moorings,
    walk: fine.walk,
  };
}
