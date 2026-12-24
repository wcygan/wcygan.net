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
}

/** An order for the corners of triangles, in as few bytes as will do. */
export const order = (index: ArrayLike<number>, corners: number) =>
  corners < 65536 ? Uint16Array.from(index) : Uint32Array.from(index);

/** Several meshes as one. */
export function join(...meshes: Mesh[]): Mesh {
  const all = new Uint8Array(
      meshes.reduce((n, m) => n + m.corners.byteLength, 0),
    ),
    index: number[] = [];
  let at = 0;
  for (const m of meshes) {
    all.set(new Uint8Array(m.corners), at);
    for (const i of m.index) index.push(i + at / 32);
    at += m.corners.byteLength;
  }
  return {
    corners: all.buffer,
    index: order(index, at / 32),
    reach: Math.max(...meshes.map((m) => m.reach)),
  };
}

export class Shape {
  readonly pos: number[] = [];
  /** One for each triangle. */
  readonly paint: number[] = [];
  /** Two more numbers for each corner, if there are any. */
  private readonly more: number[] = [];
  private frame: THREE.Matrix4 | null = null;

  private put(p: V3) {
    if (!this.frame) this.pos.push(p[0], p[1], p[2]);
    else {
      const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.frame);
      this.pos.push(v.x, v.y, v.z);
    }
  }

  /** `more` holds two more numbers for each corner, such as a place in a picture. If one triangle of a shape has them, all must. */
  tri(a: V3, b: V3, c: V3, paint: Paint, more?: readonly number[]) {
    this.put(a);
    this.put(b);
    this.put(c);
    this.paint.push(packed(paint));
    if (more) this.more.push(...more);
    return this;
  }

  /** Corners in order around the face, counterclockwise seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, paint: Paint, more?: readonly number[]) {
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
      c = size[2] / 2;
    const p = (i: number, j: number, k: number): V3 => [
      x + i * a,
      y + j * b,
      z + k * c,
    ];
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), top);
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), paint);
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), paint);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), paint);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), paint);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), paint);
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
    return this.paint.length;
  }

  /** `crease`: how alike two faces must point for a smooth bend between them, as a cosine. 1 keeps every face flat. */
  mesh(made: number = MADE.plain, crease = 0.62): Mesh {
    const { paint, more } = this,
      at = Float32Array.from(this.pos),
      n = at.length / 3,
      face = new Float32Array(n);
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
        vz = at[o + 8] - az;
      face[t] = uy * vz - uz * vy;
      face[t + 1] = uz * vx - ux * vz;
      face[t + 2] = ux * vy - uy * vx; // as long as twice the area
      for (let v = t, k = o; k < o + 9; v++, k += 3) {
        const h =
            (Math.round(at[k] * 500) * 73856093) ^
            (Math.round(at[k + 1] * 500) * 19349663) ^
            (Math.round(at[k + 2] * 500) * 83492791),
          slot = (h ^ (h >>> 15)) & (size - 1);
        key[v] = h;
        next[v] = first[slot];
        first[slot] = v;
        reach = Math.max(reach, at[k] ** 2 + at[k + 1] ** 2 + at[k + 2] ** 2);
      }
    }
    const corners = new ArrayBuffer(32 * n),
      F = new Float32Array(corners),
      S = new Int16Array(corners),
      P = new Int32Array(corners),
      mine = new Int32Array(n);
    for (let t = 0; t < n; t += 3) {
      const fx = face[t],
        fy = face[t + 1],
        fz = face[t + 2],
        area = Math.hypot(fx, fy, fz);
      if (!area) continue;
      for (let v = t; v < t + 3; v++) {
        const h = key[v],
          start = first[(h ^ (h >>> 15)) & (size - 1)],
          a = at[3 * v],
          b = at[3 * v + 1],
          c = at[3 * v + 2],
          g = more[2 * v] ?? 0,
          l = more[2 * v + 1] ?? 0;
        let x = fx,
          y = fy,
          z = fz,
          i = -1;
        if (crease < 1)
          for (let k = start; k >= 0; k = next[k]) {
            const u = k - (k % 3);
            if (key[k] !== h || u === t) continue;
            const gx = face[u],
              gy = face[u + 1],
              gz = face[u + 2];
            if (
              fx * gx + fy * gy + fz * gz >
              crease * area * Math.hypot(gx, gy, gz)
            ) {
              x += gx;
              y += gy;
              z += gz;
            }
          }
        const long = Math.hypot(x, y, z) || 1;
        x = Math.round((x / long) * 32767);
        y = Math.round((y / long) * 32767);
        z = Math.round((z / long) * 32767);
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
            F[8 * m] === a &&
            F[8 * m + 1] === b &&
            F[8 * m + 2] === c &&
            F[8 * m + 6] === g &&
            F[8 * m + 7] === l
          )
            i = m;
        }
        if (i < 0) {
          i = used++;
          F[8 * i] = a;
          F[8 * i + 1] = b;
          F[8 * i + 2] = c;
          S[16 * i + 6] = x;
          S[16 * i + 7] = y;
          S[16 * i + 8] = z;
          S[16 * i + 9] = made * 258;
          P[8 * i + 5] = paint[t / 3];
          F[8 * i + 6] = g;
          F[8 * i + 7] = l;
        }
        mine[v] = i + 1;
        index[kept++] = i;
      }
    }
    return {
      corners: corners.slice(0, 32 * used),
      index: order(index.subarray(0, kept), used),
      reach: Math.sqrt(reach),
    };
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
