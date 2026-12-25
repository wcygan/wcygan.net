/**
 * The Baja's way around the lake: endless, smooth, and different on every visit.
 * It grows one bend at a time, a few hundred metres ahead of the boat. Each new bend is the best of many tries, judged by
 * how much room it leaves around shores, piers, swimmers and the boats that will be there by then, by how new and how pretty the way is,
 * and by whether it leads toward the goal, which is something in sight that the boat has not been to lately.
 */
import { clamp, lerp, mulberry } from "./kit";
import type { Berth, Waters } from "./places";

/** Where another boat will be, one place per second from now: x, z, x, z. Keep `reach` metres away from it. */
export interface Forecast {
  path: Float32Array;
  reach: number;
}
/** All of them, set out for quick reading: how far to stay away from each, and where they all are in each second, x and z. */
interface Traffic {
  reaches: Float64Array;
  places: Float64Array;
  /** The last second that is known. */ last: number;
}
function listen(others: Forecast[]): Traffic {
  const many = others.length,
    seconds = many ? Math.min(...others.map((o) => o.path.length / 2)) : 1,
    places = new Float64Array(2 * many * seconds);
  others.forEach(({ path }, i) => {
    for (let a = 0; a < seconds; a++) {
      places[2 * (a * many + i)] = path[2 * a];
      places[2 * (a * many + i) + 1] = path[2 * a + 1];
    }
  });
  return {
    reaches: Float64Array.from(others, (o) => o.reach),
    places,
    last: seconds - 1,
  };
}
interface Bend {
  curve: number;
  ramp: number;
  hold: number;
}
interface Tip {
  x: number;
  z: number;
  yaw: number;
  bend: number;
  t: number;
  /** The least room on the way here. */ low: number;
}
/** Some bends in a row, where they end, and what is wrong with them. */
interface Path {
  tip: Tip;
  cost: number;
  bends: Bend[];
  /** One more bend that is worth a try. */ then?: Bend;
  /** The way out that it had in mind all along, which is always followed to its end. */
  safe?: boolean;
}

/** What the search for a bend has to know about. */
interface Around {
  traffic: Traffic;
  berths: Berth[];
  /** Everything worth seeing. */ close: Worth[];
}

/** Something worth going to, and how far from its middle it begins. */
export interface Worth {
  readonly x: number;
  readonly z: number;
  readonly wide: number;
}

/** How hard the boat turns, in m/s² to the side. */
const GRIP = 2.9,
  CELL = 40,
  /** What it costs to go straight away from the goal, for every step of a bend. */
  PULL = 0.3,
  /** Passing this close to something counts as having been there, and what that is worth. */
  CLOSE = 70,
  JOY = 5,
  /** The bends that a way is tried with after the first one. The boat can go in circles in the tightest of them. */
  TIGHT = 0.0195,
  CURVES = [0, -0.0065, 0.0065, -0.013, 0.013, -TIGHT, TIGHT],
  /** The room that such a circle takes from its middle, in metres. */
  CIRCLE = 1 / TIGHT + 6;
/** Metres planned ahead of the boat, at least. The camera looks this far too. */
export const AHEAD = 300;
/** With fewer metres than this, the next bend has to be found at once. */
const HURRY = 60,
  /** The lake is a grid of squares, `CELL` metres wide, that repeats after so many. The boat has forgotten a place long before it is in another with the same number. */
  SQUARES = 64,
  /** Beyond this distance to a place where it must not be, another boat no longer matters. */
  SHY = 20;

export class Voyage {
  /** One sample per metre. `bend` is how fast the heading changes, in radians per metre; `fast` the speed that suits the place. */
  readonly x: number[] = [];
  readonly z: number[] = [];
  readonly yaw: number[] = [];
  readonly bend: number[] = [];
  readonly fast: number[] = [];
  /** Metres already forgotten at the start of the lists. */
  private gone = 0;
  private random: () => number;
  /** How often the boat has been in each square lately. */
  private readonly heat = new Float64Array(SQUARES * SQUARES);
  /** Turning so far, fading with distance, so the boat does not go round and round. */
  private wound = 0;
  private mood = 12;
  /** What it has passed lately, from 1 down to 0. The boat forgets `seen` within a few bends, and `been` only after a long trip. */
  private readonly seen = new Map<Worth, number>();
  private readonly been = new Map<Worth, number>();
  private goal: Worth | null = null;
  /** Metres since it chose the goal. */
  private since = 0;
  /** The bends that it has in mind after those it has decided on. */
  private plan: Bend[] = [];
  /** Whether they keep clear of everything, and end where there is room for a circle. */
  sure = true;
  /** The search for the next bend, while it is going on. */
  private search: Generator<void, void> | null = null;

  constructor(
    private readonly waters: Waters,
    seed: number,
    start: { x: number; z: number; yaw: number },
    /** All there is to see, some of which may move. */
    private readonly sights: readonly Worth[],
  ) {
    this.random = mulberry(seed);
    const { x, z, yaw } = start,
      tip = { x, z, yaw, bend: 0, t: 0, low: Infinity };
    this.push(tip);
    this.grow(
      tip,
      // Nearly straight, for as long as the camera waits up above.
      { curve: (this.random() - 0.5) * 0.002, ramp: 40, hold: 120 },
    );
  }

  /** How far the way is known, in metres from the start. */
  get end() {
    return this.gone + this.x.length - 1;
  }

  /** Place, heading and bend after `s` metres. A curve through the samples that keeps to their headings, so the boat glides rather than going from point to point. */
  at(s: number, out: { x: number; z: number; yaw: number; bend: number }) {
    const { x, z, yaw, bend } = this,
      u = clamp(s - this.gone, 0, x.length - 1.001),
      i = u | 0,
      t = u - i,
      q = t * t,
      c = q * t,
      a = yaw[i],
      b = yaw[i + 1],
      p = 3 * q - 2 * c,
      m = c - 2 * q + t,
      n = c - q;
    out.x = x[i] + (x[i + 1] - x[i]) * p - Math.sin(a) * m - Math.sin(b) * n;
    out.z = z[i] + (z[i + 1] - z[i]) * p - Math.cos(a) * m - Math.cos(b) * n;
    out.yaw = a + (b - a) * p + bend[i] * m + bend[i + 1] * n;
    out.bend = lerp(bend[i], bend[i + 1], t);
    return out;
  }

  /** A speed that suits the bend here and the ones just ahead. */
  pace(s: number) {
    let v = Infinity;
    const i = Math.max(0, Math.round(s - this.gone));
    for (let k = 0; k <= 32; k += 8)
      v = Math.min(
        v,
        Math.sqrt(
          (this.fast[Math.min(this.fast.length - 1, i + k)] ?? 10) ** 2 +
            2 * 1.1 * k,
        ),
      );
    return v;
  }

  /** Goes on with the search for the way, for so many steps, unless it already reaches far enough past `s`. A bend takes about 50 steps, so a boat that is under way never has to stop for it. */
  extend(s: number, others: () => Forecast[], steps = Infinity) {
    if (this.end - s < HURRY) steps = Infinity;
    while (steps > 0 && this.end - s < AHEAD) {
      this.search ??= this.leg(this.tip(s), listen(others()));
      for (; steps > 0 && this.search; steps--)
        if (this.search.next().done) this.search = null;
    }
    if (s - this.gone > 3000) {
      for (const list of [this.x, this.z, this.yaw, this.bend, this.fast])
        list.splice(0, 2000);
      this.gone += 2000;
    }
  }

  /** The end of the way, and when a boat that is at `s` now will be there. */
  private tip(s: number): Tip {
    const n = this.x.length - 1;
    let t = 0;
    for (let i = Math.max(0, Math.round(s - this.gone)); i < n; i++)
      t += 1 / this.fast[i];
    return {
      x: this.x[n],
      z: this.z[n],
      yaw: this.yaw[n],
      bend: this.bend[n],
      t,
      low: Infinity,
    };
  }

  /** Whether the way from `s` on comes this close to a place. */
  near(x: number, z: number, within: number, s: number) {
    for (
      let i = Math.max(0, Math.round(s - this.gone));
      i < this.x.length;
      i += 8
    )
      if (Math.hypot(this.x[i] - x, this.z[i] - z) < within) return true;
    return false;
  }

  /** Whether the boat, at `s` now, would come too close to another one on the part of the way that is decided, or could for a while after that, wherever it turns. */
  meets({ path, reach }: Forecast, s: number) {
    let t = 0;
    for (
      let i = Math.max(0, Math.round(s - this.gone));
      i < this.x.length;
      i++
    ) {
      const a = 2 * Math.min(path.length / 2 - 1, Math.round(t));
      if (Math.hypot(path[a] - this.x[i], path[a + 1] - this.z[i]) < reach)
        return true;
      t += 1 / this.fast[i];
    }
    const { x, z } = this.tip(s);
    for (let i = Math.ceil(t); i < Math.min(path.length / 2, t + 16); i++)
      if (
        Math.hypot(path[2 * i] - x, path[2 * i + 1] - z) <
        reach + 10 * (i - t)
      )
        return true;
    return false;
  }

  /** Something has moved, so what was found out about the next bend is no longer true. */
  renew(moved?: Worth) {
    this.search = null;
    if (!moved) return;
    this.seen.delete(moved);
    this.been.delete(moved);
    if (this.goal === moved) this.goal = null;
  }

  /** Forget the way from `s` metres on. What comes instead depends on `seed`. */
  turnOff(s: number, seed: number) {
    const n = clamp(Math.round(s - this.gone), 1, this.x.length - 1) + 1;
    for (const list of [this.x, this.z, this.yaw, this.bend, this.fast])
      list.length = n;
    this.plan = [];
    this.random = mulberry(seed);
    this.mood = this.hurry();
    this.search = this.goal = null;
    this.wound = 0;
    for (let i = 1; i < n; i++)
      this.wound =
        this.wound * Math.exp(-1 / 420) + this.yaw[i] - this.yaw[i - 1];
  }

  /** A speed for the open water, in metres per second. */
  private hurry() {
    return 9.8 + this.random() * 4.2;
  }

  /** Choose where to go next, once the boat is there or has tried for long enough. */
  private aim({ x, z, yaw }: Tip) {
    const far = (p: Worth) => Math.hypot(p.x - x, p.z - z),
      { goal, random, been } = this;
    if (goal) {
      const there = far(goal) < goal.wide + CLOSE + 60;
      if (!there && this.since < 3000) return;
      been.set(goal, 1);
    }
    this.goal = null;
    this.since = 0;
    let best = -Infinity;
    for (const p of this.sights) {
      const d = far(p);
      if (d < p.wide + 250 || d > 2600) continue;
      const ahead =
          -(Math.sin(yaw) * (p.x - x) + Math.cos(yaw) * (p.z - z)) / d,
        worth =
          random() * 0.8 -
          1.4 * (been.get(p) ?? 0) -
          Math.abs(d - 1000) / 1600 +
          0.4 * ahead;
      if (worth < best || !this.straight(x, z, p, d - p.wide)) continue;
      best = worth;
      this.goal = p;
    }
  }

  /** Whether there is water all the way to something, for the first `far` metres. */
  private straight(x: number, z: number, p: Worth, far: number) {
    const d = Math.hypot(p.x - x, p.z - z);
    for (let s = 60; s < far; s += 50)
      if (
        this.waters.open(x + ((p.x - x) * s) / d, z + ((p.z - z) * s) / d) < 4
      )
        return false;
    return true;
  }

  /** Choose the next bend: try many, follow the most promising ones through two more bends, and take the first step of the best way found. */
  private *leg(tip: Tip, traffic: Traffic): Generator<void, void> {
    const { random } = this,
      list: Path[] = [];
    if (random() < 0.4) this.mood = this.hurry();
    this.aim(tip);
    // Three bends in a row are no longer than this.
    const long = 700,
      around: Around = {
        traffic,
        berths: this.waters.around(tip.x, tip.z, long),
        close: this.sights.filter(
          (p) => Math.hypot(p.x - tip.x, p.z - tip.z) < long + p.wide + CLOSE,
        ),
      },
      begin = (first: Bend, extra: number, then?: Bend) => {
        const end = { ...tip, low: Infinity },
          cost = this.judge(end, first, around, 1),
          turned = this.wound + end.yaw - tip.yaw;
        list.push({
          tip: end,
          cost: cost + extra + turned * turned * 0.75,
          bends: [first],
          then,
        });
      };
    // What it had in mind when it chose the last bend, so that a way out is never lost once it is found.
    const [next, after] = this.plan;
    if (next) begin(next, 3 + Math.abs(next.curve) * 130, after);
    // Tighter bends than people find comfortable are only for getting out of a corner.
    for (const size of this.sure
      ? [0, 0.0035, 0.007, 0.011, 0.0155, 0.02]
      : [0, 0.007, 0.0155, 0.02, 0.026])
      for (const side of size ? [-1, 1] : [1]) {
        for (let k = 0; k < 3; k++)
          // Long sweeping bends, or a short one when there is little room.
          begin(
            this.shape(
              tip.bend,
              side * size * (0.85 + random() * 0.3),
              k < 2 ? 45 + random() * 105 : 10,
            ),
            random() * 7 + size * 130 + (k < 2 ? 0 : 6),
          );
        yield;
      }
    let best = list.sort((a, b) => a.cost - b.cost);
    for (const [hold, weight, keep] of [
      [80, 0.4, 14],
      [130, 0.25, 1],
    ]) {
      // The best ways so far, best first. Whatever costs more than the last of them is not followed to its end.
      const top: Path[] = [],
        out: Path[] = [];
      for (const { tip, cost, bends, then } of best) {
        const curves = CURVES.map((curve) => this.shape(tip.bend, curve, hold));
        if (then) curves.push(then);
        for (const bend of curves) {
          const safe = bend === then,
            limit = safe || top.length < keep ? Infinity : top[keep - 1].cost;
          if (cost - weight * JOY > limit) continue;
          const end = { ...tip },
            path = { tip: end, cost, bends: [...bends, bend], safe };
          path.cost += this.judge(end, bend, around, weight, limit - cost);
          if (keep === 1 && path.cost < limit)
            path.cost += this.trapped(end, around.berths);
          if (safe) out.push(path);
          else if (path.cost >= limit) continue;
          let i = top.length;
          while (i && top[i - 1].cost > path.cost) i--;
          top.splice(i, 0, path);
          if (top.length > keep) top.pop();
        }
        yield;
      }
      best = top.concat(out.filter((path) => !top.includes(path)));
    }
    const [{ tip: end, bends }] = best;
    this.plan = bends.slice(1);
    this.sure = end.low >= 0 && !this.trapped(end);
    this.grow(tip, bends[0]);
  }

  private shape(from: number, curve: number, hold: number): Bend {
    return { curve, ramp: 36 + 1400 * Math.abs(curve - from), hold };
  }

  /** Follow a bend from `tip`, which moves along, and add up what is wrong with it. It stops early when that is sure to be more than `limit`. */
  private judge(
    tip: Tip,
    { curve, ramp, hold }: Bend,
    { traffic: { reaches, places, last }, berths, close }: Around,
    weight: number,
    limit = Infinity,
  ) {
    const step = 5,
      { goal, waters, heat } = this,
      from = tip.bend,
      n = Math.round((ramp + hold) / step),
      many = reaches.length,
      enough = limit + weight * JOY;
    let cost = 0,
      near = 1,
      what: Worth | null = null;
    for (let i = 1; i <= n; i++) {
      const k = ease(from, curve, (i * step) / ramp),
        { x: wasX, z: wasZ } = tip;
      advance(tip, k, step);
      const { x, z } = tip;
      tip.t += step / this.speed(k);
      const room = waters.room(x, z, berths);
      if (room < tip.low) tip.low = room;
      if (room < 0) cost += 400 - room * 60;
      else if (room < 14) cost += (14 - room) * 0.12;
      for (
        let j = 0, o = 2 * many * Math.min(last, Math.round(tip.t));
        j < many;
        j++, o += 2
      ) {
        const dx = places[o] - x,
          dz = places[o + 1] - z,
          far = dx * dx + dz * dz,
          reach = reaches[j];
        if (far >= (reach + SHY) * (reach + SHY)) continue;
        const d = Math.sqrt(far);
        cost += d < reach ? 400 + (reach - d) * 40 : (reach + SHY - d) * 0.05;
      }
      cost += weight * heat[squareOf(x, z)] * 0.55;
      if (goal) {
        const gx = goal.x - x,
          gz = goal.z - z;
        cost +=
          weight *
          PULL *
          (1 -
            ((x - wasX) * gx + (z - wasZ) * gz) /
              (step * (Math.sqrt(gx * gx + gz * gz) + 1)));
      }
      if (cost > enough) return cost;
      if (i % 4 === 0)
        for (const p of close) {
          const dx = p.x - x,
            dz = p.z - z,
            reach = p.wide + CLOSE,
            far = (dx * dx + dz * dz) / (reach * reach);
          if (far < near) {
            near = far;
            what = p;
          }
        }
    }
    tip.bend = curve;
    // Passing close to something worth seeing is good, more so if the boat has not been there lately.
    if (what) cost -= weight * JOY * (1 - (this.seen.get(what) ?? 0));
    return cost;
  }

  /** The middle of the smallest circle that the boat can go in from here, to the left or to the right. */
  private circle({ x, z, yaw, bend }: Tip, side: 1 | -1): [number, number] {
    const { curve, ramp } = this.shape(bend, side * TIGHT, 0),
      turned = (ramp * (bend + curve)) / 2,
      way = (ramp * (2 * bend + curve)) / 6,
      ahead = ramp * Math.cos(way) - (side * Math.sin(turned)) / TIGHT,
      left = ramp * Math.sin(way) + (side * Math.cos(turned)) / TIGHT,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    return [x - s * ahead - c * left, z - c * ahead + s * left];
  }

  /** What it costs to end up where there is no room for a full circle on either side. From everywhere else there is a way out. */
  private trapped(tip: Tip, berths?: Berth[]) {
    const room = Math.max(
      this.waters.room(...this.circle(tip, 1), berths),
      this.waters.room(...this.circle(tip, -1), berths),
    );
    return room < CIRCLE ? 300 + 20 * (CIRCLE - room) : 0;
  }

  /** Whether something that the boat has to stay `away` metres from would stand in its way, or shut it in. */
  blocked(x: number, z: number, away: number, s: number) {
    if (this.near(x, z, away, s)) return true;
    const tip = this.tip(s);
    for (const { curve, ramp, hold } of this.plan) {
      const from = tip.bend;
      for (let i = 10; i <= ramp + hold; i += 10) {
        advance(tip, ease(from, curve, i / ramp), 10);
        if (Math.hypot(tip.x - x, tip.z - z) < away) return true;
      }
    }
    return ![1 as const, -1 as const].some((side) => {
      const [u, v] = this.circle(tip, side);
      return (
        this.waters.room(u, v) >= CIRCLE &&
        Math.hypot(u - x, v - z) > away + CIRCLE
      );
    });
  }

  private speed(bend: number) {
    return Math.min(
      this.mood,
      Math.sqrt(GRIP / Math.max(1e-4, Math.abs(bend))),
    );
  }

  private grow(tip: Tip, { curve, ramp, hold }: Bend) {
    const from = tip.bend,
      start = tip.yaw,
      n = Math.round(ramp + hold);
    for (let i = 1; i <= n; i++) {
      advance(tip, ease(from, curve, i / ramp), 1);
      this.push(tip);
    }
    this.wound = this.wound * Math.exp(-n / 420) + tip.yaw - start;
    const { heat } = this,
      cool = Math.exp(-n / 2600);
    for (let i = 0; i < heat.length; i++) heat[i] *= cool;
    for (const [k, v] of this.seen) this.seen.set(k, v * Math.exp(-n / 1500));
    for (const [k, v] of this.been) this.been.set(k, v * Math.exp(-n / 9000));
    this.since += n;
    for (let i = this.x.length - n; i < this.x.length; i += 8) {
      const c = squareOf(this.x[i], this.z[i]);
      heat[c] = Math.min(1.6, heat[c] + 0.2);
      for (const p of this.sights)
        if (Math.hypot(p.x - this.x[i], p.z - this.z[i]) < p.wide + CLOSE) {
          this.seen.set(p, 1);
          this.been.set(p, 1);
        }
    }
  }

  private push(tip: Tip) {
    this.x.push(tip.x);
    this.z.push(tip.z);
    this.yaw.push(tip.yaw);
    this.bend.push(tip.bend);
    this.fast.push(this.speed(tip.bend));
  }
}

/** Go some metres farther, on the heading halfway through them. */
function advance(tip: Tip, bend: number, step: number) {
  const turn = ((tip.bend + bend) / 2) * step,
    way = tip.yaw + turn / 2;
  tip.x -= Math.sin(way) * step;
  tip.z -= Math.cos(way) * step;
  tip.yaw += turn;
  tip.bend = bend;
}
const squareOf = (x: number, z: number) =>
  (Math.floor(x / CELL) & (SQUARES - 1)) * SQUARES +
  (Math.floor(z / CELL) & (SQUARES - 1));
/** From one bend to the next with no jerk at either end. */
const ease = (a: number, b: number, u: number) => {
  const t = clamp(u);
  return a + (b - a) * t * t * t * (t * (6 * t - 15) + 10);
};
