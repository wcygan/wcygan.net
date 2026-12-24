/** Wakes, white water along hulls, and spray: where they are and how strong. The lake's shader draws them. */
import { KIND } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { AFLOAT_BYTES } from "../draw/uses";

const ROWS = 72,
  FLOATS = AFLOAT_BYTES / 4,
  COLUMNS = 3,
  ROW = COLUMNS * AFLOAT_BYTES;
/** Strength of a stretch that isn't there. So far below zero that a triangle leading to it shows nothing. */
const NONE = -1e4;

export interface WakeStyle {
  /** Width of the wash behind the boat, in metres. */
  width: number;
  /** How fast the arms spread, in metres per second. */
  spread: number;
  /** Seconds until the wake has gone. */
  life: number;
  /** Whiteness of the wash between the arms, 0 to 1. */
  wash: number;
}

export class Wakes {
  private readonly live: Live;
  /** The newest stretch of each wake, and the rows that have changed since they were last sent. */
  private readonly heads: {
    row: number;
    x: number;
    z: number;
    t: number;
    started: boolean;
    style: WakeStyle;
    low: number;
    high: number;
  }[] = [];

  constructor(
    painter: Painter,
    private readonly capacity = 40,
  ) {
    const { floats } = (this.live = painter.live(capacity * ROWS * ROW)),
      index: number[] = [];
    for (let i = 6; i < floats.length; i += FLOATS) floats[i] = NONE;
    for (let w = 0; w < capacity; w++)
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLUMNS - 1; c++) {
          const a = (w * ROWS + r) * COLUMNS + c,
            b = (w * ROWS + ((r + 1) % ROWS)) * COLUMNS + c;
          index.push(a, a + 1, b + 1, a, b + 1, b);
        }
    painter.addAfloat(this.live, Uint16Array.from(index), KIND.wake);
    this.live.send();
  }

  add(style: WakeStyle) {
    if (this.heads.length >= this.capacity) throw new Error("Too many wakes");
    this.heads.push({
      row: 0,
      x: 0,
      z: 0,
      t: 0,
      started: false,
      style,
      low: ROWS,
      high: -1,
    });
    return this.heads.length - 1;
  }

  /** Move one wake's head to the stern. (fx, fz) is the way the boat points; strength is 0 to 1. */
  move(
    id: number,
    x: number,
    z: number,
    fx: number,
    fz: number,
    strength: number,
    t: number,
  ) {
    // Rows are spaced in time, so together they always cover the whole life of the wake.
    const h = this.heads[id],
      every = h.style.life / (ROWS - 5);
    if (!h.started) {
      h.started = true;
      h.x = x;
      h.z = z;
      h.t = t;
    }
    const jump = Math.hypot(x - h.x, z - h.z);
    if (jump > 40)
      for (let r = 0; r < ROWS; r++) this.write(id, r, x, z, fx, fz, NONE, t);
    if ((t - h.t > every && jump > 0.15) || jump > 40) {
      h.row = (h.row + 1) % ROWS;
      h.x = x;
      h.z = z;
      h.t = t;
    }
    this.write(id, h.row, x, z, fx, fz, strength, t);
    this.write(id, (h.row + 1) % ROWS, x, z, fx, fz, NONE, t); // hides the seam between the newest and oldest stretch
  }

  private write(
    id: number,
    row: number,
    x: number,
    z: number,
    fx: number,
    fz: number,
    strength: number,
    t: number,
  ) {
    const { floats: a } = this.live,
      h = this.heads[id],
      { style } = h,
      first = (id * ROWS + row) * COLUMNS * FLOATS;
    for (let c = 0, o = first; c < COLUMNS; c++, o += FLOATS) {
      a[o] = x;
      a[o + 1] = c - 1;
      a[o + 2] = z;
      a[o + 3] = -fz;
      a[o + 4] = fx;
      a[o + 5] = t;
      a[o + 6] = strength;
      a[o + 7] = style.width / 2;
      a[o + 8] = style.spread;
      a[o + 9] = Math.round(style.life) + Math.min(0.97, style.wash * 0.97);
    }
    h.low = Math.min(h.low, row);
    h.high = Math.max(h.high, row);
  }

  send() {
    this.heads.forEach((h, id) => {
      if (h.high >= h.low)
        this.live.send(
          (id * ROWS + h.low) * ROW,
          (id * ROWS + h.high + 1) * ROW,
        );
      h.low = ROWS;
      h.high = -1;
    });
  }
}

/** White water along moving hulls: it starts where the bow meets the lake and fans out toward the stern. */
export class HullFoam {
  private readonly live: Live;
  private readonly drawn: Solid;
  /** Half the beam, the length, where the foam starts as a share of the length, and metres outward for each metre back; then x, z, the way the boat points, and strength. */
  private readonly hulls: {
    half: number;
    length: number;
    start: number;
    fan: number;
    x: number;
    z: number;
    fx: number;
    fz: number;
    strength: number;
  }[] = [];

  constructor(
    painter: Painter,
    private readonly capacity: number,
  ) {
    this.live = painter.live(capacity * 4 * AFLOAT_BYTES);
    this.drawn = painter.addAfloat(this.live, fours(capacity), KIND.foam);
    this.drawn.copies = 0;
  }

  add(beam: number, length: number, start: number, fan: number) {
    if (this.hulls.length >= this.capacity) throw new Error("Too many hulls");
    return (
      this.hulls.push({
        half: beam / 2,
        length,
        start,
        fan,
        x: 0,
        z: 0,
        fx: 0,
        fz: -1,
        strength: 0,
      }) - 1
    );
  }
  move(
    i: number,
    x: number,
    z: number,
    fx: number,
    fz: number,
    strength: number,
  ) {
    const h = this.hulls[i];
    h.x = x;
    h.z = z;
    h.fx = fx;
    h.fz = fz;
    h.strength = strength;
  }

  send() {
    const { floats: a } = this.live;
    let n = 0;
    for (const { half, length, start, fan, x, z, fx, fz, strength } of this
      .hulls) {
      if (strength <= 0.01) continue;
      const from = start * length,
        run = length - from,
        wide = half + 0.5 + fan * run;
      for (let c = 0; c < 4; c++) {
        const side = c & 1 ? wide : -wide,
          aft = c & 2 ? run + 0.5 : 0,
          along = length * 0.5 - from - aft,
          o = (4 * n + c) * FLOATS;
        a[o] = x + fx * along - fz * side;
        a[o + 1] = 0.055;
        a[o + 2] = z + fz * along + fx * side;
        a[o + 3] = side;
        a[o + 4] = aft;
        a[o + 5] = half;
        a[o + 6] = run;
        a[o + 7] = fan;
        a[o + 8] = strength;
        a[o + 9] = 0;
      }
      n++;
    }
    this.drawn.copies = n ? 1 : 0;
    this.drawn.count = 6 * n;
    this.live.send(0, n * 4 * AFLOAT_BYTES);
  }
}

/** The order of the corners of `n` flat pieces that have four each. */
const fours = (n: number) =>
  Uint16Array.from(
    { length: 6 * n },
    (_, i) => 4 * Math.floor(i / 6) + [0, 1, 3, 0, 3, 2][i % 6],
  );

const DROPS = 900;

export class Spray {
  private readonly live: Live;
  private readonly drawn: Solid;
  private readonly drops = new Float32Array(DROPS * 4); // x, y, z, life
  private readonly speed = new Float32Array(DROPS * 3);
  private readonly sizes = new Float32Array(DROPS);
  private next = 0;

  constructor(painter: Painter) {
    this.live = painter.live(DROPS * 4 * AFLOAT_BYTES);
    this.drawn = painter.addAfloat(this.live, fours(DROPS));
    this.drawn.copies = 0;
  }

  throw(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life = 1,
    size = 1,
  ) {
    const i = (this.next = (this.next + 1) % DROPS),
      { drops: d, speed: s } = this;
    d[4 * i] = x;
    d[4 * i + 1] = y;
    d[4 * i + 2] = z;
    d[4 * i + 3] = life;
    s[3 * i] = vx;
    s[3 * i + 1] = vy;
    s[3 * i + 2] = vz;
    this.sizes[i] = size;
  }

  /** A round splash, for someone jumping in. */
  splash(x: number, z: number, power = 1, size = 1) {
    for (let i = 0; i < 64; i++) {
      const a = Math.random() * 6.283,
        out = (0.3 + Math.random() * 1.9) * power,
        drop = 0.11 + 0.26 * Math.random() ** 2;
      this.throw(
        x + Math.cos(a) * 0.3 * size,
        0.1,
        z + Math.sin(a) * 0.3 * size,
        Math.cos(a) * out,
        (1 + Math.random() * 4 * (1 - (0.35 * out) / (2.2 * power))) * power,
        Math.sin(a) * out,
        0.75 + Math.random() * 0.25,
        drop * size,
      );
    }
  }

  /** Lets the drops fly on for `dt` seconds, and sends the ones that are left. */
  update(dt: number) {
    const {
      drops: d,
      speed: s,
      sizes,
      live: { floats: a },
    } = this;
    let n = 0;
    for (let i = 0; i < DROPS; i++) {
      const o = i * 4,
        k = i * 3;
      if (d[o + 3] <= 0) continue;
      d[o + 3] -= dt * 1.15;
      s[k + 1] -= 6.5 * dt;
      d[o] += s[k] * dt;
      d[o + 1] = Math.max(0.03, d[o + 1] + s[k + 1] * dt);
      d[o + 2] += s[k + 2] * dt;
      if (d[o + 1] <= 0.03 && s[k + 1] < 0) d[o + 3] -= dt * 7; // gone soon after it falls back in
      if (d[o + 3] > 0) {
        for (let c = 0; c < 4; c++) {
          const to = (4 * n + c) * FLOATS;
          a[to] = d[o];
          a[to + 1] = d[o + 1];
          a[to + 2] = d[o + 2];
          a[to + 3] = d[o + 3];
          a[to + 4] = sizes[i];
          a[to + 5] = (i * 0.618) % 1;
          a[to + 6] = s[k];
          a[to + 7] = s[k + 1];
          a[to + 8] = s[k + 2];
        }
        n++;
      }
    }
    this.drawn.copies = n ? 1 : 0;
    this.drawn.count = 6 * n;
    this.live.send(0, n * 4 * AFLOAT_BYTES);
  }
}
