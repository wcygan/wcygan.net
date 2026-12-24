/**
 * Every tree the laser scan found. A few detailed trees are grown and lit once at the start, and painted from eight sides onto one picture.
 * Each distant tree is an upright card that blends the two pictures taken nearest to the camera's side. The nearest few are drawn whole.
 * This works because the sun stands still and no tree is turned.
 */
import { SUN } from "../draw/light";
import {
  TREE_BYTES,
  type Crown,
  type Live,
  type Painter,
  type Solid,
} from "../draw/painter";
import type { View } from "../draw/view";
import { BUSH, FIR, FIRS, HABITS, YOUNG } from "./crowns";
import { clamp, lerp, mulberry, smooth } from "./kit";
import type { Lake } from "./lake";
import { Vector3, type Camera } from "./math";

/** `near`: metres within which trees are drawn whole. `reach`: where they stop being drawn. */
export interface TreeDetail {
  near: number;
  reach: number;
}

/** How many trees of each kind can be drawn whole, and how many numbers each tree takes. */
const WHOLE = 16,
  SPAN = TREE_BYTES / 4;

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
  private age = 1;
  /** How much of each tree shows: 1, or 0 while it stands in the way. Trees change over quickly, so none lingers half there. */
  private readonly there: Float32Array;
  private changing = false;

  /** `trees`: x, height of the ground, z, height and tint of each. */
  constructor(
    painter: Painter,
    trees: Float32Array,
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
    for (let i = 0; i < n; i++) {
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
    const all = painter.live(n * TREE_BYTES),
      near = painter.live(crowns.length * WHOLE * TREE_BYTES);
    this.cards = { solid: painter.addTrees(all, 0), places: all };
    this.whole = crowns.map((crown, kind) => ({
      solid: painter.addTrees(near, kind * WHOLE, crown),
      places: near,
    }));
  }

  /** Choose which trees to draw. Skipped while the camera has barely moved. */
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
    const { ahead } = camera;
    const eye = camera.position,
      reach = eye.distanceTo(focus),
      moved =
        this.last.distanceTo(eye) / Math.max(20, reach) +
        ahead.distanceTo(this.lastWay);
    if (
      !force &&
      !this.changing &&
      (moved < 0.0004 || (moved < 0.03 && this.age < 0.05))
    )
      return;
    const step = force ? 1 : this.age * 3.5,
      { there } = this;
    this.changing = false;
    this.age = 0;
    this.last.copy(eye);
    this.lastWay.copy(ahead);
    const { edges: E } = view,
      { place, shape, clear: sunny, cards, whole, many } = this,
      C = cards.places.floats,
      W = whole[0].places.floats;
    let n = 0;
    many.fill(0);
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
    const put = (F: Float32Array, o: number, i: number, shows: number) => {
      F.set(place.subarray(4 * i, 4 * i + 4), o);
      F.set(shape.subarray(3 * i, 3 * i + 3), o + 4);
      F[o + 7] = shows;
      F[o + 8] = sunny[i];
    };
    for (let i = 0, k = 0; i < this.count; i++, k += 4) {
      const x = place[k],
        z = place[k + 2],
        h = place[k + 3],
        y = place[k + 1] + h * 0.5,
        d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
      if (d > far) continue;
      const r = -(h * 0.8 + margin);
      let out = false;
      for (let j = 0; j < 16; j += 4)
        if (E[j] * x + E[j + 1] * y + E[j + 2] * z + E[j + 3] < r) {
          out = true;
          break;
        }
      if (out) continue;
      // Trees standing between the camera and what it looks at fade out of the way.
      let fade = 1;
      const along = (x - eye.x) * ux + (z - eye.z) * uz,
        w = shape[3 * i];
      if (along > -12 && along < flat * 0.97) {
        const aside = Math.max(
            0,
            Math.abs((x - eye.x) * uz - (z - eye.z) * ux) - w * 0.4,
          ),
          open = smooth(keep, clear, aside / (9 + Math.max(0, along) * spread)),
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
      fade = there[i];
      const kind = shape[3 * i + 1],
        close = d < near && many[kind] < WHOLE && fade > 0.05;
      if (close) put(W, (kind * WHOLE + many[kind]++) * SPAN, i, fade);
      put(C, n++ * SPAN, i, close ? 2 : Math.min(0.99, fade));
    }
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
