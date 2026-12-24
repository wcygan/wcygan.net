/**
 * Movement is worked out, not written: describe two moments, and the pieces
 * with an id travel from where they were to where they are. Everything else
 * that differs fades. A picture moves once and then stays put.
 */
import type { Group, Item, Piece, Point } from "./scene";
import { motion } from "./tokens";

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = {
  /** For something that arrives: quick, then gentle. */
  out: (t: number) => 1 - (1 - t) ** 3,
  /** For something that travels. */
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
};
/** How far a piece falls onto its place, in records. */
const FALL = 0.7;

const sameKey = (item: Item): string =>
  item.id ? `${item.kind}:${item.id}` : JSON.stringify(item);

function travel(a: Item, b: Item, t: number): Item {
  if (a.kind === "piece" && b.kind === "piece") {
    if (!!a.missing !== !!b.missing) return t < 0.5 ? a : b;
    const moved: Piece = { ...b };
    for (const k of ["x", "y", "z", "w", "d", "h", "r", "opacity"] as const)
      moved[k] = mix(a[k], b[k], t);
    if (a.paint !== b.paint && t < 1)
      moved.turning = { from: a.paint, done: t };
    if (a.text !== b.text && t < 0.5) moved.text = a.text;
    return moved;
  }
  if (a.kind === "label" && b.kind === "label")
    return {
      ...(t < 0.5 ? a : b),
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      opacity: mix(a.opacity, b.opacity, t),
    };
  if (a.kind === "area" && b.kind === "area")
    return {
      ...b,
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      w: mix(a.w, b.w, t),
      d: mix(a.d, b.d, t),
    };
  if (
    a.kind === "link" &&
    b.kind === "link" &&
    a.points.length === b.points.length
  )
    return {
      ...b,
      points: b.points.map((q, i): Point => {
        const p = a.points[i]!;
        return [mix(p[0], q[0], t), mix(p[1], q[1], t)];
      }),
      opacity: mix(a.opacity, b.opacity, t),
    };
  return t < 0.5 ? a : b;
}

/** How long it takes to get from one moment to the next, in milliseconds. */
export function lasts(from: Group, to: Group): number {
  const before = new Set(from.items.map(sameKey));
  const arriving = to.items.filter(
    (i) => i.kind === "piece" && !before.has(sameKey(i)),
  ).length;
  return motion.move + Math.min(arriving, 8) * motion.stagger;
}

/** The scene part way between two moments. `time` is in milliseconds. */
export function between(from: Group, to: Group, time: number): Group {
  const before = new Map(from.items.map((i) => [sameKey(i), i]));
  const after = new Set(to.items.map(sameKey));
  const along = (delay: number) =>
    Math.min(1, Math.max(0, (time - delay) / motion.move));
  let arrived = 0;
  const now = to.items.map((item): Item => {
    const old = before.get(sameKey(item));
    if (old) return item.id ? travel(old, item, ease.inOut(along(0))) : item;
    const delay =
      item.kind === "piece" ? Math.min(arrived++, 8) * motion.stagger : 0;
    const t = ease.out(along(delay));
    return item.kind === "piece"
      ? { ...item, z: item.z + FALL * (1 - t), opacity: item.opacity * t }
      : { ...item, opacity: item.opacity * t };
  });
  const gone = from.items
    .filter((i) => !after.has(sameKey(i)))
    .map((i): Item => ({ ...i, opacity: i.opacity * (1 - along(0) ** 0.5) }));
  return { ...to, items: [...gone, ...now] };
}
