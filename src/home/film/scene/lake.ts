/** Where the water is and where the evening sun still reaches. Nothing here draws, so the tests can use it too. */
import type { Shoreline } from "../pack/land";

/** Stored distances are fine near the shore and coarse beyond 16 metres. */
const metres = (v: number) => {
  v -= 128;
  return Math.abs(v) <= 64 ? v / 4 : Math.sign(v) * (2 * Math.abs(v) - 112);
};

function sample(
  { area: [x0, z0, w, d], columns: cols, data }: Shoreline,
  x: number,
  z: number,
) {
  const rows = data.length / cols,
    u = Math.min(cols - 1.001, Math.max(0, ((x - x0) / w) * cols - 0.5)),
    v = Math.min(rows - 1.001, Math.max(0, ((z - z0) / d) * rows - 0.5));
  const i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * cols + i;
  return (
    (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) +
    (data[k + cols] * (1 - a) + data[k + cols + 1] * a) * b
  );
}

export class Lake {
  /** `shade` holds the heights below which the shore hides the sun, with its rows from south to north, so its z is turned around. */
  constructor(
    private readonly near: Shoreline,
    private readonly far: Shoreline,
    private readonly shade?: Shoreline,
  ) {}

  /** Metres to the shore: positive over water, negative on land. */
  shore(x: number, z: number) {
    const [x0, z0, w, d] = this.near.area;
    return metres(
      sample(
        x > x0 + 4 && x < x0 + w - 4 && z > z0 + 4 && z < z0 + d - 4
          ? this.near
          : this.far,
        x,
        z,
      ),
    );
  }

  /** Height below which the shore hides the sun. */
  shadeTop(x: number, z: number) {
    if (!this.shade) return -12;
    const [x0, z0, w, d] = this.shade.area;
    return x < x0 || x > x0 + w || -z < z0 || -z > z0 + d
      ? -12
      : sample(this.shade, x, -z) * 0.36 - 12;
  }
}
