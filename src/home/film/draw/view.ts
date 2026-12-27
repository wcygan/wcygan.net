/** A camera as the shaders need it. */
export class View {
  /** The four rows of the matrix that takes places in the world into the picture. */
  readonly rows = new Float32Array(16);
  /** The same for places measured from where it stands. */
  readonly here = new Float32Array(16);
  /** Where it stands. */
  readonly eye = new Float32Array(3);
  /** The planes at the left, right, lower and upper edge of what it sees, then the near and the far one. Each is a direction and a distance. */
  readonly edges = new Float32Array(24);

  /** `clip` is the same matrix, column after column. */
  set(clip: ArrayLike<number>, x: number, y: number, z: number) {
    const { rows, here, eye, edges } = this;
    eye[0] = x;
    eye[1] = y;
    eye[2] = z;
    for (let i = 0; i < 16; i++)
      here[i] = rows[i] = clip[(i & 3) * 4 + (i >> 2)];
    // Worked out from the full numbers, before any of them is rounded.
    for (let r = 0; r < 4; r++)
      here[4 * r + 3] =
        clip[r] * x + clip[4 + r] * y + clip[8 + r] * z + clip[12 + r];
    for (let i = 0; i < 6; i++) {
      const row = (i >> 1) * 4,
        side = i & 1 ? -1 : 1,
        e = 4 * i;
      for (let k = 0; k < 4; k++)
        edges[e + k] = rows[12 + k] + side * rows[row + k];
      const long = Math.hypot(edges[e], edges[e + 1], edges[e + 2]) || 1;
      for (let k = 0; k < 4; k++) edges[e + k] /= long;
    }
    return this;
  }

  /** Whether any of a ball may be in the picture. */
  sees(x: number, y: number, z: number, radius: number) {
    const { edges: e } = this;
    for (let i = 0; i < 24; i += 4)
      if (e[i] * x + e[i + 1] * y + e[i + 2] * z + e[i + 3] < -radius)
        return false;
    return true;
  }
  /** Whether all of a ball is in the picture. */
  within(x: number, y: number, z: number, radius: number) {
    const { edges: e } = this;
    for (let i = 0; i < 24; i += 4)
      if (e[i] * x + e[i + 1] * y + e[i + 2] * z + e[i + 3] < radius)
        return false;
    return true;
  }
}
