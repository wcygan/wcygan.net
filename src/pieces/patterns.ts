/**
 * Arrangements that any post could use, all made of the same pieces. A drawing
 * that only one post needs lives with that post. Words are optional everywhere.
 */
import {
  column,
  grid,
  group,
  groundAt,
  line,
  link,
  move,
  note,
  onPhone,
  over,
  place,
  px,
  record,
  request,
  row,
  seen,
  touch,
  union,
  type Group,
  type LinkOptions,
  type Piece,
  type PieceOptions,
  type Point,
} from "./scene";
import { arc, corners } from "./shapes";
import { textWidth } from "./text";
import { size, space, type, type Paint } from "./tokens";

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

/** The piece in a group that links should point at: the first with an id. */
const anchorOf = (g: Group): string => {
  const found = g.items.find((i): i is Piece => i.kind === "piece" && !!i.id);
  if (!found) throw new Error("Give a linked piece an id");
  return found.id!;
};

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
    ...ticks.flatMap((t) => {
      const text = write(t);
      // A number is centered under its mark, and its unit comes after it.
      const [value] = /^[\d.,]+/.exec(text) ?? [text];
      const wide = (words: string) =>
        textWidth(words, type.label, { mono: true });
      const unit = px((wide(text) - wide(value)) / 2);
      return [
        line(
          [
            [at(t), 0],
            [at(t), tick],
          ],
          { weight: 1 },
        ),
        place(
          note(text, { quiet: true, mono: true, align: "middle" }),
          at(t) + unit,
          px(17),
        ),
      ];
    }),
  );
}

/**
 * Amounts to compare, all measured from zero. A bar is flat where it starts and
 * round only where it ends, so nobody takes it for a piece of data.
 */
export function bars(
  data: readonly {
    value: number;
    /** What to write at the end of the bar. */
    text: string;
    name?: string;
    paint?: Paint;
  }[],
  { length, thick = 0.62 }: { length: number; thick?: number },
): Group {
  const most = Math.max(...data.map((b) => b.value));
  const names = data.map((b) =>
    b.name ? note(b.name, { quiet: true }) : null,
  );
  const drawn = data.map((b) => {
    const w = Math.max(px(2), (b.value / most) * length);
    const [x, y, r] = [w / 2, thick / 2, Math.min(0.17, w / 2.2)];
    const bar = record("", {
      w,
      d: thick,
      paint: b.paint ?? "record",
      points: corners([
        [-x, -y, 0.03],
        [x, -y, r],
        [x, y, r],
        [-x, y, 0.03],
      ]),
    });
    return row([bar, note(b.text, { mono: true })], { gap: px(9) });
  });
  return onPhone() || !names.some(Boolean)
    ? column(
        drawn.map((g, i) => (names[i] ? over(g, names[i], 6) : g)),
        { gap: 0.3 },
      )
    : grid(
        drawn.map((g, i) => [names[i]!, g]),
        { gap: [0.4, 0.22] },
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
  return group([...glass.items, ...(part > 0 ? inside.items : [])], [0, 0]);
}

/**
 * Who is ahead and who is behind on the same way: a track for each, and a place
 * on it. What is still to go is dashed. It leans, so the distance lies on the
 * ground.
 */
export function tracks(
  runners: readonly { at: number; name?: string; behind?: string }[],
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
        record("", {
          id: name,
          round: true,
          w,
          h,
          paint: "machine",
          x: at * step,
          y,
        }),
        ...(name
          ? [
              move(
                note(name, { align: "end" }),
                startX - px(14),
                startY + px(5),
              ),
            ]
          : []),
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

// ---- conversations

/** Who says what to whom, from the top down. */
export function conversation(
  people: readonly (readonly [g: Group, name?: string])[],
  messages: readonly {
    from: number;
    to: number;
    text?: string;
    paint?: Paint;
    dashed?: boolean;
  }[],
  { apart, step = 0.95 }: { apart: number; step?: number },
): Group {
  const heads = people.map(([g], i) => place(g, i * apart, 0));
  const above = Math.min(...heads.map((g) => g.box[1])) - px(15);
  const names = people.flatMap(([, name], i) =>
    name ? [place(note(name, { align: "middle" }), i * apart, above)] : [],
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
      ...(m.text
        ? [
            place(
              note(m.text, { align: "middle", weight: m.paint ? 500 : 400 }),
              ((m.from + m.to) / 2) * apart,
              y - px(12),
            ),
          ]
        : []),
    ];
  });
  return union(...heads, ...names, ...threads, ...said);
}

// ---- loops

/**
 * Steps that start again after the last one, clockwise from the left. The point
 * of each arrow touches the end of the next.
 */
export function ring(
  steps: readonly { words?: readonly string[]; paint?: Paint }[],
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
      if (!words) return arrow;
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

// ---- marks on a picture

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
