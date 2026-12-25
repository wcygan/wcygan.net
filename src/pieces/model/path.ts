/** A place on something flat, in millimeters. */
export type Point = readonly [x: number, y: number];
/** A place on the desk, in millimeters: to the right, up, and toward the reader. */
export type Vector = readonly [x: number, y: number, z: number];

const far = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(...a.map((v, i) => v - b[i]!));

/** Rounds the corners of a line, on something flat or in space. */
export function fillet(
  corners: readonly (readonly number[])[],
  radius: number,
  { closed = false }: { closed?: boolean } = {},
): number[][] {
  const count = corners.length;
  return corners.flatMap((corner, i) => {
    if (!closed && (i === 0 || i === count - 1)) return [[...corner]];
    const before = corners[(i + count - 1) % count]!;
    const after = corners[(i + 1) % count]!;
    const [long, next] = [far(before, corner), far(after, corner)];
    if (!long || !next) return [];
    const a = corner.map((v, k) => (before[k]! - v) / long);
    const b = corner.map((v, k) => (after[k]! - v) / next);
    const cosine = a.reduce((sum, v, k) => sum + v * b[k]!, 0);
    const half = Math.acos(Math.max(-1, Math.min(1, cosine))) / 2;
    // Nothing to round where the line goes straight on, or comes straight back.
    if (half > 1.565 || half < 0.005) return [[...corner]];
    const back = Math.min(radius / Math.tan(half), long * 0.499, next * 0.499);
    const fits = back * Math.tan(half);
    const turn = Math.PI - 2 * half;
    const steps = Math.max(
      2,
      Math.ceil(turn / Math.max(0.12, Math.min(0.5, 0.75 / Math.sqrt(fits)))),
    );
    const middle = corner.map(
      (v, k) => v + ((a[k]! + b[k]!) / (2 * Math.cos(half))) * (back / Math.cos(half)), // prettier-ignore
    );
    const [from, to] = [a, b].map((way) =>
      corner.map((v, k) => v + way[k]! * back - middle[k]!),
    ) as [number[], number[]];
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const [p, q] = [
        Math.sin((1 - t) * turn) / Math.sin(turn),
        Math.sin(t * turn) / Math.sin(turn),
      ];
      return middle.map((v, j) => v + from[j]! * p + to[j]! * q);
    });
  });
}

/**
 * A line that something moves along: a rail, a groove, a string. Draw it with
 * `tube(path.points, 2)`, and ask where something on it is.
 */
export class Path {
  readonly points: readonly Vector[];
  /** How long it is. */
  readonly long: number;
  readonly #starts: number[] = [0];

  /** `bend` rounds its corners. */
  constructor(corners: readonly Vector[], bend = 0) {
    this.points = (bend ? fillet(corners, bend) : corners) as Vector[];
    this.points.slice(1).forEach((point, i) => {
      this.#starts.push(this.#starts[i]! + far(point, this.points[i]!));
    });
    this.long = this.#starts.at(-1)!;
  }
  #find(distance: number) {
    const d = Math.min(this.long, Math.max(0, distance));
    let i = this.#starts.findIndex((start) => start > d) - 1;
    if (i < 0) i = this.points.length - 2;
    const [from, to] = [this.points[i]!, this.points[i + 1]!];
    const long = this.#starts[i + 1]! - this.#starts[i]!;
    return { from, to, part: long ? (d - this.#starts[i]!) / long : 0, long };
  }
  /** The place that is so far along it. */
  at(distance: number): Vector {
    const { from, to, part } = this.#find(distance);
    return from.map((v, k) => v + (to[k]! - v) * part) as unknown as Vector;
  }
  /** Where it leads there, as a step of 1 mm. */
  way(distance: number): Vector {
    const { from, to, long } = this.#find(distance);
    return from.map((v, k) => (to[k]! - v) / (long || 1)) as unknown as Vector;
  }
}
