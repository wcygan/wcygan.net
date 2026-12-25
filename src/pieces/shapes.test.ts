import { describe, expect, it } from "vitest";
import { printSize } from "./draw";
import {
  cloud,
  machine,
  on,
  record,
  screen,
  sheet,
  speech,
  ticket,
  type Piece,
  type Point,
} from "./scene";
import { clearOf, outlineOf, shapes, trail, usual, type Shape } from "./shapes";
import { cases, holds, lay } from "./testing";
import { textWidth } from "./text";
import { type, units } from "./tokens";

const names = Object.keys(shapes) as Shape[];
const outlined = names.filter((name) => shapes[name].outline);

/** Twice the area. It is positive when the points run clockwise on the page. */
const turning = (points: readonly Point[]): number =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]!;
    return sum + x * ny - nx * y;
  }, 0);
const drawn = cases.flatMap((c) => lay(c).groups);

describe("shapes", () => {
  it.each(names)("shows a %s in the catalog", (name) => {
    const shown = drawn.some(({ items }) =>
      items.some((i) => i.kind === "piece" && i.shape === name),
    );
    expect(shown).toBe(true);
  });

  it.each(outlined)("draws %s around its middle, clockwise", (name) => {
    const { w = 4, d = w } = usual[name];
    const points = outlineOf(name, w, d)!;
    expect(turning(points)).toBeGreaterThan(0);
    expect(holds(points, [0, d * 0.1])).toBe(true);
    const hole = shapes[name].hole?.(w, d);
    if (hole) expect(turning(hole)).toBeLessThan(0);
    // Only the tail of a bubble reaches further, toward whoever speaks.
    const below = name === "bubble" ? 0.31 : 0.001;
    for (const [x, y] of points) {
      expect(Math.abs(x)).toBeLessThanOrEqual(w / 2 + 0.001);
      expect(y).toBeGreaterThanOrEqual(-d / 2 - 0.001);
      expect(y).toBeLessThanOrEqual(d / 2 + below);
    }
  });

  it.each(Object.entries({ machine, cloud, screen, sheet, ticket, speech }))(
    "keeps every word inside a %s, however small",
    (_, make) => {
      for (const unit of units)
        for (const text of ["7", "v8", "Rex", "Oregon"]) {
          const p = on({ view: "flat", width: 644, unit }, () => make(text))
            .items[0] as Piece;
          // On anything smaller there is no room for words at all.
          const points = outlineOf(p.shape, p.w, p.d);
          if (!points || p.d * unit < 24) continue;
          const [left, right, above, below] = clearOf(p.shape);
          const size = printSize(text, (p.w - left - right) * unit, p.name);
          const words = { mono: !p.name, weight: p.name ? 600 : 500 };
          const half = textWidth(text, size, words) / 2 / unit;
          // Letters are about three quarters as tall as their size.
          const tall = (size * 0.375) / unit;
          const [x, y] = [(left - right) / 2, (above - below) / 2];
          for (const [dx, dy] of [
            [-half, -tall],
            [half, -tall],
            [half, tall],
            [-half, tall],
          ] as const)
            expect(holds(points, [x + dx, y + dy]), `${text}, ${unit}px`).toBe(
              true,
            );
        }
    },
  );

  it.each(["hexagon", "sheet", "ticket", "bubble"] as const)(
    "makes room for a long name on a %s",
    (shape) => {
      const flat = { view: "flat", width: 644, unit: 44 } as const;
      const text = "Payments reconciliation";
      const [p] = on(flat, () => record({ text, name: true }, { shape }))
        .items as Piece[];
      const [left, right] = clearOf(shape);
      const words = textWidth(text, type.value, { weight: 600 }) / flat.unit;
      const x = (left - right) / 2;
      const points = outlineOf(shape, p!.w, p!.d)!;
      expect(holds(points, [x - words / 2, 0.1])).toBe(true);
      expect(holds(points, [x + words / 2, 0.1])).toBe(true);
    },
  );

  it("bites a ticket only at its corners, or it looks like a puzzle piece", () => {
    for (const w of [1.25, 1.4, 6])
      for (const [x, y] of outlineOf("ticket", w, 1)!) {
        expect(Math.abs(x)).toBeGreaterThan(w / 2 - 0.25);
        expect(Math.abs(y)).toBeGreaterThan(0.25);
      }
  });

  it("writes an outline to a tenth of a pixel", () => {
    const points = outlineOf("cloud", 1.9, 1.22)!;
    const numbers = [
      ...trail(points, 44).matchAll(/-?(?:\d+\.\d+|\.\d+|\d+)/g),
    ].map(Number);
    expect(numbers).toHaveLength(points.length * 2);
    let [x, y] = [0, 0];
    points.forEach(([px, py], i) => {
      x += numbers[i * 2]!;
      y += numbers[i * 2 + 1]!;
      expect(Math.abs(x - px * 44)).toBeLessThan(0.06);
      expect(Math.abs(y - py * 44)).toBeLessThan(0.06);
    });
  });
});
