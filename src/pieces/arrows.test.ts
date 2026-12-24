import { describe, expect, it } from "vitest";
import { routed } from "./draw";
import { ring } from "./patterns";
import {
  link,
  on,
  place,
  record,
  request,
  union,
  type Item,
  type Link,
  type Piece,
  type Point,
  type Side,
} from "./scene";
import { shapes, usual, type Shape } from "./shapes";
import { cases, fromBorder, fromLine, itemsOf } from "./testing";

const isPiece = (i: Item): i is Piece => i.kind === "piece";
const isLink = (i: Item): i is Link => i.kind === "link";
/** A tray, a page or a machine that other pieces lie on. */
const carries = (p: Piece, pieces: readonly Piece[]): boolean =>
  pieces.some(
    (q) =>
      q !== p &&
      q.z >= p.z + p.h - 1e-6 &&
      Math.abs(q.x - p.x) + q.w / 2 <= p.w / 2 + 1e-6 &&
      Math.abs(q.y - p.y) + q.d / 2 <= p.d / 2 + 1e-6,
  );
const name = (l: Link) => `${l.from ?? "a line"} to ${l.to ?? "its end"}`;
/** Points along both sides of an arrowhead, with `unit` pixels in a record. */
function headOf(points: readonly Point[], unit: number): Point[] {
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

describe.each(cases)("lines in $id, $size", (c) => {
  const scenes = itemsOf(c).map(({ items, unit }) => {
    const pieces = items.filter(isPiece).filter((p) => !p.under && !p.bare);
    return {
      unit,
      links: items.filter(isLink).filter((l) => l.points.length > 1),
      grounds: [...pieces, ...items.filter((i) => i.kind === "area")],
      solid: pieces.filter((p) => !carries(p, pieces)),
    };
  });

  it("start and end on a border, and touch it", () => {
    for (const { unit, links, grounds } of scenes)
      for (const l of links.filter((l) => l.from && l.to))
        for (const end of [l.points[0]!, l.points[l.points.length - 1]!]) {
          const near = Math.min(
            ...grounds.map((p) => Math.abs(fromBorder(p, end))),
          );
          // Half of the border and half of the line, in pixels.
          const touching = (1 + l.weight) / 2;
          expect(Math.abs(near * unit - touching), name(l)).toBeLessThan(0.25);
        }
  });

  it("point at something, and touch it", () => {
    for (const { unit, links, grounds } of scenes)
      for (const l of links.filter((l) => l.arrow)) {
        const tip = l.points[l.points.length - 1]!;
        const gaps = [
          ...grounds.map((p) => fromBorder(p, tip) * unit - (1 + l.weight) / 2),
          ...links
            .filter((other) => other !== l)
            .flatMap((other) =>
              other.points
                .slice(1)
                .map(
                  (b, i) =>
                    fromLine(tip, other.points[i]!, b) * unit -
                    (other.weight + l.weight) / 2,
                ),
            ),
        ];
        expect(Math.min(...gaps.map(Math.abs)), name(l)).toBeLessThan(0.25);
      }
  });

  it("stop at the first border they meet, such as a tray's", () => {
    for (const { links, grounds } of scenes)
      for (const l of links.filter((l) => l.from && l.to))
        for (const p of grounds) {
          const [start, end] = [l.points[0]!, l.points[l.points.length - 1]!];
          expect(fromBorder(p, end) > 0, name(l)).toBe(
            fromBorder(p, start) > 0,
          );
        }
  });

  it("never go inside a piece", () => {
    for (const { unit, links, solid } of scenes)
      for (const l of links.filter((l) => !l.over)) {
        const points = along(l.points);
        if (l.arrow) points.push(...headOf(l.points, unit));
        // A plain line may run along a border, as an axis does below its bars.
        const least = l.arrow || l.from ? 0.4 : -0.1;
        for (const p of solid)
          for (const q of points)
            expect(
              fromBorder(p, q) * unit,
              `${name(l)}, and ${p.id ?? p.text ?? p.shape ?? "a piece"}`,
            ).toBeGreaterThan(least);
      }
  });
});

const flat = { view: "flat", width: 644, unit: 44 } as const;

describe("an arrow", () => {
  const away = { left: [-6, 0], right: [6, 0], top: [0, -6], bottom: [0, 6] };
  const opposite = {
    left: "right",
    right: "left",
    top: "bottom",
    bottom: "top",
  } as const;
  const sides = Object.keys(away) as Side[];
  const all = [undefined, ...(Object.keys(shapes) as Shape[])];
  it.each(all)("touches a piece from every side, when it is a %s", (shape) => {
    for (const enter of sides)
      for (const aside of [-0.3, -0.12, 0, 0.12, 0.3]) {
        const scene = on(flat, () =>
          union(
            place(
              request("", { id: "from" }),
              away[enter][0]!,
              away[enter][1]!,
            ),
            record("", { id: "to", ...(shape && { shape, ...usual[shape] }) }),
            link("from", "to", { exit: opposite[enter], enter, aside }),
          ),
        );
        const { items } = routed(scene, flat.unit);
        const to = items.filter(isPiece).find((p) => p.id === "to")!;
        const gaps = headOf(items.filter(isLink)[0]!.points, flat.unit).map(
          (q) => fromBorder(to, q) * flat.unit,
        );
        // Half of the border and half of the line: it touches, and goes no farther.
        expect(Math.min(...gaps), `${enter}, ${aside}`).toBeGreaterThan(1.1);
        expect(Math.min(...gaps), `${enter}, ${aside}`).toBeLessThan(1.6);
      }
  });
});

describe("a loop", () => {
  it.each([3, 4, 5])(
    "of %i touches from each tip to the next tail",
    (count) => {
      const arrows = on(flat, () =>
        ring(Array.from({ length: count }, () => ({ words: ["Wait"] }))),
      ).items.filter(isPiece);
      arrows.forEach((arrow, i) => {
        const next = arrows[(i + 1) % count]!;
        const gap = Math.min(
          ...arrow.points!.map(([x, y]) =>
            fromBorder(next, [arrow.x + x, arrow.y + y]),
          ),
        );
        // Half of each border.
        expect(Math.abs(gap * flat.unit - 1)).toBeLessThan(0.25);
      });
    },
  );
});
