/**
 * The trees up close, block by block. A few detailed trees are grown and lit once at the start, and painted from eight sides onto one picture.
 * Each tree is an upright card that blends the two pictures taken nearest to the camera's side. The nearest few are drawn whole.
 * This works because the sun stands still and no tree is turned. Farther away the painter draws all of them, and nobody sorts those: see `setWoods`.
 */
import type { Crown, Live, Painter, Solid } from "../draw/painter";
import { TREE_BYTES } from "../draw/uses";
import type { View } from "../draw/view";
import { STANDS } from "./crowns";
import { SHOWN, SQUARE_SPAN, TREE_SPAN, type Grove } from "./grove";
import { lerp, smooth } from "./kit";
import { Vector3, type Camera } from "./math";

/** `near`: metres within which trees are drawn whole. `reach`: where they stop being drawn. */
export interface TreeDetail {
  near: number;
  reach: number;
}

/** How many trees of each kind can be drawn whole, how many there may be on cards, and into how many groups they are sorted by distance. */
const WHOLE = 16,
  MOST = 14000,
  GROUPS = 128,
  /** Those farther away than this are all in the last group. */
  FAR = 1800,
  /** Trees a little outside of the picture are chosen too, so the choice lasts until the camera has turned this far, in radians, or has come this share of the way to the nearest tree. */
  SLACK = 0.045;

interface Stand extends Grove {
  /** How much of each tree shows: 1, or 0 while it stands in the way. Trees change over quickly, so none lingers half there. */
  there: Float32Array;
  /** How much of all of them shows. */ shows: number;
}

export class Trees {
  shown = 0;
  private readonly blocks = new Map<number, Stand>();
  private stands: Stand[] = [];
  private readonly cards: { solid: Solid; places: Live };
  private readonly whole: { solid: Solid; places: Live }[];
  private readonly many: Uint8Array;
  private readonly last = new Vector3(1e9, 0, 0);
  private readonly lastWay = new Vector3();
  private lens = 0;
  /** Metres from the camera to the nearest tree in sight. */
  private nearest = 0;
  private age = 1;
  private changing = false;
  /** What is in view now: the trees, whose they are, how far away each is, and how many are in each group. */
  private readonly found = new Uint32Array(MOST);
  private readonly from = new Uint8Array(MOST);
  private readonly group = new Uint8Array(MOST);
  private readonly starts = new Uint32Array(GROUPS + 1);

  constructor(painter: Painter, crowns: Crown[]) {
    this.many = new Uint8Array(crowns.length);
    const all = painter.live(MOST * TREE_BYTES),
      near = painter.live(STANDS * WHOLE * TREE_BYTES);
    this.cards = { solid: painter.addTrees(all, 0), places: all };
    this.whole = crowns.slice(0, STANDS).map((crown, kind) => ({
      solid: painter.addTrees(near, kind * WHOLE, crown),
      places: near,
    }));
  }

  /** The trees of a block. `shows` is how much of them does, from 0 to 1. */
  add(n: number, grove: Grove, shows: number) {
    this.blocks.set(n, {
      ...grove,
      shows,
      there: new Float32Array(grove.all.length / TREE_SPAN).fill(1),
    });
    this.changed();
  }
  remove(n: number) {
    this.blocks.delete(n);
    this.changed();
  }
  show(n: number, shows: number) {
    const stand = this.blocks.get(n);
    if (stand) stand.shows = shows;
    this.changing = true;
  }
  private changed() {
    this.stands = [...this.blocks.values()];
    this.changing = true;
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
    const { ahead, position: eye } = camera,
      reach = eye.distanceTo(focus),
      moved = Math.max(
        this.last.distanceTo(eye) / Math.max(12, this.nearest),
        ahead.distanceTo(this.lastWay),
        Math.abs(camera.lens / this.lens - 1),
      );
    if (!force && !this.changing && (moved < SLACK || this.age < 0.016)) return;
    const step = force ? 1 : this.age * 3.5;
    this.changing = false;
    this.age = 0;
    this.last.copy(eye);
    this.lastWay.copy(ahead);
    this.lens = camera.lens;
    let nearest = Infinity;
    const { cards, whole, many, stands, found, from, group, starts } = this,
      near = detail.near ** 2,
      far = detail.reach ** 2,
      margin = 14 + reach * 0.03,
      dx = focus.x - eye.x,
      dz = focus.z - eye.z,
      flat = Math.hypot(dx, dz) || 1,
      ux = dx / flat,
      uz = dz / flat,
      slope = (focus.y - eye.y) / flat;
    many.fill(0);
    // How far aside a tree must stand, or how far below the line of sight, to be left alone. In a narrow, tall picture one tree hides a lot more.
    // Where the camera stands on the shore, the trees beside it frame the picture.
    const narrow = smooth(1.5, 0.95, camera.aspect) * (1 - standing),
      spread = lerp(0.42, camera.aspect / camera.lens, narrow),
      clear = lerp(0.13, 0.62, narrow),
      keep = lerp(0.3, 0.85, narrow),
      low = lerp(0.05, 0.12, narrow);
    let n = 0;
    starts.fill(0);
    for (let s = 0; s < stands.length; s++) {
      const { all, squares, there } = stands[s];
      for (let q = 0; q < squares.length; q += SQUARE_SPAN) {
        const sx = squares[q],
          sy = squares[q + 1],
          sz = squares[q + 2],
          around = squares[q + 3],
          tall = squares[q + 4] * 0.8 + margin,
          away = Math.sqrt(
            (sx - eye.x) ** 2 + (sy - eye.y) ** 2 + (sz - eye.z) ** 2,
          );
        if (
          away - around > detail.reach ||
          !view.sees(sx, sy, sz, around + tall + (away + around) * SLACK * 1.5)
        )
          continue;
        const whole = view.within(sx, sy, sz, around), // then there is no need to ask for every tree
          last = squares[q + 6];
        for (let i = squares[q + 5]; i < last; i++) {
          const o = TREE_SPAN * i,
            x = all[o],
            z = all[o + 2],
            h = all[o + 3],
            y = all[o + 1] + h * 0.5,
            ex = x - eye.x,
            ey = y - eye.y,
            ez = z - eye.z,
            d = ex * ex + ey * ey + ez * ez;
          if (
            d > far ||
            !(
              whole ||
              view.sees(x, y, z, h * 0.8 + margin + Math.sqrt(d) * SLACK * 1.5)
            )
          )
            continue;
          if (d < nearest) nearest = d;
          // Trees standing between the camera and what it looks at fade out of the way.
          let fade = 1;
          const along = ex * ux + ez * uz;
          if (along > -12 && along < flat * 0.97) {
            const aside = Math.max(
                0,
                Math.abs(ex * uz - ez * ux) - all[o + 4] * 0.4,
              ),
              open = smooth(
                keep,
                clear,
                aside / (9 + Math.max(0, along) * spread),
              ),
              over = all[o + 1] + h - (eye.y + slope * along) + reach * low;
            fade = 1 - open * smooth(0, 3 + reach * 0.02, over);
          }
          if (d < 30) fade *= smooth(3, 30, d);
          const want =
            there[i] > 0.5 ? (fade < 0.4 ? 0 : 1) : fade > 0.8 ? 1 : 0;
          if (there[i] !== want) {
            there[i] =
              want > there[i]
                ? Math.min(1, there[i] + step)
                : Math.max(0, there[i] - step);
            this.changing ||= there[i] !== want;
          }
          if (n === MOST) break;
          // The nearest come first, so whatever they hide costs next to nothing.
          const g = Math.min(
            GROUPS - 1,
            (Math.sqrt(Math.sqrt(d) / FAR) * GROUPS) | 0,
          );
          found[n] = i;
          from[n] = s;
          group[n++] = g;
          starts[g + 1]++;
        }
      }
    }
    for (let g = 0; g < GROUPS; g++) starts[g + 1] += starts[g];
    const C = cards.places.floats,
      W = whole[0].places.floats;
    for (let f = 0; f < n; f++) {
      const { all, there, shows } = stands[from[f]],
        i = found[f],
        o = TREE_SPAN * i,
        share = there[i] * shows,
        kind = all[o + 5],
        close =
          many[kind] < WHOLE &&
          share > 0.05 &&
          (all[o] - eye.x) ** 2 +
            (all[o + 1] + all[o + 3] * 0.5 - eye.y) ** 2 +
            (all[o + 2] - eye.z) ** 2 <
            near,
        at = starts[group[f]]++ * TREE_SPAN;
      if (close) {
        const w = (kind * WHOLE + many[kind]++) * TREE_SPAN;
        for (let k = 0; k < TREE_SPAN; k++) W[w + k] = all[o + k];
        W[w + 7] = share;
      }
      for (let k = 0; k < TREE_SPAN; k++) C[at + k] = all[o + k];
      C[at + 7] = close ? 2 : Math.min(SHOWN, share);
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
