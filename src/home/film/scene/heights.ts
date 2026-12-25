/** Ground heights on a grid, in metres. `cell` is the distance from one to the next, and `x` and `z` are where the first one is. */
export interface Heights {
  x: number;
  z: number;
  cell: number;
  columns: number;
  data: Float32Array;
}

export class HeightMap {
  private readonly rows: number;
  constructor(private readonly h: Heights) {
    this.rows = h.data.length / h.columns;
  }

  at(x: number, z: number) {
    const { cell, columns, data } = this.h,
      u = Math.min(columns - 1.001, Math.max(0, (x - this.h.x) / cell)),
      v = Math.min(this.rows - 1.001, Math.max(0, (z - this.h.z) / cell));
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * columns + i;
    return (
      (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) +
      (data[k + columns] * (1 - a) + data[k + columns + 1] * a) * b
    );
  }
}

/** The height of what lies under water, where nothing is drawn. */
const BED = -2.5;

/** The height of the ground at every point of a grid, worked out from the triangles that are drawn. Slow enough to keep off the main thread. */
export function heightsOf(
  { pos, index }: { pos: Float32Array; index: Uint32Array },
  x: number,
  z: number,
  /** Metres from one height to the next. */
  cell: number,
  columns: number,
  rows: number,
): Heights {
  const data = new Float32Array(columns * rows).fill(BED),
    n = pos.length / 3,
    // Where each corner of the ground is on the grid.
    X = new Float32Array(n),
    Y = new Float32Array(n),
    Z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    X[i] = (pos[3 * i] - x) / cell;
    Y[i] = pos[3 * i + 1];
    Z[i] = (pos[3 * i + 2] - z) / cell;
  }
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t],
      b = index[t + 1],
      c = index[t + 2],
      ax = X[a],
      az = Z[a],
      bx = X[b],
      bz = Z[b],
      cx = X[c],
      cy = Y[c],
      cz = Z[c],
      both = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(both) < 1e-6) continue;
    const first = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      last = Math.min(columns - 1, Math.floor(Math.max(ax, bx, cx))),
      end = Math.min(rows - 1, Math.floor(Math.max(az, bz, cz))),
      // How much of corners a and b there is in each point, and how that changes from one to the next.
      ui = (bz - cz) / both,
      vi = (cz - az) / both,
      up = Y[a] - cy,
      vp = Y[b] - cy;
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= end; j++) {
      let u = ui * (first - cx) + ((cx - bx) / both) * (j - cz),
        v = vi * (first - cx) + ((ax - cx) / both) * (j - cz);
      for (let i = first, k = j * columns + i; i <= last; i++, k++) {
        if (u > -1e-5 && v > -1e-5 && u + v < 1.00001)
          data[k] = cy + u * up + v * vp;
        u += ui;
        v += vi;
      }
    }
  }
  return { x, z, cell, columns, data };
}
