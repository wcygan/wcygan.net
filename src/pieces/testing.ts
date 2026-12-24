/** What the tests share: every picture there is, and what each must be. */
import { describe, expect, it } from "vitest";
import { arrows, pictures, things, type Kind } from "./catalog";
import { fit, printSize, routed, type Fitted } from "./draw";
import {
  bars,
  bracket,
  captioned,
  conversation,
  ring,
  tracks,
} from "./patterns";
import {
  area,
  boxOf,
  cloud,
  column,
  link,
  list,
  machine,
  on,
  onPhone,
  person,
  phone,
  px,
  reach,
  robot,
  row,
  screen,
  seen,
  union,
  type Area,
  type Box,
  type Item,
  type Label,
  type Link,
  type Piece,
  type Point,
  type Scene,
} from "./scene";
import { outlineOf } from "./shapes";
import { textWidth } from "./text";
import { column as page, space, type, type View } from "./tokens";

/** What a post makes of them: with names, and with arrows from outside. */
const inPosts: Readonly<Record<string, Kind["scene"]>> = {
  "Talk with words": () => {
    const say = (long: string, short: string) => (onPhone() ? short : long);
    return conversation(
      [
        [robot(), "Model"],
        [machine("", { w: 1.3 }), "Your code"],
        [screen("ls", { w: 1.4, name: false }), "Tool"],
      ],
      [
        { from: 1, to: 0, text: say("Which files are in src?", "a question") },
        { from: 0, to: 1, text: 'list("src")', paint: "follow" },
        { from: 1, to: 2, text: "run it", dashed: true },
      ],
      { apart: px(onPhone() ? 134 : 236), step: px(41) },
    );
  },
  "Loop with words": () =>
    ring([
      { words: ["Look"] },
      { words: ["Compare"] },
      { words: ["Correct", "one thing"], paint: "follow" },
    ]),
  "Bars with names": () =>
    bars(
      [
        { name: "Full scan", value: 1_000_000, text: "1,000,000" },
        { name: "One index", value: 20_087, text: "20,087" },
        { name: "Both", value: 24, text: "24", paint: "follow" },
      ],
      { length: onPhone() ? px(255) : px(420) },
    ),
  "Track with names": () =>
    tracks(
      [
        { name: "First", at: 6 },
        { name: "Second", at: 3, behind: "3 behind" },
      ],
      { of: 6 },
    ),
  "Shapes with names": () =>
    captioned([
      [person(), "You"],
      [phone(), "Phone"],
      [cloud(), "Cloudflare"],
    ]),
  "List with a bracket": () => {
    const all = list([1, 2, { id: "a", text: "3" }, { id: "b", text: "4" }]);
    const [from, , to, bottom] = reach(all, "a", "b");
    return union(all, bracket(from, to, bottom + 0.4, "not stored yet"));
  },
  "Arrow to a list": () => {
    const all = list([1, 2, { id: "to", text: "3" }]);
    return union(
      column([machine("", { id: "from" }), all], { gap: space.link }),
      link("from", "to"),
      link("to", "from", { aside: 0.4, exit: "top", enter: "right" }),
    );
  },
  "Arrow to an area": () =>
    union(
      row(
        [
          person({ id: "from" }),
          area(row([machine("", { id: "to" }), machine()], { gap: 0.8 })),
        ],
        { gap: space.link },
      ),
      link("from", "to"),
    ),
};

export interface Case {
  id: string;
  size: "wide" | "narrow" | "small";
  /** The moments of one picture, or the scenes it can change to. */
  scenes: readonly Scene[];
  view?: View;
  largest?: number;
}
const widths = { ...page, small: 156 } as const;
const every = (
  scenes: Readonly<Record<string, Kind["scene"]>>,
): [string, Kind][] =>
  Object.entries(scenes).map(([id, scene]) => [id, { scene, label: id }]);
const at = (list: readonly [string, Kind][], ...sizes: Case["size"][]) =>
  list.flatMap(([id, { scene, view }]) =>
    sizes.map((size): Case => ({ id, size, scenes: [scene], view })),
  );
/** Everything, at each width where a reader can meet it. */
export const cases: readonly Case[] = [
  ...at([...Object.entries(pictures), ...every(arrows)], "wide", "small"),
  ...at([...Object.entries(pictures), ...every(inPosts)], "narrow"),
  ...at(every(inPosts), "wide"),
  ...Object.entries(things).flatMap(([id, make]) =>
    (["flat", "tilted"] as const).map(
      (view): Case => ({
        id: `${id}, ${view}`,
        size: "small",
        scenes: [() => make()],
        view,
      }),
    ),
  ),
];
/** One case, laid out and drawn as it is on the page. */
export const lay = (c: Case): Fitted =>
  fit(c.scenes, {
    view: c.view,
    width: widths[c.size],
    largest: c.largest,
    key: "t",
  });
export interface Moment {
  pieces: readonly Piece[];
  labels: readonly Label[];
  links: readonly Link[];
  areas: readonly Area[];
}
/** What each scene of a case holds, with the way every line takes. */
function momentsOf(c: Case, { groups, unit }: Fitted) {
  const sheet = { view: c.view ?? "flat", width: widths[c.size], unit };
  return (check: (moment: Moment) => void) =>
    groups.forEach((group) =>
      on(sheet, () => {
        const { items } = routed(group, unit);
        const only = <K extends Item["kind"]>(kind: K) =>
          items.filter((i): i is Extract<Item, { kind: K }> => i.kind === kind);
        check({
          pieces: only("piece"),
          labels: only("label"),
          links: only("link"),
          areas: only("area"),
        });
      }),
    );
}

/** Whether a point is inside an outline. */
export const holds = (points: readonly Point[], [x, y]: Point): boolean =>
  points.reduce((inside, [ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    const crossed = ay > y !== by > y;
    return crossed && x < ((bx - ax) * (y - ay)) / (by - ay) + ax
      ? !inside
      : inside;
  }, false);
/** How far a point is from a straight line between two others. */
export function fromLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const k = Math.max(0, Math.min(1, t));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
}
/** How far a point is from the border of a piece. Inside, it is less than zero. */
export function fromBorder(p: Piece | Area, [px, py]: Point): number {
  const at: Point = [px - p.x, py - p.y];
  const corners =
    p.kind === "piece" ? (p.points ?? outlineOf(p.shape, p.w, p.d)) : null;
  if (!corners) {
    // A rounded square, measured from the middle of its nearest corner.
    const [x, y] = [
      Math.abs(at[0]) - p.w / 2 + p.r,
      Math.abs(at[1]) - p.d / 2 + p.r,
    ];
    const beyond = Math.hypot(Math.max(x, 0), Math.max(y, 0));
    return beyond + Math.min(Math.max(x, y), 0) - p.r;
  }
  const near = Math.min(
    ...corners.map((a, i) =>
      fromLine(at, a, corners[(i + 1) % corners.length]!),
    ),
  );
  return holds(corners, at) ? -near : near;
}

// ---- the checks

const overlap = (a: Box, b: Box, room: number): boolean =>
  a[0] < b[2] - room &&
  b[0] < a[2] - room &&
  a[1] < b[3] - room &&
  b[1] < a[3] - room;

/** Whether a straight line passes through a box. */
const crosses = ([x0, y0]: Point, [x1, y1]: Point, box: Box): boolean => {
  let [from, to] = [0, 1];
  for (const [p, q] of [
    [x0 - x1, x0 - box[0]],
    [x1 - x0, box[2] - x0],
    [y0 - y1, y0 - box[1]],
    [y1 - y0, box[3] - y0],
  ] as const) {
    if (p === 0 && q < 0) return false;
    if (p < 0) from = Math.max(from, q / p);
    if (p > 0) to = Math.min(to, q / p);
  }
  return from < to;
};

/** Words that can be read, and pieces that fit the page. */
export const checkLayout = (all: readonly Case[]): void =>
  describe.each(all)("$id, $size", (c) => {
    const fitted = lay(c);
    const { unit } = fitted;
    const tilted = c.view === "tilted";
    const eachMoment = momentsOf(c, fitted);

    it("fits the column", () => {
      expect(fitted.width).toBeLessThanOrEqual(widths[c.size] + 1);
    });

    it("keeps words apart from each other and from the pieces", () => {
      eachMoment(({ labels, pieces }) => {
        const solid = pieces.filter(
          (p) => p.paint !== "board" && p.opacity > 0.1,
        );
        labels.forEach((label, i) => {
          const box = boxOf(label)!;
          for (const other of labels.slice(i + 1))
            expect(
              overlap(box, boxOf(other)!, 1 / unit),
              `"${label.lines}" and "${other.lines}"`,
            ).toBe(false);
          for (const p of solid)
            expect(
              overlap(box, boxOf(p)!, 2 / unit),
              `"${label.lines}" and ${p.id ?? p.text ?? p.paint}`,
            ).toBe(false);
        });
      });
    });

    it("runs no line through words", () => {
      eachMoment(({ labels, links }) => {
        for (const label of labels) {
          const [x0, y0, x1, y1] = boxOf(label)!;
          const box: Box = [
            x0 + 1 / unit,
            y0 + 3 / unit,
            x1 - 1 / unit,
            y1 - 3 / unit,
          ];
          for (const l of links)
            l.points.slice(1).forEach((q, i) => {
              const p = l.points[i]!;
              expect(
                crosses(seen(p[0], p[1]), seen(q[0], q[1]), box),
                `"${label.lines}" and the line ${nameOf(l)}`,
              ).toBe(false);
            });
        }
      });
    });

    it("prints nothing smaller than the smallest text size", () => {
      eachMoment(({ labels, pieces }) => {
        for (const l of labels) expect(l.size).toBeGreaterThanOrEqual(12);
        for (const p of pieces)
          if (p.text)
            expect(
              printSize(p.text, p.w * unit, p.name),
              p.text,
            ).toBeGreaterThanOrEqual(type.smallest);
      });
    });

    it.skipIf(tilted)("leaves room around the text on a piece", () => {
      eachMoment(({ pieces }) => {
        for (const p of pieces) {
          if (!p.text) continue;
          expect(p.d * unit, p.text).toBeGreaterThanOrEqual(24);
          if (!p.name) continue;
          const room = p.w * unit;
          const words = textWidth(p.text, printSize(p.text, room, true), {
            weight: 600,
          });
          expect((room - words) / 2, p.text).toBeGreaterThanOrEqual(5.5);
        }
      });
    });

    it.runIf(tilted)("prints nothing on a tilted piece", () => {
      eachMoment(({ pieces }) => {
        for (const p of pieces) expect(p.text).toBeFalsy();
      });
    });

    it("stays small enough to send with the page", () => {
      for (const d of fitted.drawings)
        expect(d.svg.length).toBeLessThan(20 * 1024);
    });
  });

/** A tray, a page or a machine that other pieces lie on. */
const carries = (p: Piece, pieces: readonly Piece[]): boolean =>
  pieces.some(
    (q) =>
      q !== p &&
      q.z >= p.z + p.h - 1e-6 &&
      Math.abs(q.x - p.x) + q.w / 2 <= p.w / 2 + 1e-6 &&
      Math.abs(q.y - p.y) + q.d / 2 <= p.d / 2 + 1e-6,
  );
const nameOf = (l: Link) => `${l.from ?? "a line"} to ${l.to ?? "its end"}`;
/** Points along both sides of an arrowhead, with `unit` pixels in a record. */
export function headOf(points: readonly Point[], unit: number): Point[] {
  const [tip, before] = [...points].reverse() as [Point, Point];
  const long = Math.hypot(tip[0] - before[0], tip[1] - before[1]);
  const [dx, dy] = [(before[0] - tip[0]) / long, (before[1] - tip[1]) / long];
  return [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => {
    // It reaches 7 pixels back and 3.5 to each side.
    const [back, side] = [(Math.abs(k) * 7) / unit, (k * 3.5) / unit];
    return [tip[0] + dx * back - dy * side, tip[1] + dy * back + dx * side];
  });
}
/** The points of a line, close together. */
const along = (points: readonly Point[]): Point[] =>
  points.slice(1).flatMap(([bx, by], i) => {
    const [ax, ay] = points[i]!;
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.05) || 1;
    return Array.from(
      { length: steps + 1 },
      (_, k): Point => [
        ax + ((bx - ax) * k) / steps,
        ay + ((by - ay) * k) / steps,
      ],
    );
  });

/** Lines that go from border to border, and through nothing. */
export const checkLines = (all: readonly Case[]): void =>
  describe.each(all)("lines in $id, $size", (c) => {
    const fitted = lay(c);
    const { unit } = fitted;
    const eachMoment = momentsOf(c, fitted);

    it("start and end on a border, and touch it", () => {
      eachMoment(({ links, pieces, areas }) => {
        for (const l of links.filter((l) => l.from && l.to))
          for (const end of [l.points[0]!, l.points.at(-1)!]) {
            const near = Math.min(
              ...[...pieces, ...areas].map((p) => Math.abs(fromBorder(p, end))),
            );
            // The round end of the line takes up the rest, in pixels.
            const touching = l.weight / 2;
            expect(Math.abs(near * unit - touching), nameOf(l)).toBeLessThan(
              0.25,
            );
          }
      });
    });

    it("point at something, and touch it", () => {
      eachMoment(({ links, pieces, areas }) => {
        for (const l of links.filter((l) => l.arrow)) {
          const tip = l.points.at(-1)!;
          const gaps = [
            ...[...pieces, ...areas].map(
              (p) => fromBorder(p, tip) * unit - l.weight / 2,
            ),
            ...links
              .filter((other) => other !== l)
              .flatMap((other) =>
                other.points
                  .slice(1)
                  .map(
                    (b, i) =>
                      fromLine(tip, other.points[i]!, b) * unit - l.weight / 2,
                  ),
              ),
          ];
          expect(Math.min(...gaps.map(Math.abs)), nameOf(l)).toBeLessThan(0.25);
        }
      });
    });

    it("stop at the first border they meet, such as a tray's", () => {
      eachMoment(({ links, pieces, areas }) => {
        for (const l of links.filter((l) => l.from && l.to))
          for (const p of [...pieces, ...areas])
            expect(fromBorder(p, l.points.at(-1)!) > 0, nameOf(l)).toBe(
              fromBorder(p, l.points[0]!) > 0,
            );
      });
    });

    it("never go inside a piece", () => {
      eachMoment(({ links, pieces }) => {
        const solid = pieces.filter((p) => !carries(p, pieces));
        for (const l of links.filter((l) => !l.over)) {
          const points = along(l.points);
          if (l.arrow) points.push(...headOf(l.points, unit));
          // A plain line may run along a border, as an axis does below its bars.
          const least = l.arrow || l.from ? 0.4 : -0.1;
          for (const p of solid)
            for (const q of points)
              expect(
                fromBorder(p, q) * unit,
                `${nameOf(l)}, and ${p.id ?? p.text ?? p.shape ?? "a piece"}`,
              ).toBeGreaterThan(least);
        }
      });
    });
  });
