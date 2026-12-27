/**
 * Every rigid shape that comes in copies and may move: hulls, rafts, buoys, floats, fish and gulls. The screen, the lake's mirror and the shadows each draw only
 * the copies that they show, and the smaller a copy is there, the simpler the model it gets.
 */
import { ON } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { PLACED } from "../draw/uses";
import type { View } from "../draw/view";
import { DETAIL, DETAILS, type Mesh } from "./kit";
import type { Matrix4 } from "./math";

export interface Model {
  body: Mesh;
  glass?: Mesh | null;
}
/** One model for each amount of DETAIL. Some may be missing, for good or because they are still on their way. */
export type Models = readonly (Model | null | undefined)[];

/** One of the pictures about to be drawn. */
export interface Shot {
  /** One of ON. */
  on: number;
  view: View;
  /** How many pixels a metre takes there, one metre away. */
  scale: number;
  /** Seen from so far away that a metre takes that many pixels everywhere. */
  flat?: boolean;
  /** No more DETAIL than this. */
  most: number;
}

/** Copies of one model in one picture. They have a buffer of their own: drivers copy a whole buffer when a part of it changes while it is in use. */
interface Batch {
  live: Live;
  room: number;
  many: number;
  /** Which copies the graphics card has there, and in which picture each of them was sent. */
  has: Int32Array;
  since: Int32Array;
  /** The first and the last place that has changed since the last picture. */
  from: number;
  to: number;
  solids: Solid[];
}
interface Kind {
  models: (Model | null)[];
  /** The model to use for each amount of detail that is asked for, or -1 if there is none at all. */
  use: number[];
  on: number;
  picture?: WebGLTexture;
  /** Those that come one by one, and may move. */
  copies: number[];
  /** So many more than these may come later, and show at once. */
  spare: number;
  /** For each picture, one for each model. They are made when they are first needed. */
  batches: (Batch | null)[];
}
/** Copies that stand still, all inside one ball, and come and go together. */
export interface Group {
  /** x, y, z and radius. */ ball: readonly [number, number, number, number];
  lists: Map<string, number[]>;
  /** In which of the pictures some of them may show, and in which all of them do: sums of numbers from ON. */
  seen: number;
  whole: number;
}

/** From half this many pixels on, a copy is drawn with each amount of detail. */
const FROM: number[] = [];
FROM[DETAIL.far] = 0;
FROM[DETAIL.small] = 11;
FROM[DETAIL.usual] = 32;
FROM[DETAIL.near] = 84;
/** What reaches farther than this many metres shows every detail only when it is as near as smaller things have to be. */
const REACH = 5;
/** A copy keeps the detail it has until it is this much smaller, or it would go back and forth. */
const KEEP = 0.88;
/** Below half this many pixels nobody misses it. */
const LEAST = 0.6;
/** At most this many copies of a shape show every detail at once. */
const NEAREST = 12;

/** Numbers for each copy, and where a gull's wings and the color are among them. */
const SPAN = PLACED / 4,
  WINGS = 12,
  COLOR = 24;
/** Where something waits that is not in the scene now. */
const AWAY = -99;

export class Copies {
  private readonly kinds = new Map<string, Kind>();
  private data = new Float32Array(SPAN * 256);
  private words = new Uint32Array(this.data.buffer);
  /** How far each copy reaches from its own middle, as drawn and as placed. */
  private readonly size: number[] = [];
  private readonly reach: number[] = [];
  /** How much detail each copy had when it was last on the screen, and the picture before which it last moved. */
  private readonly detail: number[] = [];
  private readonly moved: number[] = [];
  /** Counts the pictures. */
  private now = 1;
  /** The largest models go to the graphics card when they are first needed, only one in each picture, so none is late because of them. */
  private busy = false;
  /** Numbers that nobody uses any more. */
  private readonly free: number[] = [];
  private readonly groups = new Set<Group>();

  constructor(private readonly painter: Painter) {}

  /**
   * `on` tells where all copies of it show. Without any model they show nowhere until `fill`. `spare` is how many more may show at once than those that are there
   * when it is first drawn.
   */
  shape(
    name: string,
    models: Models,
    on: number = ON.all,
    picture?: WebGLTexture,
    spare = 0,
  ) {
    const kind: Kind = {
      models: Array.from({ length: DETAILS }, (_, i) => models[i] ?? null),
      use: [],
      on,
      picture,
      copies: [],
      spare,
      batches: Array.from({ length: 3 * DETAILS }, () => null),
    };
    choose(kind);
    this.kinds.set(name, kind);
  }
  has(name: string) {
    return this.kinds.has(name);
  }
  /** How much detail a copy had when it was last on the screen. */
  shown(i: number) {
    return this.detail[i];
  }
  /** Brings a model that was missing. */
  fill(name: string, detail: number, model: Model) {
    const kind = this.kinds.get(name)!;
    kind.models[detail] = model;
    choose(kind);
    for (const i of kind.copies)
      if (!this.size[i]) this.size[i] = this.reach[i] = model.body.reach;
  }
  /** Show a shape in other places from now on, or nowhere. */
  show(name: string, on: number) {
    this.kinds.get(name)!.on = on;
  }

  /** One more copy. `matrix` places it and may be left out for something that is not there yet. `color` is for its tinted parts. */
  add(name: string, matrix?: Matrix4, color = 0xffffff) {
    const i = this.make(name, matrix, color);
    this.kinds.get(name)!.copies.push(i);
    return i;
  }
  /** Takes copies away for good. Their numbers go to others that come later. */
  remove(gone: readonly number[]) {
    if (!gone.length) return;
    const all = new Set(gone);
    for (const k of this.kinds.values())
      if (k.copies.some((i) => all.has(i)))
        k.copies = k.copies.filter((i) => !all.has(i));
    this.free.push(...gone);
  }
  /** Copies that will never move, all of them inside one ball. */
  gather(
    ball: Group["ball"],
    all: Iterable<readonly [name: string, matrix: Matrix4, color: number]>,
  ): Group {
    const lists: Group["lists"] = new Map();
    for (const [name, matrix, color] of all) {
      const i = this.make(name, matrix, color),
        list = lists.get(name);
      if (list) list.push(i);
      else lists.set(name, [i]);
    }
    const group = { ball, lists, seen: 0, whole: 0 };
    this.groups.add(group);
    return group;
  }
  scatter(group: Group) {
    this.groups.delete(group);
    for (const list of group.lists.values()) this.free.push(...list);
  }

  private make(name: string, matrix: Matrix4 | undefined, color: number) {
    const kind = this.kinds.get(name);
    if (!kind) throw new Error(`No shape called ${name}`);
    const i = this.free.pop() ?? this.size.length,
      o = SPAN * i;
    if (o + SPAN > this.data.length) {
      const more = new Uint32Array(this.data.length * 2);
      more.set(this.words);
      this.words = more;
      this.data = new Float32Array(more.buffer);
    }
    this.size[i] = this.reach[i] = kind.models.find(Boolean)?.body.reach ?? 0;
    this.detail[i] = 0;
    this.moved[i] = this.now;
    this.data.fill(0, o, o + SPAN);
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
    this.moved[i] = this.now;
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
    this.moved[i] = this.now;
  }

  /** Gets a model ready for one of the pictures, or returns null if it has to wait for the next one. */
  private open(kind: Kind, nth: number, detail: number): Batch | null {
    const { painter } = this,
      { body, glass } = kind.models[detail]!,
      { picture, copies, spare } = kind,
      on = 1 << nth,
      all = copies.length + spare,
      near = detail === DETAIL.near;
    if (near) {
      if (this.busy) return null;
      this.busy = true;
    }
    const room = near ? Math.min(NEAREST, all) : all,
      // Safari and Chrome on a Mac prepare a shader again for a buffer that ends after a single copy.
      places = painter.live((room + 1) * PLACED),
      solids = [painter.add(body, on, { places, picture })];
    if (glass && on === ON.screen)
      solids.push(painter.add(glass, on, { places, glass: true }));
    return (kind.batches[nth * DETAILS + detail] = {
      live: places,
      room,
      many: 0,
      has: new Int32Array(room).fill(-1),
      since: new Int32Array(room),
      from: room,
      to: 0,
      solids,
    });
  }

  /** Sends the copies that show in each of the pictures about to be drawn. */
  send(shots: readonly Shot[]) {
    this.busy = false;
    for (const g of this.groups) {
      g.seen = g.whole = 0;
      for (const { on, view } of shots)
        if (view.sees(...g.ball)) {
          g.seen |= on;
          if (view.within(...g.ball)) g.whole |= on;
        }
    }
    for (const [name, k] of this.kinds) {
      const { use, batches } = k;
      if (use[0] < 0) continue;
      for (const { on } of shots)
        for (let d = 0; d < DETAILS; d++) {
          const b = batches[(on >> 1) * DETAILS + d];
          if (b) b.many = 0;
        }
      if (k.on) {
        for (const i of k.copies) this.put(k, i, shots, k.on, 0);
        for (const { lists, seen, whole } of this.groups) {
          const list = seen & k.on ? lists.get(name) : undefined;
          if (list)
            for (const i of list) this.put(k, i, shots, seen & k.on, whole);
        }
      }
      for (const { on } of shots)
        for (let d = 0; d < DETAILS; d++) {
          const b = batches[(on >> 1) * DETAILS + d];
          if (!b) continue;
          for (const s of b.solids) s.copies = b.many;
          if (b.to > b.from) b.live.send(b.from * PLACED, b.to * PLACED);
          b.from = b.room;
          b.to = 0;
        }
    }
    this.now++;
  }

  /** Has a copy drawn in every picture that shows it. It can only be in those of `may`, and is sure to be in those of `sure`. */
  private put(
    k: Kind,
    i: number,
    shots: readonly Shot[],
    may: number,
    sure: number,
  ) {
    const { data, words, detail, now } = this,
      { use, batches } = k,
      o = SPAN * i,
      x = data[o + 3],
      y = data[o + 7],
      z = data[o + 11],
      r = this.reach[i];
    if (y < -90) return;
    for (const { on, view, scale, flat, most } of shots) {
      if (!(may & on) || !(sure & on || view.sees(x, y, z, r))) continue;
      const { eye } = view,
        size =
          (r * scale) /
          (flat
            ? 1
            : Math.sqrt(
                (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2,
              ) || 1);
      if (size < LEAST) continue;
      const nth = on >> 1;
      let d = most;
      while (
        d > 0 &&
        size * (d === DETAIL.near ? Math.min(1, REACH / r) : 1) <
          FROM[d] * (nth === 0 && detail[i] >= d ? KEEP : 1)
      )
        d--;
      // The model for that, or the next one that is ready and has room.
      for (d = use[d]; ; d = use[d - 1]) {
        const b = batches[nth * DETAILS + d] ?? this.open(k, nth, d);
        if (nth === 0) detail[i] = d;
        if (!b || b.many === b.room) {
          if (d && use[d - 1] < d) continue;
          break;
        }
        const n = b.many++;
        if (b.has[n] !== i || this.moved[i] > b.since[n]) {
          const to = b.live.words;
          for (let j = 0, at = SPAN * n; j < SPAN; j++)
            to[at + j] = words[o + j];
          b.has[n] = i;
          b.since[n] = now;
          b.from = Math.min(b.from, n);
          b.to = n + 1;
        }
        break;
      }
    }
  }
}

/** Finds the model for each amount of detail: the best that has no more than that, or else the simplest there is. */
function choose({ models, use }: Kind) {
  for (let d = 0, best = models.findIndex(Boolean); d < DETAILS; d++) {
    if (models[d]) best = d;
    use[d] = best;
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
