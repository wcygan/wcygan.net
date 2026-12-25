import { describe, expect, it } from "vitest";
import { routed } from "./draw";
import { things } from "./catalog";
import { ring } from "./patterns";
import {
  link,
  machine,
  on,
  place,
  record,
  request,
  row,
  union,
  type Item,
  type Link,
  type Piece,
  type Side,
} from "./scene";
import { shapes, usual, type Shape } from "./shapes";
import { fromBorder, headOf } from "./testing";
import { space } from "./tokens";

const isPiece = (i: Item): i is Piece => i.kind === "piece";
const isLink = (i: Item): i is Link => i.kind === "link";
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
        // Half of the line: it touches the border, and goes no farther.
        expect(Math.min(...gaps), `${enter}, ${aside}`).toBeGreaterThan(0.6);
        expect(Math.min(...gaps), `${enter}, ${aside}`).toBeLessThan(1.1);
      }
  });

  it("turns halfway between its start and its own head", () => {
    const scene = on(flat, () =>
      union(
        record("", { id: "from" }),
        place(record("", { id: "to" }), 2, 1 + space.link),
        link("from", "to", { exit: "bottom", enter: "top" }),
      ),
    );
    const [start, turn, , tip] = routed(scene, flat.unit).items.filter(
      isLink,
    )[0]!.points;
    const [before, after] = [turn![1] - start![1], tip![1] - turn![1]];
    // The head is 7 pixels long.
    expect((after - before) * flat.unit).toBeCloseTo(7);
  });
});

describe("neighbors in a row", () => {
  it.each(Object.entries(things))(
    "are level, so an arrow from a %s points at the corner of a machine",
    (_, thing) => {
      const scene = on(flat, () =>
        union(
          row([thing({ id: "from" }), machine("", { id: "to" })], { gap: 1 }),
          link("from", "to"),
        ),
      );
      const { items } = routed(scene, flat.unit);
      const to = items.filter(isPiece).find((p) => p.id === "to")!;
      const [start, ...rest] = items.filter(isLink)[0]!.points;
      const tip = rest.at(-1)!;
      expect(Math.abs(start![1] - tip[1]) * flat.unit).toBeLessThan(0.01);
      expect(Math.abs(tip[1] - to.y) * flat.unit).toBeLessThan(1);
    },
  );
});

describe("a loop", () => {
  it.each([3, 4, 5])(
    "of %i touches from each tip to the next tail",
    (count) => {
      const arrows = on(flat, () =>
        ring(Array.from({ length: count }, () => ({}))),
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
