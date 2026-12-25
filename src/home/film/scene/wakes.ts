/** Wakes, white water along hulls, and spray: where they are and how strong. The lake's shader draws them. */
import { KIND } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { AFLOAT_BYTES, DROP_BYTES } from "../draw/uses";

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
  /** Stretches that stay as they are, and the newest one of each wake, which grows until it joins them. */
  private readonly laid: Live;
  private readonly fresh: Live;
  private readonly heads: {
    /** The row that was laid last, and when and where. */
    row: number;
    x: number;
    z: number;
    t: number;
    started: boolean;
    style: WakeStyle;
    /** The rows that have changed since they were last sent. */
    low: number;
    high: number;
  }[] = [];

  constructor(
    painter: Painter,
    private readonly capacity = 40,
  ) {
    this.laid = painter.live(capacity * ROWS * ROW);
    this.fresh = painter.live(capacity * 2 * ROW);
    for (const [{ floats }, rows] of [
      [this.laid, ROWS],
      [this.fresh, 1],
    ] as const) {
      const index: number[] = [],
        all = floats.length / FLOATS / COLUMNS / capacity;
      for (let i = 6; i < floats.length; i += FLOATS) floats[i] = NONE;
      for (let w = 0; w < capacity; w++)
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < COLUMNS - 1; c++) {
            const a = (w * all + r) * COLUMNS + c,
              b = (w * all + ((r + 1) % all)) * COLUMNS + c;
            index.push(a, a + 1, b + 1, a, b + 1, b);
          }
      painter.addAfloat(
        rows === 1 ? this.fresh : this.laid,
        Uint16Array.from(index),
        KIND.wake,
      );
    }
    this.laid.send();
    this.fresh.send();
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
      { laid, fresh } = this,
      { style } = h,
      jump = Math.hypot(x - h.x, z - h.z),
      row = (live: Live, at: number, strength: number) => {
        const { floats: a } = live;
        for (let c = 0, o = at * COLUMNS * FLOATS; c < COLUMNS; c++) {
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
          o += FLOATS;
        }
      },
      lay = (r: number, strength: number) => {
        row(laid, id * ROWS + r, strength);
        h.low = Math.min(h.low, r);
        h.high = Math.max(h.high, r);
      };
    if (!h.started || jump > 40) for (let r = 0; r < ROWS; r++) lay(r, NONE);
    else if (t - h.t <= style.life / (ROWS - 5) || jump <= 0.15) {
      if (t > -0.1) row(fresh, 2 * id + 1, strength);
      return;
    }
    h.started = true;
    h.x = x;
    h.z = z;
    h.t = t;
    h.row = (h.row + 1) % ROWS;
    lay(h.row, strength);
    lay((h.row + 1) % ROWS, NONE); // hides the seam between the newest and oldest stretch
    row(fresh, 2 * id, strength);
    row(fresh, 2 * id + 1, strength);
  }

  send() {
    this.heads.forEach((h, id) => {
      if (h.high >= h.low)
        this.laid.send(
          (id * ROWS + h.low) * ROW,
          (id * ROWS + h.high + 1) * ROW,
        );
      h.low = ROWS;
      h.high = -1;
    });
    this.fresh.send(0, this.heads.length * 2 * ROW);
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

/** Drops are only thrown here. The graphics card knows how they fly on, so each of them is sent there once. */
export class Spray {
  private readonly live: Live;
  private readonly drawn: Solid;
  private next = 0;
  /** The last picture's time, and when the last drop will be gone. */
  private now = 0;
  private until = 0;
  /** The first and the last that were thrown since then. */
  private low = DROPS;
  private high = -1;

  constructor(painter: Painter) {
    this.live = painter.live(DROPS * DROP_BYTES);
    this.drawn = painter.addAfloat(this.live, fours(1));
    this.drawn.copies = 0;
    this.live.send();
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
      { floats: a } = this.live;
    a.set(
      [x, y, z, vx, vy, vz, this.now, life, size, (i * 0.618) % 1],
      (i * DROP_BYTES) / 4,
    );
    this.low = Math.min(this.low, i);
    this.high = Math.max(this.high, i);
    this.until = this.now + life;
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

  send(t: number) {
    this.drawn.copies = this.until > t ? DROPS : 0;
    this.live.send(this.low * DROP_BYTES, (this.high + 1) * DROP_BYTES);
    this.low = DROPS;
    this.high = -1;
    this.now = t;
  }
}
