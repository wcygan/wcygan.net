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
/** What the lake's shader draws. */
export const KIND = { sky: 0, water: 1, wake: 2, foam: 3, spray: 4 } as const;
/** How a tree is drawn: its picture on a card, whole, or for painting that picture. */
export const AS = { card: 0, whole: 1, painting: 2 } as const;
/** Pictures of each kind of tree, taken from this many sides, how many kinds there are, the width in pixels of one picture, and how many sides are painted at once. */
export const SIDES = 8,
  KINDS = 8,
  CELL = 320,
  STRIP = 4;
/** Gusts from the pointer that can blow at the same time. */
export const GUSTS = 8;
/** Where something shows. Add them up for several places. */
export const ON = { screen: 1, mirror: 2, shadow: 4, all: 7 } as const;
