/**
 * The Baja's way around the bay: endless, smooth, and different on every visit.
 * It grows one bend at a time, a few hundred metres ahead of the boat. Each new bend is the best of many tries, judged by
 * how much room it leaves around shores, piers, swimmers and the boats that will be there by then, and by how new and how pretty the way is.
 */
import { clamp, lerp, mulberry } from "./kit";
import { MAIL_STOPS, PARTIES, type P, type Waters } from "./places";

/** Where another boat will be, one place per second from now: x, z, x, z. Keep `reach` metres away from it. */
export interface Forecast {
  path: Float32Array;
  reach: number;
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
}

/** What may follow after the next bend. */
const BENDS = [0, -0.0065, 0.0065, -0.013, 0.013, -0.0195, 0.0195];
/** How hard the boat turns, in m/s² to the side. */
const GRIP = 2.9,
  CELL = 40,
  WORTH: P[] = [
    ...PARTIES.map((p) => [p.x, p.z] as P),
    ...MAIL_STOPS.map((s) => s.edge),
    [230, -500],
    [415, 95],
    [60, 165],
    [560, -40],
  ];
/** Metres planned ahead of the boat, at least. The camera looks this far too. */
export const AHEAD = 300;
/** How near something worth seeing has to be to count, in metres, and what it is worth. */
const SIGHT = 130,
  JOY = 5;
/** The bay in squares, `CELL` metres wide: how many there are across and down, and the numbers of the first ones. */
const ACROSS = 32,
  DOWN = 32,
  FROM_X = -8,
  FROM_Z = -16;
/** Beyond this distance to a place where it must not be, another boat no longer matters. */
const SHY = 20;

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
  private readonly heat = new Float64Array(ACROSS * DOWN);
  /** Turning so far, fading with distance, so the boat does not go round and round. */
  private wound = 0;
  private mood = 12;
  /** How lately the boat passed each of the things in WORTH, from 0 to 1. */
  private readonly seen = new Float64Array(WORTH.length);
  /** The others, set out for quick reading: how far to stay away from each, and where they all are in each second, x and z. */
  private reaches = new Float64Array(0);
  private places = new Float64Array(0);

  constructor(
    private readonly waters: Waters,
    seed: number,
    start: { x: number; z: number; yaw: number },
  ) {
    this.random = mulberry(seed);
    this.push({ ...start, bend: 0, t: 0 });
    this.grow(
      { x: start.x, z: start.z, yaw: start.yaw, bend: 0, t: 0 },
      { curve: (this.random() - 0.5) * 0.004, ramp: 40, hold: 40 },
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

  /** Add to the way until it reaches far enough past `s`. */
  extend(s: number, others: Forecast[]) {
    if (this.end - s < AHEAD) this.listen(others);
    while (this.end - s < AHEAD) {
      const n = this.x.length - 1;
      let t = 0;
      for (let i = Math.max(0, Math.round(s - this.gone)); i < n; i++)
        t += 1 / this.fast[i];
      this.leg({
        x: this.x[n],
        z: this.z[n],
        yaw: this.yaw[n],
        bend: this.bend[n],
        t,
      });
    }
    if (s - this.gone > 3000) {
      for (const list of [this.x, this.z, this.yaw, this.bend, this.fast])
        list.splice(0, 2000);
      this.gone += 2000;
    }
  }

  /** Forget the way from `s` metres on. What comes instead depends on `seed`. */
  turnOff(s: number, seed: number) {
    const n = clamp(Math.round(s - this.gone), 1, this.x.length - 1) + 1;
    for (const list of [this.x, this.z, this.yaw, this.bend, this.fast])
      list.length = n;
    this.random = mulberry(seed);
    this.wound = 0;
    for (let i = 1; i < n; i++)
      this.wound =
        this.wound * Math.exp(-1 / 420) + this.yaw[i] - this.yaw[i - 1];
  }

  private listen(others: Forecast[]) {
    const many = others.length,
      seconds = Math.min(...others.map((o) => o.path.length / 2));
    this.reaches = Float64Array.from(others, (o) => o.reach);
    this.places = new Float64Array(many ? 2 * many * seconds : 0);
    others.forEach(({ path }, i) => {
      for (let a = 0; a < seconds; a++) {
        this.places[2 * (a * many + i)] = path[2 * a];
        this.places[2 * (a * many + i) + 1] = path[2 * a + 1];
      }
    });
  }

  /** Choose the next bend: try many, follow the most promising ones through two more bends, and take the first step of the best way found. */
  private leg(tip: Tip) {
    const { random } = this,
      list: { tip: Tip; cost: number; first: Bend }[] = [];
    if (random() < 0.4) this.mood = 9.6 + random() * 3.8;
    for (const size of [0, 0.0035, 0.007, 0.011, 0.0155, 0.02])
      for (const side of size ? [-1, 1] : [1])
        for (let k = 0; k < 3; k++) {
          // Long sweeping bends, or a short one when there is little room.
          const first = this.shape(
              tip.bend,
              side * size * (0.85 + random() * 0.3),
              k < 2 ? 45 + random() * 105 : 10,
            ),
            end = { ...tip },
            cost =
              this.judge(end, first, 1, Infinity) +
              random() * 7 +
              size * 130 +
              (k < 2 ? 0 : 6),
            turned = this.wound + end.yaw - tip.yaw;
          list.push({ tip: end, cost: cost + turned * turned * 0.75, first });
        }
    let best = list;
    for (const [hold, weight, keep] of [
      [80, 0.4, 14],
      [130, 0.25, 1],
    ]) {
      // The best ways so far, best first. Whatever costs more than the last of them is not followed to its end.
      const top: typeof list = [];
      for (const { tip, cost, first } of best.sort((a, b) => a.cost - b.cost))
        for (const curve of BENDS) {
          const limit = top.length < keep ? Infinity : top[keep - 1].cost;
          if (cost - weight * JOY > limit) break;
          const end = { ...tip },
            way = {
              tip: end,
              cost:
                cost +
                this.judge(
                  end,
                  this.shape(tip.bend, curve, hold),
                  weight,
                  limit - cost,
                ),
              first,
            };
          if (way.cost >= limit) continue;
          let i = top.length;
          while (i && top[i - 1].cost > way.cost) i--;
          top.splice(i, 0, way);
          if (top.length > keep) top.pop();
        }
      best = top;
    }
    this.grow(tip, best[0].first);
  }

  private shape(from: number, curve: number, hold: number): Bend {
    return { curve, ramp: 36 + 1300 * Math.abs(curve - from), hold };
  }

  /** Follow a bend from `tip`, which moves along, and add up what is wrong with it. It stops early when that is sure to be more than `limit`. */
  private judge(
    tip: Tip,
    { curve, ramp, hold }: Bend,
    weight: number,
    limit: number,
  ) {
    const step = 5,
      from = tip.bend,
      n = Math.round((ramp + hold) / step),
      { waters, heat, reaches, places } = this,
      many = reaches.length,
      last = many ? places.length / (2 * many) - 1 : 0,
      enough = limit + weight * JOY;
    let cost = 0,
      near = SIGHT * SIGHT,
      what = -1;
    for (let i = 1; i <= n; i++) {
      const k = ease(from, curve, (i * step) / ramp);
      advance(tip, k, step);
      const { x, z } = tip;
      tip.t += step / this.speed(k);
      const room = waters.room(x, z);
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
      cost +=
        weight * (heat[cellOf(x, z)] * 0.55 + Math.max(0, z - 20) * 0.0022);
      if (cost > enough) return cost;
      if (i % 4 === 0)
        for (let j = 0; j < WORTH.length; j++) {
          const dx = WORTH[j][0] - x,
            dz = WORTH[j][1] - z,
            far = dx * dx + dz * dz;
          if (far < near) {
            near = far;
            what = j;
          }
        }
    }
    tip.bend = curve;
    // Passing close to something worth seeing is good, more so if the boat has not been there lately.
    if (what >= 0) cost -= weight * JOY * (1 - this.seen[what]);
    return cost;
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
    const { heat, seen } = this,
      cool = Math.exp(-n / 2600),
      forget = Math.exp(-n / 1500);
    for (let i = 0; i < heat.length; i++) heat[i] *= cool;
    for (let i = 0; i < seen.length; i++) seen[i] *= forget;
    for (let i = this.x.length - n; i < this.x.length; i += 8) {
      const c = cellOf(this.x[i], this.z[i]);
      heat[c] = Math.min(1.6, heat[c] + 0.2);
      WORTH.forEach(([x, z], j) => {
        if (Math.hypot(x - this.x[i], z - this.z[i]) < SIGHT) seen[j] = 1;
      });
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
const cellOf = (x: number, z: number) =>
  clamp(Math.floor(x / CELL) - FROM_X, 0, ACROSS - 1) * DOWN +
  clamp(Math.floor(z / CELL) - FROM_Z, 0, DOWN - 1);
/** From one bend to the next with no jerk at either end. */
const ease = (a: number, b: number, u: number) => {
  const t = clamp(u);
  return a + (b - a) * t * t * t * (t * (6 * t - 15) + 10);
};
