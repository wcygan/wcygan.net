/**
 * How every boat moves. Nothing here draws, so `bun test` can run hours of traffic and check for collisions.
 * Headings are yaw angles: 0 points north (-z) and forward is (-sin yaw, -cos yaw).
 */
import type { Lineup, Round } from "../pack/lake";
import {
  BEHIND,
  GROUPS,
  LEAST,
  REACH,
  fits,
  somewhere,
  type GroupId,
  type GroupKind,
  type Home,
} from "./groups";
import { clamp, lerp, mulberry, smooth } from "./kit";
import {
  DRIFTERS,
  PARTIES,
  mailStops,
  type Drifter,
  type MailStop,
  type P,
  type Party,
  type Waters,
} from "./places";
import { LANDMARKS } from "./landmarks";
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

/** A closed, smooth path through places at equal distances. */
export class Route {
  readonly length: number;
  constructor(
    private readonly x: Float32Array,
    private readonly z: Float32Array,
    /** Metres from one place to the next. */
    private readonly cell: number,
  ) {
    this.length = x.length * cell;
  }

  at(s: number, out: { x: number; z: number }) {
    const { x, z, cell } = this,
      n = x.length,
      v = s / cell,
      u = ((v % n) + n) % n,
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

  /** Whether it comes this close to a place. */
  near(x: number, z: number, within: number) {
    for (let i = 0; i < this.x.length; i++)
      if ((this.x[i] - x) ** 2 + (this.z[i] - z) ** 2 < within * within)
        return true;
    return false;
  }

  /** Metres along it to any of its places that is between so many metres from another place, or -1. */
  some(
    x: number,
    z: number,
    least: number,
    most: number,
    random: () => number,
  ) {
    let found = -1,
      many = 0;
    for (let i = 0; i < this.x.length; i++) {
      const d = Math.hypot(this.x[i] - x, this.z[i] - z);
      if (d > least && d < most && random() < 1 / ++many) found = i;
    }
    return found < 0 ? -1 : found * this.cell;
  }
}

/** Fills in the part of the mail boat's way that is known. Nobody knows yet where the other places are. */
export class MailRoute extends Route {
  readonly stops: (MailStop & { s: number })[] = [];
  constructor(
    { all, cell }: Round,
    private readonly xs = new Float32Array(all).fill(NaN),
    private readonly zs = new Float32Array(all).fill(NaN),
  ) {
    super(xs, zs, cell);
  }
  learn({ way, from, all, stops }: Round) {
    for (let i = 0; i < way.length / 2; i++) {
      this.xs[(from + i) % all] = way[2 * i];
      this.zs[(from + i) % all] = way[2 * i + 1];
    }
    const at = Array.from({ length: stops.length / 6 }, (_, i) => stops[6 * i]),
      piers = mailStops(stops.filter((_, i) => i % 6));
    this.stops.splice(
      0,
      Infinity,
      ...piers.map((pier, i) => ({ ...pier, s: at[i] })),
    );
  }
}

type Line = [x: Float64Array, z: Float64Array];
/** Places at equal distances along a closed line, and how far apart they are. */
function even([x, z]: Line, many: number): [Line, cell: number] {
  const n = x.length,
    sum = new Float64Array(n + 1),
    out: Line = [new Float64Array(many), new Float64Array(many)];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum[i + 1] = sum[i] + Math.hypot(x[j] - x[i], z[j] - z[i]);
  }
  const cell = sum[n] / many;
  for (let k = 0, i = 0; k < many; k++) {
    while (sum[i + 1] < k * cell) i++;
    const u = (k * cell - sum[i]) / (sum[i + 1] - sum[i]),
      j = (i + 1) % n;
    out[0][k] = lerp(x[i], x[j], u);
    out[1][k] = lerp(z[i], z[j], u);
  }
  return [out, cell];
}

/** A lap with straight sides and round ends around the middle of a group. Its bends begin and end gently, or tubes would swing. `turn` is 1 for counterclockwise, seen from above, and `tilt` turns the whole lap that way, in radians. */
export function oval(
  halfLength: number,
  halfWidth: number,
  turn: 1 | -1 = 1,
  wobble = 0,
  seed = 1,
  [x, z]: P = [0, 0],
  tilt = 0,
): Route {
  const random = mulberry(seed),
    [p, q] = [random() * 6.283, random() * 6.283],
    r = Math.min(halfLength, halfWidth),
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    around = 192,
    corners: Line = [new Float64Array(around), new Float64Array(around)];
  for (let i = 0; i < around; i++) {
    const a = ((i + 0.5) / around) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      w = 1 + (wobble * (Math.sin(2 * a + p) + Math.sin(3 * a + q))) / 4,
      u = (Math.sign(c) * (halfLength - r) + c * r) * w,
      v = -turn * (Math.sign(s) * (halfWidth - r) + s * r) * w;
    corners[0][i] = x + u * ct + v * st;
    corners[1][i] = z - u * st + v * ct;
  }
  const many = Math.max(24, Math.round(even(corners, 1)[1] / 3)),
    [line, cell] = even(corners, many),
    /** Metres over which a bend builds up. */
    soft = Math.min(12, r / 3);
  for (let rounds = 2 * (soft / cell) ** 2; rounds > 0; rounds--)
    for (const v of line) {
      const first = v[0];
      for (let i = 0, was = v[many - 1]; i < many; i++) {
        const now = v[i],
          next = i + 1 < many ? v[i + 1] : first;
        v[i] = now / 2 + (was + next) / 4;
        was = now;
      }
    }
  const [[xs, zs], apart] = even(line, many);
  return new Route(Float32Array.from(xs), Float32Array.from(zs), apart);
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

  /** Goes along when its group turns up somewhere else. */
  shift(dx: number, dz: number) {
    this.x += dx;
    this.z += dz;
    this.moved = true;
  }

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

/** Boats that stay around one place, until they turn up at another. */
export class Group implements Home {
  readonly craft: Craft[] = [];
  readonly wide: number;
  constructor(
    readonly kind: GroupKind,
    public x: number,
    public z: number,
  ) {
    this.wide = kind.wide;
  }
  move(x: number, z: number) {
    const dx = x - this.x,
      dz = z - this.z;
    this.x = x;
    this.z = z;
    for (const c of this.craft) c.shift(dx, dz);
  }
}
/** For what lies where the map says. */
const MAP: Home = { x: 0, z: 0 };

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
    /** Around the middle of its group. */
    readonly route: Route,
    private readonly o: LapOptions,
    color?: number,
    private readonly home: Home = MAP,
  ) {
    super(id, kind, length, beam, color);
    this.s = (o.start ?? 0) * route.length;
    this.speed = o.speed;
    this.place(this.s, this);
    this.yaw = route.yaw(this.s, length * 0.4);
  }
  /** Where it is after `s` metres of its route. */
  place(s: number, out: { x: number; z: number }) {
    this.route.at(s, out);
    out.x += this.home.x;
    out.z += this.home.z;
    return out;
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
    this.place(this.s, this);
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

/** Seconds that boats can see into the future, and how many metres away the others are that count for the Baja. */
const SOON = 75,
  WATCH = 1100;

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
    boat.place(s - behind, at);
    path[2 * i] = at.x;
    path[2 * i + 1] = at.z;
    s += boat.cruise(s, t + i);
  }
  return { path, reach };
}

/** The Baja, going wherever it likes. */
export class Voyager extends Craft {
  /** Metres travelled. */
  s = 0;
  /** Turning speed, in radians per second. */
  turn = 0;
  private readonly at = { x: 0, z: 0, yaw: 0, bend: 0 };
  constructor(
    readonly way: Voyage,
    private readonly others: (t: number) => Forecast[],
  ) {
    super("baja", "baja", 7.2, 2.5);
    this.speed = 10.5;
    way.at(this.s, this.at);
    Object.assign(this, { x: this.at.x, z: this.at.z, yaw: this.at.yaw });
  }
  step(t: number, dt: number) {
    const { way, at } = this,
      want = way.pace(this.s) * (1 + 0.16 * this.cheer);
    this.speed += clamp(want - this.speed, -1.5 * dt, 1.7 * dt);
    this.s += this.speed * dt;
    this.cheer *= Math.exp(-dt * 0.45);
    if (way.end - this.s < AHEAD) way.extend(this.s, () => this.others(t), 3);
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
    private readonly home: Home = MAP,
  ) {
    super(id, kind, length, beam, color);
    this.x = home.x + at[0];
    this.z = home.z + at[1];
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
      this.x = this.home.x + this.at[0] + Math.sin(swing) * 6;
      this.z = this.home.z + this.at[1] + Math.cos(swing) * 1.5;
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
  x = 0;
  z = 0;
  yaw = 0;
  constructor(
    readonly party: Party,
    private readonly home: Home,
    private readonly beat: number,
  ) {
    this.step(0);
  }
  step(t: number) {
    const k =
      0.09 * Math.sin(t * 0.11 + this.beat) +
      0.03 * Math.sin(t * 0.37 + this.beat * 1.7);
    this.yaw = -WIND_FROM + k;
    this.x = this.home.x + 14 * Math.sin(k);
    this.z = this.home.z + 3 * Math.cos(k * 2);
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
  override shift(dx: number, dz: number) {
    super.shift(dx, dz);
    this.hx += dx;
    this.hz += dz;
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

/** A windward-leeward course around the middle of its group, in metres along the wind from the leeward mark. `wide` is how far to the sides its boats go, as a share of the usual. */
export class Course {
  readonly ux = Math.sin(WIND_FROM);
  readonly uz = -Math.cos(WIND_FROM);
  constructor(
    private readonly home: Home,
    readonly length: number,
    readonly wide = 1,
    /** Metres before the leeward mark that belong to it too. */
    private readonly before = 0,
  ) {}
  place(along: number, across: number): P {
    const [x, z] = this.beside(along, across);
    return [this.home.x + x, this.home.z + z];
  }
  /** The same, seen from the middle of its group. */
  beside(along: number, across: number): P {
    const { ux, uz } = this,
      a = along - (this.length - this.before) / 2;
    return [ux * a - uz * across, uz * a + ux * across];
  }
  /** The two marks. */
  readonly lee = () => this.place(0, 0);
  readonly windward = () => this.place(this.length, 0);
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
  constructor(
    id: string,
    route: Route,
    start: number,
    color: number,
    home: Home,
  ) {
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
      home,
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
  /** Seconds that it has waited to turn. */
  private waits = 0;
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

  /** Heading for a leg and a tack. Azimuths grow clockwise and yaw grows the other way. */
  private want(up = this.up, side = this.side) {
    return -(up ? WIND_FROM + side * UP : WIND_FROM + Math.PI - side * DOWN);
  }

  /** Where another boat will be when it is closest, seen from this one: in how many seconds, up to 9, and how far away to each side. `yaw` is the way this one goes then. */
  private meet(o: Racer, yaw = this.yaw) {
    const dx = this.x - o.x,
      dz = this.z - o.z,
      vx = -Math.sin(yaw) * this.speed - o.fx * o.speed,
      vz = -Math.cos(yaw) * this.speed - o.fz * o.speed,
      soon = clamp(-(dx * vx + dz * vz) / (vx * vx + vz * vz + 0.01), 0, 9);
    return {
      soon,
      x: dx + vx * soon,
      z: dz + vz * soon,
      vx,
      vz,
      room: (this.length + o.length) * 0.5 + 10,
      ahead: dx * this.fx + dz * this.fz < 0,
      near: dx * dx + dz * dz < 8100,
    };
  }
  /** Whether nobody is in the way of another heading. */
  private clear(yaw: number, others: Racer[]) {
    return others.every((o) => {
      if (o === this) return true;
      const m = this.meet(o, yaw);
      return !m.near || Math.hypot(m.x, m.z) > m.room * 0.85;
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
      const out = (this.across - goal) * this.side,
        round = left < 0;
      if (
        round ||
        out > Math.max(reachable, 3) ||
        out > this.lane + 24 * c.wide
      ) {
        const up = this.up !== round,
          side = (round ? (up ? 1 : -1) : -this.side) as 1 | -1;
        // It waits a moment if somebody is where it wants to turn to, but doesn't go far beyond a mark.
        if (
          (this.waits += dt) > (round ? 2 : 5) ||
          this.clear(this.want(up, side), others)
        ) {
          this.up = up;
          this.side = side;
          this.since = this.waits = 0;
        }
      }
    }
    // Give way early: look a few seconds ahead, slide apart from anyone on a course to pass too close, and slow down behind them.
    let sx = 0,
      sz = 0,
      brake = 0;
    for (const o of others) {
      if (o === this) continue;
      const m = this.meet(o),
        dx = this.x - o.x,
        dz = this.z - o.z,
        now = 1 - Math.hypot(dx, dz) / m.room;
      if (!m.near) continue;
      let { x: cx, z: cz } = m,
        d = Math.hypot(cx, cz),
        push = (1 - d / m.room) * (1.15 - m.soon / 9);
      if (m.ahead) brake = Math.max(brake, (1 - d / m.room) * (1 - m.soon / 9));
      if (d < 0.5) {
        // Right into each other. Seen from the other one this is the other way, so they part.
        cx = -m.vz;
        cz = m.vx;
        d = Math.hypot(cx, cz) || 1;
      }
      // Or they are too close already, as when one creeps up on the other from behind.
      if (now > push) {
        push = now;
        cx = dx;
        cz = dz;
        d = Math.hypot(dx, dz) || 1;
      }
      if (push <= 0) continue;
      sx += (cx / d) * push * 4.2;
      sz += (cz / d) * push * 4.2;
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
      (1 + 0.28 * puff + 0.15 * this.cheer) *
      (1 - 0.9 * brake);
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 0.7));
    let x = this.x + this.fx * this.speed * dt,
      z = this.z + this.fz * this.speed * dt;
    const size = Math.hypot(sx, sz),
      cap = Math.min(1, 3.4 / (size || 1));
    this.slideX += (sx * cap - this.slideX) * (1 - Math.exp(-dt * 1.8));
    this.slideZ += (sz * cap - this.slideZ) * (1 - Math.exp(-dt * 1.8));
    this.x = x += this.slideX * dt;
    this.z = z += this.slideZ * dt;
    const [lx, lz] = c.lee(),
      rx = x - lx,
      rz = z - lz;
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

const MAIL_BEAM = 5.18;

export interface Fleet {
  baja: Voyager;
  mail: Lapper;
  laps: Lapper[];
  tubes: Towed[];
  racers: Racer[];
  /** Everyone with sails up, the racers too. */
  sails: Sailing[];
  /** Boats that drift. Those on moorings belong to the shore. */
  moored: Moored[];
  parties: Swing[];
  rafted: Rafted[];
  courses: Course[];
  groups: Group[];
  /** The piers that the mail boat passes, and where along its route they are. */
  stops: readonly (MailStop & { s: number })[];
  all: Craft[];
  /** With `keen`, every boat for which it is false moves only about twenty times a second. */
  step(t: number, dt: number, gust: Gust, keen?: (c: Craft) => boolean): void;
  /** Send the Baja on a way of its own from here. Until then every fleet made with the same lineup does the same. */
  depart(seed: number): void;
  /** Now all of the mail boat's way is known, and boats can go wherever there is room. */
  learn(round: Round): void;
  /**
   * Lets one group, or the mail boat, turn up near `focus` if it has fallen far behind. `sees` tells whether something is in the picture:
   * x, z and how wide it is.
   */
  gather(
    focus: Home,
    sees: (x: number, z: number, wide: number) => boolean,
  ): void;
  /** Height that clears every boat near a place, except the Baja, now or in some seconds. */
  over(x: number, z: number, soon?: number): number;
}

export const SIZE: Partial<Record<Kind, [length: number, beam: number]>> = {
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

/** Metres from the water to the top, where that is more than a person sitting. */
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

/** The height that clears a boat from a place `dx` and `dz` away from its middle. It falls off to nothing 18 metres from its side. */
export function clears(c: Craft, dx: number, dz: number) {
  const reach = c.length / 2,
    u = clamp(dx * c.fx + dz * c.fz, -reach, reach);
  return (
    (TALL[c.kind] ?? 2) *
    smooth(18, 5, Math.hypot(dx - c.fx * u, dz - c.fz * u) - c.beam / 2)
  );
}

/** Sets out all the boats on the lake. The same lineup gives the same boats in the same places. */
export function makeFleet(
  waters: Waters,
  round: Round,
  { seed, baja: [x, z, yaw], mail: begin, homes }: Lineup,
): Fleet {
  const random = mulberry(seed ^ 0x5bd1),
    groups = GROUPS.map(
      (kind, i) => new Group(kind, homes[2 * i], homes[2 * i + 1]),
    ),
    group = (id: GroupId) => groups[GROUPS.findIndex((g) => g.id === id)],
    into = <T extends Craft>(home: GroupId, craft: T) => {
      group(home).craft.push(craft);
      return craft;
    },
    berths = () => {
      waters.berths = groups.flatMap(({ x, z, kind: { closed } }) =>
        closed ? [[x, z, closed]] : [],
      );
    },
    mailWay = new MailRoute(round),
    { stops } = mailWay;
  mailWay.learn(round);
  berths();
  /** Slow past the piers with mail, at walking pace so the jumper can get back. */
  const pace = (s: number) => {
    let k = 1;
    const n = mailWay.length,
      u = ((s % n) + n) % n;
    for (const { s: m } of stops) {
      let d = u - m;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      if (d > -48 && d < 60)
        k = Math.min(k, d < 0 ? smooth(-10, -48, d) : smooth(20, 60, d));
    }
    return lerp(0.285, 1, k);
  };
  const lap = (
    id: string,
    kind: Kind,
    home: GroupId,
    route: Route,
    o: LapOptions,
    color?: number,
  ) => {
    const [length, beam] = SIZE[kind] ?? [3.2, 1.2];
    return into(
      home,
      new Lapper(
        id,
        kind,
        length,
        beam,
        route,
        { start: random(), ...o },
        color,
        group(home),
      ),
    );
  };

  // ---- Boats with someone on a rope behind them
  const tubing = { speed: 8.8, lift: 3.6, bank: 0.55 },
    towing = (
      [
        ["ski", "ski", "ski", oval(92, 44, -1, 0, 2), 8.6, 0x1f5fa8],
        ["family", "bowrider", "family", oval(90, 44, 1, 0, 6), 8.8, 0xc8343a],
        ["ski-2", "ski", "skier", oval(85, 27, 1, 0, 2), 8.4, 0xf2b632],
        [
          "cousins",
          "bowrider",
          "cousins",
          oval(38, 88, -1, 0, 6),
          8.4,
          0x23344f,
        ],
      ] as const
    ).map(([id, kind, home, route, speed, color]) =>
      lap(id, kind, home, route, { ...tubing, speed }, color),
    ),
    tubes = (
      [
        ["tube-ski", "tube3", "ski", 18, 0xe4573d],
        ["tube-family", "tube2", "family", 17, 0x2f8fd0],
        ["skier", "skier", "skier", 20, 0xffd23f],
        ["tube-cousins", "tube2", "cousins", 17, 0xf2b632],
      ] as const
    ).map(([id, kind, home, rope, color], i) =>
      into(home, new Towed(id, kind, towing[i], rope, color)),
    );

  // ---- Out for a ride
  const rides = [
      lap("woodie", "woodie", "woodie", oval(40, 118, -1, 0.02, 8), {
        speed: 6.2,
        lift: 2.2,
        bank: 0.3,
      }),
      lap(
        "pontoon",
        "pontoon",
        "pontoon",
        oval(13, 98, 1, 0, 9),
        { speed: 3.2, lift: 0.6, bank: 0 },
        0x3b9c8f,
      ),
      lap(
        "cruise",
        "pontoon",
        "cruise",
        oval(70, 34, 1, 0.15, 12),
        { speed: 2.7, lift: 0.5, bank: 0 },
        0xc8343a,
      ),
      lap("launch", "woodie", "launch", oval(9, 82, -1, 0, 8), {
        speed: 3.6,
        lift: 1.2,
        bank: 0.2,
      }),
      lap(
        "runabout",
        "bowrider",
        "runabout",
        oval(30, 100, 1, 0.1, 4),
        { speed: 9, lift: 3.4, bank: 0.7 },
        0xf7f4ea,
      ),
    ],
    /** Two laps side by side, straight across the breeze. */
    sailers = (
      [
        ["sails", 95, 15, 0xf7f4ea],
        ["sails", 52, 14, 0x23344f],
        ["sails-2", 54, 15, 0x7a2a30],
        ["sails-2", 62, 15, 0x2f5f55],
      ] as const
    ).map(([home, long, wide, color], i) => {
      const side = i % 2 ? 1 : -1,
        middle: P = [
          21 * side * Math.sin(WIND_FROM),
          -21 * side * Math.cos(WIND_FROM),
        ],
        route = oval(long, wide, side, 0, 3, middle, -WIND_FROM);
      return into(
        home,
        new Sailer(`sail-${i + 1}`, route, random(), color, group(home)),
      );
    });
  const playing = { speed: 12.5, lift: 4, bank: 1 },
    jets = oval(38, 62, 1, 0.2, 11),
    jets2 = oval(44, 30, -1, 0.1, 5),
    jetSkis = [
      lap("jet-1", "jetski", "jets", jets, { ...playing, start: 0 }, 0xf2b632),
      lap(
        "jet-2",
        "jetski",
        "jets",
        jets,
        { ...playing, start: 0.42 },
        0x24a3c9,
      ),
      lap(
        "jet-3",
        "jetski",
        "jets-2",
        jets2,
        { ...playing, start: 0 },
        0xe4573d,
      ),
      lap(
        "jet-4",
        "jetski",
        "jets-2",
        jets2,
        { ...playing, start: 0.45 },
        0xf7f4ea,
      ),
    ];

  // ---- Slow boats with a paddle
  const kayaks = oval(32, 8, 1, 0, 3, [0, -13]),
    boards = oval(13, 5, 1, 0, 3, [-14, 14]),
    kayaks2 = oval(8, 24, 1, 0, 3, [-13, 0]),
    boards2 = oval(16, 6, -1, 0, 3, [0, -9]),
    speeds = { kayak: 1.25, canoe: 1.2, paddleboard: 0.9 },
    paddlers = (
      [
        ["kayak-1", "kayak", "paddlers", kayaks, 0.2, 0xf26a1b],
        ["kayak-2", "kayak", "paddlers", kayaks, 0.3, 0xffd23f],
        ["paddle-1", "paddleboard", "paddlers", boards, 0.1, 0x23b5d3],
        ["paddle-2", "paddleboard", "paddlers", boards, 0.55, 0xf08a7b],
        [
          "canoe",
          "canoe",
          "anglers",
          oval(20, 6, -1, 0, 3, [16, 16]),
          0.5,
          0x9c2f2a,
        ],
        ["kayak-3", "kayak", "kayaks", kayaks2, 0.1, 0x3b9c8f],
        ["kayak-4", "kayak", "kayaks", kayaks2, 0.27, 0xe4573d],
        [
          "kayak-5",
          "kayak",
          "kayaks",
          oval(8, 22, 1, 0, 3, [13, 0]),
          0.5,
          0x2f6fb3,
        ],
        ["paddle-3", "paddleboard", "boards", boards2, 0.2, 0xffd23f],
        ["paddle-4", "paddleboard", "boards", boards2, 0.5, 0xf7f4ea],
        [
          "paddle-5",
          "paddleboard",
          "boards",
          oval(10, 5, 1, 0, 3, [0, 9]),
          0.3,
          0x3b9c8f,
        ],
        [
          "canoe-2",
          "canoe",
          "anglers-2",
          oval(5, 24, 1, 0, 3, [22, 4]),
          0,
          0x2f5f55,
        ],
      ] as const
    ).map(([id, kind, home, route, start, color]) =>
      lap(
        id,
        kind,
        home,
        route,
        { speed: speeds[kind], start, bank: 0 },
        color,
      ),
    );

  // ---- Four races: a big one, a middling one with a committee boat, a little one, and one more
  const inner = new Course(group("inner"), 230, 1, 36),
    outer = new Course(group("outer"), 330),
    little = new Course(group("little"), 130, 0.62),
    second = new Course(group("second"), 260),
    courses = [inner, outer, little, second],
    entry = {
      A: [11.58, 2.51, 7.6, 12.2],
      E: [8.53, 2.06, 6.4, 10],
      C: [6.1, 2.03, 5.4, 7.2],
    } as const,
    racers = (
      [
        ["outer", outer, "AAEEC"],
        ["inner", inner, "EEECC"],
        ["little", little, "CCCEE"],
        ["second", second, "AAEEC"],
      ] as const
    )
      .flatMap(([home, course, kinds]) =>
        [...kinds].map((kind) => ({ home, course, kind: kind as "A" })),
      )
      .map(({ home, course, kind }, i, all) => {
        const [length, beam, up, down] = entry[kind],
          nth = all.slice(0, i + 1).filter((r) => r.kind === kind).length;
        return into(
          home,
          new Racer(
            `${kind}-${nth}`,
            kind,
            length,
            beam,
            course,
            (seed % 9973) + i + 1,
            [up, down],
            (kind as string) !== "C",
          ),
        );
      }),
    /** Those that have to give way to each other. */
    rivals = courses.map((c) => racers.filter((r) => r.course === c));

  // ---- At anchor, or with the engine off
  const parties = PARTIES.map((p, i) => new Swing(p, group(p.id), 2.1 * i + 1)),
    rafted = parties.flatMap((p) =>
      p.party.boats.map((b, i) =>
        into(
          p.party.id,
          new Rafted(
            `${p.party.id}-${i + 1}`,
            b.kind,
            ...SIZE[b.kind]!,
            p,
            b.at,
            b.color,
          ),
        ),
      ),
    ),
    moored = [
      ...DRIFTERS,
      // It keeps the time of the race that it lies next to.
      {
        id: "committee",
        group: "inner",
        kind: "pontoon",
        at: inner.beside(-46, 0),
        color: 0xf7f4ea,
      } as const,
    ].map(({ id, group: home, kind, at, heading, color }: Drifter) =>
      into(
        home,
        new Moored(id, kind, ...SIZE[kind]!, at, heading, color, group(home)),
      ),
    );

  // ---- The mail boat, and the Baja
  const mail = new Lapper("mail", "mail", 22.86, MAIL_BEAM, mailWay, {
    speed: 6.7,
    start: begin / mailWay.length,
    lift: 0.4,
    bank: -0.25,
    pace,
  });
  // Wherever the mail boat begins, it already has the speed that suits the place.
  mail.speed = mail.cruise(mail.s, 0);
  /** What the Baja has to look out for: how far to stay away from it, or from what is so many metres behind it. */
  const wary: [boat: Lapper, reach: number, behind?: number][] = [
    ...towing.flatMap((b): [Lapper, number, number?][] => [
      [b, 46],
      [b, 56, 20],
    ]),
    ...[...rides, ...sailers].map((b): [Lapper, number] => [
      b,
      b.id === "runabout" ? 46 : 38,
    ]),
  ];
  const way = new Voyage(waters, seed, { x, z, yaw }, [
      ...LANDMARKS,
      ...groups,
    ]),
    baja: Voyager = new Voyager(way, (t) => [
      forecast(mail, t, 46),
      // Nobody else goes far.
      ...wary
        .filter(([b]) => Math.hypot(b.x - baja.x, b.z - baja.z) < WATCH)
        .map(([boat, reach, behind]) => forecast(boat, t, reach, behind)),
    ]);
  const laps: Lapper[] = [
      mail,
      ...towing,
      ...rides,
      ...sailers,
      ...jetSkis,
      ...paddlers,
    ],
    still: Craft[] = [...rafted, ...moored],
    all: Craft[] = [baja, ...laps, ...tubes, ...racers, ...still],
    /** For each boat its place, how fast it goes east and south, and how far from its middle it may be in the way. For each picture, the camera asks about these dozens of times. */
    spots = new Float64Array(5 * all.length);
  let noted = false;
  const note = () => {
    for (let i = 0; i < all.length; i++) {
      const c = all[i],
        o = 5 * i;
      spots[o] = c.x;
      spots[o + 1] = c.z;
      spots[o + 2] = c.fx * c.speed;
      spots[o + 3] = c.fz * c.speed;
      spots[o + 4] = c === baja ? -1 : c.length / 2 + 18;
    }
    noted = true;
  };
  let known = false,
    luck = random,
    /** Seconds since the last time that all of them moved. */
    late = 0;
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
    groups,
    stops,
    all,
    step(t, dt, gust, keen) {
      noted = false;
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
    depart(seed) {
      luck = mulberry(seed ^ 0x77a3);
      way.turnOff(baja.s + 64, seed);
    },
    learn(round) {
      mailWay.learn(round);
      known = true;
    },
    gather(focus, sees) {
      if (!known) return;
      noted = false;
      const away = ({ x, z }: Home) => Math.hypot(x - focus.x, z - focus.z),
        lost = groups
          .filter((g) => away(g) > BEHIND && !sees(g.x, g.z, g.kind.wide))
          .sort((a, b) => away(b) - away(a));
      // The farthest one first, but where the lake is narrow, only some have enough room.
      for (let tries = 0; lost.length && tries < 6; tries++) {
        const group = lost[tries && Math.floor(luck() * lost.length)],
          { kind } = group,
          [x, z] = somewhere(kind, focus, baja.yaw, luck);
        if (
          !sees(x, z, kind.wide) &&
          !(kind.closed
            ? way.blocked(x, z, kind.closed + 60, baja.s)
            : way.near(x, z, kind.wide + 60, baja.s)) &&
          fits(
            kind,
            x,
            z,
            waters,
            mailWay,
            groups
              .filter((g) => g !== group)
              .map((g) => [g.x, g.z, g.kind.wide] as const),
          )
        ) {
          group.move(x, z);
          berths();
          way.renew(group);
          return;
        }
      }
      if (away(mail) < BEHIND || sees(mail.x, mail.z, 20)) return;
      const s = mailWay.some(focus.x, focus.z, LEAST, REACH, luck),
        at = { x: 0, z: 0 };
      if (s < 0) return;
      mailWay.at(s, at);
      if (sees(at.x, at.z, 20) || way.near(at.x, at.z, 260, baja.s)) return;
      const before = mail.s;
      mail.s = s;
      // Nor may it be about to cross the way that the Baja has already chosen.
      if (way.meets(forecast(mail, 0, 90), baja.s)) {
        mail.s = before;
        return;
      }
      mail.speed = mail.cruise(s, 0);
      way.renew();
    },
    over(x, z, soon = 0) {
      if (!noted) note();
      let high = 0;
      for (let i = 0; i < all.length; i++) {
        const o = 5 * i,
          reach = spots[o + 4],
          dx = x - spots[o] - spots[o + 2] * soon;
        if (dx > reach || dx < -reach) continue;
        const dz = z - spots[o + 1] - spots[o + 3] * soon;
        if (dz > reach || dz < -reach) continue;
        high = Math.max(high, clears(all[i], dx, dz));
      }
      return high;
    },
  };
}
