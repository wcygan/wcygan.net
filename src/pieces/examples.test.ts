import { describe, expect, it } from "vitest";
import { printSize, routed } from "./draw";
import { examples } from "./examples";
import { givesUp } from "./examples/what-if";
import {
  boxOf,
  on,
  seen,
  type Box,
  type Label,
  type Link,
  type Piece,
  type Point,
} from "./scene";
import { cases, lay } from "./testing";
import { textWidth } from "./text";
import { column, type } from "./tokens";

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

describe.each(cases)("$id, $size", (c) => {
  const width = column[c.size];
  const view = c.example.view ?? "flat";
  const fitted = lay(c);
  const eachScene = (
    check: (
      labels: Label[],
      pieces: Piece[],
      unit: number,
      links: Link[],
    ) => void,
  ) =>
    fitted.groups.forEach((group) =>
      on({ view, width, unit: fitted.unit }, () =>
        check(
          group.items.filter((i): i is Label => i.kind === "label"),
          group.items.filter((i): i is Piece => i.kind === "piece"),
          fitted.unit,
          routed(group, fitted.unit).items.filter(
            (i): i is Link => i.kind === "link",
          ),
        ),
      ),
    );

  it("fits the column", () => {
    expect(fitted.width).toBeLessThanOrEqual(width + 1);
  });

  it("keeps words apart from each other and from the pieces", () => {
    eachScene((labels, pieces, unit) => {
      const solid = pieces.filter(
        (p) => !p.under && p.paint !== "board" && p.opacity > 0.1,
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
    eachScene((labels, _, unit, links) => {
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
              `"${label.lines}" and the line ${l.from ?? ""} to ${l.to ?? ""}`,
            ).toBe(false);
          });
      }
    });
  });

  it("prints nothing smaller than the smallest text size", () => {
    eachScene((labels, pieces, unit) => {
      for (const l of labels) expect(l.size).toBeGreaterThanOrEqual(12);
      for (const p of pieces) {
        const texts = p.cells ?? (p.text ? [{ text: p.text, w: p.w }] : []);
        for (const t of texts)
          expect(
            printSize(t.text, t.w * unit, p.name),
            t.text,
          ).toBeGreaterThanOrEqual(type.smallest);
      }
    });
  });

  it("leaves room around a name on its piece", () => {
    if (view === "tilted") return;
    eachScene((_, pieces, unit) => {
      for (const p of pieces.filter((p) => p.name && p.text)) {
        const room = p.w * unit;
        const words = textWidth(p.text!, printSize(p.text!, room, true), {
          weight: 600,
        });
        expect((room - words) / 2, p.text).toBeGreaterThanOrEqual(5.5);
      }
    });
  });

  it("makes every piece taller than the text on it", () => {
    if (view === "tilted") return;
    eachScene((_, pieces, unit) => {
      for (const p of pieces.filter((p) => p.text || p.cells))
        expect(p.d * unit, p.text).toBeGreaterThanOrEqual(24);
    });
  });

  it("prints nothing on a tilted piece", () => {
    if (view === "flat") return;
    eachScene((_, pieces) => {
      for (const p of pieces) expect(p.text || p.cells).toBeFalsy();
    });
  });

  it("stays small enough to send with the page", () => {
    for (const d of fitted.drawings)
      expect(d.svg.length).toBeLessThan(20 * 1024);
  });
});

describe("waiting for a heartbeat", () => {
  it("raises a false alarm when the limit is shorter than a slow heartbeat", () => {
    expect(givesUp(150)).toEqual({ heard: 100, at: 250, wrong: true });
  });
  it("counts from the last heartbeat otherwise", () => {
    expect(givesUp(300)).toEqual({ heard: 400, at: 700, wrong: false });
  });
});

describe("words for people who cannot see the picture", () => {
  it.each(Object.entries(examples))("describes %s", (_, example) => {
    expect(example.label.length).toBeGreaterThan(30);
    expect(example.label).toMatch(/[.”]$/);
  });
});
