/**
 * Draws a scene as SVG. Every piece is a flat shape with a thickness, seen
 * without perspective. Looking straight down gives the flat picture and leaning
 * the same scene gives the tilted one, so 2D and 3D always agree. Nothing here
 * needs a browser: pictures are part of the page before any script runs.
 */
import {
  bulges,
  clearOf,
  edgeOf,
  outlineOf,
  shapes,
  shapeSvg,
  trail,
} from "./shapes";
import {
  boxAround,
  boxOf,
  on,
  type Area,
  type Box,
  type Group,
  type Label,
  type Link,
  type Piece,
  type Point,
  type Scene,
  type Side,
} from "./scene";
import { textWidth } from "./text";
import {
  cast,
  column,
  ground,
  lineIn,
  materials,
  missing as missingPaint,
  page,
  textIn,
  type as type_,
  units,
  views,
  type Material,
  type View,
} from "./tokens";

const n = (v: number): number => Math.round(v * 100) / 100;
const escape = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
const MIDDLE = 'text-anchor="middle" dominant-baseline="central"';
const START = 'dominant-baseline="central"';

// ---- where the reader stands

interface Camera {
  c: number;
  s: number;
  ct: number;
  st: number;
  unit: number;
  flat: boolean;
  at(x: number, y: number, z?: number): [number, number];
  /** The transform that lays something flat on the ground, `z` up. */
  plane(x: number, y: number, z?: number): string;
}
function camera(view: View, unit: number): Camera {
  const { turn, tilt } = views[view];
  const a = (turn * Math.PI) / 180;
  const b = (tilt * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ct = Math.cos(b);
  const st = Math.sin(b);
  const at = (x: number, y: number, z = 0): [number, number] => [
    (x * c - y * s) * unit,
    ((x * s + y * c) * ct - z * st) * unit,
  ];
  const flat = turn === 0 && tilt === 0;
  const m = [c, s * ct, -s, c * ct].map((v) => Math.round(v * 1e4) / 1e4);
  return {
    c,
    s,
    ct,
    st,
    unit,
    flat,
    at,
    plane(x, y, z = 0) {
      const [e, f] = at(x, y, z);
      return flat
        ? `translate(${n(e)} ${n(f)})`
        : `matrix(${m.join(" ")} ${n(e)} ${n(f)})`;
    },
  };
}

// ---- outlines

/** Anything with an outline: a piece, or the ground that some of them share. */
type Outlined = Pick<Piece, "w" | "d" | "r" | "points" | "shape">;
/** A point on an outline, and the way the side faces there. */
type Rim = readonly [x: number, y: number, nx: number, ny: number];
function outline(p: Outlined): Rim[] {
  const rims: Rim[] = [];
  const round = p.r * 2 >= Math.min(p.w, p.d) - 1e-6;
  const steps = round && p.w === p.d ? 14 : 6;
  for (const [sx, sy, from] of [
    [1, 1, 0],
    [-1, 1, 90],
    [-1, -1, 180],
    [1, -1, 270],
  ] as const)
    for (let i = 0; i <= steps; i++) {
      const a = ((from + (90 * i) / steps) * Math.PI) / 180;
      const [nx, ny] = [Math.cos(a), Math.sin(a)];
      rims.push([
        sx * (p.w / 2 - p.r) + p.r * nx,
        sy * (p.d / 2 - p.r) + p.r * ny,
        nx,
        ny,
      ]);
    }
  return rims;
}
/** The part of an outline whose side the reader can see, right to left. */
function nearSide(p: Piece, cam: Camera): Rim[] {
  const rims = outline(p);
  const near = (q: Rim) => q[2] * cam.s + q[3] * cam.c > 1e-6;
  const at = (i: number) => rims[(i + rims.length) % rims.length]!;
  let start = 0;
  while (start < rims.length && !(near(at(start)) && !near(at(start - 1))))
    start++;
  const part: Rim[] = [];
  for (let i = 0; i < rims.length && near(at(start + i)); i++)
    part.push(at(start + i));
  return part;
}

/** The corners of a piece that is not a plain square or a round, clockwise. */
function cornersOf(p: Outlined): readonly Point[] | null {
  if (!p.points) return outlineOf(p.shape, p.w, p.d);
  const around = p.points.reduce((sum, [x, y], i, all) => {
    const [nx, ny] = all[(i + 1) % all.length]!;
    return sum + x * ny - nx * y;
  }, 0);
  return around < 0 ? [...p.points].reverse() : p.points;
}
/**
 * The same for an outline that bends inward or has a hole: every stretch of side
 * the reader can see, farthest first.
 */
function nearSides(p: Piece, cam: Camera): Rim[][] {
  const around = cornersOf(p);
  if (!around) return [nearSide(p, cam)];
  const hole = p.shape && shapes[p.shape].hole?.(p.w, p.d);
  const found: Rim[][] = [];
  // Holes run the other way, so a side always faces out.
  for (const points of hole ? [around, hole] : [around]) {
    const count = points.length;
    const edges = points.map((a, i) => {
      const b = points[(i + 1) % count]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
      return { a, b, nx, ny, near: nx * cam.s + ny * cam.c > 1e-6 };
    });
    const at = (i: number) => edges[(i + count) % count]!;
    for (let i = 0; i < count; i++) {
      if (!at(i).near || at(i - 1).near) continue;
      const run: Rim[] = [];
      for (let k = i; at(k).near && k < i + count; k++) {
        const { a, b, nx, ny } = at(k);
        run.push([a[0], a[1], nx, ny], [b[0], b[1], nx, ny]);
      }
      found.push(run);
    }
  }
  const far = (run: Rim[]) =>
    run.reduce((sum, q) => sum + cam.at(q[0], q[1])[1], 0) / run.length;
  return found.sort((a, b) => far(a) - far(b));
}

const mixHex = (a: string, b: string, t: number): string =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(
        parseInt(a.slice(i, i + 2), 16) * (1 - t) +
          parseInt(b.slice(i, i + 2), 16) * t,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

/** What a piece is made of, or a blend while it changes. */
function materialOf(p: Piece): Material {
  const to = materials[p.paint];
  if (!p.turning) return to;
  const from = materials[p.turning.from];
  const t = p.turning.done;
  return Object.fromEntries(
    (Object.keys(to) as (keyof Material)[]).map((k) => [
      k,
      mixHex(from[k], to[k], t),
    ]),
  ) as unknown as Material;
}
/** The paint as part of a name, so a changing piece is not mistaken for a settled one. */
const paintName = (p: Piece): string =>
  p.turning ? `${p.turning.from}>${p.paint}${n(p.turning.done)}` : p.paint;

/** Tells outlines apart that are otherwise the same size. */
const own = (p: Piece): string =>
  p.points ? p.points.join(" ") : (p.shape ?? "");

/** The smallest shape around some points. */
function hull(points: readonly Point[]): string {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Point[]) => {
    const h: Point[] = [];
    for (const c of list) {
      while (h.length > 1) {
        const a = h[h.length - 2]!;
        const b = h[h.length - 1]!;
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0)
          break;
        h.pop();
      }
      h.push(c);
    }
    h.pop();
    return h;
  };
  return `${trail([...half(sorted), ...half(sorted.reverse())])}Z`;
}

// ---- back to front

/** Put pieces in an order where nearer ones cover farther ones. */
function backToFront(pieces: readonly Piece[], cam: Camera): Piece[] {
  const count = pieces.length;
  const over: number[][] = pieces.map(() => []);
  const waiting = new Array<number>(count).fill(0);
  const e = 1e-4;
  const near = (p: Piece) => p.x * cam.s + p.y * cam.c;
  const isNearer = (a: Piece, b: Piece): boolean => {
    if (a.z >= b.z + b.h - e) return true;
    if (b.z >= a.z + a.h - e) return false;
    if (a.x - a.w / 2 >= b.x + b.w / 2 - e) return cam.s >= 0;
    if (b.x - b.w / 2 >= a.x + a.w / 2 - e) return cam.s < 0;
    if (a.y - a.d / 2 >= b.y + b.d / 2 - e) return true;
    if (b.y - b.d / 2 >= a.y + a.d / 2 - e) return false;
    // They share some ground: the higher one covers the other, then the nearer.
    return a.z + near(a) * 0.01 >= b.z + near(b) * 0.01;
  };
  const reach = pieces.map((p) => {
    const [x, y] = cam.at(p.x, p.y, p.z);
    const r = (Math.hypot(p.w, p.d) / 2) * cam.unit;
    return [x - r, x + r, y - r - p.h * cam.st * cam.unit, y + r] as const;
  });
  for (let i = 0; i < count; i++)
    for (let j = i + 1; j < count; j++) {
      const p = reach[i]!;
      const q = reach[j]!;
      if (p[1] < q[0] || q[1] < p[0] || p[3] < q[2] || q[3] < p[2]) continue;
      const [back, front] = isNearer(pieces[i]!, pieces[j]!) ? [j, i] : [i, j];
      over[back]!.push(front);
      waiting[front]!++;
    }
  const ready = pieces.flatMap((_, i) => (waiting[i] ? [] : [i]));
  const order: number[] = [];
  while (ready.length) {
    const i = ready.shift()!;
    order.push(i);
    for (const j of over[i]!) if (!--waiting[j]!) ready.push(j);
  }
  if (order.length < count)
    pieces.forEach((_, i) => order.includes(i) || order.push(i));
  return order.map((i) => pieces[i]!);
}

// ---- links

const OUT: Readonly<Record<Side, Point>> = {
  left: [-1, 0],
  right: [1, 0],
  top: [0, -1],
  bottom: [0, 1],
};
/** Every piece has a border this wide, in pixels. */
const BORDER = 1;
/** An arrowhead, in pixels: how far it reaches back from its tip, and to each side. */
const HEAD = { back: 7, aside: 3.5 };
/** A line that is not there yet, in pixels: a dash, and the space after it. */
const DASH = { on: 1.5, off: 5 };

/** The outline of a piece or an area, around its middle. */
const rimOf = (p: Outlined): readonly Point[] =>
  cornersOf(p) ?? outline(p).map(([x, y]) => [x, y] as const);
/** How far a point is outside an outline. Inside, it is less than zero. */
function outside(around: readonly Point[], x: number, y: number): number {
  let near = Infinity;
  let within = false;
  around.forEach(([ax, ay], i) => {
    const [bx, by] = around[(i + 1) % around.length]!;
    const [dx, dy] = [bx - ax, by - ay];
    const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.max(0, Math.min(1, along));
    near = Math.min(near, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    if (ay > y !== by > y && x < ax + ((y - ay) / dy) * dx) within = !within;
  });
  return within ? -near : near;
}

/** One end of a line: the middle of its piece, and the outline where it ends. */
interface End {
  x: number;
  y: number;
  around: Piece | Area;
}
/**
 * Where a line that runs from the middle of a piece crosses the border. The
 * border and the line are drawn on both sides of their middles, so half of each
 * keeps them from overlapping: the tip touches the border and goes no farther.
 */
function meet(
  end: End,
  [dx, dy]: Point,
  l: Link,
  u: number,
  { aside = 0, head = false } = {},
): Point {
  const p = end.around;
  const [x, y] = [
    end.x - p.x + Math.abs(dy) * aside,
    end.y - p.y + Math.abs(dx) * aside,
  ];
  const rim = rimOf(p);
  const touch = (BORDER + l.weight) / 2 / u;
  let far =
    edgeOf(
      rim.map(([ax, ay]) => [ax - x, ay - y] as const),
      dx,
      dy,
    ) + touch;
  // Where a border slants or bends inward, one side of the head could reach it before the tip.
  const parts = head ? [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1] : [0];
  for (let i = 0; i < 12; i++) {
    const room = Math.min(
      ...parts.map((k) => {
        const back = far + (Math.abs(k) * HEAD.back) / u;
        const side = (k * HEAD.aside) / u;
        return outside(
          rim,
          x + dx * back - dy * side,
          y + dy * back + dx * side,
        );
      }),
    );
    if (room > touch - 0.002) break;
    far += touch - room;
  }
  return [x + p.x + dx * far, y + p.y + dy * far];
}
/** The side of a piece that a line leaves from or arrives at. */
const facing = (a: Piece, b: Piece): readonly [exit: Side, enter: Side] => {
  const beside = Math.abs(b.x - a.x) - (a.w + b.w) / 2;
  const below = Math.abs(b.y - a.y) - (a.d + b.d) / 2;
  return beside > below
    ? b.x > a.x
      ? ["right", "left"]
      : ["left", "right"]
    : b.y > a.y
      ? ["bottom", "top"]
      : ["top", "bottom"];
};
function route(
  l: Link,
  a: Piece,
  b: Piece,
  on: readonly (Piece | Area)[],
  u: number,
): readonly Point[] {
  const [exit, enter] = [l.exit ?? facing(a, b)[0], l.enter ?? facing(a, b)[1]];
  const straight = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const away: Point = [(b.x - a.x) / straight, (b.y - a.y) / straight];
  const [out, into] = l.straight
    ? [away, [-away[0], -away[1]] as const]
    : [OUT[exit], OUT[enter]];
  const edge = (p: Piece, [dx, dy]: Point): Point => [
    p.x + (dx * p.w) / 2,
    p.y + (dy * p.d) / 2,
  ];
  /** A line that comes from outside a tray or a house ends at that border, and not at one inside it. */
  const end = (p: Piece, other: Point): End => {
    const holders = on.filter(
      (h) =>
        h !== p &&
        h.w * h.d > p.w * p.d &&
        Math.abs(p.x - h.x) + p.w / 2 < h.w / 2 + 1e-6 &&
        Math.abs(p.y - h.y) + p.d / 2 < h.d / 2 + 1e-6 &&
        (h.kind === "area" || h.z + h.h < p.z + 1e-6) &&
        outside(rimOf(h), other[0] - h.x, other[1] - h.y) > 0,
    );
    const around = holders.reduce<Piece | Area>(
      (most, h) => (h.w * h.d > most.w * most.d ? h : most),
      p,
    );
    return { x: p.x, y: p.y, around };
  };
  const [first, last] = [end(a, edge(b, into)), end(b, edge(a, out))];
  const arrive = { aside: l.aside, head: l.arrow };
  let from = meet(first, out, l, u);
  let to = meet(last, into, l, u, arrive);
  if (l.straight) return [from, to];

  const flatExit = OUT[exit][0] !== 0;
  const flatEnter = OUT[enter][0] !== 0;
  if (flatExit !== flatEnter)
    return flatExit
      ? [from, [to[0], from[1]], to]
      : [from, [from[0], to[1]], to];
  const i = flatExit ? 0 : 1;
  if (exit === enter) {
    // Out of one side and back into the same side.
    const reach = l.bend ?? 0.45;
    const far =
      OUT[exit][i]! > 0
        ? Math.max(from[i]!, to[i]!) + reach
        : Math.min(from[i]!, to[i]!) - reach;
    return flatExit
      ? [from, [far, from[1]], [far, to[1]], to]
      : [from, [from[0], far], [to[0], far], to];
  }
  // Straight across when the two face each other, level with the smaller one.
  const [near, far] = flatExit ? [a.d / 2, b.d / 2] : [a.w / 2, b.w / 2];
  const off = to[1 - i]! - from[1 - i]!;
  if (Math.abs(off) < Math.max(near, far) * 0.9) {
    if (near < far && !l.aside)
      to = meet(last, into, l, u, { ...arrive, aside: -off });
    else from = meet(first, out, l, u, { aside: off });
  }
  if (Math.abs(from[1 - i]! - to[1 - i]!) < 0.03) return [from, to];
  const middle = from[i]! + (to[i]! - from[i]!) * (l.bend ?? 0.5);
  return flatExit
    ? [from, [middle, from[1]], [middle, to[1]], to]
    : [from, [from[0], middle], [to[0], middle], to];
}

/** The same group, with the way each link takes between its two pieces. A record is `u` pixels wide. */
export function routed(g: Group, u: number): Group {
  const byId = new Map(
    g.items.flatMap((i) =>
      i.kind === "piece" && i.id ? [[i.id, i] as const] : [],
    ),
  );
  // What pieces lie on. A map lies under everything, and nobody arrives at its border.
  const on = g.items.filter(
    (i): i is Piece | Area =>
      i.kind === "area" || (i.kind === "piece" && !i.under && !i.bare),
  );
  return {
    ...g,
    items: g.items.map((l) => {
      if (l.kind !== "link" || !l.from || !l.to) return l;
      const a = byId.get(l.from);
      const b = byId.get(l.to);
      if (!a || !b)
        throw new Error(`No piece called "${a ? l.to : l.from}" to link to`);
      return { ...l, points: route(l, a, b, on, u) };
    }),
  };
}

// ---- drawing

/** One copy of something described once. */
interface Use {
  id: string;
  x: number;
  y: number;
}
const use = ({ id, x, y }: Use): string =>
  `<use href="#${id}" x="${n(x)}" y="${n(y)}"/>`;

export interface Drawing {
  /** The part of the page the picture covers, in pixels. */
  box: Box;
  /** What goes inside the `<svg>`. */
  svg: string;
}
export interface DrawOptions {
  view: View;
  unit: number;
  /** Starts every id, so two pictures on one page never share one. */
  key: string;
  /** Cover this much of the page, so the picture stays still while its pieces move. */
  box?: Box;
  pad?: number;
}

/** Print size for text on a piece: as large as the values elsewhere, unless it would not fit. */
export function printSize(text: string, room: number, name?: boolean): number {
  const wide = textWidth(text, 1, { mono: !name, weight: name ? 600 : 500 });
  return Math.round(Math.min(type_.value, (room - 6) / wide) * 10) / 10;
}

export function draw(scene: Group, o: DrawOptions): Drawing {
  const { unit: u, key } = o;
  const cam = camera(o.view, u);
  const defs = new Map<string, string>();
  const ids = new Map<string, string>();
  /** Describe something once, and use it as often as it appears. */
  const define = (name: string, make: (id: string) => string): string => {
    const known = ids.get(name);
    if (known) return known;
    const id = `${key}-${ids.size.toString(36)}`;
    ids.set(name, id);
    defs.set(name, make(id));
    return id;
  };

  /**
   * Draw many copies of one thing as rows, and rows as blocks. A field of 800
   * tiles becomes a few dozen elements instead of 800.
   */
  const repeat = (uses: readonly Use[]): string => {
    const out: Use[] = [];
    for (let i = 0; i < uses.length; ) {
      const a = uses[i]!;
      const b = uses[i + 1];
      const [dx, dy] = b ? [b.x - a.x, b.y - a.y] : [0, 0];
      let end = i + 1;
      while (
        end < uses.length &&
        uses[end]!.id === a.id &&
        Math.abs(uses[end]!.x - a.x - dx * (end - i)) < 0.02 &&
        Math.abs(uses[end]!.y - a.y - dy * (end - i)) < 0.02
      )
        end++;
      const count = end - i;
      if (count < 6) {
        out.push(a);
        i++;
        continue;
      }
      const id = define(`r${[a.id, n(dx), n(dy), count].join("-")}`, (name) => {
        const each = Array.from({ length: count }, (_, k) =>
          use({ id: a.id, x: dx * k, y: dy * k }),
        );
        return `<g id="${name}">${each.join("")}</g>`;
      });
      out.push({ id, x: a.x, y: a.y });
      i = end;
    }
    return out.length < uses.length ? repeat(out) : uses.map(use).join("");
  };

  const pieces: Piece[] = [];
  const links: Link[] = [];
  const labels: Label[] = [];
  const areas: Area[] = [];
  for (const item of routed(scene, u).items) {
    if (item.opacity <= 0.01) continue;
    if (item.kind === "piece") pieces.push(item);
    else if (item.kind === "link") links.push(item);
    else if (item.kind === "label") labels.push(item);
    else areas.push(item);
  }

  const fade = (opacity: number) =>
    opacity < 1 ? ` opacity="${n(opacity)}"` : "";
  const shape = (p: Outlined, more: string) => shapeSvg(p, u, more);
  const dent = 'vector-effect="non-scaling-stroke"';

  // -- shadows. The light never moves, so every picture is lit from the same side.
  const sx = cast.across * cam.c + cast.forward * cam.s;
  const sy = cast.forward * cam.c - cast.across * cam.s;
  const falls = (z: number) =>
    Math.min(z, 0.5) + Math.max(0, z - 0.5) * (cam.flat ? 0 : 0.9);
  const shadow = (p: Piece, from: number): Use => {
    const id = define(
      `s${[p.w, p.d, p.r, n(p.z - from), p.h, own(p)].join("-")}`,
      (name) => {
        const points = cornersOf(p);
        const at = (z: number) =>
          (points ?? outline(p)).map((q) => {
            const f = falls(z);
            return cam.at(q[0] + sx * f, q[1] + sy * f);
          });
        const low = p.z - from;
        if (!points || bulges(points))
          return `<path id="${name}" d="${hull([...at(low), ...at(low + p.h)])}"/>`;
        // Its foot, its middle and its top, laid over each other. Seen from
        // straight above, the piece covers most of that. A blur needs few corners.
        const some = Math.ceil(points.length / 48);
        const levels = !cam.flat ? [0, 0.5, 1] : p.h > 0.15 ? [0.5, 1] : [1];
        const covers = levels.map(
          (k) =>
            `${trail(at(low + p.h * k).filter((_, i) => i % some === 0))}Z`,
        );
        return `<path id="${name}" d="${covers.join("")}"/>`;
      },
    );
    const [x, y] = cam.at(p.x, p.y, from);
    return { id, x, y };
  };
  /** A shadow under a pixel long would only blur the edge. */
  const casts = (p: Piece) =>
    !p.missing && !p.clear && !p.bare && p.h * u > 1.2;
  const shade = (list: readonly Piece[], from = 0) => {
    const dark = list.filter(casts);
    if (!dark.length) return "";
    const blur = define(
      "blur",
      (id) =>
        `<filter id="${id}" x="-10%" y="-10%" width="125%" height="125%"><feGaussianBlur stdDeviation="${n(Math.max(0.6, u * 0.034))}"/></filter>`,
    );
    return `<g fill="${ground.shadow}" opacity="${ground.shadowOpacity}" filter="url(#${blur})">${repeat(dark.filter((p) => p.opacity === 1).map((p) => shadow(p, from)))}${dark
      .filter((p) => p.opacity < 1)
      .map((p) => `<g${fade(p.opacity)}>${use(shadow(p, from))}</g>`)
      .join("")}</g>`;
  };

  // -- the body of a piece, drawn once for each different piece
  const body = (p: Piece): Use => {
    const m = materialOf(p);
    const id = define(
      `p${[p.w, p.d, p.r, p.h, paintName(p), own(p)].join("-")}`,
      (name) => {
        const top = `<g transform="${cam.plane(0, 0, p.h)}">${shape(
          p,
          `fill="${m.face}" stroke="${cam.flat ? m.edge : m.rim}" stroke-width="1" ${dent}`,
        )}${(p.shape && shapes[p.shape].detail?.(p.w * u, p.d * u, m, u)) ?? ""}</g>`;
        if (cam.flat || p.h <= 0) return `<g id="${name}">${top}</g>`;
        const walls = nearSides(p, cam).map((near, i) => {
          const at = (z: number) => near.map((q) => cam.at(q[0], q[1], z));
          return (
            `<path d="${trail([...at(p.h), ...at(0).reverse()])}Z" fill="url(#${sides(p, m, near, i)})"/>` +
            `<path d="${trail(at(0))}" fill="none" stroke="${m.seam}" stroke-width="1"/>`
          );
        });
        return `<g id="${name}">${walls.join("")}${top}</g>`;
      },
    );
    const [x, y] = cam.at(p.x, p.y, p.z);
    return { id, x, y };
  };
  /** Lighter toward the light, darker away from it. */
  const sides = (p: Piece, m: Material, near: readonly Rim[], i: number) =>
    define(`g${[p.w, p.d, p.r, paintName(p), own(p), i].join("-")}`, (id) => {
      // The reader sees a stretch of side from right to left.
      const lit = near
        .map((q) => ({
          x: q[0] * cam.c - q[1] * cam.s,
          t: 0.5 + 0.5 * (q[2] * cam.c - q[3] * cam.s),
        }))
        .reverse();
      const left = lit[0]!.x;
      const width = lit[lit.length - 1]!.x - left || 1;
      /** Only the stops that a straight blend between two others would miss. */
      const turns = (from: number, to: number): number[] => {
        const [a, b] = [lit[from]!, lit[to]!];
        let [worst, at] = [0.02, 0];
        for (let k = from + 1; k < to; k++) {
          const part = (lit[k]!.x - a.x) / (b.x - a.x || 1);
          const off = Math.abs(a.t + (b.t - a.t) * part - lit[k]!.t);
          if (off > worst) [worst, at] = [off, k];
        }
        return at ? [...turns(from, at), ...turns(at, to)] : [from];
      };
      const stops = [...turns(0, lit.length - 1), lit.length - 1].map((k) => {
        const { x, t } = lit[k]!;
        return `<stop offset="${n((x - left) / width)}" stop-color="${mixHex(m.light, m.dark, t)}"/>`;
      });
      return `<linearGradient id="${id}">${stops.join("")}</linearGradient>`;
    });
  // -- what is printed on it
  const print = (p: Piece): string => {
    const color = p.missing ? page.quiet : materialOf(p).print;
    const [w, d] = [p.w * u, p.d * u];
    const family = p.name ? "" : ' class="value"';
    const [left, right, above, below] = clearOf(p.shape).map((v) => v * u) as [
      number,
      number,
      number,
      number,
    ];
    const write = (
      text: string,
      x: number,
      room: number,
      { y = 0, place = MIDDLE } = {},
    ) =>
      text &&
      `<text x="${n(x)}" y="${n(y)}" ${place} font-size="${printSize(text, room, p.name)}" font-weight="${p.name ? 600 : 500}"${family} fill="${color}">${escape(text)}</text>`;
    let inside = "";
    if (p.cells?.length) {
      let x = -w / 2;
      const total = p.cells.reduce((sum, c) => sum + c.w, 0) || 1;
      p.cells.forEach((c, i) => {
        const room = (c.w / total) * w;
        if (i)
          inside += `<path d="M${n(x)} ${n(-d / 2)}V${n(d / 2)}" stroke="${color}" stroke-opacity=".16" ${dent}/>`;
        inside += c.start
          ? write(c.text, x + 8, room, { place: START })
          : write(c.text, x + room / 2, room);
        x += room;
      });
    }
    if (p.bare)
      inside += `<path d="M${n(-w / 2)} ${n(-d / 2)}H${n(w / 2)}" stroke="${color}" stroke-opacity=".16" ${dent}/>`;
    if (p.text)
      inside += write(p.text, (left - right) / 2, w - left - right, {
        y: (above - below) / 2,
      });
    return (
      inside && `<g transform="${cam.plane(p.x, p.y, p.z + p.h)}">${inside}</g>`
    );
  };

  /** Only an outline: dashed around an empty place, and solid around glass. */
  const empty = (p: Piece): string => {
    // On a crowded board, an empty place is plain: a hundred dashed edges would be noise.
    if (p.z > 0 && !p.h && Math.min(p.w, p.d) * u < 26)
      return `<g transform="${cam.plane(p.x, p.y, p.z)}">${shape(p, `fill="${missingPaint.face}"`)}</g>`;
    const dash = p.clear
      ? `stroke="${missingPaint.edge}" stroke-width="1" ${dent}`
      : `stroke="${missingPaint.edge}" stroke-width="1.25" stroke-linecap="round" stroke-dasharray="2.5 4" ${dent}`;
    const top = `<g transform="${cam.plane(p.x, p.y, p.z + p.h)}">${shape(p, `fill="${p.z > 0 && !p.h ? missingPaint.face : "none"}" ${dash}`)}</g>`;
    if (cam.flat || p.h * cam.st < 0.02) return top;
    const at = (q: Rim, z: number) =>
      cam
        .at(p.x + q[0], p.y + q[1], z)
        .map(n)
        .join(" ");
    const walls = nearSides(p, cam).map((near) => {
      const [a, b] = [near[0]!, near[near.length - 1]!];
      return `<path d="M${at(a, p.z + p.h)}L${near.map((q) => at(q, p.z)).join("L")}L${at(b, p.z + p.h)}" fill="none" ${dash}/>`;
    });
    return walls.join("") + top;
  };

  /** Pieces rest on a board, and on a page. */
  const holds = (p: Piece) =>
    !p.points && (p.paint === "board" || p.shape === "sheet");
  /** What rests on one casts its shadow there. */
  const resting = (board: Piece): readonly Piece[] =>
    pieces.filter(
      (p) =>
        p !== board &&
        Math.abs(p.z - board.z - board.h) < 1e-3 &&
        Math.abs(p.x - board.x) < board.w / 2 &&
        Math.abs(p.y - board.y) < board.d / 2,
    );
  const whole = (p: Piece): string => {
    if (p.missing || p.clear)
      return `<g${fade(p.opacity)}>${empty(p)}${print(p)}</g>`;
    if (p.bare) return `<g${fade(p.opacity)}>${print(p)}</g>`;
    let under = "";
    if (holds(p)) {
      const shadows = shade(resting(p), p.z + p.h);
      if (shadows) {
        const clip = define(
          `c${[n(p.x), n(p.y), p.z, p.w, p.d].join("-")}`,
          (id) =>
            `<clipPath id="${id}">${shape(p, `transform="${cam.plane(p.x, p.y, p.z + p.h)}"`)}</clipPath>`,
        );
        under = `<g clip-path="url(#${clip})">${shadows}</g>`;
      }
    }
    const inner = use(body(p)) + under + print(p);
    return p.opacity < 1 ? `<g${fade(p.opacity)}>${inner}</g>` : inner;
  };

  /** Nothing but its shape, so its neighbors can be drawn with it. */
  const plain = (p: Piece) =>
    !p.missing &&
    !p.clear &&
    !p.bare &&
    p.opacity === 1 &&
    !holds(p) &&
    !p.text &&
    !p.cells?.length;
  const all = (list: readonly Piece[]): string => {
    let out = "";
    let waiting: Use[] = [];
    const flush = () => {
      out += repeat(waiting);
      waiting = [];
    };
    for (const p of backToFront(list, cam)) {
      if (plain(p)) waiting.push(body(p));
      else {
        flush();
        out += whole(p);
      }
    }
    flush();
    return out;
  };

  // -- links, areas and labels
  const drawLink = (l: Link): string => {
    if (l.points.length < 2) return "";
    const at = (q: Point) => `${n(q[0] * u)} ${n(q[1] * u)}`;
    const color = lineIn(l.paint);
    const stroke = `stroke="${color}" stroke-width="${l.weight}" stroke-linecap="round" stroke-linejoin="round" ${dent}`;
    /** The point this far from `from`, on the way to `to`. */
    const along = (from: Point, to: Point, far: number): Point => {
      const k = far / (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1);
      return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    };

    // The line stops at the back of the head, so the tip stays sharp.
    let P = l.points;
    let head = "";
    if (l.arrow) {
      const [tip, before] = [P[P.length - 1]!, P[P.length - 2]!];
      const back = along(tip, before, HEAD.back / u);
      const [dx, dy] = [back[0] - tip[0], back[1] - tip[1]];
      const wide = HEAD.aside / HEAD.back;
      const [left, right] = [
        [back[0] - dy * wide, back[1] + dx * wide],
        [back[0] + dy * wide, back[1] - dx * wide],
      ] as const;
      head = `<path d="M${at(left)}L${at(tip)}L${at(right)}Z" fill="${color}" ${stroke}/>`;
      P = [...P.slice(0, -1), back];
    }

    let d = `M${at(P[0]!)}`;
    const last = P.length - 1;
    const spans = P.slice(1).map((q, i) =>
      Math.hypot(q[0] - P[i]![0], q[1] - P[i]![1]),
    );
    // Every corner of a line is equally round. Two corners share the stretch
    // between them, and an end keeps a straight stretch of its own.
    const r = Math.max(
      0,
      Math.min(
        l.round ?? 0.28,
        ...spans.map((span, i) =>
          last === 1 ? 0 : i === 0 || i === last - 1 ? span - 3 / u : span / 2,
        ),
      ),
    );
    for (let i = 1; i < last; i++)
      d += `L${at(along(P[i]!, P[i - 1]!, r))}Q${at(P[i]!)} ${at(along(P[i]!, P[i + 1]!, r))}`;
    d += `L${at(P[last]!)}`;
    // A square corner of radius 1 is 0.377 shorter than the two lines it replaces.
    const long =
      spans.reduce((sum, span) => sum + span, 0) - 0.377 * r * (last - 1);
    let dashes = "";
    if (l.dashed) {
      const { on, off } = DASH;
      const count = Math.max(2, Math.round((long * u + off) / (on + off)));
      // It starts and ends with a dash, so it still reaches both borders.
      const between = (long * u - on * count) / (count - 1);
      dashes = ` stroke-dasharray="${on} ${n(between)}"`;
    }
    const plane = cam.flat ? "" : ` transform="${cam.plane(0, 0)}"`;
    return `<g${plane}${fade(l.opacity)}><path d="${d}" fill="none" ${stroke}${dashes}/>${head}</g>`;
  };
  /** The words on a link sit beside its longest stretch. */
  const linkLabel = (l: Link): Label | null => {
    if (!l.text) return null;
    let best = 0;
    let from: Point = l.points[0]!;
    let to: Point = l.points[1]!;
    for (let i = 1; i < l.points.length; i++) {
      const [a, b] = [l.points[i - 1]!, l.points[i]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > best + 1e-6) [best, from, to] = [length, a, b];
    }
    const [x, y] = cam
      .at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)
      .map((v) => v / u) as [number, number];
    const level = Math.abs(to[1] - from[1]) < Math.abs(to[0] - from[0]);
    return {
      kind: "label",
      x: level ? x : x + 9 / u,
      y: level ? y - 11 / u : y,
      lines: [l.text],
      size: type_.label,
      anchor: level ? "middle" : "start",
      weight: 400,
      quiet: !l.paint,
      paint: l.paint,
      opacity: l.opacity,
    };
  };
  const drawLabel = (l: Label): string => {
    const color = l.paint ? textIn(l.paint) : l.quiet ? page.quiet : page.ink;
    const x = n(l.x * u);
    const anchor = l.anchor === "start" ? "" : ` text-anchor="${l.anchor}"`;
    const attributes = `x="${x}" y="${n(l.y * u)}"${anchor} dominant-baseline="central" font-size="${l.size}" font-weight="${l.weight}"${l.mono ? ' class="value"' : ""} fill="${color}"${fade(l.opacity)}`;
    return `<text ${attributes}>${
      l.lines.length === 1
        ? escape(l.lines[0]!)
        : l.lines
            .map(
              (t, i) =>
                `<tspan x="${x}" dy="${i ? n(l.size * 1.35) : 0}">${escape(t)}</tspan>`,
            )
            .join("")
    }</text>`;
  };
  const drawArea = (a: Area): string =>
    `<g transform="${cam.plane(a.x, a.y)}"${fade(a.opacity)}>${shape(a, `fill="${ground.area}" stroke="${ground.areaEdge}" ${dent}`)}</g>`;

  const words = [...labels, ...links.flatMap((l) => linkLabel(l) ?? [])];
  const grounds = pieces.filter((p) => p.under);
  const standing = pieces.filter((p) => !p.under);
  const parts = [
    ...areas.map(drawArea),
    shade(grounds),
    all(grounds),
    ...links.filter((l) => !l.over).map(drawLink),
    shade(standing),
    all(standing),
    ...links.filter((l) => l.over).map(drawLink),
    ...words.map(drawLabel),
  ].join("");

  // Pieces start where the text does. Shadows may reach past the box.
  const pad = o.pad ?? 0.5;
  const around = boxAround(
    [...pieces, ...links, ...areas, ...words].map(boxOf),
  ).map((v) => v * u) as unknown as Box;
  const box: Box = o.box ?? [
    around[0] - pad,
    around[1] - pad,
    around[2] + pad,
    around[3] + pad,
  ];
  return { box, svg: `<defs>${[...defs.values()].join("")}</defs>${parts}` };
}

// ---- fitting a picture to the page

export interface FitOptions {
  view?: View;
  /** Pixels available. */
  width?: number;
  /** The widest a record may be, for a picture that should stay small. */
  largest?: number;
  key: string;
}
export interface Fitted {
  /** Pixels a record is wide. */
  unit: number;
  /** The part of the page every scene fits in. */
  box: Box;
  width: number;
  height: number;
  groups: readonly Group[];
  drawings: readonly Drawing[];
}
/**
 * Draw one or more scenes at the largest size where all of them fit. They share
 * a size and a box, so pieces stay where they are from one moment to the next.
 */
export function fit(
  scenes: readonly Scene[],
  { view = "flat", width = column.wide, largest = units[0], key }: FitOptions,
): Fitted {
  let best:
    | { unit: number; groups: Group[]; drawings: Drawing[]; box: Box }
    | undefined;
  for (const unit of units) {
    if (unit > largest) continue;
    const drawn = scenes.map((scene) =>
      on({ view, width, unit }, () => {
        const laid = scene();
        return { laid, drawing: draw(laid, { view, unit, key }) };
      }),
    );
    const drawings = drawn.map((d) => d.drawing);
    const box = boxAround(drawings.map((d) => d.box));
    const wide = box[2] - box[0];
    // Text does not shrink, so smaller pieces can fail to make a picture narrower.
    if (!best || wide < best.box[2] - best.box[0] - 0.5)
      best = { unit, groups: drawn.map((d) => d.laid), drawings, box };
    if (wide <= width + 0.5) break;
  }
  const { box } = best!;
  return {
    ...best!,
    width: Math.ceil(box[2] - box[0]),
    height: Math.ceil(box[3] - box[1]),
  };
}
