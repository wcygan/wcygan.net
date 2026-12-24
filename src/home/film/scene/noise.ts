import type { Pixels } from "../draw/painter";
import { mulberry } from "./kit";

/** Spreads numbers evenly from 0 to 1 and keeps their order from small to large. */
function even(from: Float32Array) {
  const n = from.length,
    /** They are counted in this many steps, which is more than a picture can show. */
    steps = 8192;
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i < n; i++) {
    if (from[i] < low) low = from[i];
    if (from[i] > high) high = from[i];
  }
  const step = new Uint16Array(n),
    /** How many are smaller than each step. */
    below = new Uint32Array(steps + 1),
    k = (steps - 1) / (high - low);
  for (let i = 0; i < n; i++) {
    const s = ((from[i] - low) * k) | 0;
    step[i] = s;
    below[s + 1]++;
  }
  for (let i = 1; i <= steps; i++) below[i] += below[i - 1];
  const to = new Float32Array(n);
  for (let i = 0; i < n; i++) to[i] = below[step[i]] / n;
  return to;
}

/** A net of threads around `cells` times `cells` uneven openings: 1 on the threads, less toward the middle of each opening. */
function net(size: number, cells: number, random: () => number) {
  const at = Float32Array.from({ length: 2 * cells * cells }, random),
    to = new Float32Array(size * size),
    // The middles of the openings that a place may lie between, across and down.
    near = new Float32Array(18);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * cells,
      j = v | 0;
    for (let x = 0, last = -1; x < size; x++) {
      const u = (x / size) * cells,
        i = u | 0;
      if (i !== last) {
        last = i;
        for (let n = 0; n < 9; n++) {
          const a = i - 1 + (n % 3),
            b = j - 1 + ((n / 3) | 0),
            k = 2 * (((b + cells) % cells) * cells + ((a + cells) % cells));
          near[2 * n] = a + at[k];
          near[2 * n + 1] = b + at[k + 1];
        }
      }
      let first = 81,
        second = 81;
      for (let n = 0; n < 18; n += 2) {
        const p = near[n] - u,
          q = near[n + 1] - v,
          d = p * p + q * q;
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
      to[y * size + x] = 1 - (Math.sqrt(second) - Math.sqrt(first));
    }
  }
  return to;
}

/** One tileable picture: soft blobs in red, the lace of foam in green, bubbles in blue, grain in alpha. */
export function makeNoise(size = 256): Pixels {
  const random = mulberry(11),
    height = new Float32Array(size * size),
    ease = (t: number) => t * t * (3 - 2 * t);
  for (
    let octave = 0, cells = 6, gain = 1;
    octave < 5;
    octave++, cells *= 2, gain *= 0.55
  ) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < size; y++) {
      const v = (y / size) * cells,
        j = v | 0,
        b = ease(v - j),
        here = j * cells,
        below = ((j + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells,
          i = u | 0,
          a = ease(u - i),
          i1 = i + 1 < cells ? i + 1 : 0,
          up = grid[here + i] + (grid[here + i1] - grid[here + i]) * a,
          down = grid[below + i] + (grid[below + i1] - grid[below + i]) * a;
        height[y * size + x] += gain * (up + (down - up) * b);
      }
    }
  }
  let low = Infinity,
    high = -Infinity;
  for (const h of height) {
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  const [wide, middle, fine] = [7, 17, 34].map((n) => net(size, n, random)),
    blob = (i: number) => (height[i] - low) / (high - low),
    // Some openings are filled with finer ones, and the blobs make some places denser than others.
    lace = even(
      wide.map((v, i) => v * 0.55 + middle[i] * 0.4 + blob(i) * 0.55),
    ),
    bubbles = even(middle.map((v, i) => v * 0.35 + fine[i] * 0.8)),
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < height.length; i++) {
    data[4 * i] = 255 * blob(i);
    data[4 * i + 1] = 255 * lace[i];
    data[4 * i + 2] = 255 * bubbles[i];
    data[4 * i + 3] = 255 * random();
  }
  return { width: size, height: size, data };
}
