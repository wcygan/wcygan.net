/**
 * The values every picture shares. Names say what a thing is for, not what it
 * looks like. `pieces.css` repeats the ones that prose and controls need, and
 * `tokens.test.ts` keeps the two in step.
 */

/** The page a picture stands on. These match the site's existing palette. */
export const page = {
  ground: "#fdfdfc",
  ink: "#21201c",
  quiet: "#63635e",
  underline: "#bcbbb5",
  hairline: "#e4e3de",
  focus: "#466eaa",
} as const;

/** What a piece is made of. Pick by meaning. */
export type Paint = "record" | "machine" | "board" | "follow" | "second";

export interface Material {
  /** The top, which is all a flat picture shows. */
  readonly face: string;
  /** Text and marks printed on the face. */
  readonly print: string;
  /** The line around the face in a flat picture. */
  readonly edge: string;
  /** The line around the face in a tilted picture, where light catches it. */
  readonly rim: string;
  /** The side that faces the light. */
  readonly light: string;
  /** The side that faces away from the light. */
  readonly dark: string;
  /** The line where a piece meets whatever it stands on. */
  readonly seam: string;
}

export const materials: Readonly<Record<Paint, Material>> = {
  record: {
    face: "#ffffff",
    print: "#21201c",
    edge: "#949186",
    rim: "#b9b5a8",
    light: "#dfdbd0",
    dark: "#c3bfb1",
    seam: "#949186",
  },
  machine: {
    face: "#2c2b27",
    print: "#fdfdfc",
    edge: "#201f1b",
    rim: "#4e4d48",
    light: "#201f1b",
    dark: "#12110e",
    seam: "#080705",
  },
  board: {
    face: "#efede6",
    print: "#5b5a55",
    edge: "#dedad0",
    rim: "#dedad0",
    light: "#d8d4c8",
    dark: "#c1bdaf",
    seam: "#a9a598",
  },
  follow: {
    face: "#ff7a45",
    print: "#21201c",
    edge: "#d9561d",
    rim: "#ff8d59",
    light: "#e15f26",
    dark: "#c34300",
    seam: "#b23200",
  },
  second: {
    face: "#5aa9ff",
    print: "#21201c",
    edge: "#2f7fd4",
    rim: "#6dbcff",
    light: "#3f8ee2",
    dark: "#2174c5",
    seam: "#0764b5",
  },
};

/** The crown worn by an elected leader. */
export const gold = { face: "#ffcb35", edge: "#906007" } as const;

/** An empty place: where a piece could be, and is not. */
export const missing = { face: "#d8d3c5", edge: "#8b8982" } as const;

/**
 * What a service is for, as the color of its outline and a little of it on its
 * ground. Its shape and its icon say the same, so color never says it alone.
 */
export const systems = {
  database: { line: "#3275b4", ground: "#edf6ff" },
  connector: { line: "#258865", ground: "#ebf8f2" },
  queue: { line: "#785ab5", ground: "#f5f2fe" },
  cache: { line: "#b65283", ground: "#fef0f5" },
  search: { line: "#a77f19", ground: "#f9f4e9" },
  lake: { line: "#118098", ground: "#e8f7fa" },
  model: { line: "#69579b", ground: "#f6f3fc" },
  service: { line: "#6f6a5c", ground: "#f7f5ef" },
} as const;

/** Things drawn on the page itself, under the pieces. */
export const ground = {
  /** Lines that join pieces. */
  line: "#8b8982",
  /** Ground that belongs together. Where two of them cross, it is darker. */
  area: "#f1efe8",
  areaEdge: page.underline,
  shadow: "#21201c",
  shadowOpacity: 0.16,
} as const;

/** Lines and text in a piece's color need more contrast than its face has. */
const colorText: Readonly<Partial<Record<Paint, string>>> = {
  follow: "#b83f00",
  second: "#1c66b0",
};
export const textIn = (paint?: Paint): string =>
  (paint && colorText[paint]) ?? page.ink;
export const lineIn = (paint?: Paint): string =>
  paint === "machine"
    ? page.ink
    : paint && colorText[paint]
      ? materials[paint].edge
      : ground.line;

/** Code lies on the same dark as a machine, and keeps the site's own colors. */
export const code = {
  ground: materials.machine.face,
  /** Behind the line the text is about. It is darker, so every color still reads. */
  follow: "#322119",
  /** Two of those colors are too faint to read here. */
  instead: { "#606060": "#b3b3ad", "#d25252": "#f07070" },
} as const;

/**
 * Sizes in records: a record is 1 wide and 1 deep. Everything a request can
 * reach is about 1.4 deep, so a row of different shapes keeps one weight. The
 * corner of a board is the record's corner plus the margin around it, so the
 * two curves run parallel.
 */
export const size = {
  // Plain shapes.
  record: { w: 1, d: 1, h: 0.2, r: 0.17 },
  machine: { w: 1.6, d: 1.386, h: 0.42 },
  database: { w: 1.4, h: 0.42 },
  request: { w: 0.5, h: 0.18 },
  state: { d: 0.9, h: 0.2 },
  // Pictures of things.
  screen: { w: 1.9, d: 1.4, h: 0.14, r: 0.2 },
  phone: { w: 0.92, d: 1.5, h: 0.14, r: 0.2 },
  cloud: { w: 1.9, d: 1.22, h: 0.3 },
  robot: { w: 1.42, d: 1.4, h: 0.3 },
  tunnel: { w: 1.36, d: 1.36, h: 0.42 },
  home: { w: 1.5, d: 1.4, h: 0.3 },
  sheet: { w: 1.05, d: 1.3, h: 0.1 },
  ticket: { w: 1.4, d: 1, h: 0.12 },
  coin: { w: 1.06, h: 0.27 },
  heart: { w: 1, d: 0.92, h: 0.2 },
  lock: { w: 0.72, d: 0.94, h: 0.2 },
  bubble: { d: 0.82, h: 0.2 },
  // What pieces rest on.
  board: { h: 0.1, margin: 0.14, r: 0.31 },
} as const;

/**
 * Space in records: between groups, between rows, between records on a board, and
 * between two pieces with an arrow from one to the other.
 */
export const space = {
  group: 0.5,
  row: 0.42,
  line: 0.14,
  link: 0.8,
};

/** How wide a record may be drawn, in pixels. A picture uses the largest that fits. */
export const units = [44, 40, 36, 32, 28, 24, 20, 17, 14, 11] as const;

/** Text keeps its size however small the pieces get. */
export const type = {
  label: 13,
  value: 14,
  smallest: 11.5,
} as const;

export type View = "flat" | "tilted";
/** The two ways to look at a scene. No others, so pictures sit well together. */
export const views: Readonly<Record<View, { turn: number; tilt: number }>> = {
  flat: { turn: 0, tilt: 0 },
  tilted: { turn: -32, tilt: 52 },
};

/** The light sits above the reader's left shoulder: how far a shadow falls per record of height. */
export const cast = { across: 0.3, forward: 0.13 } as const;

/** The reading column, and the same column on a phone. */
export const column = { wide: 644, narrow: 342 } as const;

/** Space on the page in pixels, named by what it sets apart. */
export const rhythm = {
  /** A heading from its text, a picture from its caption. */
  heading: 12,
  /** One paragraph from the next, a sentence from its picture. */
  text: 20,
  /** Code, a table, a quote or a note from the text around it. */
  block: 28,
  /** A picture, a photo or a row of numbers from the text around it. */
  picture: 36,
  /** One part of a post from the next, and one moment from the next. */
  section: 56,
} as const;

/** Corners on the page in pixels. A part inside a control is rounder by less. */
export const radius = { control: 10, board: 14 } as const;

/** How a picture moves, in milliseconds. The pause is long enough to read a few words. */
export const motion = {
  move: 420,
  pause: 600,
  stagger: 45,
} as const;
