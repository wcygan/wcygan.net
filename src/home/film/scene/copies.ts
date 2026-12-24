/** Every rigid shape that comes in copies and may move: hulls, rafts, buoys, floats, fish and gulls. Each kind is drawn at once, without the copies that nobody would see. */
import { ON } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { PLACED } from "../draw/uses";
import type { View } from "../draw/view";
import type { Mesh } from "./kit";
import type { Matrix4 } from "./math";

export interface Model {
  body: Mesh;
  glass?: Mesh | null;
}
interface Kind {
  /** Missing while it is still on its way. */ model: Model | null;
  on: number;
  picture?: WebGLTexture;
  solids: Solid[];
  copies: number[];
  first: number;
}

/** Numbers for each copy, and where a gull's wings and the color are among them. */
const SPAN = PLACED / 4,
  WINGS = 12,
  COLOR = 24;
/** Where something waits that is not in the scene now. */
export const AWAY = -99;

export class Copies {
  private readonly kinds = new Map<string, Kind>();
  private data = new Float32Array(SPAN * 256);
  private words = new Uint32Array(this.data.buffer);
  /** How far each copy reaches from its own middle, as drawn and as placed. */
  private readonly size: number[] = [];
  private readonly reach: number[] = [];
  private live!: Live;

  constructor(private readonly painter: Painter) {}

  /** `on` tells where all copies of it show. Without a model they show nowhere until `fill`. */
  shape(
    name: string,
    model: Model | null,
    on: number = ON.all,
    picture?: WebGLTexture,
  ) {
    this.kinds.set(name, {
      model,
      on,
      picture,
      solids: [],
      copies: [],
      first: 0,
    });
  }
  has(name: string) {
    return this.kinds.has(name);
  }
  /** Whether its model is here. */
  filled(name: string) {
    return !!this.kinds.get(name)?.model;
  }
  /** Brings the model of a shape that began without one. */
  fill(name: string, model: Model) {
    const kind = this.kinds.get(name)!;
    kind.model = model;
    for (const i of kind.copies)
      this.size[i] = this.reach[i] = model.body.reach;
    if (this.live) this.build(kind);
  }
  /** Show a shape in other places from now on, or nowhere. */
  show(name: string, on: number) {
    this.kinds.get(name)!.on = on;
  }

  /** One more copy. `matrix` places it and may be left out for something that is not there yet. `color` is for its tinted parts. */
  add(name: string, matrix?: Matrix4, color = 0xffffff) {
    const kind = this.kinds.get(name);
    if (!kind) throw new Error(`No shape called ${name}`);
    const i = this.size.length,
      o = SPAN * i;
    if (o + SPAN > this.data.length) {
      const more = new Uint32Array(this.data.length * 2);
      more.set(this.words);
      this.words = more;
      this.data = new Float32Array(more.buffer);
    }
    kind.copies.push(i);
    const reach = kind.model?.body.reach ?? 0;
    this.size.push(reach);
    this.reach.push(reach);
    this.data[o + 7] = AWAY;
    if (matrix) this.move(i, matrix, true);
    this.words[o + COLOR] = ink(color);
    return i;
  }

  /** `sized`: it may also have become bigger or smaller. */
  move(i: number, { elements: e }: Matrix4, sized = false) {
    const { data } = this,
      o = SPAN * i;
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) data[o + 4 * r + c] = e[4 * c + r];
    if (sized)
      this.reach[i] =
        this.size[i] *
        Math.sqrt(
          Math.max(
            e[0] ** 2 + e[1] ** 2 + e[2] ** 2,
            e[4] ** 2 + e[5] ** 2 + e[6] ** 2,
            e[8] ** 2 + e[9] ** 2 + e[10] ** 2,
          ),
        );
  }
  hide(i: number) {
    this.data[SPAN * i + 7] = AWAY;
  }
  flap(i: number, beat: number, wide: number, folded: number) {
    const { data } = this,
      o = SPAN * i + WINGS;
    data[o] = beat;
    data[o + 1] = wide;
    data[o + 2] = folded;
  }

  /** Call once after every copy has been added. */
  seal() {
    // There is room for one more, because Safari and Chrome on a Mac prepare a shader again for a buffer that ends after a single copy.
    this.live = this.painter.live((this.size.length + 1) * PLACED);
    let next = 0;
    for (const k of this.kinds.values()) {
      k.first = next;
      next += k.copies.length;
      this.build(k);
    }
  }
  private build({ model, on, picture, copies, solids, first }: Kind) {
    if (!model || !copies.length) return;
    const { painter, live: places } = this;
    solids.push(painter.add(model.body, on, { places, first, picture }));
    if (model.glass)
      solids.push(painter.add(model.glass, on, { places, first, glass: true }));
  }

  /** Sends the copies that show in any of the pictures about to be drawn. Each picture is one of ON, and a view. */
  send(pictures: readonly (readonly [on: number, view: View])[]) {
    const { data, words, live, reach } = this;
    for (const k of this.kinds.values()) {
      if (!k.solids.length) continue;
      let n = 0;
      if (k.on)
        for (const i of k.copies) {
          const o = SPAN * i,
            x = data[o + 3],
            y = data[o + 7],
            z = data[o + 11];
          if (y < -90) continue;
          for (const [on, view] of pictures)
            if (k.on & on && view.sees(x, y, z, reach[i])) {
              const to = SPAN * (k.first + n++);
              for (let j = 0; j < SPAN; j++) live.words[to + j] = words[o + j];
              break;
            }
        }
      for (const s of k.solids) {
        s.on = k.on;
        s.copies = n;
      }
      live.send(k.first * PLACED, (k.first + n) * PLACED);
    }
  }
}

/** A color for the shader, which raises paint to the power of 2.2 to get light. The colors of screens follow a slightly different curve. */
function ink(hex: number) {
  const part = (shift: number) => {
    const v = ((hex >> shift) & 255) / 255;
    return Math.round(
      255 *
        (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) ** (1 / 2.2),
    );
  };
  return part(16) | (part(8) << 8) | (part(0) << 16) | (255 << 24);
}
