/** The land as triangles that bend smoothly from one to the next. */
import { ACROSS, BLOCK, DOWN, cornerOf, edge, type Ground } from "../pack/lake";
import { order, type Mesh } from "./kit";

/** Where two blocks meet of which one is there up close and the other as from far away, they have different corners. So walls hang down from their borders this many metres, and no gap shows, whichever is higher. */
const WALL = 8;

/** Which way the ground faces at every corner, as long as the area around it. `same` leads from corners that share a place to the first of them. */
function facing({ pos, index }: Ground, same?: Int32Array) {
  const way = new Float32Array(pos.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = 3 * index[t],
      b = 3 * index[t + 1],
      c = 3 * index[t + 2],
      ax = pos[a],
      ay = pos[a + 1],
      az = pos[a + 2],
      ux = pos[b] - ax,
      uy = pos[b + 1] - ay,
      uz = pos[b + 2] - az,
      vx = pos[c] - ax,
      vy = pos[c + 1] - ay,
      vz = pos[c + 2] - az,
      // As long as twice the area, so large ones count for more.
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (let k = t; k < t + 3; k++) {
      const i = 3 * (same ? same[index[k]] : index[k]);
      way[i] += x;
      way[i + 1] += y;
      way[i + 2] += z;
    }
  }
  if (same)
    same.forEach((first, i) => {
      if (first !== i) way.copyWithin(3 * i, 3 * first, 3 * first + 3);
    });
  return way;
}

/** Corners of the ground, and then the lower ends of the walls: the corners in `hung` once more, farther down. */
function corners(
  pos: Float32Array,
  way: Float32Array,
  made: number,
  hung: number[],
) {
  const n = pos.length / 3,
    all = new ArrayBuffer(32 * (n + hung.length)),
    F = new Float32Array(all),
    S = new Int16Array(all);
  let reach = 0;
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const x = pos[o],
      y = pos[o + 1],
      z = pos[o + 2],
      a = way[o],
      b = way[o + 1],
      c = way[o + 2],
      k = 32767 / (Math.sqrt(a * a + b * b + c * c) || 1);
    F[8 * i] = x;
    F[8 * i + 1] = y;
    F[8 * i + 2] = z;
    S[16 * i + 6] = a * k;
    S[16 * i + 7] = b * k;
    S[16 * i + 8] = c * k;
    S[16 * i + 9] = made * 258;
    reach = Math.max(reach, x * x + y * y + z * z);
  }
  hung.forEach((i, k) => {
    F.copyWithin(8 * (n + k), 8 * i, 8 * i + 8);
    F[8 * (n + k) + 1] -= WALL;
  });
  return { corners: all, reach: Math.sqrt(reach) };
}

/** Walls below the sides of triangles that `meets` says lie where something else begins. They face outward. */
class Walls {
  /** The corners from which they hang. */
  readonly hung: number[] = [];
  private readonly known = new Map<number, number>();
  constructor(private readonly ground: Ground) {}

  below(
    from: number,
    to: number,
    meets: (x: number, z: number, u: number, v: number) => boolean,
  ) {
    const { pos, index } = this.ground,
      out: number[] = [];
    for (let t = from; t < to; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = index[t + k],
          b = index[t + ((k + 1) % 3)];
        // Nobody sees what is under water.
        if (Math.max(pos[3 * a + 1], pos[3 * b + 1]) < 0) continue;
        if (meets(pos[3 * a], pos[3 * a + 2], pos[3 * b], pos[3 * b + 2])) {
          const [c, d] = [this.lower(a), this.lower(b)];
          out.push(a, c, d, a, d, b);
        }
      }
    return out;
  }
  private lower(i: number) {
    let k = this.known.get(i);
    if (k === undefined) {
      k = this.ground.pos.length / 3 + this.hung.length;
      this.hung.push(i);
      this.known.set(i, k);
    }
    return k;
  }
}

/** Something with a part in every block: where the part of each begins in `index`, and the end of the last one. */
export type Wide = Mesh & { starts: Uint32Array };

/** The ground from far away. `blocks` and `starts` are as in `Plain`, and `near` are blocks that can also be there up close. */
export function wideGround(
  ground: Ground,
  blocks: number[],
  starts: number[],
  near: ReadonlySet<number>,
  made: number,
): Wide {
  const { pos, index } = ground,
    n = pos.length / 3,
    same = new Int32Array(n),
    known = new Map<number, number>(),
    walls = new Walls(ground),
    triangles: number[] = [],
    where = new Uint32Array(ACROSS * DOWN + 1);
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i],
      z = pos[3 * i + 2],
      key = Math.round(x) * 65536 + Math.round(z),
      first = x % BLOCK && z % BLOCK ? i : (known.get(key) ?? i);
    if (first === i) known.set(key, i);
    same[i] = first;
  }
  let block = 0;
  blocks.forEach((k, i) => {
    const from = 3 * starts[i],
      to = 3 * starts[i + 1],
      [x0, z0] = cornerOf(k);
    where.fill(triangles.length, block, k + 1);
    block = k + 1;
    for (let t = from; t < to; t++) triangles.push(index[t]);
    if ([k, k - 1, k + 1, k - ACROSS, k + ACROSS].some((m) => near.has(m)))
      triangles.push(
        ...walls.below(
          from,
          to,
          (x, z, u, v) =>
            (x === u &&
              ((x === x0 && near.has(k - 1)) ||
                (x === x0 + BLOCK && near.has(k + 1)))) ||
            (z === v &&
              ((z === z0 && near.has(k - ACROSS)) ||
                (z === z0 + BLOCK && near.has(k + ACROSS)))),
        ),
      );
  });
  where.fill(triangles.length, block);
  return {
    ...corners(pos, facing(ground, same), made, walls.hung),
    index: order(triangles, n + walls.hung.length),
    starts: where,
  };
}

/** One block up close. `way` says how the ground faces along its edge, where both neighbours have to agree: x and z for each place in `edge`. */
export function closeGround(
  ground: Ground,
  n: number,
  way: number[],
  made: number,
): Mesh {
  const { pos, index } = ground,
    faces = facing(ground),
    walls = new Walls(ground),
    [x0, z0] = cornerOf(n);
  edge(ground, n).forEach((i, k) => {
    const x = way[2 * k],
      z = way[2 * k + 1];
    faces[3 * i] = x;
    faces[3 * i + 1] = Math.sqrt(Math.max(0.01, 1 - x * x - z * z));
    faces[3 * i + 2] = z;
  });
  const down = walls.below(
      0,
      index.length,
      (x, z, u, v) =>
        (x === u && (x === x0 || x === x0 + BLOCK)) ||
        (z === v && (z === z0 || z === z0 + BLOCK)),
    ),
    triangles = new Uint32Array(index.length + down.length);
  triangles.set(index);
  triangles.set(down, index.length);
  return {
    ...corners(pos, faces, made, walls.hung),
    index: order(triangles, pos.length / 3 + walls.hung.length),
  };
}
