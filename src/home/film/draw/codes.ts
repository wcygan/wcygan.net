/** Numbers that the shaders and the rest of the code agree on. They stand apart from the shaders, so the page need not carry those twice. */

/** What a surface is made of. It travels with every corner of a triangle, so one draw may hold several. */
export const MADE = {
  plain: 0,
  boards: 1,
  wall: 2,
  gloss: 3,
  baja: 4,
  glass: 5,
  person: 6,
  gull: 7,
  cloth: 8,
  lawn: 9,
  hills: 10,
  sign: 11,
} as const;
/** What the shader of the lake's surface draws: the wind and the shore, wakes, or the white water along hulls. */
export const KIND = { breeze: 0, wake: 1, foam: 2 } as const;
/** What the shader of the lake draws: the lake, the sky above it, or the disc that holds the whole sky. */
export const VIEW = { lake: 0, sky: 1, dome: 2 } as const;
/** The steepest slope in the pattern of waves, as a multiple of the usual one. */
export const STEEPEST = 3.5;
/** How a tree is drawn: its picture on a card, whole, or for painting that picture. */
export const AS = { card: 0, whole: 1, painting: 2 } as const;
/** Pictures of each kind of tree, taken from this many sides, how many kinds there are, the width in pixels of one picture, and how many sides are painted at once. */
export const SIDES = 8,
  KINDS = 9,
  CELL = 320,
  STRIP = 4;
/** What a tree's picture shows of it: this many times the crown's width to both sides, and from `low` as high as `tall` in heights of the tree. It is seen from `tilt` radians above. */
export const FRAME = { half: 0.62, low: -0.05, tall: 1.1, tilt: 0.13 } as const;
/** Gusts from the pointer that can blow at the same time. */
export const GUSTS = 8;
/** Where something shows. Add them up for several places. */
export const ON = { screen: 1, mirror: 2, shadow: 4, all: 7 } as const;
/** The shaders that the first picture needs, and those that come after it. Safari takes a quarter longer when the first ones are in another order. */
export const FIRST = ["solid", "lake", "leaf", "finish"] as const,
  LATE = ["surface", "shadow", "glow", "glass", "spray"] as const;
export type ShaderName = (typeof FIRST | typeof LATE)[number];
/** The steps of the glow, in order: shrink the picture, and spread its light. */
export const STEP = { shrink: 0, spread: 1 } as const;
/** The painted clouds go all around the horizon. This is where their picture begins and ends, as a share of the way around: in a gap, so that no cloud is cut. */
export const GAP = 2324 / 4096;
/** The width in pixels of the disc that holds the whole sky. */
export const DOME = 256;
