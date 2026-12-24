/**
 * Arrangements that come up in many posts. Each is made of the same pieces, so
 * a tree in one post and a timeline in another still look like one set.
 */
import {
  area,
  column,
  grid,
  groundAt,
  group,
  line,
  link,
  list,
  move,
  note,
  onPhone,
  over,
  place,
  px,
  reach,
  record,
  row,
  request,
  seen,
  touch,
  union,
  type Group,
  type Item,
  type LinkOptions,
  type Piece,
  type PieceOptions,
  type Point,
  type Value,
  type Side,
} from "./scene";
import { arc, corners } from "./shapes";
import { size, space, type Paint } from "./tokens";

/** The piece in a group that links should point at: the first with an id. */
const anchorOf = (g: Group): string => {
  const found = g.items.find((i): i is Piece => i.kind === "piece" && !!i.id);
  if (!found) throw new Error("Give a linked piece an id");
  return found.id!;
};

/** A row on a wide page and a column on a phone, joined in order. */
export function path(
  steps: readonly Group[],
  o: {
    gap?: number;
    links?: LinkOptions | ((index: number) => LinkOptions);
  } = {},
): Group {
  const down = onPhone();
  const gap = o.gap ?? space.link;
  const laid = down
    ? column(steps, { gap, align: "middle" })
    : row(steps, { gap });
  const joins = steps.slice(1).map((step, i) =>
    link(anchorOf(steps[i]!), anchorOf(step), {
      exit: down ? "bottom" : "right",
      enter: down ? "top" : "left",
      ...(typeof o.links === "function" ? o.links(i) : o.links),
    }),
  );
  return union(laid, ...joins);
}
/**
 * A name below a piece, or beside it where the page is a phone's width. Shapes
 * differ in size, so names keep one distance from the middle and share a line.
 */
export const named = (g: Group, name: string, beside = 1.25): Group => {
  const [x, y] = g.mid;
  const words = onPhone()
    ? move(note(name), x + beside, y)
    : move(note(name, { align: "middle" }), x, y + DEEPEST / 2 + px(16));
  return { ...union(g, words), mid: g.mid };
};
/** How deep the deepest thing is that a request can reach. */
const DEEPEST = size.phone.d;
/** Groups side by side, with their names on one line below them. */
export const captioned = (
  groups: readonly (readonly [g: Group, name: string])[],
  { gap = space.group }: { gap?: number } = {},
): Group =>
  grid(
    [
      groups.map(([g]) => g),
      groups.map(([, name]) => note(name, { align: "middle" })),
    ],
    { gap: [gap, px(7)], align: "middle" },
  );

export interface Branch {
  node: Group;
  children?: readonly Branch[];
  /** On the way to the thing being followed. */
  followed?: boolean;
}
/** One thing that leads to several, drawn from the top down. */
export function tree(
  root: Branch,
  { across = 0.36, down = space.link }: { across?: number; down?: number } = {},
): Group {
  if (!root.children?.length) return root.node;
  const below = row(
    root.children.map((child) => {
      const g = tree(child, { across, down });
      return { ...g, mid: [g.mid[0], g.box[1]] as const };
    }),
    { gap: across },
  );
  // Row placed each child by its box, so read their middles back off the links' targets.
  const tops = root.children.map((child) => anchorOf(child.node));
  const at = tops.map(
    (id) =>
      below.items.find((i): i is Piece => i.kind === "piece" && i.id === id)!,
  );
  const middle = (at[0]!.x + at[at.length - 1]!.x) / 2;
  const top = move(
    root.node,
    middle - root.node.mid[0],
    below.box[1] - down - root.node.box[3],
  );
  const joins = root.children.map((child, i) =>
    link(anchorOf(root.node), tops[i]!, {
      arrow: false,
      exit: "bottom",
      enter: "top",
      ...(child.followed ? { paint: "follow" as Paint } : { opacity: 0.55 }),
    }),
  );
  // Draw the followed line last, so it lies over the others.
  joins.sort(
    (a, b) =>
      Number((a.items[0] as { paint?: Paint }).paint === "follow") -
      Number((b.items[0] as { paint?: Paint }).paint === "follow"),
  );
  return { ...union(top, below, ...joins), mid: top.mid };
}

// ---- amounts

/** Where a value sits along a line that starts at zero. */
export const scale =
  (from: number, to: number, length: number) =>
  (value: number): number =>
    ((value - from) / (to - from)) * length;

/** Marks and values along the bottom of a timeline or chart. */
export function axis(
  at: (value: number) => number,
  ticks: readonly number[],
  write: (value: number) => string = String,
): Group {
  const [first, last] = [ticks[0]!, ticks[ticks.length - 1]!];
  const tick = px(5);
  return union(
    line(
      [
        [at(first), 0],
        [at(last), 0],
      ],
      { weight: 1 },
    ),
    ...ticks.flatMap((t) => [
      line(
        [
          [at(t), 0],
          [at(t), tick],
        ],
        { weight: 1 },
      ),
      place(
        note(write(t), { quiet: true, mono: true, align: "middle", size: 12 }),
        at(t),
        px(17),
      ),
    ]),
  );
}

/**
 * An amount in a chart. It is flat where it starts and round only where it
 * ends, so nobody takes it for a piece of data.
 */
function bar(
  w: number,
  d: number,
  ends: readonly Side[],
  more: PieceOptions = {},
): Group {
  const [x, y, r] = [w / 2, d / 2, Math.min(0.17, w / 2.2, d / 2.2)];
  const round = (...sides: readonly Side[]) =>
    sides.some((side) => ends.includes(side)) ? r : 0.03;
  return record("", {
    w,
    d,
    points: corners([
      [-x, -y, round("left", "top")],
      [x, -y, round("top", "right")],
      [x, y, round("right", "bottom")],
      [-x, y, round("bottom", "left")],
    ]),
    ...more,
  });
}

export interface Bar {
  name: string;
  value: number;
  /** What to write at the end of the bar. */
  text: string;
  paint?: Paint;
}
/** Amounts to compare, all measured from zero. */
export function bars(
  data: readonly Bar[],
  { length, thick = 0.62 }: { length: number; thick?: number },
): Group {
  const most = Math.max(...data.map((b) => b.value));
  const drawn = data.map((b) => {
    const w = Math.max(px(2), (b.value / most) * length);
    const amount = bar(w, thick, ["right"], { paint: b.paint ?? "record" });
    return row([amount, note(b.text, { mono: true })], { gap: px(9) });
  });
  return onPhone()
    ? column(
        data.map((b, i) => over(drawn[i]!, note(b.name, { quiet: true }), 6)),
        { gap: 0.3 },
      )
    : grid(
        data.map((b, i) => [note(b.name, { quiet: true }), drawn[i]!]),
        { gap: [0.4, 0.22] },
      );
}

/** An amount that changes over time: one column for each period. */
export function columns(
  values: readonly number[],
  o: {
    length: number;
    height: number;
    most?: number;
    each?: (value: number, index: number) => PieceOptions;
  },
): Group {
  const most = o.most ?? Math.max(...values);
  const pitch = o.length / values.length;
  const gap = Math.max(px(2), pitch * 0.18);
  return group(
    values.map((value, i): Item => {
      const d = Math.max(px(1.5), (value / most) * o.height);
      return bar(pitch - gap, d, ["top"], {
        x: pitch * (i + 0.5),
        y: -d / 2,
        h: 0.12,
        ...o.each?.(value, i),
      }).items[0]!;
    }),
    [o.length / 2, 0],
  );
}

/** One round thing for each, in a row, so a reader can count them. */
export const beads = (count: number, o: PieceOptions = {}): Group =>
  row(
    Array.from({ length: count }, () => request("", { paint: "record", ...o })),
    { gap: 0.1 },
  );

/** How full something is: a tank, filled to `part` of its height. */
export function tank(
  part: number,
  { w = 1.7, h = 2.5, paint = "follow" as Paint } = {},
): Group {
  const inside = record("", { round: true, w, h: h * part, paint });
  const glass = record("", { round: true, w, h, clear: true });
  // The glass is in front of what it holds.
  return group([...glass.items, ...inside.items], [0, 0]);
}

/**
 * Who is ahead and who is behind on the same way: a track for each, and a place
 * on it. What is still to go is dashed. It leans, so the distance lies on the
 * ground.
 */
export function tracks(
  runners: readonly { name: string; at: number; behind?: string }[],
  {
    of,
    step = 1.25,
    apart = 1.95,
  }: { of: number; step?: number; apart?: number },
): Group {
  const { w, h } = size.database;
  return union(
    ...runners.map(({ name, at, behind }, i) => {
      const y = i * apart;
      const post = (k: number) =>
        line(
          [
            [k * step, y - 0.16],
            [k * step, y + 0.16],
          ],
          { weight: 1.5 },
        );
      const [startX, startY] = seen(0, y);
      const [restX, restY] = seen(((at + of) / 2) * step + w / 4, y);
      return union(
        // The one below whoever is there would not be seen.
        ...Array.from({ length: of + 1 }, (_, k) => k)
          .filter((k) => k !== at)
          .map(post),
        line(
          [
            [0, y],
            [at * step - w / 2 - touch(), y],
          ],
          { weight: 1.5 },
        ),
        record("", { round: true, w, h, paint: "machine", x: at * step, y }),
        move(note(name, { align: "end" }), startX - px(14), startY + px(5)),
        ...(at < of
          ? [
              line(
                [
                  [at * step + w / 2 + touch(), y],
                  [of * step, y],
                ],
                { paint: "follow", dashed: true },
              ),
              ...(behind
                ? [
                    move(
                      note(behind, { paint: "follow" }),
                      restX + px(8),
                      restY + px(14),
                    ),
                  ]
                : []),
            ]
          : []),
      );
    }),
  );
}

// ---- time

export interface Span {
  from: number;
  to: number;
  text?: string;
  paint?: Paint;
  /** Nothing is happening: waiting, or silent. */
  missing?: boolean;
}
/** What was busy, and for how long: one lane for each worker, time running across. */
export function lanes(
  rows: readonly {
    name: string;
    /** For a phone, where there is room for a word. */
    short?: string;
    spans: readonly Span[];
    loose?: boolean;
  }[],
  o: {
    from: number;
    to: number;
    length: number;
    ticks: readonly number[];
    write?: (value: number) => string;
  },
): Group {
  const at = scale(o.from, o.to, o.length);
  const deep = 0.72;
  const drawn = rows.map((lane) => {
    const tray = record("", {
      paint: "board",
      h: size.board.h,
      x: o.length / 2,
      w: o.length + 0.16,
      d: deep + 0.16,
      r: 0.21,
    });
    const spans = lane.spans.map((s) =>
      record(s.text ?? "", {
        z: lane.loose ? 0 : size.board.h,
        h: s.missing ? 0 : size.record.h,
        x: (at(s.from) + at(s.to)) / 2,
        w: at(s.to) - at(s.from) - 0.05,
        d: deep,
        r: Math.min(0.14, (at(s.to) - at(s.from)) / 3),
        paint: s.paint ?? "record",
        missing: s.missing,
      }),
    );
    const all = lane.loose ? union(...spans) : union(tray, ...spans);
    return { ...all, mid: [o.length / 2, 0] as const };
  });
  const placed = drawn.map((g, i) => move(g, 0, i * (deep + 0.34)));
  const names = rows.map((lane, i) =>
    move(
      note(onPhone() ? (lane.short ?? lane.name) : lane.name, {
        quiet: true,
        align: "end",
      }),
      -0.08 - px(12),
      i * (deep + 0.34),
    ),
  );
  const bottom = (rows.length - 1) * (deep + 0.34) + deep / 2 + 0.34;
  return union(
    ...placed,
    ...names,
    move(axis(at, o.ticks, o.write), 0, bottom),
  );
}

/**
 * There and back: time runs across, and each trip goes down to whoever answers
 * and comes up again. Several of these share one scale, so the shorter one is
 * the faster one.
 */
export function trips(
  count: number,
  takes: number,
  o: {
    at: (value: number) => number;
    /** The end of the scale. */
    to: number;
    deep: number;
    names: readonly [from: string, to: string];
    paint?: Paint;
  },
): Group {
  const length = o.at(o.to);
  const [top, bottom] = [touch(), o.deep - touch()];
  const turns = Array.from(
    { length: count * 2 + 1 },
    (_, i): Point => [o.at((takes * i) / (count * 2)), i % 2 ? bottom : top],
  );
  return union(
    ...o.names.map((name, i) =>
      union(
        line(
          [
            [0, i * o.deep],
            [length, i * o.deep],
          ],
          { weight: 1, opacity: 0.6 },
        ),
        move(note(name, { quiet: true, align: "end" }), -px(12), i * o.deep),
      ),
    ),
    line(turns, { arrow: true, round: 0, paint: o.paint ?? "machine" }),
  );
}

// ---- conversations

export interface Message {
  from: number;
  to: number;
  text: string;
  paint?: Paint;
  dashed?: boolean;
}
/** Who says what to whom, from the top down. */
export function conversation(
  people: readonly (readonly [g: Group, name: string])[],
  messages: readonly Message[],
  { apart, step = 0.95 }: { apart: number; step?: number },
): Group {
  const heads = people.map(([g], i) => place(g, i * apart, 0));
  const above = Math.min(...heads.map((g) => g.box[1])) - px(15);
  const names = people.map(([, name], i) =>
    place(note(name, { align: "middle" }), i * apart, above),
  );
  const top = Math.max(...heads.map((g) => g.box[3])) + 0.3;
  const end = top + messages.length * step + 0.1;
  // Each thread hangs from whoever it belongs to.
  const threads = heads.map((g, i) =>
    line(
      [
        [i * apart, g.box[3] + touch(1)],
        [i * apart, end],
      ],
      { weight: 1, opacity: 0.6 },
    ),
  );
  // A message starts on one thread and ends on the other.
  const clear = touch();
  const said = messages.flatMap((m, i) => {
    const y = top + i * step + step * 0.62;
    const side = m.to > m.from ? 1 : -1;
    return [
      line(
        [
          [m.from * apart + side * clear, y],
          [m.to * apart - side * clear, y],
        ],
        { arrow: true, paint: m.paint, dashed: m.dashed },
      ),
      place(
        note(m.text, { align: "middle", weight: m.paint ? 500 : 400 }),
        ((m.from + m.to) / 2) * apart,
        y - px(12),
      ),
    ];
  });
  return union(...heads, ...names, ...threads, ...said);
}

// ---- places

/** Four boards for two questions, with something placed on them. */
export function matrix(
  names: readonly [string, string, string, string],
  points: readonly { x: number; y: number; name: string; paint?: Paint }[],
  o: {
    across: number;
    down: number;
    low: readonly [string, string];
    high: readonly [string, string];
  },
): Group {
  const [w, d] = [o.across / 2, o.down / 2];
  const boards = [0, 1, 2, 3].map((i) =>
    record("", {
      paint: "board",
      h: size.board.h,
      w: w - 0.12,
      d: d - 0.12,
      r: size.board.r,
      x: (i % 2) * w + w / 2,
      y: Math.floor(i / 2) * d + d / 2,
    }),
  );
  const titles = names.map((name, i) =>
    move(
      note(name, { weight: 600 }),
      (i % 2) * w + 0.06 + px(14),
      Math.floor(i / 2) * d + 0.06 + px(20),
    ),
  );
  const things = points.map((p) => {
    const [x, y] = [p.x * o.across, (1 - p.y) * o.down];
    const dot = record("", {
      w: 0.36,
      round: true,
      h: 0.14,
      z: size.board.h,
      x,
      y,
      paint: p.paint ?? "record",
    });
    return union(dot, move(note(p.name), x + 0.18 + px(6), y));
  });
  return union(
    ...boards,
    ...titles,
    ...things,
    move(note(o.low[0], { quiet: true }), 0.06, o.down + px(14)),
    move(
      note(o.high[0], { quiet: true, align: "end" }),
      o.across - 0.06,
      o.down + px(14),
    ),
  );
}

/** A name above a group, on ground of its own. */
export const region = (name: string, inside: Group, pad = 0.34): Group => {
  const titled = over(inside, note(name, { quiet: true }), 12);
  return area(titled, { pad });
};

/** A page of rows. All of it is print, except a row in a paint of its own. */
export function page(rows: readonly Value[], more: PieceOptions = {}): Group {
  const top = 0.3;
  const { items } = list(
    rows.map((value) => {
      const row = record(value).items[0] as Piece;
      return row.paint === "record" ? { ...row, bare: true } : row;
    }),
    { down: true, gap: 0, paint: "record", shape: "sheet", ...more },
  );
  const [paper, ...printed] = items as readonly Piece[];
  // Room above the first row for the corner that is folded over.
  return group([
    { ...paper!, d: paper!.d + top, y: paper!.y - top / 2 },
    ...printed,
  ]);
}

/** A written list: a check beside what is done, and in color what comes next. */
export function checklist(
  rows: readonly { id: string; text: string; next?: boolean }[],
  more: PieceOptions = {},
): Group {
  const side = 0.74;
  const paper = page(
    rows.map(
      ({ id, text, next }): Value => ({
        id,
        name: true,
        d: 0.86,
        cells: [
          { text: "", w: side },
          { text, w: 0, start: true },
        ],
        ...(next ? { paint: "follow" } : {}),
      }),
    ),
    more,
  );
  return union(
    paper,
    ...rows
      .filter((row) => !row.next)
      .map(({ id }) => {
        const [x0, y0, , y1] = reach(paper, id);
        const [x, y] = [x0 + side / 2, (y0 + y1) / 2];
        return line(
          [
            [x - px(5.5), y + px(0.5)],
            [x - px(1.5), y + px(4.5)],
            [x + px(5.5), y - px(4.5)],
          ],
          { over: true, weight: 2, paint: "machine", round: 0 },
        );
      }),
  );
}

/** A table whose rows are names, with a key or a link beside some of them. */
export function table(
  name: string,
  rows: readonly (readonly [field: string, of?: string, o?: PieceOptions])[],
): Group {
  const values: Value[] = rows.map(([field, of, o]) => ({
    cells: [
      { text: field, w: 0 },
      ...(of === undefined ? [] : [{ text: of, w: 0 }]),
    ],
    ...o,
  }));
  return over(list(values, { down: true }), note(name, { weight: 600 }));
}

/**
 * Steps that start again after the last one, clockwise from the left. The point
 * of each arrow touches the end of the next.
 */
export function ring(
  steps: readonly { words: readonly string[]; paint?: Paint }[],
  { r = 1.62, thick = 0.5 }: { r?: number; thick?: number } = {},
): Group {
  const turn = 360 / steps.length;
  const [inner, middle] = [r - thick, r - thick / 2];
  const at = (radius: number, degrees: number): Point => {
    const a = (degrees * Math.PI) / 180;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  };
  /** How far around the middle of the band a length reaches. */
  const around = (length: number) => ((length / middle) * 180) / Math.PI;
  const head = { long: 0.6, aside: 0.2, soft: 0.05 };
  // A tip with a round end is shorter than a sharp one.
  const half = Math.atan((thick / 2 + head.aside) / head.long);
  const lost = head.soft * (1 / Math.sin(half) - 1);
  return union(
    ...steps.map(({ words, paint }, i) => {
      const from = 180 + turn * i;
      const tip = from + turn + around(lost - px(1));
      const [tx, ty] = at(middle, tip);
      const [nx, ny] = at(middle, tip - around(head.long));
      // The head is straight, so its back is square to the head and not to the
      // curve. `back` goes along it, from the middle of the band outward.
      const long = Math.hypot(tx - nx, ty - ny);
      const [ox, oy] = [(ty - ny) / long, (nx - tx) / long];
      const back = (t: number): Point => [nx + ox * t, ny + oy * t];
      /** The angle at which the back of the head crosses a side of the band. */
      const neck = (radius: number): number => {
        const along = nx * ox + ny * oy;
        const [x, y] = back(
          Math.sqrt(along ** 2 - middle ** 2 + radius ** 2) - along,
        );
        const degrees = (Math.atan2(y, x) * 180) / Math.PI;
        return degrees + 360 * Math.round((tip - degrees) / 360);
      };
      const arrow = record("", {
        w: r * 2,
        d: r * 2,
        paint: paint ?? "record",
        points: corners([
          [...at(r, from), 0.08],
          ...arc(0, 0, r, from + 7, neck(r)),
          [...back(thick / 2 + head.aside), head.soft],
          [tx, ty, head.soft],
          [...back(-thick / 2 - head.aside), head.soft],
          ...arc(0, 0, inner, neck(inner), from + 9),
          [...at(inner, from), 0.08],
        ]),
      });
      const [x, y] = at(r, 180 + turn * (i + 0.5));
      const height = y * 0.6;
      const side = x < 0 ? -1 : 1;
      const text = note(words, { align: side < 0 ? "end" : "start" });
      return union(
        arrow,
        move(
          text,
          side * (Math.sqrt(r * r - height * height) + 0.4),
          height - text.mid[1],
        ),
      );
    }),
  );
}
/** Equal parts of one round thing. */
export function pie(parts: readonly PieceOptions[], r = 1.72): Group {
  const turn = 360 / parts.length;
  const radians = Math.PI / 180;
  const apart = 0.08;
  // Moved out from the middle, so the gaps are as wide there as at the edge.
  const out = apart / 2 / Math.sin((turn / 2) * radians);
  const ease = apart / 2 / r / radians;
  return union(
    ...parts.map((o, i) => {
      const from = turn * i - 90;
      const [dx, dy] = [
        out * Math.cos((from + turn / 2) * radians),
        out * Math.sin((from + turn / 2) * radians),
      ];
      const edge = arc(0, 0, r - out, from + ease, from + turn - ease);
      return record("", {
        w: r * 2,
        d: r * 2,
        ...o,
        points: corners([
          [0, 0, 0.05],
          ...edge.map(
            ([x, y], k) =>
              [x, y, k === 0 || k === edge.length - 1 ? 0.09 : 0] as const,
          ),
        ]).map(([x, y]) => [x + dx, y + dy] as const),
      });
    }),
  );
}

/** A straight line across, with words at its top: a limit, or a moment. */
export function cut(
  x: number,
  from: number,
  to: number,
  text?: string | Group,
  o: LinkOptions = {},
): Group {
  const rule = line([groundAt(x, from), groundAt(x, to)], {
    weight: 1.5,
    paint: "machine",
    over: true,
    ...o,
  });
  if (!text) return rule;
  const words =
    typeof text === "string" ? note(text, { align: "middle" }) : text;
  return union(rule, place(words, x, from - px(11)));
}
/** A line with turned ends, for "these ones". */
export function bracket(
  from: number,
  to: number,
  y: number,
  text: string | Group,
  o: { paint?: Paint; above?: boolean; id?: string } = {},
): Group {
  const t = px(6) * (o.above ? 1 : -1);
  const rule = line(
    [
      [from, y + t],
      [from, y],
      [to, y],
      [to, y + t],
    ],
    { weight: 1.5, paint: o.paint, id: o.id },
  );
  const words =
    typeof text === "string"
      ? note(text, { align: "middle", paint: o.paint, id: o.id })
      : text;
  return union(rule, place(words, (from + to) / 2, y - t * 2.6));
}

/** The parts of a whole, in one bar. Every part is named beside it, so there is no key to look up. */
export function parts(
  data: readonly { name: string; value: number; paint?: Paint }[],
  { length, deep = 1 }: { length: number; deep?: number },
): Group {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const paints: readonly Paint[] = [
    "follow",
    "second",
    "third",
    "fourth",
    "fifth",
  ];
  const down = onPhone();
  const gap = 0.06;
  let at = 0;
  return union(
    ...data.map(({ name, value, paint }, i) => {
      const size = (value / total) * length;
      const middle = at + size / 2;
      at += size;
      // One bar that is cut, so only its two ends are round.
      const ends = [
        ...(i === 0 ? ([down ? "top" : "left"] as const) : []),
        ...(i === data.length - 1
          ? ([down ? "bottom" : "right"] as const)
          : []),
      ];
      const [w, d] = down ? [deep, size - gap] : [size - gap, deep];
      const part = bar(w, d, ends, {
        [down ? "y" : "x"]: middle,
        paint: paint ?? paints[i],
      });
      const share = `${Math.round((value / total) * 100)}%`;
      const words = down
        ? move(note(`${name}, ${share}`), deep / 2 + px(10), middle)
        : move(
            note([name, share], { align: "start" }),
            middle - size / 2 + gap / 2,
            deep / 2 + px(17),
          );
      return union(part, words);
    }),
  );
}

/** A low and a high for each step in time. */
export function spans(
  data: readonly { name: string; low: number; high: number; paint?: Paint }[],
  o: { length: number; height: number; from: number; to: number },
): Group {
  const at = scale(o.from, o.to, o.height);
  const pitch = o.length / data.length;
  const w = Math.min(pitch * 0.62, 0.36);
  const small = { mono: true, align: "middle", size: 12 } as const;
  return union(
    ...data.map((d, i) => {
      const x = pitch * (i + 0.5);
      const [top, bottom] = [-at(d.high), -at(d.low)];
      const quiet = !d.paint;
      return union(
        record("", {
          x,
          y: (top + bottom) / 2,
          w,
          d: bottom - top,
          r: Math.min(w, bottom - top) / 2,
          paint: d.paint ?? "record",
        }),
        move(
          note(String(d.high), { ...small, quiet, weight: 500 }),
          x,
          top - px(10),
        ),
        move(
          note(String(d.low), { ...small, quiet: true }),
          x,
          bottom + px(11),
        ),
        move(note(d.name, { quiet: true, align: "middle" }), x, px(20)),
      );
    }),
  );
}
