/** The triangles of a surface and the places of their corners. */
import { WIDE, digits, type Coder } from "./coder";

export interface Mesh {
  /** Three whole numbers for each place. */
  at: Int32Array;
  /** Three places for each triangle. */
  tri: Uint32Array;
}

/**
 * Reads or writes a surface. Each triangle is found by looking across an edge of one that is known already, turning around one corner after
 * another, so most need only a yes. Triangles and places come out in the order they were found; `source` tells a writer which corner of `from`
 * each corner came from.
 */
export function mesh(c: Coder, from?: Mesh): Mesh & { source: number[] } {
  const places = c.number(0, from && from.at.length / 3),
    triangles = c.number(0, from && from.tri.length / 3),
    at = new Int32Array(places * 3),
    tri = new Uint32Array(triangles * 3);
  let count = 0,
    made = 0;
  // Open edges, with a triangle on one side only: their start, their end, and that triangle's third corner.
  const start: number[] = [],
    end: number[] = [],
    third: number[] = [],
    open: boolean[] = [],
    waiting: number[] = [],
    out: number[][] = [],
    into: number[][] = [],
    around = new Uint8Array(places);
  /** The newest edge of a list that is still open. */
  const newest = (list: number[]) => {
    while (list.length && !open[list[list.length - 1]]) list.pop();
    return list.length ? list[list.length - 1] : -1;
  };
  // For writing: the corners at which each edge of `from` starts, the triangles told so far, and the new number of each place and the other way around.
  const edges = new Map<number, number[]>(),
    told = new Uint8Array(from ? triangles : 0),
    now = new Int32Array(from ? places : 0).fill(-1),
    was: number[] = [],
    source: number[] = [];
  from?.tri.forEach((u, i) => {
    const key = u * places + from.tri[i - (i % 3) + ((i + 1) % 3)],
      list = edges.get(key);
    if (list) list.push(i);
    else edges.set(key, [i]);
  });

  const put = (x: number, y: number, z: number, old: number) => {
    at.set([x, y, z], 3 * count);
    out.push([]);
    into.push([]);
    if (from) {
      now[old] = count;
      was.push(old);
    }
    return count++;
  };
  /** Adds a triangle and returns the edge that goes on around its first corner, if that is open. */
  const add = (p: number, q: number, r: number) => {
    const e = [p, q, r];
    let next = -1;
    for (const v of e) {
      tri[made++] = v;
      around[v] = Math.min(255, around[v] + 1);
    }
    for (let i = 0; i < 3; i++) {
      const u = e[i],
        v = e[(i + 1) % 3];
      let twin = -1;
      for (const g of out[v]) if (open[g] && end[g] === u) twin = g;
      if (twin >= 0) {
        open[twin] = false;
        continue;
      }
      const g = start.length;
      start.push(u);
      end.push(v);
      third.push(e[(i + 2) % 3]);
      open.push(true);
      out[u].push(g);
      into[v].push(g);
      if (i === 1) next = g;
      else waiting.push(g);
    }
    return next;
  };

  let seed = 0,
    rough = 0;
  while (made < triangles * 3) {
    let g = -1;
    while (g < 0 && waiting.length) {
      const e = waiting.pop()!;
      if (open[e]) g = e;
    }
    if (g < 0) {
      // Nothing is open, so another piece begins.
      if (from) {
        while (told[seed]) seed++;
        told[seed] = 1;
        source.push(3 * seed);
      }
      const corners = [0, 1, 2].map((k) => {
        const old = from ? from.tri[3 * seed + k] : 0,
          known = from ? now[old] : 0;
        if (c.bit(30 * WIDE, from && known >= 0))
          return count - 1 - c.number(31 * WIDE, from && count - 1 - known);
        const p = [0, 1, 2].map((q) => {
          const before = count ? at[3 * count - 3 + q] : 0;
          return (
            before +
            c.number((20 + q) * WIDE, from && from.at[3 * old + q] - before)
          );
        });
        return put(p[0], p[1], p[2], old);
      });
      g = add(corners[0], corners[1], corners[2]);
      if (g >= 0) waiting.push(g);
      continue;
    }
    while (g >= 0) {
      const a = start[g],
        b = end[g],
        d = third[g];
      let real = -1,
        corner = -1;
      if (from)
        for (const i of edges.get(was[b] * places + was[a]) ?? [])
          if (!told[(i / 3) | 0]) {
            corner = i;
            real = from.tri[i - (i % 3) + ((i + 2) % 3)];
            break;
          }
      // The corner looked for is often the far end of an open edge next to this one.
      const gl = newest(into[a]),
        gr = newest(out[b]);
      let L = gl < 0 ? -1 : start[gl],
        R = gr < 0 ? -1 : end[gr];
      if (L === b || L === a) L = -1;
      if (R === a || R === b) R = -1;
      const ax = at[3 * a],
        ay = at[3 * a + 1],
        az = at[3 * a + 2],
        bx = at[3 * b],
        by = at[3 * b + 1],
        bz = at[3 * b + 2],
        dx = at[3 * d],
        dy = at[3 * d + 1],
        dz = at[3 * d + 2];
      const ux = bx - ax,
        uy = by - ay,
        uz = bz - az,
        vx = dx - ax,
        vy = dy - ay,
        vz = dz - az,
        nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      /** How wide the gap is between this edge and the way from (sx, sy, sz) to that far end `p`. Narrow gaps are usually closed. */
      const gap = (
        p: number,
        sx: number,
        sy: number,
        sz: number,
        way: number,
      ) => {
        const ex = way * ux,
          ey = way * uy,
          ez = way * uz,
          wx = at[3 * p] - sx,
          wy = at[3 * p + 1] - sy,
          wz = at[3 * p + 2] - sz,
          dot = ex * wx + ey * wy + ez * wz,
          both = (ex * ex + ey * ey + ez * ez) * (wx * wx + wy * wy + wz * wz);
        const cos = both ? (dot * Math.abs(dot)) / both : 0,
          beyond =
            way *
              ((ey * wz - ez * wy) * nx +
                (ez * wx - ex * wz) * ny +
                (ex * wy - ey * wx) * nz) >
            0;
        return (
          (beyond ? 8 : 0) +
          (cos > 0.85
            ? 0
            : cos > 0.55
              ? 1
              : cos > 0.25
                ? 2
                : cos > 0.05
                  ? 3
                  : cos > -0.05
                    ? 4
                    : cos > -0.25
                      ? 5
                      : cos > -0.55
                        ? 6
                        : 7)
        );
      };
      const mine = from && real >= 0 ? now[real] : -1;
      let v = -1;
      if (
        !c.bit(32 * WIDE + (L < 0 ? 1 : 0) + (R < 0 ? 2 : 0), from && real >= 0)
      ) {
        open[g] = false;
        break;
      } // the edge of the surface
      if (
        L >= 0 &&
        c.bit(
          33 * WIDE + gap(L, ax, ay, az, 1) * 8 + Math.min(7, around[a]),
          from && mine === L,
        )
      )
        v = L;
      else if (
        R >= 0 &&
        c.bit(
          35 * WIDE + gap(R, bx, by, bz, -1) * 8 + Math.min(7, around[b]),
          from && mine === R,
        )
      )
        v = R;
      else if (c.bit(37 * WIDE + (L < 0 ? 1 : 0), from && mine >= 0))
        v = count - 1 - c.number(38 * WIDE, from && count - 1 - mine);
      else {
        // A new place. Two of its numbers are guessed as if both triangles made a parallelogram, the third as if they lay in one plane.
        const X = Math.abs(nx),
          Y = Math.abs(ny),
          Z = Math.abs(nz),
          k = Y >= X && Y >= Z ? 1 : X >= Z ? 0 : 2,
          i = k === 0 ? 1 : 0,
          j = k === 2 ? 1 : 2,
          N = [nx, ny, nz],
          A = [ax, ay, az],
          B = [bx, by, bz],
          D = [dx, dy, dz],
          p = [0, 0, 0];
        let far = 0;
        const size = Math.min(
          14,
          digits(
            (Math.abs(ux) +
              Math.abs(uy) +
              Math.abs(uz) +
              Math.abs(vx) +
              Math.abs(vy) +
              Math.abs(vz)) >>
              1,
          ),
        );
        for (const q of [i, j]) {
          const guess = A[q] + B[q] - D[q];
          p[q] =
            guess +
            c.number(
              ((q === i ? 40 : 56) + size) * WIDE,
              from && from.at[3 * real + q] - guess,
            );
          far += Math.abs(p[q] - A[q]);
        }
        const level = N[k]
            ? A[k] -
              Math.round((N[i] * (p[i] - A[i]) + N[j] * (p[j] - A[j])) / N[k])
            : A[k],
          off = c.number(
            (72 + rough * 10 + Math.min(9, digits(far >> 1))) * WIDE,
            from && from.at[3 * real + k] - level,
          );
        p[k] = level + off;
        rough = off ? Math.min(4, 1 + (digits(off) >> 1)) : 0;
        v = put(p[0], p[1], p[2], real);
      }
      if (from) {
        told[(corner / 3) | 0] = 1;
        source.push(corner);
      }
      g = add(b, a, v);
    }
  }
  // `source` names each triangle's first corner; spell out all three.
  return {
    at,
    tri,
    source: source.flatMap((i) =>
      [0, 1, 2].map((k) => i - (i % 3) + ((i + k) % 3)),
    ),
  };
}
