import type { Pixels } from "../draw/painter";
import { mulberry } from "./kit";

/** One tileable picture: soft blobs in red, ripple slopes in green and blue, grain in alpha. */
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
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells,
          v = (y / size) * cells,
          i = u | 0,
          j = v | 0;
        const a = ease(u - i),
          b = ease(v - j),
          i1 = (i + 1) % cells,
          j1 = (j + 1) % cells;
        height[y * size + x] +=
          gain *
          ((grid[j * cells + i] * (1 - a) + grid[j * cells + i1] * a) *
            (1 - b) +
            (grid[j1 * cells + i] * (1 - a) + grid[j1 * cells + i1] * a) * b);
      }
  }
  let low = Infinity,
    high = -Infinity;
  for (const h of height) {
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  const data = new Uint8Array(size * size * 4),
    at = (x: number, y: number) =>
      height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      data[k] = (255 * (at(x, y) - low)) / (high - low);
      data[k + 1] = 128 + 420 * (at(x + 1, y) - at(x - 1, y));
      data[k + 2] = 128 + 420 * (at(x, y + 1) - at(x, y - 1));
      data[k + 3] = 255 * random();
    }
  return { width: size, height: size, data };
}
