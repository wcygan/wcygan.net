/** Everything that bends: sails, spinnakers, flags and ropes. All of it is one mesh, reshaped each frame. */
import { MADE, ON } from "../draw/codes";
import type { Live, Painter } from "../draw/painter";
import { CELL } from "./prints";

export { CELL };
export interface Patch {
  first: number;
  rows: number;
  cols: number;
  dirty: boolean;
  shown: boolean;
}

/** How many points there may be, and the bytes that each one takes, as in a Mesh. */
const MAX = 9000,
  BYTES = 32;

export class Cloth {
  private readonly live: Live;
  private readonly index: number[] = [];
  private readonly patches: Patch[] = [];
  private used = 0;

  constructor(private readonly painter: Painter) {
    this.live = painter.live(MAX * BYTES);
  }

  /** Reserve a sheet of rows by cols points. `cell` picks its picture and `see` how much light passes through. */
  add(
    rows: number,
    cols: number,
    cell: number,
    color = 0xffffff,
    see = 1,
    turned = false,
  ): Patch {
    const { shorts, bytes } = this.live,
      first = this.used;
    this.used += rows * cols;
    if (this.used > MAX) throw new Error("Too much cloth");
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = first + r * cols + c;
        shorts[16 * i + 9] = MADE.cloth * 258;
        bytes.set(
          [(color >> 16) & 255, (color >> 8) & 255, color & 255, see * 255],
          BYTES * i + 20,
        );
        if (r < rows - 1 && c < cols - 1)
          this.index.push(i, i + 1, i + cols + 1, i, i + cols + 1, i + cols);
      }
    const patch = { first, rows, cols, dirty: true, shown: true };
    this.patches.push(patch);
    this.paint(patch, cell, turned);
    return patch;
  }
  /** Gives a sheet another picture. */
  paint(p: Patch, cell: number, turned = false) {
    const { floats } = this.live,
      { first, rows, cols } = p,
      u0 = (cell % 8) / 8,
      v0 = 1 - (Math.floor(cell / 8) + 1) / 4,
      pad = 0.012;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = first + r * cols + c,
          a = c / (cols - 1),
          b = r / (rows - 1),
          [u, v] = turned ? [1 - b, 1 - a] : [a, b];
        floats[8 * i + 6] = u0 + (pad + u * (1 - 2 * pad)) / 8;
        floats[8 * i + 7] = v0 + (pad + v * (1 - 2 * pad)) / 4;
      }
    p.dirty = true;
  }

  set(p: Patch, row: number, col: number, x: number, y: number, z: number) {
    const o = (p.first + row * p.cols + col) * 8,
      { floats } = this.live;
    floats[o] = x;
    floats[o + 1] = y;
    floats[o + 2] = z;
    p.dirty = true;
    p.shown = true;
  }

  hide(p: Patch) {
    if (!p.shown) return;
    const { floats } = this.live;
    for (let i = p.first; i < p.first + p.rows * p.cols; i++)
      floats[8 * i] = floats[8 * i + 1] = floats[8 * i + 2] = -50;
    p.shown = false;
    p.dirty = true;
  }

  /** Call once after every patch has been added. */
  seal() {
    this.painter.addLive(this.live, Uint16Array.from(this.index), ON.all);
  }

  /** Finds the way the cloth faces now, and sends what has changed. */
  update() {
    const { floats: P, shorts: N } = this.live;
    let low = Infinity,
      high = -1;
    for (const p of this.patches) {
      if (!p.dirty) continue;
      p.dirty = false;
      low = Math.min(low, p.first);
      high = Math.max(high, p.first + p.rows * p.cols);
      if (!p.shown) continue;
      for (let r = 0; r < p.rows; r++)
        for (let c = 0; c < p.cols; c++) {
          const k = p.first + r * p.cols + c,
            i = 8 * k,
            a = c < p.cols - 1 ? i + 8 : i,
            b = c ? i - 8 : i,
            d = r < p.rows - 1 ? i + p.cols * 8 : i,
            e = r ? i - p.cols * 8 : i;
          const ux = P[a] - P[b],
            uy = P[a + 1] - P[b + 1],
            uz = P[a + 2] - P[b + 2],
            vx = P[d] - P[e],
            vy = P[d + 1] - P[e + 1],
            vz = P[d + 2] - P[e + 2];
          const x = uy * vz - uz * vy,
            y = uz * vx - ux * vz,
            z = ux * vy - uy * vx,
            l = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1);
          N[16 * k + 6] = x * l;
          N[16 * k + 7] = y * l;
          N[16 * k + 8] = z * l;
        }
    }
    if (high >= 0) this.live.send(low * BYTES, high * BYTES);
  }
}
