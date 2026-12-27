/** How far every place is from the shore, worked out from the lake's outline. */

/** Distances are stored in one byte: to a quarter metre up to 16 metres, and to two metres beyond. More than nothing is water. */
export const coded = (metres: number) => {
  const far = Math.abs(metres),
    v = far <= 16 ? far * 4 : Math.min(127, (far + 112) / 2);
  return 128 + Math.round(metres < 0 ? -v : v);
};
export const metresOf = (v: number) => {
  v -= 128;
  return Math.abs(v) <= 64 ? v / 4 : Math.sign(v) * (2 * Math.abs(v) - 112);
};

/** Places are looked at in squares of this many. */
const TILE = 16;

export class Outline {
  private readonly many: number;
  /** `points` holds x and z of the corners, one after the other. */
  constructor(private readonly points: ArrayLike<number>) {
    this.many = points.length / 2;
  }

  /** Coded distances on a grid: `cell` metres from one to the next, and the first one half of that from x0 and z0. */
  chart(x0: number, z0: number, cell: number, columns: number, rows: number) {
    const { points: p, many } = this,
      out = new Uint8Array(columns * rows),
      far = new Float64Array(many),
      wet = this.wet(x0, z0, cell, columns, rows);
    for (let v = 0; v < rows; v += TILE)
      for (let u = 0; u < columns; u += TILE) {
        // Only what is nearly as close to the middle of the square as the closest side can be the closest one anywhere in it.
        const wide = Math.min(TILE, columns - u),
          high = Math.min(TILE, rows - v),
          x = x0 + (u + wide / 2) * cell,
          z = z0 + (v + high / 2) * cell;
        let least = Infinity;
        for (let i = 0, j = many - 1; i < many; j = i++) {
          far[i] = away(x, z, p[2 * j], p[2 * j + 1], p[2 * i], p[2 * i + 1]);
          if (far[i] < least) least = far[i];
        }
        const reach = least + Math.hypot(wide, high) * cell,
          near: number[] = [];
        for (let i = 0; i < many; i++) if (far[i] <= reach) near.push(i);
        for (let b = v; b < v + high; b++)
          for (let a = u; a < u + wide; a++) {
            const x = x0 + (a + 0.5) * cell,
              z = z0 + (b + 0.5) * cell,
              k = b * columns + a;
            let d = Infinity;
            for (const i of near) {
              const j = (i || many) - 1;
              d = Math.min(
                d,
                away(x, z, p[2 * j], p[2 * j + 1], p[2 * i], p[2 * i + 1]),
              );
            }
            out[k] = coded(wet[k] ? d : -d);
          }
      }
    return out;
  }

  /** Which places of the grid are in the lake: those with an odd number of sides to the west of them. */
  private wet(
    x0: number,
    z0: number,
    cell: number,
    columns: number,
    rows: number,
  ) {
    const { points: p, many } = this,
      out = new Uint8Array(columns * rows),
      turns: number[][] = Array.from({ length: rows }, () => []);
    for (let i = 0, j = many - 1; i < many; j = i++) {
      const ax = p[2 * j],
        az = p[2 * j + 1],
        bx = p[2 * i],
        bz = p[2 * i + 1],
        first = Math.max(0, Math.ceil((Math.min(az, bz) - z0) / cell - 0.5)),
        last = Math.min(rows, Math.ceil((Math.max(az, bz) - z0) / cell - 0.5));
      for (let v = first; v < last; v++)
        turns[v].push(
          ax + ((z0 + (v + 0.5) * cell - az) / (bz - az)) * (bx - ax),
        );
    }
    turns.forEach((row, v) => {
      row.sort((a, b) => a - b);
      for (let k = 0; k + 1 < row.length; k += 2) {
        const from = Math.max(0, Math.ceil((row[k] - x0) / cell - 0.5)),
          to = Math.min(columns, Math.ceil((row[k + 1] - x0) / cell - 0.5));
        if (to > from) out.fill(1, v * columns + from, v * columns + to);
      }
    });
    return out;
  }
}

/** From a place to a straight line between two others. */
function away(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
) {
  const ux = bx - ax,
    uz = bz - az,
    k = Math.min(
      1,
      Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)),
    ),
    dx = x - ax - ux * k,
    dz = z - az - uz * k;
  return Math.sqrt(dx * dx + dz * dz);
}
