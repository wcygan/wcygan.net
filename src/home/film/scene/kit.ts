/**
 * A small modeling kit. Boats, piers and houses are drawn with it in code, so nothing extra is downloaded.
 * Boats use one set of axes: bow toward -z, starboard +x, up +y, waterline at y = 0, in metres.
 */
import { MADE } from "../draw/codes";
import * as THREE from "./math";

export type V3 = readonly [number, number, number];
/** A color, optionally with gloss (0 matte to 1 polished) and whether each copy of the shape recolors it. */
export type Paint = number | { hex: number; gloss?: number; tint?: boolean };

export const gloss = (hex: number, amount = 0.8): Paint => ({
  hex,
  gloss: amount,
});
/** A part that takes the color of each individual boat. The hex value multiplies it. */
export const tinted = (amount = 0.8, hex = 0xffffff): Paint => ({
  hex,
  gloss: amount,
  tint: true,
});

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export { clamp };

/** Paint in 4 bytes: red, green and blue, then gloss in the low 7 bits of the last and "recolor me" in its high one. */
function packed(paint: Paint) {
  const p = typeof paint === "number" ? { hex: paint } : paint;
  return (
    ((p.hex >> 16) & 255) |
    (p.hex & 0xff00) |
    ((p.hex & 255) << 16) |
    ((Math.round(clamp(p.gloss ?? 0.15) * 127) + (p.tint ? 128 : 0)) << 24)
  );
}

/**
 * Triangles as the graphics card takes them. Each corner has 32 bytes: its place in 3 floats, the way it faces and what it is made of (MADE)
 * in 4 shorts, its paint in 4 bytes, and 2 more floats.
 */
export interface Mesh {
  corners: ArrayBuffer;
  index: Uint16Array | Uint32Array;
  /** Metres from the origin to the farthest corner. */ reach: number;
  /** Where it was cut up, six numbers for each piece: the middle of a ball around it, the ball's radius, its first index, and how many it has. */
  pieces?: Float32Array;
}

/** Room for `length` numbers of corners, in as few bytes as will do. */
const room = (length: number, corners: number) =>
  corners < 65536 ? new Uint16Array(length) : new Uint32Array(length);
/** An order for the corners of triangles. */
export function order(index: ArrayLike<number>, corners: number) {
  const all = room(index.length, corners);
  all.set(index);
  return all;
}

/** Several meshes as one. */
export function join(...meshes: Mesh[]): Mesh {
  const bytes = meshes.reduce((n, m) => n + m.corners.byteLength, 0),
    all = new Uint8Array(bytes),
    index = room(
      meshes.reduce((n, m) => n + m.index.length, 0),
      bytes / 32,
    );
  let at = 0,
    first = 0;
  for (const m of meshes) {
    all.set(new Uint8Array(m.corners), at);
    for (let i = 0; i < m.index.length; i++)
      index[first++] = m.index[i] + at / 32;
    at += m.corners.byteLength;
  }
  return {
    corners: all.buffer,
    index,
    reach: Math.max(...meshes.map((m) => m.reach)),
  };
}

/** Cuts a large mesh into square pieces, `cell` metres wide, so that only those someone can see have to be drawn. */
export function cut({ corners, index, reach }: Mesh, cell: number): Mesh {
  const at = new Float32Array(corners),
    from = new Uint32Array(index), // always of one kind, which browsers read much faster
    many = from.length / 3,
    piece = new Int32Array(many),
    known = new Map<number, number>(),
    squares: number[] = [],
    sizes: number[] = [];
  for (let t = 0, i = 0, last = NaN, n = 0; t < many; t++, i += 3) {
    const a = 8 * from[i],
      b = 8 * from[i + 1],
      c = 8 * from[i + 2],
      square =
        Math.floor((at[a] + at[b] + at[c]) / (3 * cell)) * 4096 +
        Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / (3 * cell));
    if (square !== last) {
      last = square;
      n = known.get(square) ?? squares.length;
      if (n === squares.length) {
        known.set(square, n);
        squares.push(square);
        sizes.push(0);
      }
    }
    piece[t] = n;
    sizes[n] += 3;
  }
  // Pieces next to each other come one after the other, so what is in view is mostly in one go.
  const pieces = new Float32Array(6 * squares.length),
    next = new Int32Array(squares.length),
    box = new Float32Array(6 * squares.length),
    sorted = new Uint32Array(from.length);
  let first = 0;
  const order = squares
    .map((_, n) => n)
    .sort((a, b) => squares[a] - squares[b]);
  for (const n of order) {
    next[n] = first;
    first += sizes[n];
    box.fill(Infinity, 6 * n, 6 * n + 3);
    box.fill(-Infinity, 6 * n + 3, 6 * n + 6);
  }
  for (let t = 0, i = 0; t < many; t++) {
    const n = piece[t],
      b = 6 * n;
    for (const end = i + 3; i < end; i++) {
      const k = from[i],
        x = at[8 * k],
        y = at[8 * k + 1],
        z = at[8 * k + 2];
      sorted[next[n]++] = k;
      if (x < box[b]) box[b] = x;
      if (y < box[b + 1]) box[b + 1] = y;
      if (z < box[b + 2]) box[b + 2] = z;
      if (x > box[b + 3]) box[b + 3] = x;
      if (y > box[b + 4]) box[b + 4] = y;
      if (z > box[b + 5]) box[b + 5] = z;
    }
  }
  order.forEach((n, i) => {
    const [x0, y0, z0, x1, y1, z1] = box.subarray(6 * n, 6 * n + 6);
    pieces.set(
      [
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
        Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2,
        next[n] - sizes[n],
        sizes[n],
      ],
      6 * i,
    );
  });
  const all = room(sorted.length, corners.byteLength / 32);
  all.set(sorted);
  return { corners, index: all, reach, pieces };
}

/** Corners as in a Mesh, more and more of them, and the triangles between them. */
class Corners {
  floats = new Float32Array(8 * 128);
  shorts = new Int16Array(this.floats.buffer);
  words = new Int32Array(this.floats.buffer);
  index = new Uint32Array(256);
  many = 0;
  used = 0;
  /** The square of the distance to the farthest one. */
  reach = 0;

  /** Makes room for another flat face. */
  face(corners: number) {
    if (8 * (this.many + corners) > this.floats.length) {
      const more = new Float32Array(2 * this.floats.length);
      more.set(this.floats);
      this.floats = more;
      this.shorts = new Int16Array(more.buffer);
      this.words = new Int32Array(more.buffer);
    }
    if (this.used + 3 * corners > this.index.length) {
      const more = new Uint32Array(2 * this.index.length);
      more.set(this.index);
      this.index = more;
    }
    for (let i = 2; i < corners; i++) {
      this.index[this.used++] = this.many;
      this.index[this.used++] = this.many + i - 1;
      this.index[this.used++] = this.many + i;
    }
  }
  /** Adds one corner that faces (a, b, c), which is as long as 32767. */
  put(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    paint: number,
    u = 0,
    v = 0,
  ) {
    const { floats: F, shorts: S } = this,
      i = 8 * this.many;
    F[i] = x;
    F[i + 1] = y;
    F[i + 2] = z;
    S[2 * i + 6] = Math.round(a);
    S[2 * i + 7] = Math.round(b);
    S[2 * i + 8] = Math.round(c);
    this.words[i + 5] = paint;
    F[i + 6] = u;
    F[i + 7] = v;
    this.many++;
    const far = x * x + y * y + z * z;
    if (far > this.reach) this.reach = far;
  }
}

/** Places on their way into a shape, three numbers each. */
const at = new Float64Array(3 * 64);
/** Sines and cosines of the corners of a ring. */
const rings = new Map<number, Float64Array>();
function ring(sides: number) {
  let r = rings.get(sides);
  if (!r) {
    r = new Float64Array(2 * sides);
    for (let k = 0; k < sides; k++) {
      r[2 * k] = Math.cos((k / sides) * Math.PI * 2);
      r[2 * k + 1] = Math.sin((k / sides) * Math.PI * 2);
    }
    rings.set(sides, r);
  }
  return r;
}

/** Below this height nobody sees the end of a post through the water. */
const DEEP = -0.9;

export class Shape {
  /** Triangles that may bend smoothly into others: their corners, one paint for each, and two more numbers for each corner, if there are any. */
  private readonly pos: number[] = [];
  private readonly paint: number[] = [];
  private readonly more: number[] = [];
  /** Faces that can't, because they are flat with sharp edges. They are finished at once. */
  private readonly flat = new Corners();
  private frame: THREE.Matrix4 | null = null;

  /** `crease`: how alike two faces must point for a smooth bend between them, as a cosine. 1 keeps every face flat. */
  constructor(private readonly crease = 0.62) {}

  /** Moves a place to where the shape is being drawn now, and keeps it as the `n`th one in `at`. */
  private place(n: number, x: number, y: number, z: number) {
    if (this.frame) {
      const e = this.frame.elements;
      at[3 * n] = e[0] * x + e[4] * y + e[8] * z + e[12];
      at[3 * n + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      at[3 * n + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    } else {
      at[3 * n] = x;
      at[3 * n + 1] = y;
      at[3 * n + 2] = z;
    }
  }
  /** Adds a flat face between the first `n` places in `at`. */
  private face(n: number, paint: number, more?: readonly number[]) {
    let x = 0,
      y = 0,
      z = 0;
    for (let i = 3; i < 3 * n - 3; i += 3) {
      const ux = at[i] - at[0],
        uy = at[i + 1] - at[1],
        uz = at[i + 2] - at[2],
        vx = at[i + 3] - at[0],
        vy = at[i + 4] - at[1],
        vz = at[i + 5] - at[2];
      x += uy * vz - uz * vy;
      y += uz * vx - ux * vz;
      z += ux * vy - uy * vx;
    }
    const long = Math.sqrt(x * x + y * y + z * z);
    if (!long) return;
    const k = 32767 / long,
      { flat } = this;
    flat.face(n);
    for (let i = 0; i < n; i++)
      flat.put(
        at[3 * i],
        at[3 * i + 1],
        at[3 * i + 2],
        x * k,
        y * k,
        z * k,
        paint,
        more ? more[2 * i] : 0,
        more ? more[2 * i + 1] : 0,
      );
  }

  /** `more` holds two more numbers for each corner, such as a place in a picture. If one triangle of a shape has them, all must. */
  tri(a: V3, b: V3, c: V3, paint: Paint, more?: readonly number[]) {
    this.place(0, a[0], a[1], a[2]);
    this.place(1, b[0], b[1], b[2]);
    this.place(2, c[0], c[1], c[2]);
    if (this.crease >= 1) this.face(3, packed(paint), more);
    else {
      for (let i = 0; i < 9; i++) this.pos.push(at[i]);
      this.paint.push(packed(paint));
      if (more) this.more.push(...more);
    }
    return this;
  }

  /** Corners in order around the face, counterclockwise seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, paint: Paint, more?: readonly number[]) {
    if (this.crease >= 1) {
      this.place(0, a[0], a[1], a[2]);
      this.place(1, b[0], b[1], b[2]);
      this.place(2, c[0], c[1], c[2]);
      this.place(3, d[0], d[1], d[2]);
      this.face(4, packed(paint), more);
      return this;
    }
    return this.tri(a, b, c, paint, more?.slice(0, 6)).tri(
      a,
      c,
      d,
      paint,
      more && [more[0], more[1], ...more.slice(4)],
    );
  }

  /** A skin over rows of points. `paint` can choose a color for each cell, or null to leave a hole. */
  skin(
    rows: V3[][],
    paint: Paint | ((row: number, column: number) => Paint | null),
    closed = false,
  ) {
    for (let i = 0; i < rows.length - 1; i++) {
      const n = rows[i].length;
      for (let j = 0; j < (closed ? n : n - 1); j++) {
        const p = typeof paint === "function" ? paint(i, j) : paint;
        if (p === null) continue;
        const k = (j + 1) % n;
        this.quad(rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j], p);
      }
    }
    return this;
  }

  /** A flat cap over points in order. */
  fan(points: V3[], paint: Paint) {
    for (let i = 1; i < points.length - 1; i++)
      this.tri(points[0], points[i], points[i + 1], paint);
    return this;
  }

  /** The same drawing on both sides of the boat. */
  mirrored(draw: (side: 1 | -1) => void) {
    draw(1);
    draw(-1);
    return this;
  }

  box(center: V3, size: V3, paint: Paint, top: Paint = paint) {
    const [x, y, z] = center,
      a = size[0] / 2,
      b = size[1] / 2,
      c = size[2] / 2,
      side = packed(paint),
      above = top === paint ? side : packed(top);
    /** From the middle, `n` leads to the middle of a side, and from there `u` and `v` to two of its edges. */
    const wall = (
      nx: number,
      ny: number,
      nz: number,
      ux: number,
      uy: number,
      uz: number,
      vx: number,
      vy: number,
      vz: number,
      color: number,
    ) => {
      const X = x + nx,
        Y = y + ny,
        Z = z + nz;
      this.place(0, X - ux - vx, Y - uy - vy, Z - uz - vz);
      this.place(1, X + ux - vx, Y + uy - vy, Z + uz - vz);
      this.place(2, X + ux + vx, Y + uy + vy, Z + uz + vz);
      this.place(3, X - ux + vx, Y - uy + vy, Z - uz + vz);
      this.face(4, color);
    };
    wall(0, b, 0, a, 0, 0, 0, 0, -c, above);
    wall(0, -b, 0, a, 0, 0, 0, 0, c, side);
    wall(0, 0, c, a, 0, 0, 0, b, 0, side);
    wall(0, 0, -c, -a, 0, 0, 0, b, 0, side);
    wall(a, 0, 0, 0, 0, -c, 0, b, 0, side);
    wall(-a, 0, 0, 0, 0, c, 0, b, 0, side);
    return this;
  }

  /** A box with softened edges, for cushions, floats and coolers. */
  soft(center: V3, size: V3, paint: Paint, r = 0.06) {
    const [x, y, z] = center,
      a = size[0] / 2,
      b = size[1] / 2,
      c = size[2] / 2;
    r = Math.min(r, a * 0.9, b * 0.9, c * 0.9);
    const ring = (h: number, i: number): V3[] =>
      [
        [a - i, c - i - r],
        [a - i, -c + i + r],
        [a - i - r, -c + i],
        [-a + i + r, -c + i],
        [-a + i, -c + i + r],
        [-a + i, c - i - r],
        [-a + i + r, c - i],
        [a - i - r, c - i],
      ].map(([u, v]) => [x + u, y + h, z + v] as V3);
    const rows = [ring(-b, r), ring(-b + r, 0), ring(b - r, 0), ring(b, r)];
    return this.skin(rows, paint, true)
      .fan(rows[3], paint)
      .fan([...rows[0]].reverse(), paint);
  }

  /** A pipe along points, for rails, masts, posts and ropes. */
  tube(
    points: V3[],
    radius: number | ((t: number) => number),
    paint: Paint,
    sides = 6,
    caps = true,
  ) {
    if (
      points.length === 2 &&
      typeof radius === "number" &&
      this.crease > 0 &&
      Math.cos((2 * Math.PI) / sides) <= this.crease
    )
      return this.pole(
        points[0],
        points[1],
        radius,
        packed(paint),
        sides,
        caps,
      );
    const rows: V3[][] = [],
      v = points.map((p) => new THREE.Vector3(...p)),
      side = new THREE.Vector3(),
      up = new THREE.Vector3(),
      along = new THREE.Vector3();
    for (let i = 0; i < v.length; i++) {
      along
        .copy(v[Math.min(v.length - 1, i + 1)])
        .sub(v[Math.max(0, i - 1)])
        .normalize();
      if (i === 0)
        side.set(
          Math.abs(along.y) > 0.9 ? 1 : 0,
          Math.abs(along.y) > 0.9 ? 0 : 1,
          0,
        );
      side.addScaledVector(along, -side.dot(along)).normalize();
      up.crossVectors(along, side);
      const r =
        typeof radius === "number" ? radius : radius(i / (v.length - 1));
      rows.push(
        Array.from({ length: sides }, (_, k) => {
          const a = (k / sides) * Math.PI * 2,
            c = Math.cos(a) * r,
            s = Math.sin(a) * r;
          return [
            v[i].x + side.x * c + up.x * s,
            v[i].y + side.y * c + up.y * s,
            v[i].z + side.z * c + up.z * s,
          ] as V3;
        }),
      );
    }
    this.skin(rows, paint, true);
    if (caps)
      this.fan([...rows[0]].reverse(), paint).fan(rows[rows.length - 1], paint);
    return this;
  }

  /** A straight pipe with so few sides that there is a sharp edge between any two. */
  private pole(
    [ax, ay, az]: V3,
    [bx, by, bz]: V3,
    r: number,
    paint: number,
    sides: number,
    caps: boolean,
  ) {
    let x = bx - ax,
      y = by - ay,
      z = bz - az;
    const long = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= long;
    y /= long;
    z /= long;
    // One way across the pipe, `u`, and the other, `v`.
    const steep = Math.abs(y) > 0.9,
      dot = steep ? x : y;
    let ux = (steep ? 1 : 0) - x * dot,
      uy = (steep ? 0 : 1) - y * dot,
      uz = -z * dot;
    const wide = Math.sqrt(ux * ux + uy * uy + uz * uz) / r;
    ux /= wide;
    uy /= wide;
    uz /= wide;
    const vx = y * uz - z * uy,
      vy = z * ux - x * uz,
      vz = x * uy - y * ux,
      way = ring(sides),
      put = (n: number, k: number, end: boolean) => {
        const c = way[2 * k],
          s = way[2 * k + 1];
        this.place(
          n,
          (end ? bx : ax) + ux * c + vx * s,
          (end ? by : ay) + uy * c + vy * s,
          (end ? bz : az) + uz * c + vz * s,
        );
      };
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      put(0, j, false);
      put(1, k, false);
      put(2, k, true);
      put(3, j, true);
      this.face(4, paint);
    }
    if (caps) {
      for (let k = 0; k < sides; k++) put(k, sides - 1 - k, false);
      if (at[1] > DEEP) this.face(sides, paint);
      for (let k = 0; k < sides; k++) put(k, k, true);
      if (at[1] > DEEP) this.face(sides, paint);
    }
    return this;
  }

  post(
    x: number,
    z: number,
    y0: number,
    y1: number,
    radius: number,
    paint: Paint,
    sides = 6,
  ) {
    return this.tube(
      [
        [x, y0, z],
        [x, y1, z],
      ],
      radius,
      paint,
      sides,
    );
  }

  ball(
    center: V3,
    radius: number | V3,
    paint: Paint,
    around = 10,
    high = 6,
    from = 0,
    to = Math.PI,
  ) {
    const [rx, ry, rz] =
      typeof radius === "number" ? [radius, radius, radius] : radius;
    const rows: V3[][] = [];
    for (let i = 0; i <= high; i++) {
      const a = lerp(to, from, i / high);
      rows.push(
        Array.from({ length: around }, (_, j) => {
          const b = (-j / around) * Math.PI * 2;
          return [
            center[0] + Math.sin(a) * Math.cos(b) * rx,
            center[1] + Math.cos(a) * ry,
            center[2] + Math.sin(a) * Math.sin(b) * rz,
          ] as V3;
        }),
      );
    }
    return this.skin(rows, paint, true);
  }

  /** Draw something moved, turned and scaled. Turns are in radians: yaw about y, pitch about x, roll about z. */
  at(
    place: {
      x?: number;
      y?: number;
      z?: number;
      yaw?: number;
      pitch?: number;
      roll?: number;
      scale?: number | V3;
    },
    draw: () => void,
  ) {
    const before: THREE.Matrix4 | null = this.frame;
    const s = place.scale ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(place.x ?? 0, place.y ?? 0, place.z ?? 0),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          place.pitch ?? 0,
          place.yaw ?? 0,
          place.roll ?? 0,
          "YXZ",
        ),
      ),
      typeof s === "number"
        ? new THREE.Vector3(s, s, s)
        : new THREE.Vector3(...s),
    );
    this.frame = before ? before.clone().multiply(m) : m;
    draw();
    this.frame = before;
    return this;
  }

  get triangles() {
    return this.paint.length + this.flat.used / 3;
  }

  mesh(made: number = MADE.plain): Mesh {
    const bent = this.bent(),
      { flat } = this,
      many = bent.many + flat.many,
      floats = new Float32Array(8 * many),
      shorts = new Int16Array(floats.buffer),
      index = room(bent.used + flat.used, many);
    floats.set(bent.floats.subarray(0, 8 * bent.many));
    floats.set(flat.floats.subarray(0, 8 * flat.many), 8 * bent.many);
    for (let i = 9; i < shorts.length; i += 16) shorts[i] = made * 258;
    index.set(bent.index.subarray(0, bent.used));
    for (let i = 0; i < flat.used; i++)
      index[bent.used + i] = flat.index[i] + bent.many;
    return {
      corners: floats.buffer,
      index,
      reach: Math.sqrt(Math.max(bent.reach, flat.reach)),
    };
  }

  /** The triangles that may bend smoothly into each other. Those that do share their corners. */
  private bent() {
    const { paint, more, crease } = this,
      at = Float32Array.from(this.pos),
      n = at.length / 3,
      face = new Float32Array(n),
      long = new Float32Array(n / 3);
    // Corners that share a place are chained: `first` finds the last one added, and `next` leads to the ones before it.
    const size = 2 << (32 - Math.clz32(n)),
      first = new Int32Array(size).fill(-1),
      next = new Int32Array(n),
      key = new Int32Array(n),
      index = new Uint32Array(n);
    let reach = 0,
      used = 0,
      kept = 0;
    for (let t = 0, o = 0; t < n; t += 3, o += 9) {
      const ax = at[o],
        ay = at[o + 1],
        az = at[o + 2],
        ux = at[o + 3] - ax,
        uy = at[o + 4] - ay,
        uz = at[o + 5] - az,
        vx = at[o + 6] - ax,
        vy = at[o + 7] - ay,
        vz = at[o + 8] - az,
        x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx; // as long as twice the area
      face[t] = x;
      face[t + 1] = y;
      face[t + 2] = z;
      long[t / 3] = Math.sqrt(x * x + y * y + z * z);
      for (let v = t, k = o; k < o + 9; v++, k += 3) {
        const x = at[k],
          y = at[k + 1],
          z = at[k + 2],
          h =
            Math.imul(Math.round(x * 500), 73856093) ^
            Math.imul(Math.round(y * 500), 19349663) ^
            Math.imul(Math.round(z * 500), 83492791),
          slot = (h ^ (h >>> 15)) & (size - 1),
          far = x * x + y * y + z * z;
        key[v] = h;
        next[v] = first[slot];
        first[slot] = v;
        if (far > reach) reach = far;
      }
    }
    const floats = new Float32Array(8 * n),
      S = new Int16Array(floats.buffer),
      P = new Int32Array(floats.buffer),
      mine = new Int32Array(n);
    for (let t = 0; t < n; t += 3) {
      const fx = face[t],
        fy = face[t + 1],
        fz = face[t + 2],
        area = long[t / 3];
      if (!area) continue;
      for (let v = t; v < t + 3; v++) {
        const h = key[v],
          a = at[3 * v],
          b = at[3 * v + 1],
          c = at[3 * v + 2],
          g = more.length ? more[2 * v] : 0,
          l = more.length ? more[2 * v + 1] : 0;
        let x = fx,
          y = fy,
          z = fz,
          i = -1;
        for (
          let k = first[(h ^ (h >>> 15)) & (size - 1)];
          k >= 0;
          k = next[k]
        ) {
          const u = k - (k % 3);
          if (key[k] !== h || u === t) continue;
          const gx = face[u],
            gy = face[u + 1],
            gz = face[u + 2];
          if (fx * gx + fy * gy + fz * gz > crease * area * long[u / 3]) {
            x += gx;
            y += gy;
            z += gz;
          }
        }
        const k = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1);
        x = Math.round(x * k);
        y = Math.round(y * k);
        z = Math.round(z * k);
        // The same corner may be there already.
        for (let k = next[v]; k >= 0 && i < 0; k = next[k]) {
          const m = mine[k] - 1;
          if (
            key[k] === h &&
            m >= 0 &&
            S[16 * m + 6] === x &&
            S[16 * m + 7] === y &&
            S[16 * m + 8] === z &&
            P[8 * m + 5] === paint[t / 3] &&
            floats[8 * m] === a &&
            floats[8 * m + 1] === b &&
            floats[8 * m + 2] === c &&
            floats[8 * m + 6] === g &&
            floats[8 * m + 7] === l
          )
            i = m;
        }
        if (i < 0) {
          i = used++;
          floats[8 * i] = a;
          floats[8 * i + 1] = b;
          floats[8 * i + 2] = c;
          S[16 * i + 6] = x;
          S[16 * i + 7] = y;
          S[16 * i + 8] = z;
          P[8 * i + 5] = paint[t / 3];
          floats[8 * i + 6] = g;
          floats[8 * i + 7] = l;
        }
        mine[v] = i + 1;
        index[kept++] = i;
      }
    }
    return { floats, index, many: used, used: kept, reach };
  }
}

/** A shape that draws nothing, for going through the same steps a second time without the work. */
export const nothing = new Proxy({}, { get: () => () => nothing }) as Shape;

/** Repeatable random numbers, so every visit shows the same summer day. */
export const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
