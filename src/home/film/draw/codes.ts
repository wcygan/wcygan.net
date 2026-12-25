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
/** Which joints carry a corner of a person along. Not everyone has those from `skirt` on, and those from `hair` on turn with the head. */
export const PART = {
  body: 0,
  head: 1,
  armL: 2,
  armR: 3,
  legL: 4,
  legR: 5,
  skirt: 6,
  tail: 7,
  vest: 8,
  hair: 9,
  long: 10,
  pony: 11,
  bun: 12,
  hat: 13,
  visor: 14,
  brim: 15,
  glasses: 16,
} as const;
/** What may cover a corner of a person: a top from the chest on as far as the wrists, or something from the hips on as far as the shoes. The rest has colors of its own. */
export const ZONE = {
  skin: 0,
  chest: 1,
  belly: 2,
  shoulder: 3,
  sleeve: 4,
  forearm: 5,
  hip: 6,
  thigh: 7,
  shin: 8,
  foot: 9,
  hair: 10,
  crown: 11,
  hat: 12,
  vest: 13,
  dark: 14,
  lips: 15,
} as const;
/** All that a person has on, in 32 bits: one for each ZONE that is covered (for hair, it stands off), one for a pattern of stripes, one for each PART from `skirt` on, the colors of the vest and the hat, and a woman's body. */
export const WORN = {
  stripes: ZONE.hat,
  part: 16 - PART.skirt,
  vest: 27,
  hat: 29,
  woman: 31,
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
/** So many blocks the maps of the shore around the boat hold from side to side. After that they begin again. */
export const TILES = 6;
/** Gusts from the pointer that can blow at the same time. */
export const GUSTS = 8;
/** Where something shows. Add them up for several places. */
export const ON = { screen: 1, mirror: 2, shadow: 4, all: 7 } as const;
/** The shaders that the first picture needs, and those that come after it. The smallest goes first: the card can draw its dot while the larger ones are still being compiled. */
export const FIRST = ["finish", "solid", "lake", "leaf"] as const,
  LATE = ["surface", "shadow", "glow", "glass", "spray"] as const;
export type ShaderName = (typeof FIRST | typeof LATE)[number];
/** The steps of the glow, in order: shrink the picture, and spread its light. */
export const STEP = { shrink: 0, spread: 1 } as const;
/** The painted clouds go all around the horizon. This is where their picture begins and ends, as a share of the way around: in a gap, so that no cloud is cut. */
export const GAP = 2324 / 4096;
/** The width in pixels of the disc that holds the whole sky. */
export const DOME = 256;
