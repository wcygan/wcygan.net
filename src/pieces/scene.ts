/**
 * A scene is a few pieces, put in order. You say what goes beside or below
 * what; the spacing is decided here, once, for every picture on the site.
 *
 *     grid([
 *       [machine("B"), list([1, 2, 3, follow(4)]), note("stored")],
 *       [machine("C"), list([1, 2, 3, null]), note("not yet")],
 *     ])
 *
 * Distances are in records: a record is 1 wide. Text keeps its size however
 * small the pieces get, so a scene is a function that is laid out again for
 * each size (see `on` below).
 */
import { clearOf, outlineOf, roofOf, type Shape } from "./shapes";
import { textWidth } from "./text";
import {
  size,
  space,
  type as type_,
  units,
  views,
  type Paint,
  type View,
} from "./tokens";

export type Point = readonly [x: number, y: number];
export type Box = readonly [
  left: number,
  top: number,
  right: number,
  bottom: number,
];

/** A flat shape with a thickness. `x` and `y` are its center on the ground. */
export interface Piece {
  kind: "piece";
  /** Links point at an id, and a piece with an id moves when the scene changes. */
  id?: string;
  x: number;
  y: number;
  /** How far off the ground it rests. */
  z: number;
  w: number;
  d: number;
  h: number;
  /** Corner radius. Half the width makes it round. */
  r: number;
  /** What kind of thing it is, when that is not a plain square or a round. */
  shape?: Shape;
  /** An outline used once, measured from the center, for things like a map. */
  points?: readonly Point[];
  paint: Paint;
  /** What is printed on it: a value, or several with a line between them. */
  text?: string;
  cells?: readonly Cell[];
  /** Set the text in Inter. Values are set in Lilex. */
  name?: boolean;
  /** An empty place: the piece could be here, and is not. */
  missing?: boolean;
  /** Clear, like glass: a tank, and what it holds shows through. */
  clear?: boolean;
  /** Only what is printed: a line of text on whatever it rests on. */
  bare?: boolean;
  /** Lies under the links, like a map. */
  under?: boolean;
  opacity: number;
  /** Part way from one paint to another, while a picture changes. */
  turning?: { from: Paint; done: number };
}

export interface Cell {
  text: string;
  w: number;
  /** Words that are read from the left, instead of a value in the middle. */
  start?: boolean;
}

export interface Link {
  kind: "link";
  id?: string;
  points: readonly Point[];
  from?: string;
  to?: string;
  exit?: Side;
  enter?: Side;
  /** Where the corner sits between the two ends, from 0 to 1. */
  bend?: number;
  /** Arrive this far from the middle of the side, so two arrows do not share one place. */
  aside?: number;
  straight?: boolean;
  /** How round its corners are, in records. A line that shows an amount has none. */
  round?: number;
  paint?: Paint;
  /** Did not arrive, or has not yet. */
  dashed?: boolean;
  arrow: boolean;
  /** Thickness in pixels. */
  weight: number;
  /** Drawn over the pieces instead of under them. */
  over?: boolean;
  text?: string;
  opacity: number;
}

/** Text beside a piece. `x` and `y` are where the reader sees it. */
export interface Label {
  kind: "label";
  id?: string;
  x: number;
  y: number;
  lines: readonly string[];
  size: number;
  anchor: "start" | "middle" | "end";
  weight: number;
  quiet?: boolean;
  mono?: boolean;
  paint?: Paint;
  opacity: number;
}

/** Ground that belongs together, such as a region. */
export interface Area {
  kind: "area";
  id?: string;
  x: number;
  y: number;
  w: number;
  d: number;
  r: number;
  shape?: Shape;
  opacity: number;
}

export type Item = Piece | Link | Label | Area;
export type Side = "left" | "right" | "top" | "bottom";

/** Items that move together. Its box is what the reader sees, in records. */
export interface Group {
  items: readonly Item[];
  box: Box;
  /** The point neighbors line up with. */
  mid: Point;
}
export type Scene = () => Group;

// ---- the sheet a scene is being laid out on

interface Sheet {
  view: View;
  /** Pixels available. */
  width: number;
  /** Pixels a record is wide. */
  unit: number;
}
let paper: Sheet = { view: "flat", width: 644, unit: units[0] };

/** Lay a scene out for one view, width and size. */
export function on<T>(next: Sheet, scene: () => T): T {
  const before = paper;
  paper = next;
  try {
    return scene();
  } finally {
    paper = before;
  }
}
/** True when the picture has a phone's width. Scenes use it to turn a row into a column. */
export const onPhone = (): boolean => paper.width < 480;
/** Pixels as records. */
export const px = (pixels: number): number => pixels / paper.unit;

const angle = () => {
  const { turn, tilt } = views[paper.view];
  const a = (turn * Math.PI) / 180;
  const b = (tilt * Math.PI) / 180;
  return { c: Math.cos(a), s: Math.sin(a), ct: Math.cos(b), st: Math.sin(b) };
};
/** Where the reader sees a point on the ground, raised by `z`. */
export function seen(x: number, y: number, z = 0): Point {
  const { c, s, ct, st } = angle();
  return [x * c - y * s, (x * s + y * c) * ct - z * st];
}
/** The point on the ground that the reader sees at `x`, `y`. */
export function groundAt(x: number, y: number): Point {
  const { c, s, ct } = angle();
  return [x * c + (y / ct) * s, -x * s + (y / ct) * c];
}

function pieceBox(p: Piece): Box {
  const { c, s, ct, st } = angle();
  const points = p.points ?? outlineOf(p.shape, p.w, p.d);
  if (points) {
    const top = points.map(([x, y]) => seen(p.x + x, p.y + y, p.z));
    const xs = top.map((q) => q[0]);
    const ys = top.map((q) => q[1]);
    return [
      Math.min(...xs),
      Math.min(...ys) - p.h * st,
      Math.max(...xs),
      Math.max(...ys),
    ];
  }
  const a = p.w / 2 - p.r;
  const b = p.d / 2 - p.r;
  const across = a * Math.abs(c) + b * Math.abs(s) + p.r;
  const along = (a * Math.abs(s) + b * Math.abs(c) + p.r) * ct;
  const [x, y] = seen(p.x, p.y);
  return [
    x - across,
    y - along - (p.z + p.h) * st,
    x + across,
    y + along - p.z * st,
  ];
}

function labelBox(l: Label): Box {
  const width = px(
    Math.max(
      ...l.lines.map((t) =>
        textWidth(t, l.size, { mono: l.mono, weight: l.weight }),
      ),
    ),
  );
  const line = px(l.size * 1.35);
  const left =
    l.anchor === "start"
      ? l.x
      : l.anchor === "end"
        ? l.x - width
        : l.x - width / 2;
  return [
    left,
    l.y - line / 2,
    left + width,
    l.y + line * (l.lines.length - 0.5),
  ];
}

/** What the reader sees of one item, or null for a link that has not been routed. */
export function boxOf(item: Item): Box | null {
  if (item.kind === "piece") return pieceBox(item);
  if (item.kind === "label") return labelBox(item);
  if (item.kind === "area")
    return pieceBox({ ...item, kind: "piece", z: 0, h: 0, paint: "board" });
  if (!item.points.length) return null;
  const seenAt = item.points.map(([x, y]) => seen(x, y));
  const xs = seenAt.map((q) => q[0]);
  const ys = seenAt.map((q) => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function boxAround(boxes: readonly (Box | null)[]): Box {
  const real = boxes.filter((b): b is Box => b !== null);
  if (!real.length) return [0, 0, 0, 0];
  return [
    Math.min(...real.map((b) => b[0])),
    Math.min(...real.map((b) => b[1])),
    Math.max(...real.map((b) => b[2])),
    Math.max(...real.map((b) => b[3])),
  ];
}

/** What the reader sees of some pieces in a group, by id. */
export function reach(g: Group, ...ids: readonly string[]): Box {
  return boxAround(
    ids.map((id) => {
      const found = g.items.find((i) => i.id === id);
      if (!found) throw new Error(`No piece called "${id}" in this group`);
      return boxOf(found);
    }),
  );
}

/** Make a group from loose items. */
export function group(items: readonly Item[], mid?: Point): Group {
  const box = boxAround(items.map(boxOf));
  return {
    items,
    box,
    mid: mid ?? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
  };
}

/** Move a group as the reader sees it. */
export function move(g: Group, dx: number, dy: number): Group {
  if (!dx && !dy) return g;
  const [gx, gy] = groundAt(dx, dy);
  return {
    items: g.items.map((item): Item => {
      if (item.kind === "label")
        return { ...item, x: item.x + dx, y: item.y + dy };
      if (item.kind === "link")
        return {
          ...item,
          points: item.points.map(([x, y]) => [x + gx, y + gy] as const),
        };
      return { ...item, x: item.x + gx, y: item.y + gy };
    }),
    box: [g.box[0] + dx, g.box[1] + dy, g.box[2] + dx, g.box[3] + dy],
    mid: [g.mid[0] + dx, g.mid[1] + dy],
  };
}

// ---- pieces

export type PieceOptions = Partial<Omit<Piece, "kind">> & {
  /** Half the width, so the piece is round. */
  round?: boolean;
};
/** A value to print, `null` for an empty place, or a piece described in full. */
export type Value =
  | string
  | number
  | null
  | readonly string[]
  | PieceOptions
  | Group;

/** Not there: a dashed outline of the same kind of thing. */
export const gone = { missing: true, h: 0 } as const satisfies PieceOptions;

const describe = (value: Value): PieceOptions => {
  if (value === null) return gone;
  if (typeof value === "object" && "items" in value)
    return value.items[0] as Piece;
  if (typeof value === "string" || typeof value === "number")
    return { text: String(value) };
  if (Array.isArray(value))
    return {
      cells: value.map((text: string) => ({ text, w: 0 })),
    };
  return value as PieceOptions;
};
/** The thing to follow. A picture has one, though it can appear in several places. */
export const follow = (
  value: Value = "",
  more?: PieceOptions,
): PieceOptions => ({
  ...describe(value),
  paint: "follow",
  ...more,
});
/** The other thing, when there are two to tell apart. */
export const second = (
  value: Value = "",
  more?: PieceOptions,
): PieceOptions => ({
  ...describe(value),
  paint: "second",
  ...more,
});

function piece(o: PieceOptions): Piece {
  const { round, ...rest } = o;
  const w = o.w ?? size.record.w;
  const d = round ? w : (o.d ?? size.record.d);
  return {
    kind: "piece",
    x: 0,
    y: 0,
    z: 0,
    h: size.record.h,
    paint: "record",
    opacity: 1,
    ...rest,
    w,
    d,
    r: round ? Math.min(w, d) / 2 : (o.r ?? size.record.r),
  };
}
const single = (p: Piece): Group => group([p], seen(p.x, p.y));

/** Room for text inside a piece, in records. */
const textRoom = (text: string, name?: boolean): number =>
  px(
    textWidth(text, type_.value, { mono: !name, weight: name ? 600 : 500 }) +
      16,
  );

/** Pieces shrink to fit a phone and text does not, so text sets a least depth. */
const textDepth = (d: number): number => Math.max(d, px(26));

/** One row, message, page or value. It grows to hold its text. */
export function record(value: Value = "", more: PieceOptions = {}): Group {
  const o = { ...describe(value), ...more };
  if (o.cells) {
    const cells = o.cells.map((c) => ({
      ...c,
      w: c.w || Math.max(0.7, textRoom(c.text, o.name)),
    }));
    return single(
      piece({
        d: textDepth(0.66),
        ...o,
        cells,
        w: o.w ?? cells.reduce((sum, c) => sum + c.w, 0),
      }),
    );
  }
  const [left, right] = clearOf(o.shape);
  const w =
    o.w ?? Math.max(1, o.text ? textRoom(o.text, o.name) + left + right : 1);
  const d = o.d ?? (o.text ? textDepth(1) : 1);
  return single(piece({ ...o, w, d }));
}
/** An empty place for a record. */
export const missing = (text = "", more: PieceOptions = {}): Group =>
  record({ text, ...gone, ...more });

/**
 * A kind of thing with a shape of its own. Give it another width, and it keeps
 * its proportions. The text on it is a name.
 */
const thing = (
  usual: PieceOptions,
  name: string,
  { w = usual.w, ...more }: PieceOptions,
): Group =>
  single(
    piece({
      ...usual,
      w,
      ...(usual.d && usual.w && w ? { d: (usual.d * w) / usual.w } : {}),
      text: name,
      name: true,
      ...more,
    }),
  );
/** A machine or a program you run. */
export const machine = (name = "", more: PieceOptions = {}): Group =>
  thing({ ...size.machine, shape: "hexagon", paint: "machine" }, name, more);
/** A database: anything that keeps data. */
export const database = (name = "", more: PieceOptions = {}): Group =>
  thing({ ...size.database, round: true, paint: "machine" }, name, more);
/** Something on the move, such as a request, a message or a vote. Also a point. */
export const request = (text = "", more: PieceOptions = {}): Group =>
  thing({ ...size.request, round: true, paint: "follow" }, text, {
    name: false,
    ...more,
  });

/** A computer somebody else runs. */
export const cloud = (name = "", more: PieceOptions = {}): Group =>
  thing({ ...size.cloud, shape: "cloud" }, name, more);
/** A model, or a program that acts for you. */
export const robot = (more: PieceOptions = {}): Group =>
  thing({ ...size.robot, shape: "robot" }, "", more);
/** A browser or an app: what a person looks at. */
export const screen = (name = "", more: PieceOptions = {}): Group =>
  thing({ ...size.screen, shape: "window" }, name, more);
/** What a person carries. */
export const phone = (more: PieceOptions = {}): Group =>
  thing({ ...size.phone, shape: "phone" }, "", more);
/** A way in from outside. */
export const tunnel = (more: PieceOptions = {}): Group =>
  thing({ ...size.tunnel, shape: "tunnel" }, "", more);
/** Good for one. */
export const ticket = (text = "", more: PieceOptions = {}): Group =>
  thing({ ...size.ticket, shape: "ticket" }, text, { name: false, ...more });
/** A page or a file. */
export const sheet = (text = "", more: PieceOptions = {}): Group =>
  thing({ ...size.sheet, shape: "sheet" }, text, { name: false, ...more });
/** Money. */
export const coin = (more: PieceOptions = {}): Group =>
  thing({ ...size.coin, round: true, shape: "coin" }, "", more);
/** A machine saying it is alive. */
export const heart = (more: PieceOptions = {}): Group =>
  thing({ ...size.heart, shape: "heart", paint: "follow" }, "", more);
/** Held, so nobody else can change it. */
export const lock = (more: PieceOptions = {}): Group =>
  thing({ ...size.lock, shape: "lock" }, "", more);

/** Words on a piece that grows to hold them. */
const worded = (
  text: string,
  usual: { d: number; h: number },
  more: PieceOptions,
): Group =>
  record({ text, name: true }, { ...usual, d: textDepth(usual.d), ...more });
/** Something said. The tail points at whoever says it. */
export const said = (text: string, more: PieceOptions = {}): Group =>
  worded(text, size.bubble, { shape: "bubble", ...more });
/** What a thing can be, one at a time. A missing one is a place it could go. */
export const state = (text: string, more: PieceOptions = {}): Group =>
  worded(text, size.state, {
    r: (more.d ?? textDepth(size.state.d)) / 2,
    ...more,
  });

/** Somebody using it. */
export function person(more: PieceOptions = {}): Group {
  const head = piece({ w: 0.46, h: 0.2, round: true, ...more, y: -0.36 });
  const body = piece({
    w: 0.96,
    d: 0.52,
    h: 0.2,
    r: 0.26,
    ...more,
    id: more.id && `${more.id}-body`,
    y: 0.22,
  });
  return group([body, head], seen(0, 0));
}

export interface ListOptions extends PieceOptions {
  /** Run down the page instead of across it. */
  down?: boolean;
  /** Leave out the board. */
  loose?: boolean;
  gap?: number;
}
/** Records in order, on a board: a log, a queue, a table, or what memory holds. */
export function list(values: readonly Value[], o: ListOptions = {}): Group {
  const {
    down,
    loose,
    gap = loose ? space.neighbor : space.line,
    ...board
  } = o;
  // With nothing in it, the board stays, as wide as one record.
  if (!values.length) {
    const nothing = list([{ opacity: 0 }], o);
    return { ...nothing, items: nothing.items.slice(0, loose ? 0 : 1) };
  }
  const z = loose ? 0 : size.board.h;
  const parts = values.map((v) => {
    const made = record(v).items[0] as Piece;
    return { ...made, z, ...(made.missing ? gone : {}) };
  });
  // Neighbors share a width, and cells line up from row to row.
  const cells = parts[0]?.cells?.map((_, i) =>
    Math.max(...parts.map((p) => p.cells?.[i]?.w ?? 0)),
  );
  const width = cells
    ? cells.reduce((a, b) => a + b, 0)
    : Math.max(...parts.map((p) => p.w));
  const depth = Math.max(...parts.map((p) => p.d));
  let at = 0;
  const placed = parts.map((p): Piece => {
    const even: Piece = {
      ...p,
      w: down || cells ? width : p.w,
      cells: p.cells?.map((c, i) => ({ ...c, w: cells?.[i] ?? c.w })),
    };
    const length = down ? even.d : even.w;
    const center = at + length / 2;
    at += length + gap;
    return down ? { ...even, y: center } : { ...even, x: center };
  });
  const length = at - gap;
  const middle = length / 2;
  if (loose) return group(placed, down ? seen(0, middle) : seen(middle, 0));
  const m = size.board.margin;
  const tray = piece({
    paint: "board",
    h: size.board.h,
    r: size.board.r,
    ...board,
    x: down ? 0 : middle,
    y: down ? middle : 0,
    w: (down ? width : length) + m * 2,
    d: (down ? length : depth) + m * 2,
  });
  return group([tray, ...placed], seen(tray.x, tray.y));
}

/** Coins never lie quite straight. A pile that does looks like a database. */
const uneven: readonly Point[] = [
  [0, 0],
  [0.05, -0.03],
  [-0.03, 0.03],
  [0.02, 0.05],
  [-0.05, -0.02],
  [0.04, 0.01],
  [-0.01, -0.05],
  [0.03, 0.04],
];
/**
 * Money, piled up: the higher, the more. Nothing else is piled up, because
 * nothing else is. `saved` leaves an empty place for coins that are gone.
 */
export function coins(
  count: number,
  { saved = 0, ...more }: PieceOptions & { saved?: number } = {},
): Group {
  const { h } = size.coin;
  const at = (i: number, below = i): Piece => {
    const [x, y] = uneven[below % uneven.length]!;
    const usual = { ...size.coin, round: true, shape: "coin" } as const;
    return piece({ ...usual, x, y, z: i * h, ...more });
  };
  const pile = Array.from({ length: count }, (_, i) => at(i));
  if (saved)
    pile.push({
      ...at(count, Math.max(0, count - 1)),
      h: h * saved,
      missing: true,
    });
  return group(pile, [0, 0]);
}

/** Many records in rows, to show a few among a great many. */
export function field(
  columns: number,
  rows: number,
  each: (
    column: number,
    row: number,
    index: number,
  ) => PieceOptions | null = () => ({}),
  gap = 0.14,
): Group {
  const items: Piece[] = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const o = each(column, row, row * columns + column);
      if (o)
        items.push(
          piece({
            h: 0.22,
            ...o,
            x: (o.x ?? 0) + column * (1 + gap),
            y: (o.y ?? 0) + row * (1 + gap),
          }),
        );
    }
  return group(items);
}
/** Machines packed like a honeycomb, to show a few among a great many. */
export function comb(
  columns: number,
  rows: number,
  each: (index: number) => PieceOptions = () => ({}),
  gap = 0.13,
): Group {
  const { w, d } = size.machine;
  const deep = d / w;
  return group(
    Array.from({ length: columns * rows }, (_, i) => {
      const column = i % columns;
      return piece({
        shape: "hexagon",
        paint: "machine",
        w: 1,
        d: deep,
        h: 0.3,
        ...each(i),
        x: column * (0.75 + gap * deep),
        y: (Math.floor(i / columns) + (column % 2) / 2) * (deep + gap),
      });
    }),
  );
}

/** Your own place, drawn around whatever runs there: a house. */
export function home(inside: Group, pad = 0.34): Group {
  const [x0, y0, x1, y1] = inside.box;
  const w = x1 - x0 + pad * 2 + 0.32;
  const roof = roofOf(w);
  const around: Area = {
    kind: "area",
    shape: "house",
    x: (x0 + x1) / 2,
    y: (y0 + y1 - roof) / 2,
    w,
    d: y1 - y0 + roof + pad * 2,
    r: 0,
    opacity: 1,
  };
  return group([around, ...inside.items], inside.mid);
}
/** Ground that belongs together, drawn around a group. */
export function area(
  inside: Group,
  o: { pad?: number; r?: number } = {},
): Group {
  const pad = o.pad ?? 0.3;
  const [x0, y0, x1, y1] = inside.box;
  const [x, y] = groundAt((x0 + x1) / 2, (y0 + y1) / 2);
  const { ct } = angle();
  const around: Area = {
    kind: "area",
    x,
    y,
    w: x1 - x0 + pad * 2,
    d: (y1 - y0) / ct + pad * 2,
    r: o.r ?? 0.4,
    opacity: 1,
  };
  return group([around, ...inside.items], inside.mid);
}

// ---- text

export interface NoteOptions {
  quiet?: boolean;
  mono?: boolean;
  paint?: Paint;
  size?: number;
  weight?: number;
  align?: Label["anchor"];
  id?: string;
}
/** Text beside a piece. An array is several lines. */
export function note(
  text: string | readonly string[],
  o: NoteOptions = {},
): Group {
  const { align = "start", ...rest } = o;
  const label: Label = {
    kind: "label",
    x: 0,
    y: 0,
    size: type_.label,
    weight: o.weight ?? (o.quiet || o.mono ? 400 : 500),
    ...rest,
    lines: typeof text === "string" ? [text] : text,
    anchor: align,
    opacity: 1,
  };
  const box = labelBox(label);
  return {
    items: [label],
    box,
    mid: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
  };
}
/** The one number a picture is about, with what it counts below it. */
export function number(value: string, of?: string, o: NoteOptions = {}): Group {
  const big = note(value, { size: type_.number, weight: 600, ...o });
  if (!of) return big;
  const small = note(of, { quiet: true, align: o.align });
  return union(big, move(small, 0, big.box[3] - small.box[1] + px(1)));
}

const labelled = (label: string | Group, align: Label["anchor"]): Group =>
  typeof label === "string" ? note(label, { align }) : label;
/** Put a name below something, centered on it. */
export function under(g: Group, label: string | Group, gap = 7): Group {
  const text = labelled(label, "middle");
  const placed = move(
    text,
    g.mid[0] - (text.box[0] + text.box[2]) / 2,
    g.box[3] - text.box[1] + px(gap),
  );
  return { ...union(g, placed), mid: g.mid };
}
/** Put a name above something, starting at its left edge. */
export function over(g: Group, label: string | Group, gap = 7): Group {
  const text = labelled(label, "start");
  const placed = move(
    text,
    g.box[0] - text.box[0],
    g.box[1] - text.box[3] - px(gap),
  );
  return { ...union(g, placed), mid: g.mid };
}

// ---- links

export type LinkOptions = Partial<
  Omit<Link, "kind" | "points" | "from" | "to">
>;
const linkFrom = (o: LinkOptions): Omit<Link, "points"> => ({
  kind: "link",
  arrow: true,
  weight: 1.5,
  opacity: 1,
  ...o,
});
/** Join two pieces by id. Add it to a group with `union`. */
export const link = (from: string, to: string, o: LinkOptions = {}): Group => ({
  items: [{ ...linkFrom(o), from, to, points: [] }],
  box: NOTHING,
  mid: [0, 0],
});
/**
 * How far the end of a line stays from the middle of a border: half of the
 * border and half of the line, so the two touch and do not overlap. `link` does
 * this by itself.
 */
export const touch = (weight = 1.5, border = 1): number =>
  px((border + weight) / 2);
/** A line through points on the ground. */
export const line = (points: readonly Point[], o: LinkOptions = {}): Group =>
  group([{ ...linkFrom({ arrow: false, ...o }), points }]);

// ---- layout

const NOTHING: Box = [Infinity, Infinity, -Infinity, -Infinity];
/** Lay groups over one another without moving them. */
export function union(...groups: readonly Group[]): Group {
  const boxes = groups.map((g) => g.box);
  return {
    items: groups.flatMap((g) => g.items),
    box: [
      Math.min(...boxes.map((b) => b[0])),
      Math.min(...boxes.map((b) => b[1])),
      Math.max(...boxes.map((b) => b[2])),
      Math.max(...boxes.map((b) => b[3])),
    ],
    mid: groups[0]?.mid ?? [0, 0],
  };
}
/** Move a group so its middle sits at a point the reader sees. */
export const place = (g: Group, x: number, y: number): Group =>
  move(g, x - g.mid[0], y - g.mid[1]);

export interface GridOptions {
  /** Space between columns, then rows. One number sets both. */
  gap?: number | readonly [across: number, down: number];
  align?: "start" | "middle" | "end";
}
/** Rows of groups, with columns that line up. */
export function grid(
  rows: readonly (readonly (Group | null)[])[],
  { gap = [space.group, space.row], align = "start" }: GridOptions = {},
): Group {
  const [across, down] = typeof gap === "number" ? [gap, gap] : gap;
  const count = Math.max(...rows.map((r) => r.length));
  const lefts: number[] = [];
  const widths: number[] = [];
  for (let c = 0; c < count; c++) {
    const cells = rows.flatMap((r) => r[c] ?? []);
    const before = Math.max(...cells.map((g) => g.mid[0] - g.box[0]));
    const after = Math.max(...cells.map((g) => g.box[2] - g.mid[0]));
    lefts.push(before);
    widths.push(
      align === "middle"
        ? before + after
        : Math.max(...cells.map((g) => g.box[2] - g.box[0])),
    );
  }
  const placed: Group[] = [];
  let top = 0;
  let firstMid = 0;
  rows.forEach((row, r) => {
    const cells = row.filter((g): g is Group => g !== null);
    const above = Math.max(...cells.map((g) => g.mid[1] - g.box[1]));
    const below = Math.max(...cells.map((g) => g.box[3] - g.mid[1]));
    let left = 0;
    row.forEach((g, c) => {
      const width = widths[c] ?? 0;
      if (g) {
        const x =
          align === "middle"
            ? left + (lefts[c] ?? 0) - g.mid[0]
            : align === "end"
              ? left + width - g.box[2]
              : left - g.box[0];
        placed.push(move(g, x, top + above - g.mid[1]));
      }
      left += width + across;
    });
    if (r === 0) firstMid = top + above;
    top += above + below + down;
  });
  const all = union(...placed);
  const [x0, y0, x1, y1] = all.box;
  return {
    ...all,
    mid: [(x0 + x1) / 2, rows.length === 1 ? firstMid : (y0 + y1) / 2],
  };
}
/** Side by side, in the order things happen. */
export const row = (
  groups: readonly (Group | null)[],
  { gap = space.group }: { gap?: number } = {},
): Group => grid([groups.filter((g) => g !== null)], { gap });
/** One below another. */
export const column = (
  groups: readonly (Group | null)[],
  {
    gap = space.row,
    align,
  }: { gap?: number; align?: GridOptions["align"] } = {},
): Group =>
  grid(
    groups.filter((g) => g !== null).map((g) => [g]),
    { gap, align },
  );
