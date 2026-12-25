/** Soft shade in boats: how much of the sky and the lake each corner can't see, because seats, sides and roofs are in the way. */
import type { Mesh } from "./kit";

/** So many lines through the boat, evenly spread. Light comes along each of them from both ends. */
const LINES = 14;
/** The boat is seen along each line in a picture whose pixels are about this many metres wide, unless that takes too few or too many of them. */
const PIXEL = 0.085,
  LEAST = 64,
  MOST = 224;
/** Metres to step off a surface before looking around, and how much nearer something has to be to count. The shapes that cast shade are a little simpler than those that receive it. */
const OFF = 0.04,
  SLACK = 0.04;

/** Writes the shade into the first of the two spare numbers of each corner: 0 in the open, 1 where no light gets in. `cover` is what casts it. */
export function shadeNooks(meshes: readonly Mesh[], cover: Mesh) {
  const all = meshes.map(({ corners }) => ({
      at: new Float32Array(corners),
      way: new Int16Array(corners),
      many: corners.byteLength / 32,
      seen: new Float32Array(corners.byteLength / 32),
      sum: new Float32Array(corners.byteLength / 32),
    })),
    from = new Float32Array(cover.corners),
    { index } = cover,
    count = from.length / 8,
    SIDE = Math.min(
      MOST,
      Math.max(LEAST, Math.ceil((2 * cover.reach) / PIXEL) + 4),
    ),
    X = new Float32Array(count),
    Y = new Float32Array(count),
    Z = new Float32Array(count),
    first = new Float32Array(SIDE * SIDE),
    last = new Float32Array(SIDE * SIDE),
    size = (SIDE - 4) / (2 * cover.reach),
    pixel = 1 / size,
    half = SIDE / 2;
  for (let line = 0; line < LINES; line++) {
    // The upper half of a sphere, in a spiral.
    const y = (line + 0.5) / LINES,
      flat = Math.sqrt(1 - y * y),
      turn = line * 2.39996,
      x = flat * Math.cos(turn),
      z = flat * Math.sin(turn),
      // Across the line: u is level, and v completes the three.
      ux = -Math.sin(turn),
      uz = Math.cos(turn),
      vx = y * uz,
      vy = z * ux - x * uz,
      vz = -y * ux;
    for (let i = 0; i < count; i++) {
      const a = from[8 * i],
        b = from[8 * i + 1],
        c = from[8 * i + 2];
      X[i] = (a * ux + c * uz) * size + half;
      Y[i] = (a * vx + b * vy + c * vz) * size + half;
      Z[i] = a * x + b * y + c * z;
    }
    first.fill(-1e9);
    last.fill(1e9);
    for (let t = 0; t < index.length; t += 3)
      cast(index[t], index[t + 1], index[t + 2]);
    for (const { at, way, many, seen, sum } of all)
      for (let i = 0; i < many; i++) {
        const nx = way[16 * i + 6] / 32767,
          ny = way[16 * i + 7] / 32767,
          nz = way[16 * i + 8] / 32767,
          facing = nx * x + ny * y + nz * z,
          // Light from the end of the line that the surface faces.
          side = facing > 0 ? 1 : -1,
          map = facing > 0 ? first : last,
          w = side * facing,
          a = at[8 * i] + nx * OFF,
          b = at[8 * i + 1] + ny * OFF,
          c = at[8 * i + 2] + nz * OFF,
          px = (a * ux + c * uz) * size + half - 0.5,
          py = (a * vx + b * vy + c * vz) * size + half - 0.5,
          col = Math.floor(px),
          row = Math.floor(py),
          p = px - col,
          q = py - row,
          k = row * SIDE + col,
          // The flatter the light comes in, the more a surface rises toward it within one pixel.
          slack =
            SLACK +
            (1.2 * pixel * Math.sqrt(Math.max(0, 1 - w * w))) /
              Math.max(w, 0.12),
          deep = side * (a * x + b * y + c * z) + slack;
        // Four pixels, each as much as it is near.
        seen[i] +=
          w *
          ((side * map[k] <= deep ? (1 - p) * (1 - q) : 0) +
            (side * map[k + 1] <= deep ? p * (1 - q) : 0) +
            (side * map[k + SIDE] <= deep ? (1 - p) * q : 0) +
            (side * map[k + SIDE + 1] <= deep ? p * q : 0));
        sum[i] += w;
      }
  }
  for (const { at, many, seen, sum } of all)
    for (let i = 0; i < many; i++) {
      // Hardly a place gets no light at all, and what is around passes on about half of what it gets.
      const open = 0.1 + (0.9 * seen[i]) / sum[i];
      at[8 * i + 6] = 1 - ((0.688 * open - 1.756) * open + 2.068) * open;
    }

  /** Marks what one triangle covers, from both ends of the line. */
  function cast(a: number, b: number, c: number) {
    const ax = X[a],
      ay = Y[a],
      bx = X[b],
      by = Y[b],
      cx = X[c],
      cy = Y[c],
      area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-4) return;
    const x0 = Math.ceil(Math.min(ax, bx, cx) - 0.5),
      x1 = Math.floor(Math.max(ax, bx, cx) - 0.5),
      y0 = Math.ceil(Math.min(ay, by, cy) - 0.5),
      y1 = Math.floor(Math.max(ay, by, cy) - 0.5);
    if (x0 > x1 || y0 > y1) return;
    const one = 1 / area,
      // How much of b and of c there is, one pixel farther to the right or up.
      ur = (cy - ay) * one,
      uu = -(cx - ax) * one,
      vr = -(by - ay) * one,
      vu = (bx - ax) * one,
      zb = Z[b] - Z[a],
      zc = Z[c] - Z[a];
    for (let y = y0; y <= y1; y++) {
      let u = (x0 + 0.5 - ax) * ur + (y + 0.5 - ay) * uu,
        v = (x0 + 0.5 - ax) * vr + (y + 0.5 - ay) * vu;
      for (let k = y * SIDE + x0, e = y * SIDE + x1; k <= e; k++) {
        if (u >= 0 && v >= 0 && u + v <= 1) {
          const deep = Z[a] + u * zb + v * zc;
          if (deep > first[k]) first[k] = deep;
          if (deep < last[k]) last[k] = deep;
        }
        u += ur;
        v += vr;
      }
    }
  }
}
