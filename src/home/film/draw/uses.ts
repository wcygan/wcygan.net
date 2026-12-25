/** How each shader is used, and how the numbers for it lie in their buffers. */
import type { ShaderName } from "./codes";
import type { Layout, Use } from "./kindle";

const FLOAT = 0x1406,
  SHORT = 0x1402,
  BITS = 0x1401;
/** A corner of something solid: its place, its direction and what it is made of, its paint, and two more numbers. */
export const CORNER: Layout = [
  [
    [0, 3, FLOAT, false, 0],
    [1, 4, SHORT, true, 12],
    [2, 4, BITS, true, 20],
    [3, 2, FLOAT, false, 24],
  ],
  32,
  false,
];
/** One copy of something solid: three rows that place it, three groups of joints, and four colors. Things only use the first color, and gulls move their wings with the first joints. */
export const PLACE: Layout = [
  [
    [4, 4, FLOAT, false, 0],
    [5, 4, FLOAT, false, 16],
    [6, 4, FLOAT, false, 32],
    [7, 4, FLOAT, false, 48],
    [8, 4, FLOAT, false, 64],
    [9, 4, FLOAT, false, 80],
    [10, 4, BITS, true, 96],
    [11, 4, BITS, true, 100],
    [12, 4, BITS, true, 104],
    [13, 4, BITS, true, 108],
  ],
  112,
  true,
];
/** A corner of a tree. `leaf.ts` says what the numbers here and in the next one mean. */
export const LEAF: Layout = [
  [
    [0, 3, FLOAT, false, 0],
    [1, 2, FLOAT, false, 12],
    [2, 4, BITS, true, 20],
  ],
  24,
  false,
];
/** One tree. */
export const TREE: Layout = [
  [
    [3, 4, FLOAT, false, 0],
    [4, 4, FLOAT, false, 16],
    [5, 1, FLOAT, false, 32],
  ],
  36,
  true,
];
/** A corner of what lies on the lake. `surface.ts` says what the numbers mean. */
export const AFLOAT: Layout = [
  [
    [0, 3, FLOAT, false, 0],
    [1, 3, FLOAT, false, 12],
    [2, 4, FLOAT, false, 24],
  ],
  40,
  false,
];
/** One drop of spray, as it was thrown. `spray.ts` says what the numbers mean. */
export const DROP: Layout = [AFLOAT[0], AFLOAT[1], true];
/** How many bytes a copy of something solid takes, a tree, a corner of something afloat, and a drop. */
export const PLACED = PLACE[1],
  TREE_BYTES = TREE[1],
  AFLOAT_BYTES = AFLOAT[1],
  DROP_BYTES = DROP[1];

/** Must match how `painter.ts` and `picture.ts` draw with them, or the browser has to prepare a shader again in the middle of the film. */
export const USES: Record<ShaderName, Use> = {
  solid: { on: "drawing", layouts: [CORNER, PLACE] },
  leaf: { on: "drawing", leaves: true, layouts: [LEAF, TREE] },
  lake: { on: "drawing", blend: true, layouts: [] },
  surface: { on: "flat", pictures: 2, blend: true, layouts: [AFLOAT] },
  finish: { on: "canvas", layouts: [] },
  shadow: { on: "depth", layouts: [CORNER, PLACE] },
  glass: { on: "drawing", blend: true, layouts: [CORNER, PLACE] },
  spray: { on: "drawing", blend: true, layouts: [DROP] },
  glow: { on: "flat", layouts: [] },
};
