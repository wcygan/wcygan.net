/** The height of the ground at every point of a grid, worked out from the triangles that are drawn. Slow enough to keep off the main thread. */
import type { Ground } from "../pack/land";
import type { Heights } from "../scene/heights";

/** Metres between two heights. */
const CELL = 2;

export function heightsOf({ area, pos, index }: Ground): Heights {
  const columns = Math.ceil(area[2] / CELL) + 1,
    last = Math.ceil(area[3] / CELL),
    data = new Float32Array(columns * (last + 1)).fill(-2.5);
  const at = (i: number) =>
    [
      (pos[3 * i] - area[0]) / CELL,
      pos[3 * i + 1],
      (pos[3 * i + 2] - area[1]) / CELL,
    ] as const;
  for (let t = 0; t < index.length; t += 3) {
    const a = at(index[t]),
      b = at(index[t + 1]),
      c = at(index[t + 2]),
      det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(det) < 1e-9) continue;
    for (
      let j = Math.max(0, Math.ceil(Math.min(a[2], b[2], c[2])));
      j <= Math.min(last, Math.max(a[2], b[2], c[2]));
      j++
    )
      for (
        let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
        i <= Math.min(columns - 1, Math.max(a[0], b[0], c[0]));
        i++
      ) {
        const u =
            ((b[2] - c[2]) * (i - c[0]) + (c[0] - b[0]) * (j - c[2])) / det,
          v = ((c[2] - a[2]) * (i - c[0]) + (a[0] - c[0]) * (j - c[2])) / det;
        if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6)
          data[j * columns + i] = u * a[1] + v * b[1] + (1 - u - v) * c[1];
      }
  }
  return { x: area[0], z: area[1], cell: CELL, columns, data };
}
