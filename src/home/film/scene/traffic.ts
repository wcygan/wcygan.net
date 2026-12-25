/**
 * How every boat moves. Nothing here draws, so `bun test` can run hours of traffic and check for collisions.
 * Headings are yaw angles: 0 points north (-z) and forward is (-sin yaw, -cos yaw).
 */
import { clamp, lerp, mulberry, smooth } from "./kit";
import type { Opening } from "../openings";
import type { LandInfo } from "../pack/land";
import {
  DRIFTERS,
  MAIL_STOPS,
  MOORINGS,
  PARTIES,
  type MailStop,
  type P,
  type Party,
  type Waters,
} from "./places";
import { AHEAD, Voyage, type Forecast } from "./voyage";
import { WIND_FROM } from "./wind";

export type Kind =
  | "baja"
  | "mail"
  | "ski"
  | "bowrider"
  | "woodie"
  | "fishing"
  | "pontoon"
  | "jetski"
  | "kayak"
  | "canoe"
  | "paddleboard"
  | "tube2"
  | "tube3"
  | "skier"
  | "A"
  | "E"
  | "C"
  | "sail"
  | "sloop";
type Gust = (x: number, z: number) => number;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A closed, smooth path sampled every metre. */
export class Route {
  readonly length: number;
  private readonly x: Float32Array;
  private readonly z: Float32Array;

  constructor(points: [number, number][]) {
    const n = points.length,
      many: number[] = [],
      root = (i: number, j: number) =>
        Math.sqrt(
          Math.max(
            1,
            Math.hypot(
              points[j % n][0] - points[i % n][0],
              points[j % n][1] - points[i % n][1],
            ),
          ),
        );
    // Half a metre between two samples is as good as nothing between them.
    for (let i = 0; i < n; i++)
      many.push(clamp(Math.ceil(2 * root(i, i + 1) ** 2), 8, 200));
    const all = many.reduce((a, b) => a + b),
      xs = new Float64Array(all + 1),
      zs = new Float64Array(all + 1),
      sum = new Float64Array(all + 1);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [i + n - 1, i, i + 1, i + 2].map(
          (j) => points[j % n],
        ),
        t01 = root(i + n - 1, i),
        t12 = root(i, i + 1),
        t23 = root(i + 1, i + 2);
      for (const e of [0, 1]) {
        const out = e ? zs : xs,
          go = c[e] - b[e],
          m1 = go + t12 * ((b[e] - a[e]) / t01 - (c[e] - a[e]) / (t01 + t12)),
          m2 = go + t12 * ((d[e] - c[e]) / t23 - (d[e] - b[e]) / (t12 + t23));
        for (let j = 0; j < many[i]; j++) {
          const t = j / many[i];
          out[k + j] =
            (((m1 + m2 - 2 * go) * t + 3 * go - 2 * m1 - m2) * t + m1) * t +
            b[e];
        }
      }
      k += many[i];
    }
    // Back to the start, then one place per metre, evenly spaced, so a boat at a steady speed really moves steadily.
    xs[all] = xs[0];
    zs[all] = zs[0];
    for (let i = 1; i <= all; i++)
      sum[i] = sum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    const total = sum[all];
    this.length = Math.round(total);
    this.x = new Float32Array(this.length);
    this.z = new Float32Array(this.length);
    for (let i = 0, j = 0; i < this.length; i++) {
      const s = (i * total) / this.length;
      while (sum[j + 1] < s) j++;
      const u = (s - sum[j]) / Math.max(1e-9, sum[j + 1] - sum[j]);
      this.x[i] = lerp(xs[j], xs[j + 1], u);
      this.z[i] = lerp(zs[j], zs[j + 1], u);
    }
  }

  at(s: number, out: { x: number; z: number }) {
    const { x, z, length: n } = this,
      u = ((s % n) + n) % n,
      b = Math.min(n - 1, u | 0),
      a = (b + n - 1) % n,
      c = (b + 1) % n,
      d = (b + 2) % n,
      t = u - b,
      q = t * t,
      e = q * t;
    const i = (2 * q - e - t) / 2,
      j = (3 * e - 5 * q + 2) / 2,
      k = (4 * q - 3 * e + t) / 2,
      l = (e - q) / 2;
    out.x = x[a] * i + x[b] * j + x[c] * k + x[d] * l;
    out.z = z[a] * i + z[b] * j + z[c] * k + z[d] * l;
    return out;
  }

  yaw(s: number, ahead = 4) {
    const a = this.at(s - ahead, { x: 0, z: 0 }),
      b = this.at(s + ahead, { x: 0, z: 0 });
    return Math.atan2(a.x - b.x, a.z - b.z);
  }

  /** The distance along the route that passes closest to a place. */
  nearest(x: number, z: number) {
    let best = 0,
      d = Infinity;
    for (let i = 0; i < this.length; i++) {
      const e = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (e < d) {
        d = e;
        best = i;
      }
    }
    return best;
  }
}

/** A lap with straight sides and round ends. `turn` is 1 for counterclockwise, seen from above, and `tilt` turns the whole lap that way, in radians. */
export function oval(
  x: number,
  z: number,
  halfLength: number,
  halfWidth: number,
  turn: 1 | -1 = 1,
  wobble = 0,
  seed = 1,
  tilt = 0,
): Route {
  const random = mulberry(seed),
    points: [number, number][] = [],
    n = 12,
    r = Math.min(halfLength, halfWidth),
    ct = Math.cos(tilt),
    st = Math.sin(tilt);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      w = 1 + (random() - 0.5) * wobble,
      u = (Math.sign(c) * (halfLength - r) + c * r) * w,
      v = -turn * (Math.sign(s) * (halfWidth - r) + s * r) * w;
    points.push([x + u * ct + v * st, z - u * st + v * ct]);
  }
  return new Route(points);
}

export abstract class Craft {
  x = 0;
  z = 0;
  y = 0;
  pitch = 0;
  roll = 0;
  speed = 0;
  private bearing = 0;
  /** The way ahead. It is kept because so much asks for it. */
  fx = 0;
  fz = -1;
  get yaw() {
    return this.bearing;
  }
  set yaw(angle) {
    this.bearing = angle;
    this.fx = -Math.sin(angle);
    this.fz = -Math.cos(angle);
  }
  /** Extra shove from the person watching: a click sets it to 1 and it fades. */
  cheer = 0;
  /** True from each step until it has been put on the screen. */
  moved = true;
  /** Seconds since its last step. */
  owed = 0;
  protected readonly beat: number;

  constructor(
    readonly id: string,
    readonly kind: Kind,
    readonly length: number,
    readonly beam: number,
    readonly color = 0xffffff,
  ) {
    let h = 7;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
    this.beat = ((h >>> 0) % 628) / 100;
  }

  abstract step(t: number, dt: number, gust: Gust): void;

  /** Rise and fall on the small waves; short boats move more. */
  protected bob(t: number, liveliness = 1) {
    const k = clamp(5 / this.length, 0.2, 1.6) * liveliness,
      b = this.beat;
    this.y =
      0.035 * k * (Math.sin(t * 1.7 + b) + 0.6 * Math.sin(t * 2.9 + b * 2.3));
    return {
      pitch: 0.012 * k * Math.sin(t * 1.9 + b * 1.7),
      roll:
        0.02 * k * (Math.sin(t * 1.45 + b * 0.6) + 0.5 * Math.sin(t * 2.6 + b)),
    };
  }
}

export interface LapOptions {
  speed: number;
  start?: number;
  /** Degrees the bow lifts at speed. */ lift?: number;
  /** How much the boat banks in turns; negative leans outward. */ bank?: number;
  /** Scales speed along the route. */ pace?: (s: number, t: number) => number;
}

/** A boat that follows its own route around and around. */
export class Lapper extends Craft {
  s: number;
  turn = 0;
  constructor(
    id: string,
    kind: Kind,
    length: number,
    beam: number,
    readonly route: Route,
    private readonly o: LapOptions,
    color?: number,
  ) {
    super(id, kind, length, beam, color);
    this.s = (o.start ?? 0) * route.length;
    this.speed = o.speed;
    route.at(this.s, this);
    this.yaw = route.yaw(this.s, length * 0.4);
  }
  /** Speed at a place on the route when nobody interferes. */
  cruise(s: number, t: number) {
    return this.o.speed * (this.o.pace?.(s, t) ?? 1);
  }
  step(t: number, dt: number, _gust?: Gust) {
    const { o, route } = this,
      want = this.cruise(this.s, t) * (1 + 0.18 * this.cheer);
    this.speed += clamp(want - this.speed, -1.6 * dt, 2.2 * dt);
    this.s += this.speed * dt;
    this.cheer *= Math.exp(-dt * 0.45);
    route.at(this.s, this);
    const yaw = route.yaw(this.s, Math.max(2, this.length * 0.4)),
      rate = dt > 0 ? wrap(yaw - this.yaw) / dt : 0;
    this.yaw = yaw;
    this.turn += (rate - this.turn) * (1 - Math.exp(-dt * 3));
    const chop = this.bob(t, 1 + Math.min(1, this.speed / 14) * 0.8),
      plane = smooth(3, 9, this.speed),
      lean = clamp((this.speed * this.turn) / 9.8, -0.5, 0.5) * (o.bank ?? 0.7);
    this.pitch =
      (((o.lift ?? 3) * Math.PI) / 180) * plane * (1 + 0.35 * this.cheer) +
      chop.pitch * (1 + plane) +
      0.014 * plane * Math.sin(t * 5.3 + this.beat);
    this.roll = lean + chop.roll * (1 - 0.5 * plane);
    this.y += 0.12 * plane * clamp(this.length / 7, 0.4, 1);
  }
}

/** Straight across the breeze, for the laps of boats under sail. */
const ABEAM = WIND_FROM - (140 * Math.PI) / 180;

/** Seconds that boats can see into the future. */
const SOON = 75;

/** Where a boat on a fixed route, or something `behind` it on a rope, will be in the next minute or so. */
function forecast(
  boat: Lapper,
  t: number,
  reach: number,
  behind = 0,
): Forecast {
  const path = new Float32Array(SOON * 2),
    at = { x: 0, z: 0 };
  let s = boat.s;
  for (let i = 0; i < SOON; i++) {
    boat.route.at(s - behind, at);
    path[2 * i] = at.x;
    path[2 * i + 1] = at.z;
    s += boat.cruise(s, t + i);
  }
  return { path, reach };
}

/** The Baja, going wherever it likes. */
export class Voyager extends Craft {
  /** Metres travelled. */
  s = 6;
  /** Turning speed, in radians per second. */
  turn = 0;
  private readonly at = { x: 0, z: 0, yaw: 0, bend: 0 };
  constructor(
    readonly way: Voyage,
    private readonly others: (t: number) => Forecast[],
  ) {
    super("baja", "baja", 7.2, 2.5);
    this.speed = 10.5;
    way.extend(this.s, others(0));
    way.at(this.s, this.at);
    Object.assign(this, { x: this.at.x, z: this.at.z, yaw: this.at.yaw });
  }
  step(t: number, dt: number) {
    const { way, at } = this,
      want = way.pace(this.s) * (1 + 0.16 * this.cheer);
    this.speed += clamp(want - this.speed, -1.5 * dt, 1.7 * dt);
    this.s += this.speed * dt;
    this.cheer *= Math.exp(-dt * 0.45);
    if (way.end - this.s < AHEAD) way.extend(this.s, this.others(t));
    way.at(this.s, at);
    this.x = at.x;
    this.z = at.z;
    this.yaw = at.yaw;
    this.turn = at.bend * this.speed;
    const chop = this.bob(t, 1.7),
      plane = smooth(3, 9, this.speed);
    this.pitch =
      ((3.2 * Math.PI) / 180) * plane * (1 + 0.35 * this.cheer) +
      chop.pitch * 1.8 +
      0.011 * Math.sin(t * 5.3 + this.beat);
    this.roll =
      clamp((this.speed * this.turn) / 9.8, -0.5, 0.5) * 0.95 + chop.roll * 0.5;
    this.y += 0.12 * plane;
  }
}

/** Something at anchor or on a mooring: it swings a little and points into the breeze. */
export class Moored extends Craft {
  constructor(
    id: string,
    kind: Kind,
    length: number,
    beam: number,
    private readonly at: P,
    private readonly heading?: number,
    color?: number,
  ) {
    super(id, kind, length, beam, color);
    [this.x, this.z] = at;
  }
  step(t: number, _dt: number, gust: Gust) {
    const g = gust(this.x, this.z),
      free = this.heading === undefined,
      swing =
        0.14 * Math.sin(t * 0.13 + this.beat) +
        0.05 * Math.sin(t * 0.41 + this.beat * 2);
    this.yaw = free ? -WIND_FROM + swing : this.heading! + swing * 0.08;
    const chop = this.bob(t, 1 + g * 1.4);
    this.pitch = chop.pitch;
    this.roll = chop.roll;
    if (free) {
      this.x = this.at[0] + Math.sin(swing) * 6;
      this.z = this.at[1] + Math.cos(swing) * 1.5;
    }
  }
}

/** One boat of a group that shares an anchor. The whole group swings together, bows into the breeze. */
export class Rafted extends Craft {
  constructor(
    id: string,
    kind: Kind,
    length: number,
    beam: number,
    readonly party: Swing,
    private readonly place: readonly [number, number],
    color?: number,
  ) {
    super(id, kind, length, beam, color);
    this.step(0, 0, () => 0);
  }
  step(t: number, _dt: number, gust: Gust) {
    const { party: p } = this,
      c = Math.cos(p.yaw),
      s = Math.sin(p.yaw),
      [a, b] = this.place;
    this.x = p.x + a * c + b * s;
    this.z = p.z - a * s + b * c;
    this.yaw = p.yaw + 0.02 * Math.sin(t * 0.5 + this.beat);
    const chop = this.bob(t, 1 + gust(this.x, this.z) * 1.4);
    this.pitch = chop.pitch;
    this.roll = chop.roll;
  }
}

/** The shared movement of a group at anchor. */
export class Swing {
  x: number;
  z: number;
  yaw = 0;
  constructor(readonly party: Party) {
    this.x = party.x;
    this.z = party.z;
    this.step(0);
  }
  step(t: number) {
    const k =
      0.09 * Math.sin(t * 0.11 + this.party.x) +
      0.03 * Math.sin(t * 0.37 + this.party.z);
    this.yaw = -WIND_FROM + k;
    this.x = this.party.x + 14 * Math.sin(k);
    this.z = this.party.z + 3 * Math.cos(k * 2);
  }
}

/** How hard someone on a ski cuts to the sides, in m/s², and how often: radians per second. */
const CUT = 3.7,
  SWAY = 0.75;

/** Whoever hangs on a rope behind a boat trails straight behind it, swings wide in turns and skips over the wake. Someone on a ski also cuts from side to side. */
export class Towed extends Craft {
  /** Speed east and south. Kept as a speed, not a last place, so uneven frames can't fling the tube. */
  private vx: number;
  private vz: number;
  /** Where the rope was tied a moment ago. */
  private hx: number;
  private hz: number;
  private vy = 0;
  private up = 0;
  /** True while in the air. */
  flying = false;
  /** How hard the ski is pulled to starboard now, from -1 to 1. */
  cut = 0;
  constructor(
    id: string,
    kind: Kind,
    readonly boat: Lapper,
    readonly rope: number,
    color?: number,
  ) {
    super(id, kind, 1.9, kind === "skier" ? 0.6 : 2, color);
    this.x = boat.x - boat.fx * rope;
    this.z = boat.z - boat.fz * rope;
    this.vx = boat.fx * boat.speed;
    this.vz = boat.fz * boat.speed;
    this.hx = boat.x - boat.fx * boat.length * 0.45;
    this.hz = boat.z - boat.fz * boat.length * 0.45;
  }
  step(t: number, dt: number) {
    if (dt <= 0) return;
    // Many small steps of the same size, whatever the frame rate, so the tube swings the same way on every screen.
    const { boat: b, hx: ox, hz: oz, rope } = this,
      ski = this.kind === "skier",
      hx = (this.hx = b.x - b.fx * b.length * 0.45),
      hz = (this.hz = b.z - b.fz * b.length * 0.45),
      n = Math.max(1, Math.round(dt * 240)),
      h = dt / n,
      grip = Math.exp(-h * (this.up > 0.05 && !ski ? 0.15 : 0.55));
    let { x, z, vx, vz } = this;
    for (let i = 1; i <= n; i++) {
      const px = lerp(ox, hx, i / n),
        pz = lerp(oz, hz, i / n),
        x0 = x,
        z0 = z;
      if (ski) {
        const pull = CUT * h * Math.sin((t - dt + i * h) * SWAY + this.beat);
        vx -= b.fz * pull;
        vz += b.fx * pull;
      }
      x += vx * grip * h;
      z += vz * grip * h;
      const dx = x - px,
        dz = z - pz,
        d = Math.hypot(dx, dz);
      if (d > rope) {
        x = px + (dx / d) * rope;
        z = pz + (dz / d) * rope;
      }
      vx = (x - x0) / h;
      vz = (z - z0) / h;
    }
    if (Math.hypot(x - hx, z - hz) > rope * 1.5) {
      x = hx - b.fx * rope;
      z = hz - b.fz * rope;
      vx = b.fx * b.speed;
      vz = b.fz * b.speed;
    }
    this.vx = vx;
    this.vz = vz;
    this.x = x;
    this.z = z;
    this.speed = Math.hypot(this.vx, this.vz);
    if (ski) {
      this.cut = Math.sin(t * SWAY + this.beat);
      this.yaw +=
        wrap(Math.atan2(-vx, -vz) - this.yaw) * (1 - Math.exp(-dt * 8));
      this.y = 0.03 + 0.03 * Math.sin(t * 7.3 + x * 0.5);
      this.pitch = 0.05 + 0.02 * Math.sin(t * 5.1);
      this.roll = -0.6 * this.cut;
      this.cheer *= Math.exp(-dt);
      return;
    }
    this.yaw +=
      wrap(Math.atan2(x - hx, z - hz) - this.yaw) * (1 - Math.exp(-dt * 6));
    // Sideways place behind the boat: the wake's two crests are where it jumps.
    const across = (x - b.x) * -b.fz + (z - b.z) * b.fx,
      crest = Math.exp(-(((Math.abs(across) - 3.4) / 0.9) ** 2)),
      slide = Math.abs(vx * -b.fz + vz * b.fx);
    const surface =
      0.05 +
      0.3 * crest * smooth(2, 7, this.speed) +
      0.05 * Math.sin(t * 6.1 + x * 0.6) +
      0.04 * Math.sin(t * 9.7 + z * 0.8);
    if (this.up <= surface) {
      const lift = (surface - this.up) / dt;
      this.vy =
        Math.min(3.2, Math.max(lift * 0.42, 0)) *
          (crest > 0.5 && slide > 1.4 ? 1.25 : 0.55) +
        this.cheer * 1.6;
      if (this.cheer > 0.5) this.cheer = 0.3;
      this.up = surface;
    } else this.vy -= 9.8 * dt;
    this.up = Math.max(surface, this.up + this.vy * dt);
    this.flying = this.up - surface > 0.12;
    this.cheer *= Math.exp(-dt);
    this.y = this.up;
    this.pitch = 0.06 + clamp(this.vy * 0.09, -0.2, 0.3);
    this.roll =
      clamp((across - Math.sign(across) * 2) * 0.02, -0.2, 0.2) +
      0.05 * Math.sin(t * 4.3);
  }
}

/** A windward-leeward course, in metres along the wind from the leeward mark. `wide` is how far to the sides its boats go, as a share of the usual. */
export class Course {
  readonly ux = Math.sin(WIND_FROM);
  readonly uz = -Math.cos(WIND_FROM);
  constructor(
    readonly lee: [number, number],
    readonly length: number,
    readonly wide = 1,
  ) {}
  place(along: number, across: number): [number, number] {
    return [
      this.lee[0] + this.ux * along - this.uz * across,
      this.lee[1] + this.uz * along + this.ux * across,
    ];
  }
  get windward() {
    return this.place(this.length, 0);
  }
}

const UP = (43 * Math.PI) / 180,
  DOWN = (36 * Math.PI) / 180;

/** What a boat does with its sails and its crew. */
export interface Sailing extends Craft {
  /** Boom angle: positive is out to starboard. */
  boom: number;
  /** Spinnaker, 0 stowed to 1 flying. */
  kite: number;
  /** Side the crew sits on, -1 port to 1 starboard. */
  crew: number;
  /** Sails shake while the bow passes through the wind. */
  shake: number;
}
/** How far the wind is from the bow on some heading, the side the sails lie on then, -1 for port and 1 for starboard, and where the boom belongs. */
const open = (yaw: number) => Math.abs(wrap(WIND_FROM + yaw)),
  leeward = (yaw: number) => (wrap(WIND_FROM + yaw) > 0 ? -1 : 1),
  sheeted = (yaw: number) =>
    (leeward(yaw) * clamp((open(yaw) * 57.3 - 34) * 0.66 + 5, 3, 76)) / 57.3;

/** A small cruiser out for an evening sail: back and forth across the breeze, so it never has to beat against it. */
export class Sailer extends Lapper implements Sailing {
  boom = 0;
  readonly kite = 0;
  crew = 0;
  shake = 0;
  private heel = 0;
  constructor(id: string, route: Route, start: number, color?: number) {
    super(
      id,
      "sail",
      ...SIZE.sail!,
      route,
      {
        speed: 2.7,
        start,
        // It slows down while its bow passes through the wind.
        pace: (s) => lerp(0.5, 1, smooth(0.4, 1.2, open(route.yaw(s)))),
      },
      color,
    );
    this.boom = sheeted(this.yaw);
  }
  step(t: number, dt: number, gust: Gust) {
    super.step(t, dt);
    const puff = gust(this.x, this.z),
      chop = this.bob(t, 0.8),
      away = open(this.yaw),
      lee = leeward(this.yaw),
      heel =
        -lee *
        ((0.15 + puff * 0.2) * smooth(0.45, 1.1, away) +
          0.02 * Math.sin(t * 0.7 + this.beat));
    this.boom += (sheeted(this.yaw) - this.boom) * (1 - Math.exp(-dt * 1.8));
    this.shake +=
      ((away < 0.52 ? 1 : 0) - this.shake) * (1 - Math.exp(-dt * 4));
    this.heel += (heel - this.heel) * (1 - Math.exp(-dt * 1.2));
    this.roll = this.heel + chop.roll * 0.4;
    this.pitch = chop.pitch;
  }
}

/** A scow racing up to one mark and back down to the other. */
export class Racer extends Craft implements Sailing {
  along: number;
  across: number;
  up: boolean;
  side: 1 | -1;
  boom = 0;
  kite = 0;
  crew = 1;
  shake = 0;
  private since = 9;
  private heel = 0;
  private slideX = 0;
  private slideZ = 0;
  private readonly pace: number;
  private readonly lane: number;

  constructor(
    id: string,
    kind: Kind,
    length: number,
    beam: number,
    readonly course: Course,
    seed: number,
    readonly knots: [up: number, down: number],
    readonly hasKite: boolean,
  ) {
    super(id, kind, length, beam);
    const random = mulberry(seed * 97 + 5);
    this.pace = 0.95 + random() * 0.1;
    this.lane = (38 + random() * 34) * course.wide;
    this.up = random() < 0.55;
    this.side = random() < 0.5 ? 1 : -1;
    this.along = course.length * (0.12 + 0.76 * random());
    this.across = (random() - 0.5) * 60 * course.wide;
    [this.x, this.z] = course.place(this.along, this.across);
    this.yaw = this.want();
    this.kite = this.up || !hasKite ? 0 : 1;
    this.crew = this.up ? -this.side : 0;
  }

  /** Heading for a leg and tack. Azimuths grow clockwise and yaw grows the other way. */
  private want(up = this.up, side = this.side) {
    return -(up ? WIND_FROM + side * UP : WIND_FROM + Math.PI - side * DOWN);
  }

  /** Whether nobody would be in the way in the next seconds after turning to another leg or tack. */
  private clear(others: Racer[], up: boolean, side: 1 | -1) {
    const yaw = this.want(up, side),
      vx = -Math.sin(yaw) * this.speed,
      vz = -Math.cos(yaw) * this.speed;
    return others.every((o) => {
      if (o === this) return true;
      const dx = this.x - o.x,
        dz = this.z - o.z,
        ux = vx - o.fx * o.speed,
        uz = vz - o.fz * o.speed,
        soon = clamp(-(dx * ux + dz * uz) / (ux * ux + uz * uz + 0.01), 0, 7);
      return (
        Math.hypot(dx + ux * soon, dz + uz * soon) >
        (this.length + o.length) * 0.5 + 2.5
      );
    });
  }

  step(t: number, dt: number, gust: Gust, others: Racer[] = []) {
    const c = this.course,
      puff = gust(this.x, this.z);
    this.since += dt;
    this.cheer *= Math.exp(-dt * 0.4);
    // `across` grows on side +1 going up and on side +1 going down.
    const left = this.up ? c.length + 7 - this.along : this.along + 7,
      reachable = left * Math.tan(this.up ? UP : DOWN),
      goal = this.up ? 5 : -5;
    if (this.since > 4) {
      const out =
          (this.across - goal) * this.side -
          Math.min(Math.max(reachable, 3), this.lane + 24 * c.wide),
        /** Turn as soon as there is room for it, and in any case some metres later. */
        turn = (over: number, up: boolean, side: 1 | -1) => {
          if (over < 0 || (over < 22 && !this.clear(others, up, side))) return;
          this.up = up;
          this.side = side;
          this.since = 0;
        };
      if (left < 0) turn(-left, !this.up, this.up ? -1 : 1);
      else turn(out, this.up, -this.side as 1 | -1);
    }
    const off = wrap(this.want() - this.yaw);
    this.yaw +=
      clamp(off, -0.42 * dt, 0.42 * dt) + off * Math.min(1, dt * 0.35);
    const settled = 1 - 0.45 * Math.min(1, Math.abs(off) / 1.1);
    const target =
      this.knots[this.up ? 0 : 1] *
      0.514 *
      this.pace *
      settled *
      (1 + 0.28 * puff + 0.15 * this.cheer);
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 0.7));
    let x = this.x + this.fx * this.speed * dt,
      z = this.z + this.fz * this.speed * dt;
    // Give way early: look a few seconds ahead and slide apart from anyone on a course to pass too close.
    let sx = 0,
      sz = 0;
    for (const o of others) {
      if (o === this) continue;
      const dx = this.x - o.x,
        dz = this.z - o.z;
      if (dx * dx + dz * dz > 8100) continue;
      const vx = this.fx * this.speed - o.fx * o.speed,
        vz = this.fz * this.speed - o.fz * o.speed,
        soon = clamp(-(dx * vx + dz * vz) / (vx * vx + vz * vz + 0.01), 0, 9);
      const room = (this.length + o.length) * 0.5 + 5,
        near = Math.hypot(dx, dz);
      let cx = dx + vx * soon,
        cz = dz + vz * soon,
        d = Math.hypot(cx, cz),
        push = (1 - d / room) * (1.15 - soon / 9);
      if (d < 0.5) {
        // Straight at each other: the other one sees the opposite speed, so it goes to the other side by itself.
        cx = -vz;
        cz = vx;
        d = Math.hypot(cx, cz) || 1;
      }
      // Or they are too close already, as when one creeps up on the other from behind.
      if (1 - near / room > push) {
        push = 1 - near / room;
        cx = dx;
        cz = dz;
        d = near || 1;
      }
      if (push <= 0) continue;
      sx += (cx / d) * push * 4.2;
      sz += (cz / d) * push * 4.2;
    }
    const size = Math.hypot(sx, sz),
      cap = Math.min(1, 2.6 / (size || 1));
    this.slideX += (sx * cap - this.slideX) * (1 - Math.exp(-dt * 1.8));
    this.slideZ += (sz * cap - this.slideZ) * (1 - Math.exp(-dt * 1.8));
    this.x = x += this.slideX * dt;
    this.z = z += this.slideZ * dt;
    const rx = x - c.lee[0],
      rz = z - c.lee[1];
    this.along = rx * c.ux + rz * c.uz;
    this.across = -rx * c.uz + rz * c.ux;
    const away = open(this.yaw),
      lee = leeward(this.yaw);
    this.boom += (sheeted(this.yaw) - this.boom) * (1 - Math.exp(-dt * 2.6));
    this.shake +=
      ((away < 0.52 ? 1 : 0) - this.shake) * (1 - Math.exp(-dt * 5));
    const fly =
      this.hasKite &&
      !this.up &&
      this.since > 1.2 &&
      away > 1.9 &&
      this.along > 16;
    this.kite = clamp(this.kite + (fly ? 0.45 : -0.7) * dt);
    const chop = this.bob(t, 0.8),
      heel =
        -lee *
        ((this.up ? 0.2 : 0.07) * settled +
          puff * 0.2 +
          0.03 * Math.sin(t * 0.7 + this.beat));
    this.heel += (heel - this.heel) * (1 - Math.exp(-dt * 1.6));
    this.roll = this.heel + chop.roll * 0.4;
    this.pitch = chop.pitch + (this.up ? 0.01 : 0.025);
    this.y += 0.02;
    this.crew +=
      ((this.up ? -lee : -lee * 0.75) - this.crew) * (1 - Math.exp(-dt * 2.2));
  }
}

// ---- Who is out this evening

/** Gap between the mail boat's side and the pier. */
const GAP = 1,
  MAIL_BEAM = 5.18;

/** Along the piers with the mail, west across the top of the bay, then around and back in open water. It runs straight while any of the hull is beside a pier end. */
export function mailRoute() {
  /** Metres before (-) and after a pier, on a line past its end. */
  const past = ({ edge: [x, z], out: [u, v] }: MailStop, ...along: number[]) =>
      along.map((k): [number, number] => [
        x + u * (MAIL_BEAM / 2 + GAP) - v * k,
        z + v * (MAIL_BEAM / 2 + GAP) + u * k,
      ]),
    [east, village, west] = MAIL_STOPS;
  return new Route([
    [488, -120],
    [487, -170],
    [487, -222],
    [490, -270],
    [498, -310],
    [508, -345],
    [512, -376],
    [503, -402],
    ...past(east, -36, -26, -14, 0, 14, 28),
    [382, -447.6],
    [332, -454.6],
    [282, -461],
    [232, -467.4],
    [182, -473.4],
    [140, -478.6],
    ...past(village, -38, -26, -13, 0, 12, 24.5),
    [42, -480.3],
    [30, -477.9],
    [18, -473.8],
    [6, -468],
    [-9, -458.6],
    [-28, -442],
    [-43, -421],
    [-52, -396],
    [-57, -365],
    [-60, -330],
    [-64.6, -298],
    [-69.5, -268],
    [-74, -243.2],
    [-84.8, -222.8],
    [-100.2, -203.1],
    [-109, -188.5],
    [-113.5, -174.6],
    ...past(west, -33, -22, -11, 0, 12, 26),
    [-111.4, -79.5],
    [-97.4, -57.6],
    [-75.5, -43.6],
    [-52, -39],
    [-20, -38],
    [40, -38],
    [150, -38],
    [260, -38],
    [360, -38],
    [414, -41],
    [450, -51],
    [474, -72],
    [485, -95],
  ]);
}

export interface Fleet {
  baja: Voyager;
  mail: Lapper;
  laps: Lapper[];
  tubes: Towed[];
  racers: Racer[];
  /** Everyone with sails up, the racers too. */
  sails: Sailing[];
  moored: Moored[];
  parties: Swing[];
  rafted: Rafted[];
  courses: Course[];
  /** Where along its route the mail boat is beside each pier. */
  stops: number[];
  all: Craft[];
  /** With `keen`, every boat for which it is false moves only about twenty times a second. */
  step(t: number, dt: number, gust: Gust, keen?: (c: Craft) => boolean): void;
  /** Send the Baja on a way of its own from here. Until then every fleet made with the same number does the same. */
  depart(t: number, seed: number): void;
  /** Height that clears every boat near a place, except the Baja, now or in some seconds. */
  over(x: number, z: number, soon?: number): number;
}

const SIZE: Partial<Record<Kind, [length: number, beam: number]>> = {
  ski: [6.9, 2.55],
  bowrider: [6.3, 2.45],
  woodie: [7.4, 2.2],
  pontoon: [7.6, 2.6],
  fishing: [5.1, 1.95],
  kayak: [4.2, 0.66],
  paddleboard: [3.3, 0.8],
  canoe: [5, 0.9],
  sail: [7.6, 2.5],
  sloop: [7.6, 2.5],
};

/** Heights in metres of the boats that stand tall. */
export const TALL: Partial<Record<Kind, number>> = {
  mail: 8,
  A: 13.5,
  E: 10.5,
  C: 8.5,
  sail: 10.5,
  sloop: 10.5,
  pontoon: 3.2,
  ski: 3,
};

/** Eight seconds happen before anyone looks, so that every boat already has a wake behind it. These are the steps, in seconds. The film begins at 0. */
export const HEAD_START: readonly number[] = Array.from(
  { length: 100 },
  (_, i) => (i < 60 ? 1 / 10 : 1 / 20),
);

/** Seconds of the opening that are worked out ahead. */
const ENTRY = 14;

/**
 * Where the mail boat and the Baja are when the picture opens. The Baja is in view and about to cross in front; the mail boat
 * is in view more often than not, and otherwise somewhere along the north shore. Tries places at random, so it is a different
 * entrance every time, and returns up to six clear ones, nearest first. `makeFleet` takes the first whose route stays clear too.
 */
function enter(
  { eye: [ex, , ez], toward: [tx, tz] }: Opening,
  waters: Waters,
  mailWay: Route,
  mailAt: (s: number) => Lapper,
  random: () => number,
) {
  // `reach` is how far away the camera looks, and `k` makes angles from there as wide in metres as they are from 150 m.
  const reach = Math.hypot(ex - tx, ez - tz),
    k = 150 / reach,
    middle = Math.atan2(ex - tx, ez - tz),
    off = (x: number, z: number) => wrap(Math.atan2(ex - x, ez - z) - middle),
    spot = (turn: number, away: number): [number, number] => [
      ex - Math.sin(middle + turn) * away,
      ez - Math.cos(middle + turn) * away,
    ];
  interface Start {
    x: number;
    z: number;
    yaw: number;
    near: number;
  }
  let mail = mailAt(0),
    starts: Start[] = [],
    least = Infinity;
  const at = { x: 0, z: 0 };
  for (let tries = 0; tries < 60 && least; tries++) {
    let s = 0,
      seen = random() < 0.65;
    for (let i = 0; i < 400; i++) {
      s = random() * mailWay.length;
      mailWay.at(s, at);
      if (i > 200) seen = false;
      const away = Math.hypot(at.x - ex, at.z - ez);
      if (
        seen
          ? away > 45 && away < reach + 180 && Math.abs(off(at.x, at.z)) < 0.45
          : at.z < -330 && away > 45
      )
        break;
    }
    const boat = mailAt(s),
      { path } = forecast(boat, 0, 0);
    for (let i = 0; i < 120 && (least || starts.length < 6); i++) {
      // Come from one side, and head for a place nearer the middle.
      const [x, z] = spot(
          (random() - 0.5) * 1.2 * k,
          reach - 60 + random() * 160,
        ),
        [hx, hz] = spot(
          (random() - 0.5) * 0.7 * k,
          reach - 80 + random() * 130,
        ),
        yaw = Math.atan2(x - hx, z - hz);
      let faults = 0,
        near = Infinity;
      for (let j = 0; j < ENTRY; j++) {
        const u = x - Math.sin(yaw) * j * 11,
          v = z - Math.cos(yaw) * j * 11,
          away = Math.hypot(u - ex, v - ez),
          mx = path[2 * j],
          mz = path[2 * j + 1],
          far = Math.hypot(mx - ex, mz - ez);
        near = Math.min(near, away);
        if (waters.room(u, v) < 5) faults += 3;
        if (Math.hypot(mx - u, mz - v) < 62) faults += 2;
        if (j < 9 && Math.abs(off(u, v)) > 0.85 * k) faults++;
        // The mail boat must not hide it, wherever it may be by then: the farther ahead, the less that is known.
        if (
          j < 11 &&
          far < away + 10 &&
          Math.abs(wrap(off(u, v) - off(mx, mz))) < 13 / far + 0.03 + 0.014 * j
        )
          faults++;
      }
      if (near > reach + 40) faults++;
      if (faults < least) {
        least = faults;
        mail = boat;
        starts = [];
      }
      if (faults === least && mail === boat) starts.push({ x, z, yaw, near });
    }
  }
  return { mail, starts: starts.sort((a, b) => a.near - b.near) };
}

const pairs = (list: ArrayLike<number>) =>
  Array.from(
    { length: list.length / 2 },
    (_, i): P => [list[2 * i], list[2 * i + 1]],
  );

/** Sets out all the boats around the bay. The same number gives the same boats in the same places. */
export function makeFleet(
  land: LandInfo,
  waters: Waters,
  opening: Opening,
  seed: number,
): Fleet {
  const random = mulberry(seed ^ 0x5bd1),
    mailWay = mailRoute(),
    stops = MAIL_STOPS.map(({ edge: [x, z], out: [u, v] }) =>
      mailWay.nearest(x + 3.44 * u, z + 3.44 * v),
    );
  /** Slow past the piers with mail, at walking pace so the jumper can get back. */
  const pace = (s: number) => {
    let k = 1;
    const n = mailWay.length,
      u = ((s % n) + n) % n;
    for (const m of stops) {
      let d = u - m;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      k = Math.min(k, d < 0 ? smooth(-10, -48, d) : smooth(20, 60, d));
    }
    return lerp(0.285, 1, k);
  };
  const lap = (
    id: string,
    kind: Kind,
    route: Route,
    o: LapOptions,
    color?: number,
  ) => {
    const [length, beam] = SIZE[kind] ?? [3.2, 1.2];
    return new Lapper(
      id,
      kind,
      length,
      beam,
      route,
      {
        ...o,
        start:
          ((o.start ?? 0) +
            (kind === "kayak" || kind === "paddleboard" || kind === "jetski"
              ? 0
              : random())) %
          1,
      },
      color,
    );
  };
  /** Slow boats with a paddle keep the places that they are given. */
  const paddler = (
    id: string,
    kind: "kayak" | "canoe" | "paddleboard",
    route: Route,
    start: number,
    color: number,
  ) =>
    lap(
      id,
      kind,
      route,
      {
        speed: { kayak: 1.25, canoe: 1.2, paddleboard: 0.9 }[kind],
        start,
        bank: 0,
      },
      color,
    );
  const tubing = { speed: 8.8, lift: 3.6, bank: 0.55 },
    playing = { speed: 12.5, lift: 4, bank: 1 };
  const ski = lap(
      "ski",
      "ski",
      oval(415, 95, 92, 44, -1, 0, 2),
      { ...tubing, speed: 8.6 },
      0x1f5fa8,
    ),
    family = lap(
      "family",
      "bowrider",
      oval(60, 165, 90, 44, 1, 0, 6),
      tubing,
      0xc8343a,
    );
  const jets = oval(545, 215, 38, 62, 1, 0.2, 11),
    kayaks = oval(348, -508, 32, 8, 1, 0, 3),
    boards = oval(334, -481, 13, 5, 1, 0, 3),
    woodie = lap("woodie", "woodie", oval(-85, 322, 40, 118, -1, 0.02, 8), {
      speed: 6.2,
      lift: 2.2,
      bank: 0.3,
    }),
    pontoon = lap(
      "pontoon",
      "pontoon",
      oval(578, 40, 13, 98, 1, 0, 9),
      { speed: 3.2, lift: 0.6, bank: 0 },
      0x3b9c8f,
    ),
    jetSkis = [
      lap("jet-1", "jetski", jets, { ...playing, start: 0 }, 0xf2b632),
      lap("jet-2", "jetski", jets, { ...playing, start: 0.42 }, 0x24a3c9),
    ],
    paddlers = [
      paddler("kayak-1", "kayak", kayaks, 0.2, 0xf26a1b),
      paddler("kayak-2", "kayak", kayaks, 0.3, 0xffd23f),
      paddler("paddle-1", "paddleboard", boards, 0.1, 0x23b5d3),
      paddler("paddle-2", "paddleboard", boards, 0.55, 0xf08a7b),
      paddler(
        "canoe",
        "canoe",
        oval(-96, -474, 20, 6, -1, 0, 3),
        0.5,
        0x9c2f2a,
      ),
    ];
  // More company for the Baja: a skier, a pontoon and two sloops cross the open water that it plays in, and the rest keep to its edges.
  const jets2 = oval(414, 298, 44, 30, -1, 0.1, 5),
    kayaks2 = oval(607, -118, 8, 24, 1, 0, 3),
    boards2 = oval(506, -449, 16, 6, -1, 0, 3),
    skier = lap(
      "ski-2",
      "ski",
      oval(250, 285, 85, 27, 1, 0, 2),
      { ...tubing, speed: 8.4 },
      0xf2b632,
    ),
    cousins = lap(
      "cousins",
      "bowrider",
      oval(545, 420, 38, 88, -1, 0, 6),
      { ...tubing, speed: 8.4 },
      0x23344f,
    ),
    cruise = lap(
      "cruise",
      "pontoon",
      oval(60, -150, 70, 34, 1, 0.15, 12),
      { speed: 2.7, lift: 0.5, bank: 0 },
      0xc8343a,
    ),
    launch = lap("launch", "woodie", oval(-80, 72, 9, 82, -1, 0, 8), {
      speed: 3.6,
      lift: 1.2,
      bank: 0.2,
    }),
    runabout = lap(
      "runabout",
      "bowrider",
      oval(-235, 640, 30, 100, 1, 0.1, 4),
      { speed: 9, lift: 3.4, bank: 0.7 },
      0xf7f4ea,
    ),
    sailers = (
      [
        [237, -150, 95, 15, 0xf7f4ea],
        [214, 40, 52, 14, 0x23344f],
        [-150, 582, 54, 15, 0x7a2a30],
        [562, 596, 62, 15, 0x2f5f55],
      ] as const
    ).map(
      ([x, z, half, wide, color], i) =>
        new Sailer(
          `sail-${i + 1}`,
          oval(x, z, half, wide, i % 2 ? 1 : -1, 0, 3, ABEAM),
          random(),
          color,
        ),
    );
  /** What the Baja has to look out for, besides the mail boat, and how far to stay away. */
  const wary: [boat: Lapper, reach: number, behind?: number][] = [
    ...[ski, family, skier].flatMap((b): [Lapper, number, number?][] => [
      [b, 46],
      [b, 56, 20],
    ]),
    ...[
      woodie,
      pontoon,
      ...jetSkis,
      cruise,
      launch,
      ...sailers.slice(0, 2),
    ].map((b): [Lapper, number] => [b, 38]),
  ];
  const rest = [
    woodie,
    pontoon,
    ...jetSkis,
    ...paddlers,
    skier,
    cousins,
    cruise,
    launch,
    runabout,
    lap("jet-3", "jetski", jets2, { ...playing, start: 0 }, 0xe4573d),
    lap("jet-4", "jetski", jets2, { ...playing, start: 0.45 }, 0xf7f4ea),
    paddler("kayak-3", "kayak", kayaks2, 0.1, 0x3b9c8f),
    paddler("kayak-4", "kayak", kayaks2, 0.27, 0xe4573d),
    paddler("kayak-5", "kayak", oval(577, -305, 8, 22, 1, 0, 3), 0.5, 0x2f6fb3),
    paddler("paddle-3", "paddleboard", boards2, 0.2, 0xffd23f),
    paddler("paddle-4", "paddleboard", boards2, 0.5, 0xf7f4ea),
    paddler(
      "paddle-5",
      "paddleboard",
      oval(112, -506, 10, 5, 1, 0, 3),
      0.3,
      0x3b9c8f,
    ),
    paddler("canoe-2", "canoe", oval(-184, 362, 5, 24, 1, 0, 3), 0, 0x2f5f55),
    ...sailers,
  ];
  const tubes = [
    new Towed("tube-ski", "tube3", ski, 18, 0xe4573d),
    new Towed("tube-family", "tube2", family, 17, 0x2f8fd0),
    new Towed("skier", "skier", skier, 20, 0xffd23f),
    new Towed("tube-cousins", "tube2", cousins, 17, 0xf2b632),
  ];
  // Four races: small boats nearer, big ones out where the bay opens into the lake.
  const inner = new Course([440, 420], 230),
    outer = new Course([470, 690], 330),
    little = new Course([148, 368], 130, 0.62),
    west = new Course([150, 600], 260),
    courses = [inner, outer, little, west];
  const entry = {
    A: [11.58, 2.51, 7.6, 12.2],
    E: [8.53, 2.06, 6.4, 10],
    C: [6.1, 2.03, 5.4, 7.2],
  } as const;
  const racers = (
    [
      ["A", outer],
      ["A", outer],
      ["E", outer],
      ["E", outer],
      ["C", outer],
      ["E", inner],
      ["E", inner],
      ["E", inner],
      ["C", inner],
      ["C", inner],
      ["C", little],
      ["C", little],
      ["C", little],
      ["E", little],
      ["E", little],
      ["A", west],
      ["A", west],
      ["E", west],
      ["E", west],
      ["C", west],
    ] as const
  ).map(([kind, on], i, all) => {
    const [length, beam, up, down] = entry[kind],
      nth = all.slice(0, i + 1).filter(([k]) => k === kind).length;
    return new Racer(
      `${kind}-${nth}`,
      kind,
      length,
      beam,
      on,
      (seed % 9973) + i + 1,
      [up, down],
      kind !== "C",
    );
  });
  /** Those that have to give way to each other. */
  const rivals = courses.map((c) => racers.filter((r) => r.course === c));
  const parties = PARTIES.map((p) => new Swing(p)),
    rafted = parties.flatMap((p) =>
      p.party.boats.map(
        (b, i) =>
          new Rafted(
            `${p.party.id}-${i + 1}`,
            b.kind,
            ...SIZE[b.kind]!,
            p,
            b.at,
            b.color,
          ),
      ),
    );
  const hulls = [0xf7f4ea, 0xf7f4ea, 0x23344f, 0xf7f4ea, 0x7a2a30, 0x2f5f55],
    moored = [
      ...DRIFTERS.map(
        ({ id, kind, at, heading, color }) =>
          new Moored(id, kind, ...SIZE[kind]!, at, heading, color),
      ),
      ...[...pairs(land.moorings), ...MOORINGS].map((at, n) => {
        const kind = n % 4 === 3 ? "bowrider" : "sloop";
        return new Moored(
          `mooring-${n + 1}`,
          kind,
          ...SIZE[kind]!,
          at,
          undefined,
          hulls[n % 6],
        );
      }),
    ];

  // Of the clear ways in, take the one that passes nearest, if the way it goes on from there keeps well away from the mail boat too. If none does, try again with the mail boat elsewhere.
  const mailAt = (s: number) =>
      new Lapper("mail", "mail", 22.86, MAIL_BEAM, mailWay, {
        speed: 6.7,
        start: s / mailWay.length,
        lift: 0.4,
        bank: -0.25,
        pace,
      }),
    luck = mulberry(seed ^ 0x77a3),
    at = { x: 0, z: 0, yaw: 0, bend: 0 };
  const others = (mail: Lapper) => (t: number) => [
    forecast(mail, t, 46),
    ...wary.map(([boat, reach, behind]) => forecast(boat, t, reach, behind)),
  ];
  /** The nearest that the Baja and the mail boat come to each other in the next seconds. */
  const apart = (boat: Voyager, path: Float32Array) => {
    let near = Infinity,
      s = boat.s;
    for (let i = 0; i < 23; i++) {
      boat.way.at(s, at);
      near = Math.min(
        near,
        Math.hypot(path[2 * i] - at.x, path[2 * i + 1] - at.z),
      );
      s += boat.way.pace(s);
    }
    return near;
  };
  let mail!: Lapper,
    baja!: Voyager,
    most = 0;
  for (let tries = 0; tries < 8 && most < 45; tries++) {
    const found = enter(opening, waters, mailWay, mailAt, luck),
      { path } = forecast(found.mail, 0, 0);
    for (const start of found.starts) {
      const boat = new Voyager(
          new Voyage(waters, seed, start),
          others(found.mail),
        ),
        room = apart(boat, path);
      if (room > most) {
        most = room;
        baja = boat;
        mail = found.mail;
      }
      if (most > 45) break;
    }
  }
  const laps: Lapper[] = [mail, ski, family, ...rest],
    moving: Craft[] = [...laps, ...tubes, ...racers],
    still: Craft[] = [...rafted, ...moored],
    all: Craft[] = [baja, ...moving, ...still];
  // Boats at anchor stay where they are, so whoever asks what stands in a place needs only those of its square.
  const square = (x: number, z: number) =>
      Math.floor(x / 40) * 4096 + Math.floor(z / 40),
    around = new Map<number, Craft[]>();
  for (const c of still) {
    const reach = c.length / 2 + 18 + 12;
    for (let x = c.x - reach; x < c.x + reach + 40; x += 40)
      for (let z = c.z - reach; z < c.z + reach + 40; z += 40) {
        const k = square(Math.min(x, c.x + reach), Math.min(z, c.z + reach)),
          there = around.get(k);
        if (!there) around.set(k, [c]);
        else if (!there.includes(c)) there.push(c);
      }
  }
  /** Seconds since the last time that all of them moved. */
  let late = 0;
  return {
    baja,
    mail,
    laps,
    tubes,
    racers,
    sails: [...racers, ...sailers],
    moored,
    parties,
    rafted,
    courses,
    stops,
    all,
    step(t, dt, gust, keen) {
      late += dt;
      const due = !keen || late > 0.045;
      if (due) late = 0;
      const go = <T extends Craft>(
        c: T,
        step: (c: T, dt: number, group: T[]) => void,
        group: T[],
      ) => {
        c.owed += dt;
        if (!due && !keen!(c)) return;
        step(c, c.owed, group);
        c.owed = 0;
        c.moved = true;
      };
      baja.step(t, dt);
      baja.moved = true;
      for (const c of laps) go(c, (c, dt) => c.step(t, dt, gust), laps);
      for (const c of tubes) go(c, (c, dt) => c.step(t, dt), tubes);
      for (const group of rivals)
        for (const c of group)
          go(c, (c, dt, group) => c.step(t, dt, gust, group), group);
      // Before the film begins, nobody sees those at anchor, and where they are depends only on the time.
      if (t < -0.001) return;
      for (const p of parties) p.step(t);
      for (const c of still) go(c, (c, dt) => c.step(t, dt, gust), still);
    },
    depart(t, seed) {
      const { path } = forecast(mail, t, 0),
        from = baja.s + 30;
      for (let i = 0; i < 6; i++) {
        baja.way.turnOff(from, seed + i);
        baja.way.extend(baja.s, others(mail)(t));
        if (apart(baja, path) > 45) break;
      }
    },
    over(x, z, soon = 0) {
      let high = 0;
      const look = (c: Craft) => {
        const dx = x - c.x - c.fx * c.speed * soon,
          dz = z - c.z - c.fz * c.speed * soon,
          reach = c.length / 2;
        if (Math.abs(dx) > reach + 18 || Math.abs(dz) > reach + 18) return;
        const u = clamp(dx * c.fx + dz * c.fz, -reach, reach);
        high = Math.max(
          high,
          (TALL[c.kind] ?? 2) *
            smooth(
              18,
              5,
              Math.hypot(dx - c.fx * u, dz - c.fz * u) - c.beam / 2,
            ),
        );
      };
      for (const c of moving) look(c);
      for (const c of around.get(square(x, z)) ?? []) look(c);
      return high;
    },
  };
}
