/** Tables, scattered places, and maps of slowly changing numbers. */
import { WIDE, digits, type Coder } from "./coder";

/** Rows of whole numbers. Every column is told in the way that suits it: as it is, as the change from the row above, or as the change of that change. */
export function rows(c: Coder, from?: number[][]): number[][] {
  const many = c.number(0, from?.length),
    width = c.number(0, from && (from[0]?.length ?? 0)),
    out: number[][] = Array.from({ length: many }, () =>
      new Array<number>(width).fill(0),
    );
  const cost = (list: number[]) =>
      list.reduce((sum, n) => sum + 2 * digits(n) + 1, 0),
    steps = (list: number[]) => list.map((n, i) => n - (i ? list[i - 1] : 0));
  for (let k = 0; k < width; k++) {
    let ways: number[][] = [];
    if (from) {
      const column = from.map((row) => row[k]),
        one = steps(column);
      ways = [column, one, steps(one)];
    }
    const way = c.number(
      1 * WIDE,
      from &&
        ways
          .map(cost)
          .reduce((best, n, i, all) => (n < all[best] ? i : best), 0),
    );
    let above = 0,
      change = 0,
      last = 0;
    for (let i = 0; i < many; i++) {
      const told = c.number(
        (2 + Math.min(k, 15) * 6 + Math.min(5, digits(last) >> 1)) * WIDE,
        from && ways[way][i],
      );
      last = told;
      change = way === 2 ? change + told : told;
      above = way ? above + change : told;
      out[i][k] = above;
    }
  }
  return out;
}

/** Places on a grid, in no order of their own: the area is halved again and again, and each time it is told how many lie in the first half. They come out in the order found; `each` hears of every one, with its number in `from`. */
export function scatter(
  c: Coder,
  each: (x: number, y: number, source: number) => void,
  from?: { width: number; height: number; places: [x: number, y: number][] },
) {
  const width = c.number(0, from?.width),
    height = c.number(0, from?.height),
    all = c.number(0, from?.places.length);
  const halve = (
    x: number,
    y: number,
    w: number,
    h: number,
    n: number,
    list?: number[],
  ) => {
    if (w === 1 && h === 1) {
      for (let i = 0; i < n; i++) each(x, y, list ? list[i] : -1);
      return;
    }
    const across = w >= h,
      half = (across ? w : h) >> 1,
      middle = (across ? x : y) + half,
      before = (i: number) => from!.places[i][across ? 0 : 1] < middle,
      a = list?.filter(before),
      b = list?.filter((i) => !before(i));
    let k = 0;
    if (n === 1)
      k = c.bit(1 * WIDE + digits(half), a && a.length === 1) ? 1 : 0;
    else if (n < 8)
      for (let bit = 2, s = 1; bit >= 0; bit--) {
        const yes = c.bit(
          1 * WIDE + 32 + n * 8 + s,
          a && ((a.length >> bit) & 1) === 1,
        )
          ? 1
          : 0;
        s = s * 2 + yes;
        k = k * 2 + yes;
      }
    else
      k =
        (n >> 1) +
        c.number(
          (2 + Math.min(14, digits(n))) * WIDE,
          a && a.length - (n >> 1),
        );
    if (k) {
      if (across) halve(x, y, half, h, k, a);
      else halve(x, y, w, half, k, a);
    }
    if (n - k) {
      if (across) halve(middle, y, w - half, h, n - k, b);
      else halve(x, middle, w, h - half, n - k, b);
    }
  };
  if (all)
    halve(
      0,
      0,
      width,
      height,
      all,
      from?.places.map((_, i) => i),
    );
}

/** A map of numbers from 0 to 255, where each is much like those beside it and above it. Where they are all the same, it tells how far that goes on instead of every single one. */
export function map(
  c: Coder,
  from?: { columns: number; data: Uint8Array },
): { columns: number; data: Uint8Array } {
  const columns = c.number(0, from?.columns),
    count = c.number(0, from && from.data.length / columns),
    out = new Uint8Array(columns * count),
    off = new Uint8Array(columns * count);
  for (let j = 0, k = 0; j < count; j++)
    for (let i = 0; i < columns; i++, k++) {
      const left = i ? out[k - 1] : j ? out[k - columns] : 128,
        above = j ? out[k - columns] : left,
        corner = i && j ? out[k - columns - 1] : above,
        next = j && i < columns - 1 ? out[k - columns + 1] : above;
      if (i && j && left === above && corner === above && next === above) {
        let end = i + 1;
        while (end < columns - 1 && out[k - columns + end - i + 1] === above)
          end++;
        let same = end - i;
        if (from) {
          same = 0;
          while (same < end - i && from.data[k + same] === above) same++;
        }
        const all = c.bit(81 * WIDE, from && same === end - i);
        if (!all) same = c.number(82 * WIDE, from && same);
        out.fill(above, k, k + same);
        i += same;
        k += same;
        if (all) {
          i--;
          k--;
          continue;
        }
      }
      // On a slope the three neighbours lie in one plane with this one; across an edge the nearer of them is the better guess.
      const low = Math.min(left, above),
        high = Math.max(left, above),
        guess =
          corner >= high ? low : corner <= low ? high : left + above - corner;
      const wrong = Math.min(
          4,
          (i ? off[k - 1] : 0) +
            (j ? off[k - columns] : 0) +
            (i && j ? off[k - columns - 1] : 0),
        ),
        rough =
          Math.abs(left - corner) +
          Math.abs(above - corner) +
          Math.abs(next - above);
      const miss = c.number(
        (1 +
          (guess > 192 || guess < 64 ? 20 : 0) +
          wrong * 4 +
          (rough === 0 ? 0 : rough < 3 ? 1 : rough < 9 ? 2 : 3)) *
          WIDE,
        from && from.data[k] - guess,
      );
      out[k] = guess + miss;
      off[k] = Math.min(255, Math.abs(miss));
    }
  return { columns, data: out };
}

/** One of a few choices, for many things in a row: told as how long ago it was last chosen. */
export function picks(
  c: Coder,
  many: number,
  from?: ArrayLike<number>,
): Uint8Array {
  const out = new Uint8Array(many),
    recent: number[] = [];
  let last = 0;
  for (let i = 0; i < many; i++) {
    const known = from ? recent.indexOf(from[i]) : 0,
      ago = c.number(
        Math.min(2, last) * WIDE,
        from && (known < 0 ? recent.length : known),
      ),
      pick =
        ago < recent.length
          ? recent.splice(ago, 1)[0]
          : c.number(3 * WIDE, from?.[i]);
    recent.unshift(pick);
    out[i] = pick;
    last = ago;
  }
  return out;
}
