/**
 * Every tree the laser scan found. A few detailed trees are grown and lit once at the start, and painted from eight sides onto one picture.
 * Each distant tree is an upright card that blends the two pictures taken nearest to the camera's side. The nearest few are drawn whole.
 * This works because the sun stands still and no tree is turned.
 */
import { SUN } from "../draw/sun";
import type { Crown, Live, Painter, Solid } from "../draw/painter";
import { TREE_BYTES } from "../draw/uses";
import type { View } from "../draw/view";
import { BUSH, FIR, FIRS, HABITS, STANDS, YOUNG } from "./crowns";
import { clamp, lerp, mulberry, smooth } from "./kit";
import type { Lake } from "./lake";
import { Vector3, type Camera } from "./math";
import type { Woods } from "./woods";

/** `near`: metres within which trees are drawn whole. `reach`: where they stop being drawn. */
export interface TreeDetail {
  near: number;
  reach: number;
}

/** How many trees of each kind can be drawn whole, how many numbers each tree takes, and into how many groups they are sorted by distance. */
const WHOLE = 16,
  SPAN = TREE_BYTES / 4,
  GROUPS = 128,
  /** Trees are looked for in squares this many metres wide. */
  CELL = 120,
  /** Trees a little outside of the picture are chosen too, so the choice lasts until the camera has turned this far, in radians, or has come this share of the way to the nearest tree. */
  SLACK = 0.045;

export class Trees {
  readonly count: number;
  shown = 0;
  /** x, height of the ground, z, height. */
  private readonly place: Float32Array;
  /** Width, picture, tint. */
  private readonly shape: Float32Array;
  /** Height above the lake at which the sun clears whatever stands sunward of each tree. The tree itself does not count. */
  private readonly clear: Float32Array;
  private readonly cards: { solid: Solid; places: Live };
  private readonly whole: { solid: Solid; places: Live }[];
  private readonly many: Uint8Array;
  private readonly last = new Vector3(1e9, 0, 0);
  private readonly lastWay = new Vector3();
  private lens = 0;
  /** Metres from the camera to the nearest tree in sight. */
  private nearest = 0;
  private age = 1;
  /** How much of each tree shows: 1, or 0 while it stands in the way. Trees change over quickly, so none lingers half there. */
  private readonly there: Float32Array;
  private changing = false;
  /** The trees square by square, and seven numbers for each square: the middle of a ball around its trees, the ball's radius, their greatest height, and where its trees begin and end. */
  private readonly order: Uint32Array;
  private readonly squares: Float32Array;
  /** What is in view now: the trees, how far away each is, and how many are in each group. */
  private readonly found: Uint32Array;
  private readonly group: Uint8Array;
  private readonly starts = new Uint32Array(GROUPS + 1);

  constructor(
    painter: Painter,
    { all: trees, single }: Woods,
    crowns: Crown[],
    lake: Lake,
  ) {
    const random = mulberry(5),
      n = (this.count = trees.length / 5),
      flat = Math.hypot(SUN[0], SUN[2]);
    this.place = new Float32Array(n * 4);
    this.shape = new Float32Array(n * 3);
    this.clear = new Float32Array(n);
    this.there = new Float32Array(n).fill(1);
    this.many = new Uint8Array(crowns.length);
    for (let i = 0; i < single; i++) {
      const h = trees[5 * i + 3],
        evergreen = random() < 0.07 && h > 7,
        kind = evergreen
          ? FIR + Math.floor(random() * FIRS)
          : h < 5.5
            ? YOUNG
            : Math.floor(random() * HABITS.length),
        x = trees[5 * i],
        z = trees[5 * i + 2];
      this.place[4 * i] = x;
      this.place[4 * i + 1] = trees[5 * i + 1] - 0.25;
      this.place[4 * i + 2] = z;
      this.place[4 * i + 3] = h;
      const wide = (this.shape[3 * i] =
        (evergreen
          ? clamp(h * 0.4, 2.4, 8)
          : h * (kind === YOUNG ? BUSH : HABITS[kind]).wide) *
        (0.88 + random() * 0.32));
      this.shape[3 * i + 1] = kind;
      this.shape[3 * i + 2] = clamp(trees[5 * i + 4] + (random() - 0.5) * 0.7);
      const o = wide * 0.5 + 3,
        px = x + (SUN[0] / flat) * o,
        pz = z + (SUN[2] / flat) * o;
      this.clear[i] = lerp(
        lake.shadeTop(px, pz) - (o * SUN[1]) / flat,
        -60,
        smooth(700, 750, Math.max(Math.abs(px), Math.abs(pz))),
      );
    }
    for (let i = single, j = 5 * i; i < n; i++, j += 5) {
      const h = trees[j + 3];
      this.place.set([trees[j], trees[j + 1] - 1, trees[j + 2], h], 4 * i);
      this.shape.set([h * crowns[STANDS].wide, STANDS, trees[j + 4]], 3 * i);
      this.clear[i] = -60;
    }
    const cells = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const key =
          Math.floor(this.place[4 * i] / CELL) * 4096 +
          Math.floor(this.place[4 * i + 2] / CELL),
        list = cells.get(key);
      if (list) list.push(i);
      else cells.set(key, [i]);
    }
    this.order = Uint32Array.from([...cells.values()].flat());
    this.found = new Uint32Array(n);
    this.group = new Uint8Array(n);
    let from = 0;
    this.squares = Float32Array.from(
      [...cells.values()].flatMap((list) => {
        const low = [Infinity, Infinity, Infinity],
          high = [-Infinity, -Infinity, -Infinity];
        let tall = 0;
        for (const i of list) {
          const h = this.place[4 * i + 3];
          tall = Math.max(tall, h);
          for (let a = 0; a < 3; a++) {
            const v = this.place[4 * i + a] + (a === 1 ? h * 0.5 : 0);
            low[a] = Math.min(low[a], v);
            high[a] = Math.max(high[a], v);
          }
        }
        return [
          ...low.map((v, a) => (v + high[a]) / 2),
          Math.hypot(...low.map((v, a) => high[a] - v)) / 2,
          tall,
          from,
          (from += list.length),
        ];
      }),
    );
    const all = painter.live(n * TREE_BYTES),
      near = painter.live(STANDS * WHOLE * TREE_BYTES);
    this.cards = { solid: painter.addTrees(all, 0), places: all };
    this.whole = crowns.slice(0, STANDS).map((crown, kind) => ({
      solid: painter.addTrees(near, kind * WHOLE, crown),
      places: near,
    }));
  }

  /** Choose which trees to draw. Skipped while the last choice still serves. */
  sort(
    camera: Camera,
    view: View,
    focus: Vector3,
    detail: TreeDetail,
    dt: number,
    force = false,
    standing = 0,
  ) {
    this.age += dt;
    const { ahead } = camera,
      eye = camera.position,
      reach = eye.distanceTo(focus),
      moved = Math.max(
        this.last.distanceTo(eye) / Math.max(12, this.nearest),
        ahead.distanceTo(this.lastWay),
        Math.abs(camera.lens / this.lens - 1),
      );
    if (!force && !this.changing && (moved < SLACK || this.age < 0.016)) return;
    const step = force ? 1 : this.age * 3.5,
      { there } = this;
    this.changing = false;
    this.age = 0;
    this.last.copy(eye);
    this.lastWay.copy(ahead);
    this.lens = camera.lens;
    let nearest = Infinity;
    const { place, shape, clear: sunny, cards, whole, many } = this,
      C = cards.places.floats,
      W = whole[0].places.floats;
    let n = 0;
    many.fill(0);
    many[STANDS] = WHOLE; // those are only pictures
    const near = detail.near ** 2,
      far = detail.reach ** 2,
      margin = 14 + reach * 0.03;
    const dx = focus.x - eye.x,
      dz = focus.z - eye.z,
      flat = Math.hypot(dx, dz) || 1,
      ux = dx / flat,
      uz = dz / flat,
      slope = (focus.y - eye.y) / flat;
    // How far aside a tree must stand, or how far below the line of sight, to be left alone. In a narrow, tall picture one tree hides a lot more.
    // Where the camera stands on the shore, the trees beside it frame the picture.
    const narrow = smooth(1.5, 0.95, camera.aspect) * (1 - standing),
      spread = lerp(0.42, camera.aspect / camera.lens, narrow),
      clear = lerp(0.13, 0.62, narrow),
      keep = lerp(0.3, 0.85, narrow),
      low = lerp(0.05, 0.12, narrow);
    const { order, squares, found, group, starts } = this;
    starts.fill(0);
    for (let q = 0; q < squares.length; q += 7) {
      const sx = squares[q],
        sy = squares[q + 1],
        sz = squares[q + 2],
        around = squares[q + 3],
        tall = squares[q + 4] * 0.8 + margin,
        away = Math.hypot(sx - eye.x, sy - eye.y, sz - eye.z);
      if (
        away - around > detail.reach ||
        !view.sees(sx, sy, sz, around + tall + (away + around) * SLACK * 1.5)
      )
        continue;
      const all = view.within(sx, sy, sz, around); // then there is no need to ask for every tree
      for (let o = squares[q + 5]; o < squares[q + 6]; o++) {
        const i = order[o],
          k = 4 * i,
          x = place[k],
          z = place[k + 2],
          h = place[k + 3],
          y = place[k + 1] + h * 0.5,
          d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
        if (
          d > far ||
          !(
            all ||
            view.sees(x, y, z, h * 0.8 + margin + Math.sqrt(d) * SLACK * 1.5)
          )
        )
          continue;
        if (d < nearest) nearest = d;
        // Trees standing between the camera and what it looks at fade out of the way.
        let fade = 1;
        const along = (x - eye.x) * ux + (z - eye.z) * uz;
        if (along > -12 && along < flat * 0.97) {
          const aside = Math.max(
              0,
              Math.abs((x - eye.x) * uz - (z - eye.z) * ux) -
                shape[3 * i] * 0.4,
            ),
            open = smooth(
              keep,
              clear,
              aside / (9 + Math.max(0, along) * spread),
            ),
            over = place[k + 1] + h - (eye.y + slope * along) + reach * low;
          fade = 1 - open * smooth(0, 3 + reach * 0.02, over);
        }
        if (d < 30) fade *= smooth(3, 30, d);
        const want = there[i] > 0.5 ? (fade < 0.4 ? 0 : 1) : fade > 0.8 ? 1 : 0;
        if (there[i] !== want) {
          there[i] =
            want > there[i]
              ? Math.min(1, there[i] + step)
              : Math.max(0, there[i] - step);
          this.changing ||= there[i] !== want;
        }
        // The nearest come first, so whatever they hide costs next to nothing.
        const g = Math.min(
          GROUPS - 1,
          (Math.sqrt(d / far) ** 0.5 * GROUPS) | 0,
        );
        found[n] = i;
        group[n++] = g;
        starts[g + 1]++;
      }
    }
    for (let g = 0; g < GROUPS; g++) starts[g + 1] += starts[g];
    const put = (F: Float32Array, o: number, i: number, shows: number) => {
      const k = 4 * i,
        j = 3 * i;
      F[o] = place[k];
      F[o + 1] = place[k + 1];
      F[o + 2] = place[k + 2];
      F[o + 3] = place[k + 3];
      F[o + 4] = shape[j];
      F[o + 5] = shape[j + 1];
      F[o + 6] = shape[j + 2];
      F[o + 7] = shows;
      F[o + 8] = sunny[i];
    };
    for (let f = 0; f < n; f++) {
      const i = found[f],
        k = 4 * i,
        fade = there[i],
        kind = shape[3 * i + 1],
        close =
          many[kind] < WHOLE &&
          fade > 0.05 &&
          (place[k] - eye.x) ** 2 +
            (place[k + 1] + place[k + 3] * 0.5 - eye.y) ** 2 +
            (place[k + 2] - eye.z) ** 2 <
            near;
      if (close) put(W, (kind * WHOLE + many[kind]++) * SPAN, i, fade);
      put(C, starts[group[f]]++ * SPAN, i, close ? 2 : Math.min(0.99, fade));
    }
    this.nearest = Math.sqrt(nearest);
    cards.solid.copies = this.shown = n;
    cards.places.send(0, n * TREE_BYTES);
    whole.forEach(({ solid, places }, kind) => {
      solid.copies = many[kind];
      places.send(
        kind * WHOLE * TREE_BYTES,
        (kind * WHOLE + many[kind]) * TREE_BYTES,
      );
    });
  }
}
