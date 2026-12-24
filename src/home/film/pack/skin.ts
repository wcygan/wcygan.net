/** Which way a surface faces at the corners of its triangles, so that light runs smoothly over it. */
import { WIDE, type Coder } from "./coder";
import type { Mesh } from "./mesh";

export interface Skin {
  /** For each corner, the number of its point. A place on a crease has a point for each side of it. */
  index: Uint32Array;
  /** The place of each point, and the way the surface faces there. */
  place: Uint32Array;
  facing: Float32Array;
}

/** Cosine, squared, of the sharpest bend that light still runs smoothly over: about 39 degrees. */
const SMOOTH = 0.6084;
/** Corrections come in steps of 2 degrees. */
const STEP = 0.0349;

/**
 * Works it out from the triangles around each corner. Where merging small triangles into big ones has spoiled that, `from`, the way each corner
 * should face, adds a correction, but only where someone could see the difference.
 */
export function skin(
  c: Coder,
  { at, tri }: Mesh,
  from?: (corner: number) => ArrayLike<number>,
): Skin {
  const corners = tri.length,
    places = at.length / 3,
    face = new Float64Array(corners),
    size = new Float64Array(corners / 3);
  for (let i = 0; i < corners; i += 3) {
    const a = 3 * tri[i],
      b = 3 * tri[i + 1],
      d = 3 * tri[i + 2],
      ux = at[b] - at[a],
      uy = at[b + 1] - at[a + 1],
      uz = at[b + 2] - at[a + 2],
      vx = at[d] - at[a],
      vy = at[d + 1] - at[a + 1],
      vz = at[d + 2] - at[a + 2];
    const x = (face[i] = uy * vz - uz * vy),
      y = (face[i + 1] = uz * vx - ux * vz),
      z = (face[i + 2] = ux * vy - uy * vx);
    size[i / 3] = x * x + y * y + z * z;
  }
  // The corners at each place, one after another.
  const first = new Uint32Array(places + 1),
    list = new Uint32Array(corners);
  for (const v of tri) first[v + 1]++;
  for (let v = 0; v < places; v++) first[v + 1] += first[v];
  {
    const next = first.slice();
    for (let i = 0; i < corners; i++) list[next[tri[i]]++] = i;
  }

  const index = new Uint32Array(corners),
    place: number[] = [],
    sum: number[] = [],
    many: number[] = [],
    big: number[] = [];
  for (let v = 0; v < places; v++)
    for (let k = first[v], mine = place.length; k < first[v + 1]; k++) {
      const t = list[k] - (list[k] % 3),
        s = size[t / 3];
      let x = 0,
        y = 0,
        z = 0,
        n = 0;
      for (let q = first[v]; q < first[v + 1]; q++) {
        const u = list[q] - (list[q] % 3),
          dot =
            face[t] * face[u] +
            face[t + 1] * face[u + 1] +
            face[t + 2] * face[u + 2];
        if (u === t || (dot > 0 && dot * dot > SMOOTH * s * size[u / 3])) {
          x += face[u];
          y += face[u + 1];
          z += face[u + 2];
          n++;
        }
      }
      let p = mine;
      while (
        p < place.length &&
        (sum[3 * p] !== x || sum[3 * p + 1] !== y || sum[3 * p + 2] !== z)
      )
        p++;
      if (p === place.length) {
        place.push(v);
        sum.push(x, y, z);
        many.push(n);
        big.push(s);
      }
      index[list[k]] = p;
    }

  const points = place.length,
    facing = new Float32Array(points * 3),
    want = new Float64Array(from ? points * 3 : 0),
    area = new Float64Array(from ? points : 0);
  let before = 0;
  if (from)
    for (let i = 0; i < corners; i++) {
      const w = from(i),
        p = index[i],
        l = Math.sqrt(size[(i / 3) | 0]) / 2;
      for (let k = 0; k < 3; k++) want[3 * p + k] += w[k] * l;
      area[p] += l;
    }
  for (let p = 0; p < points; p++) {
    let x = sum[3 * p],
      y = sum[3 * p + 1],
      z = sum[3 * p + 2];
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= l;
    y /= l;
    z /= l;
    // Two directions along the surface, to measure the correction in.
    const tx = Math.abs(x) < 0.6 ? 1 : 0,
      ty = 1 - tx,
      d = tx * x + ty * y;
    let ax = tx - d * x,
      ay = ty - d * y,
      az = -d * z;
    const m = Math.sqrt(ax * ax + ay * ay + az * az);
    ax /= m;
    ay /= m;
    az /= m;
    const bx = y * az - z * ay,
      by = z * ax - x * az,
      bz = x * ay - y * ax;
    let r = 0,
      s = 0;
    if (from) {
      const w = [want[3 * p], want[3 * p + 1], want[3 * p + 2]],
        g = Math.hypot(...w) || 1,
        cos = (w[0] * x + w[1] * y + w[2] * z) / g,
        off = Math.acos(Math.min(1, Math.max(-1, cos)));
      // Worth it when the light changes by more than 3 degrees over a big enough patch.
      if (cos > 0 && off > 0.052 && off * Math.sqrt(area[p]) > 5) {
        r = Math.round((w[0] * ax + w[1] * ay + w[2] * az) / g / STEP);
        s = Math.round((w[0] * bx + w[1] * by + w[2] * bz) / g / STEP);
      }
    }
    const slot =
      (big[p] < 4096 ? 0 : big[p] < 16777216 ? 1 : 2) * 8 +
      Math.min(3, many[p]) * 2 +
      before;
    before = 0;
    if (c.bit(slot, from && (r !== 0 || s !== 0))) {
      r = c.number(WIDE, from && r);
      s = c.number(2 * WIDE, from && s);
      before = 1;
    }
    const u = r * STEP,
      v = s * STEP,
      up = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    facing[3 * p] = x * up + ax * u + bx * v;
    facing[3 * p + 1] = y * up + ay * u + by * v;
    facing[3 * p + 2] = z * up + az * u + bz * v;
  }
  return { index, place: Uint32Array.from(place), facing };
}
