/** Points, turns and moves in space, and a camera. Everything is named and works as in three.js, but this is only the small part of it that the scene uses, so it arrives and starts much sooner. */

export class Vector3 {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}
  set(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  setScalar(n: number) {
    return this.set(n, n, n);
  }
  clone() {
    return new Vector3(this.x, this.y, this.z);
  }
  copy(v: Vector3) {
    return this.set(v.x, v.y, v.z);
  }
  add(v: Vector3) {
    return this.set(this.x + v.x, this.y + v.y, this.z + v.z);
  }
  addScaledVector(v: Vector3, k: number) {
    return this.set(this.x + v.x * k, this.y + v.y * k, this.z + v.z * k);
  }
  sub(v: Vector3) {
    return this.set(this.x - v.x, this.y - v.y, this.z - v.z);
  }
  multiply(v: Vector3) {
    return this.set(this.x * v.x, this.y * v.y, this.z * v.z);
  }
  multiplyScalar(k: number) {
    return this.set(this.x * k, this.y * k, this.z * k);
  }
  divideScalar(k: number) {
    return this.multiplyScalar(1 / k);
  }
  dot(v: Vector3) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }
  cross(v: Vector3) {
    return this.crossVectors(this, v);
  }
  crossVectors(a: Vector3, b: Vector3) {
    return this.set(
      a.y * b.z - a.z * b.y,
      a.z * b.x - a.x * b.z,
      a.x * b.y - a.y * b.x,
    );
  }
  lengthSq() {
    return this.dot(this);
  }
  length() {
    return Math.sqrt(this.dot(this));
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  distanceTo(v: Vector3) {
    const x = this.x - v.x,
      y = this.y - v.y,
      z = this.z - v.z;
    return Math.sqrt(x * x + y * y + z * z);
  }
  lerp(v: Vector3, k: number) {
    return this.lerpVectors(this, v, k);
  }
  lerpVectors(a: Vector3, b: Vector3, k: number) {
    return this.set(
      a.x + (b.x - a.x) * k,
      a.y + (b.y - a.y) * k,
      a.z + (b.z - a.z) * k,
    );
  }
  applyMatrix4({ elements: e }: Matrix4) {
    const { x, y, z } = this,
      w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    return this.set(
      (e[0] * x + e[4] * y + e[8] * z + e[12]) * w,
      (e[1] * x + e[5] * y + e[9] * z + e[13]) * w,
      (e[2] * x + e[6] * y + e[10] * z + e[14]) * w,
    );
  }
  applyQuaternion({ x: a, y: b, z: c, w }: Quaternion) {
    const { x, y, z } = this,
      u = 2 * (b * z - c * y),
      v = 2 * (c * x - a * z),
      t = 2 * (a * y - b * x);
    return this.set(
      x + w * u + b * t - c * v,
      y + w * v + c * u - a * t,
      z + w * t + a * v - b * u,
    );
  }
  fromArray(from: ArrayLike<number>, at = 0) {
    return this.set(from[at], from[at + 1], from[at + 2]);
  }
  toArray<T extends { [n: number]: number }>(to: T, at?: number): T;
  toArray(): [number, number, number];
  toArray(to: { [n: number]: number } = [], at = 0) {
    to[at] = this.x;
    to[at + 1] = this.y;
    to[at + 2] = this.z;
    return to;
  }
}

/** Turns around x, y and z, in radians. */
export class Euler {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public order: "XYZ" | "YXZ" = "XYZ",
  ) {}
  set(x: number, y: number, z: number, order = this.order) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.order = order;
    return this;
  }
}

/** A turn around any line. */
export class Quaternion {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1,
  ) {}
  set(x: number, y: number, z: number, w: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }
  clone() {
    return new Quaternion(this.x, this.y, this.z, this.w);
  }
  copy(q: Quaternion) {
    return this.set(q.x, q.y, q.z, q.w);
  }
  setFromEuler({ x, y, z, order }: Euler) {
    const a = Math.cos(x / 2),
      b = Math.cos(y / 2),
      c = Math.cos(z / 2),
      p = Math.sin(x / 2),
      q = Math.sin(y / 2),
      r = Math.sin(z / 2),
      k = order === "XYZ" ? 1 : -1;
    return this.set(
      p * b * c + a * q * r,
      a * q * c - p * b * r,
      a * b * r + k * p * q * c,
      a * b * c - k * p * q * r,
    );
  }
  /** `v` is as long as 1. */
  setFromAxisAngle(v: Vector3, angle: number) {
    const s = Math.sin(angle / 2);
    return this.set(v.x * s, v.y * s, v.z * s, Math.cos(angle / 2));
  }
  /** From one way to another. Both are as long as 1. */
  setFromUnitVectors(a: Vector3, b: Vector3) {
    const r = a.dot(b) + 1;
    if (r < 1e-8)
      return (
        Math.abs(a.x) > Math.abs(a.z)
          ? this.set(-a.y, a.x, 0, 0)
          : this.set(0, -a.z, a.y, 0)
      ).normalize();
    return this.set(
      a.y * b.z - a.z * b.y,
      a.z * b.x - a.x * b.z,
      a.x * b.y - a.y * b.x,
      r,
    ).normalize();
  }
  /** Back again. */
  invert() {
    return this.set(-this.x, -this.y, -this.z, this.w);
  }
  normalize() {
    const { x, y, z, w } = this,
      l = Math.sqrt(x * x + y * y + z * z + w * w);
    return l ? this.set(x / l, y / l, z / l, w / l) : this.set(0, 0, 0, 1);
  }
  multiply(q: Quaternion) {
    return this.multiplyQuaternions(this, q);
  }
  premultiply(q: Quaternion) {
    return this.multiplyQuaternions(q, this);
  }
  /** `b` first, and then `a`. */
  multiplyQuaternions(a: Quaternion, b: Quaternion) {
    return this.set(
      a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
      a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
      a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
      a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    );
  }
}

/** A move from one place, turn and size to another, column by column. */
export class Matrix4 {
  elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  clone() {
    return new Matrix4().copy(this);
  }
  copy(m: Matrix4) {
    return this.fromArray(m.elements);
  }
  fromArray(from: ArrayLike<number>, at = 0) {
    for (let i = 0; i < 16; i++) this.elements[i] = from[at + i];
    return this;
  }
  toArray<T extends { [n: number]: number }>(to: T, at = 0) {
    for (let i = 0; i < 16; i++) to[at + i] = this.elements[i];
    return to;
  }
  compose(p: Vector3, { x, y, z, w }: Quaternion, s: Vector3) {
    const e = this.elements;
    e[0] = (1 - 2 * (y * y + z * z)) * s.x;
    e[1] = 2 * (x * y + w * z) * s.x;
    e[2] = 2 * (x * z - w * y) * s.x;
    e[3] = 0;
    e[4] = 2 * (x * y - w * z) * s.y;
    e[5] = (1 - 2 * (x * x + z * z)) * s.y;
    e[6] = 2 * (y * z + w * x) * s.y;
    e[7] = 0;
    e[8] = 2 * (x * z + w * y) * s.z;
    e[9] = 2 * (y * z - w * x) * s.z;
    e[10] = (1 - 2 * (x * x + y * y)) * s.z;
    e[11] = 0;
    e[12] = p.x;
    e[13] = p.y;
    e[14] = p.z;
    e[15] = 1;
    return this;
  }
  multiply(m: Matrix4) {
    return this.multiplyMatrices(this, m);
  }
  premultiply(m: Matrix4) {
    return this.multiplyMatrices(m, this);
  }
  /** `b` first, and then `a`. */
  multiplyMatrices({ elements: a }: Matrix4, { elements: b }: Matrix4) {
    const e = this.elements,
      [a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15] =
        a;
    for (let i = 0; i < 16; i += 4) {
      const x = b[i],
        y = b[i + 1],
        z = b[i + 2],
        w = b[i + 3];
      e[i] = a0 * x + a4 * y + a8 * z + a12 * w;
      e[i + 1] = a1 * x + a5 * y + a9 * z + a13 * w;
      e[i + 2] = a2 * x + a6 * y + a10 * z + a14 * w;
      e[i + 3] = a3 * x + a7 * y + a11 * z + a15 * w;
    }
    return this;
  }
  /** Back again. Only for moves without a vanishing point. */
  invert() {
    const e = this.elements,
      [a, b, c, , d, f, g, , h, i, j, , x, y, z] = e,
      p = f * j - g * i,
      q = c * i - b * j,
      r = b * g - c * f,
      k = 1 / (a * p + d * q + h * r);
    e[0] = p * k;
    e[1] = q * k;
    e[2] = r * k;
    e[4] = (g * h - d * j) * k;
    e[5] = (a * j - c * h) * k;
    e[6] = (c * d - a * g) * k;
    e[8] = (d * i - f * h) * k;
    e[9] = (b * h - a * i) * k;
    e[10] = (a * f - b * d) * k;
    e[12] = -(e[0] * x + e[4] * y + e[8] * z);
    e[13] = -(e[1] * x + e[5] * y + e[9] * z);
    e[14] = -(e[2] * x + e[6] * y + e[10] * z);
    return this;
  }
}

/** Something that others can ride on: a boat, a float, or a group of boats at anchor. */
export interface Carrier {
  matrixWorld: Matrix4;
}

const ONE = new Vector3(1, 1, 1);

/** A camera that never leans to a side: `yaw` 0 looks north (-z), and `pitch` looks up. In radians, but `fov`, the height of its picture, is in degrees. */
export class Camera implements Carrier {
  readonly position = new Vector3();
  yaw = 0;
  pitch = 0;
  fov = 38;
  aspect = 1;
  near = 0.5;
  /** The way it looks, and the ways to the right and up in its picture. */
  readonly ahead = new Vector3(0, 0, -1);
  readonly right = new Vector3(1, 0, 0);
  readonly up = new Vector3(0, 1, 0);
  readonly matrixWorld = new Matrix4();
  /** From the world into the camera's own space, from there into the picture, and both at once. */
  readonly inverse = new Matrix4();
  readonly projection = new Matrix4();
  readonly clip = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  /** How much the lens magnifies: half the height of the picture shows something 1 / lens metres high at a distance of 1 metre. */
  get lens() {
    return 1 / Math.tan((this.fov * Math.PI) / 360);
  }

  /** Call after any change. */
  update(far = 9000) {
    const {
        matrixWorld,
        projection: { elements: p },
        lens,
        near,
      } = this,
      { elements: m } = matrixWorld.compose(
        this.position,
        this.q.setFromEuler(this.e.set(this.pitch, this.yaw, 0, "YXZ")),
        ONE,
      );
    this.inverse.copy(matrixWorld).invert();
    this.right.set(m[0], m[1], m[2]);
    this.up.set(m[4], m[5], m[6]);
    this.ahead.set(-m[8], -m[9], -m[10]);
    p.fill(0);
    p[0] = lens / this.aspect;
    p[5] = lens;
    p[10] = -(far + near) / (far - near);
    p[11] = -1;
    p[14] = (-2 * far * near) / (far - near);
    this.clip.multiplyMatrices(this.projection, this.inverse);
  }
  lookAt(x: number, y: number, z: number) {
    const { position: p } = this;
    this.yaw = Math.atan2(p.x - x, p.z - z);
    this.pitch = Math.atan2(y - p.y, Math.hypot(p.x - x, p.z - z));
  }
  /** Turns a place in the world into one in the picture: x and y from -1 to 1, and z above 1 for what is behind the camera. */
  see(v: Vector3) {
    return v.applyMatrix4(this.clip);
  }
}
