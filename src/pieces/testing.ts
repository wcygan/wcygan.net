/** What the tests share: every picture there is, and how to measure one. */
import { fit, routed, type Fitted } from "./draw";
import { examples, type Example } from "./examples";
import {
  machinesDown,
  requestTrips,
  shardKey,
  timeouts,
} from "./examples/what-if";
import { on, type Area, type Item, type Piece, type Point } from "./scene";
import { outlineOf } from "./shapes";
import { column } from "./tokens";

/** Every state a control can put a picture in is checked like any other. */
const states = { machinesDown, timeouts, shardKey, requestTrips };
const pictures: readonly (readonly [id: string, example: Example])[] = [
  ...Object.entries(examples),
  ...Object.entries(states).map(
    ([id, scene]) =>
      [id, { name: "", when: "", post: "", label: "", scene }] as const,
  ),
];

export interface Case {
  id: string;
  size: keyof typeof column;
  example: Example;
}
export const cases: readonly Case[] = pictures.flatMap(([id, example]) =>
  (["wide", "narrow"] as const).map((size) => ({ id, size, example })),
);
/** One case, laid out and drawn as it is on the page. */
export function lay({ example, size }: Case): Fitted {
  const { scene, view, largest } = example;
  return fit(typeof scene === "function" ? [scene] : scene, {
    view: view ?? "flat",
    width: column[size],
    largest,
    key: "t",
  });
}
/** The items of each moment, with the way every line takes. */
export function itemsOf(c: Case): { items: readonly Item[]; unit: number }[] {
  const { groups, unit } = lay(c);
  const surface = { view: c.example.view ?? "flat", width: column[c.size] };
  return groups.map((g) =>
    on({ ...surface, unit }, () => ({ items: routed(g, unit).items, unit })),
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
  const drawn = p.kind === "piece" ? p.points : undefined;
  const corners = drawn ?? outlineOf(p.shape, p.w, p.d);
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
