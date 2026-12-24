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
