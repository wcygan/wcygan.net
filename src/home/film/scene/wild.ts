/** Gulls that circle, follow the mail boat and rest on posts, and fish that jump. Both answer the pointer. */
import type { Copies } from "./copies";
import { Shape, clamp, gloss, lerp, mulberry, smooth, type V3 } from "./kit";
import * as THREE from "./math";
import type { Spray } from "./wakes";

interface Place {
  x: number;
  z: number;
}
/** Where a gull flies: around a middle that may itself move, at some distance and height. */
interface Way {
  middle: () => Place;
  around: number;
  high: number;
}
/** Gulls that circle above the water, how many of them rest on posts, and how far from what the picture shows they may be before they turn up somewhere else. */
const CIRCLING = 13,
  RESTING = 8,
  LEFT = 620;
interface Gull {
  way: Way;
  turn: 1 | -1;
  speed: number;
  seed: number;
  size: number;
  /** A post to rest on, for those that have one. */
  post: THREE.Vector3 | null;
  facing: number;
  /** Where it lives, for those that don't follow a boat. */
  home: Place | null;
  /** 0 on the post, 1 in the air. */
  up: number;
  until: number;
  /** How far a fright has pushed it from its way, and how fast that is changing. */
  off: THREE.Vector3;
  push: THREE.Vector3;
  at: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  beat: number;
  flap: number;
  /** Its number among the copies. */
  copy: number;
}

/** One gull with its wings straight out, facing -z. The drawing bends them. */
export function gullShape() {
  const s = new Shape(),
    white = gloss(0xf8f7f3, 0.2),
    gray = 0xd3dade,
    dark = 0x2b3036,
    bill = 0xe9b23c;
  s.tube(
    [
      [0, 0.005, -0.2],
      [0, 0.02, -0.15],
      [0, 0.005, -0.06],
      [0, 0, 0.06],
      [0, 0.01, 0.17],
    ],
    (t) => [0.022, 0.045, 0.062, 0.058, 0.018][Math.round(t * 4)],
    white,
    6,
  );
  s.tube(
    [
      [0, 0.002, -0.2],
      [0, -0.012, -0.255],
    ],
    (t) => 0.014 - t * 0.009,
    bill,
    4,
  );
  s.quad(
    [-0.025, 0.012, 0.13],
    [-0.07, 0.012, 0.29],
    [0.07, 0.012, 0.29],
    [0.025, 0.012, 0.13],
    white,
  );
  for (const x of [-0.022, 0.022])
    s.tube(
      [
        [x, -0.05, 0.01],
        [x, -0.14, 0.01],
      ],
      0.007,
      bill,
      3,
      false,
    );
  for (const k of [-1, 1]) {
    const p = (x: number, z: number, y = 0.03) => [k * x, y, z] as const;
    s.quad(p(0.03, -0.1), p(0.3, -0.15), p(0.3, 0.02), p(0.03, 0.09), gray)
      .quad(p(0.3, -0.15), p(0.52, -0.09), p(0.5, 0.03), p(0.3, 0.02), gray)
      .tri(p(0.52, -0.09), p(0.68, 0.03), p(0.5, 0.03), dark);
  }
  return s;
}

export class Gulls {
  private readonly flock: Gull[] = [];
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();

  private readonly random = mulberry(29);

  /** `posts` are the tops of posts to rest on, and `shore` tells how many metres it is to the shore, less than nothing on land. */
  constructor(
    private readonly copies: Copies,
    mail: { x: number; z: number; fx: number; fz: number },
    private readonly posts: () => Iterable<V3>,
    private readonly shore: (x: number, z: number) => number,
  ) {
    const { random } = this,
      astern = { x: 0, z: 0 };
    const behind = () => {
      astern.x = mail.x - mail.fx * 15;
      astern.z = mail.z - mail.fz * 15;
      return astern;
    };
    const add = (
      way: Way,
      home: Place | null = null,
      post: THREE.Vector3 | null = null,
    ) =>
      this.flock.push({
        way,
        home,
        turn: random() < 0.5 ? 1 : -1,
        speed: 6.5 + random() * 2,
        seed: random() * 60,
        size: 1.3 + random() * 0.25,
        post,
        facing: random() * 6.28,
        up: post ? 0 : 1,
        until: -1,
        off: new THREE.Vector3(),
        push: new THREE.Vector3(),
        at: new THREE.Vector3(1e6, 0, 0),
        yaw: 0,
        pitch: 0,
        roll: 0,
        beat: random() * 6,
        flap: 0,
        copy: copies.add("gull"),
      });
    for (let i = 0; i < 4; i++)
      add({ middle: behind, around: 6 + random() * 7, high: 6 + random() * 5 });
    for (let i = 0; i < CIRCLING + RESTING; i++) {
      const home = { x: 1e6, z: 1e6 };
      add(
        {
          middle: () => home,
          around: 14 + random() * (i < CIRCLING ? 20 : 12),
          high: 7 + random() * (i < CIRCLING ? 10 : 6),
        },
        home,
        i < CIRCLING ? null : new THREE.Vector3(1e6, 1, 1e6),
      );
    }
  }

  /** Gulls that were left behind turn up near `focus`, where `sees` says that nobody looks. */
  gather(focus: Place, sees: (x: number, z: number) => boolean) {
    const { random } = this,
      away = ({ x, z }: Place) => Math.hypot(x - focus.x, z - focus.z);
    let free: V3[] | null = null;
    for (const { home, post } of this.flock) {
      if (!home || away(home) < LEFT || sees(home.x, home.z)) continue;
      if (post) {
        free ??= [...this.posts()].filter(
          ([x, , z]) =>
            away({ x, z }) < LEFT * 0.7 &&
            !sees(x, z) &&
            !this.flock.some((g) => g.post && g.post.x === x && g.post.z === z),
        );
        if (!free.length) continue;
        const [[x, y, z]] = free.splice(Math.floor(random() * free.length), 1);
        post.set(x, y + 0.14 * 1.4, z);
        // It circles over the water beside its post.
        const side = [0, 1, 2, 3].map((i) => {
          const u = x + Math.sin(i * 1.571) * 14,
            v = z + Math.cos(i * 1.571) * 14;
          return { x: u, z: v, far: this.shore(u, v) };
        });
        Object.assign(
          home,
          side.reduce((a, b) => (b.far > a.far ? b : a)),
        );
        continue;
      }
      // Off a beach, a pier, or wherever a boat at anchor may have a snack to spare.
      for (let tries = 0; tries < 12; tries++) {
        const a = random() * 6.283,
          far = lerp(40, 460, Math.sqrt(random())),
          x = focus.x + Math.sin(a) * far,
          z = focus.z + Math.cos(a) * far,
          water = this.shore(x, z);
        if (water < 14 || water > 150 || sees(x, z)) continue;
        home.x = x;
        home.z = z;
        break;
      }
    }
  }

  /** `pointer` is a place on screen from -1 to 1, or null. Gulls close to it take fright. */
  update(
    t: number,
    dt: number,
    camera: THREE.Camera,
    pointer: { x: number; y: number } | null,
    height: number,
  ) {
    const { v, w } = this,
      wide = camera.aspect,
      one = (height * camera.lens) / 2;
    for (const g of this.flock) {
      const { way, seed } = g,
        middle = way.middle(),
        r = way.around * (1 + 0.18 * Math.sin(t * 0.13 + seed)),
        a = g.turn * (t * (g.speed / way.around)) + seed;
      const want = !g.post || t < g.until ? 1 : 0;
      g.up = clamp(g.up + clamp(want - g.up, -dt * 0.24, dt * 0.42));
      const k = smooth(0, 1, g.up);
      v.set(
        middle.x + Math.cos(a) * r,
        way.high + 1.6 * Math.sin(t * 0.21 + seed * 2),
        middle.z + Math.sin(a) * r,
      );
      if (g.post) {
        v.lerp(g.post, 1 - k);
        v.y += Math.sin(Math.PI * k) * 1.4;
      }
      g.push
        .addScaledVector(g.off, -0.8 * dt)
        .multiplyScalar(Math.exp(-1.1 * dt));
      g.off.addScaledVector(g.push, dt);
      if (k < 0.02) g.off.multiplyScalar(0);
      v.add(g.off);
      if (v.y < 1 && k > 0.4) v.y = 1;

      const fresh = Math.abs(g.at.x - v.x) > 30,
        vx = fresh || dt <= 0 ? 0 : (v.x - g.at.x) / dt,
        vy = fresh || dt <= 0 ? 0 : (v.y - g.at.y) / dt,
        vz = fresh || dt <= 0 ? 0 : (v.z - g.at.z) / dt,
        flat = Math.hypot(vx, vz);
      if (dt > 0) {
        const yaw = flat > 0.4 ? Math.atan2(-vx, -vz) : g.yaw,
          swing = Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw)),
          ease = fresh ? 1 : 1 - Math.exp(-dt * 6);
        g.yaw += swing * ease;
        g.roll +=
          (clamp((swing / Math.max(dt, 1e-3)) * 0.35, -0.75, 0.75) * k -
            g.roll) *
          (1 - Math.exp(-dt * 2.5));
        g.pitch +=
          (clamp(Math.atan2(vy, Math.max(3, flat)), -0.6, 0.7) * k - g.pitch) *
          (1 - Math.exp(-dt * 4));
        // Beat hard when climbing or frightened, otherwise glide between short bursts.
        const busy = clamp(
            vy * 0.35 +
              (g.post && g.up < 0.9 && g.up > 0.02 ? 0.8 : 0) +
              g.push.length() * 0.12 +
              smooth(0.25, 0.6, Math.sin(t * 0.55 + seed * 5)) * 0.75,
          ),
          amount = lerp(0.05, 0.72, busy);
        g.flap += (amount * k - g.flap) * (1 - Math.exp(-dt * 5));
        g.beat += dt * lerp(9, 21, busy);
      }
      g.at.copy(v);

      if (pointer) {
        camera.see(w.copy(v));
        const dx = (w.x - pointer.x) * wide,
          dy = w.y - pointer.y,
          far = v.distanceTo(camera.position),
          reach = (Math.max(34, one / far) * 2) / height;
        if (
          w.z < 1 &&
          dx * dx + dy * dy < reach * reach &&
          g.push.lengthSq() < 9
        ) {
          const l = Math.hypot(dx, dy) || 1,
            e = camera.matrixWorld.elements,
            kick = 7;
          if (g.post) g.until = Math.max(g.until, t + 14 + ((seed * 7) % 12));
          if (!g.post || g.up > 0.5)
            g.push.set(
              ((e[0] * dx + e[4] * Math.max(dy, 0)) * kick) / l,
              4,
              ((e[2] * dx + e[6] * Math.max(dy, 0)) * kick) / l,
            );
        }
      }
      this.copies.move(
        g.copy,
        this.m.compose(
          v,
          this.q.setFromEuler(
            this.e.set(
              g.pitch,
              lerp(
                g.post ? g.facing : g.yaw,
                g.yaw,
                g.post ? smooth(0, 0.12, g.up) : 1,
              ),
              g.roll,
              "YXZ",
            ),
          ),
          this.s.setScalar(g.size),
        ),
      );
      this.copies.flap(
        g.copy,
        g.beat,
        g.flap,
        g.post ? 1 - smooth(0, 0.1, g.up) : 0,
      );
    }
  }
}

/** One fish, facing -z. */
export function fishShape() {
  const s = new Shape(),
    back = gloss(0x5f7348, 0.8),
    belly = gloss(0xe8e4cf, 0.8),
    fin = 0x54643f;
  const ring = (z: number, w: number, h: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (-i / 6) * Math.PI * 2 - Math.PI / 6;
      return [Math.cos(a) * w, Math.sin(a) * h, z] as const;
    });
  s.skin(
    [
      ring(-0.3, 0.012, 0.018),
      ring(-0.2, 0.045, 0.06),
      ring(-0.03, 0.055, 0.085),
      ring(0.14, 0.03, 0.045),
      ring(0.23, 0.01, 0.02),
    ],
    (_, i) => (i >= 3 ? back : belly),
    true,
  );
  return s
    .quad(
      [0, 0.01, 0.21],
      [0, 0.09, 0.33],
      [0, -0.09, 0.33],
      [0, -0.01, 0.21],
      fin,
    )
    .tri([0, 0.08, -0.06], [0, 0.14, 0.03], [0, 0.06, 0.1], fin);
}

const LEAP = 1.15,
  SCHOOL = 5;

/** Fish that leap now and then, and wherever someone clicks the open water. */
export class Fish {
  private readonly jumps: {
    x: number;
    z: number;
    yaw: number;
    size: number;
    t: number;
    out: boolean;
    copy: number;
  }[];
  private next = 0;
  private wait = 6;
  private readonly random = mulberry(53);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  /** `spot` finds open water for the next leap, or null when there is none in view. */
  constructor(
    private readonly copies: Copies,
    private readonly spray: Spray,
    private readonly spot: (
      random: () => number,
    ) => readonly [x: number, z: number] | null,
  ) {
    this.jumps = Array.from({ length: SCHOOL }, () => ({
      x: 0,
      z: 0,
      yaw: 0,
      size: 1,
      t: LEAP,
      out: false,
      copy: copies.add("fish"),
    }));
  }

  /** `size` 1 is a bass; bigger ones can be seen from farther away. */
  jump(x: number, z: number, size = 1) {
    const j = this.jumps[(this.next = (this.next + 1) % SCHOOL)];
    Object.assign(j, {
      x,
      z,
      size,
      yaw:
        this.random() < 0.5
          ? 1.2 + this.random() * 0.7
          : -1.2 - this.random() * 0.7,
      t: 0,
      out: false,
    });
    this.spray.splash(x, z, 0.6 * Math.sqrt(size), 0.62 * size);
  }

  update(dt: number) {
    if (dt > 0 && (this.wait -= dt) < 0) {
      this.wait = 5 + this.random() * 9;
      const at = this.spot(this.random);
      if (at) this.jump(at[0], at[1], 0.85);
    }
    for (const j of this.jumps) {
      j.t += dt;
      const u = j.t / LEAP,
        fly = u < 1,
        high = 1.15 * j.size ** 0.8,
        reach = 1.5 * j.size;
      if (fly) {
        const y = 4 * high * u * (1 - u) - 0.12 * j.size,
          along = (u - 0.5) * reach;
        this.v.set(
          j.x - Math.sin(j.yaw) * along,
          y,
          j.z - Math.cos(j.yaw) * along,
        );
        this.q.setFromEuler(
          this.e.set(
            Math.atan2(4 * high * (1 - 2 * u), reach),
            j.yaw,
            Math.sin(u * 9) * 0.5,
            "YXZ",
          ),
        );
        this.copies.move(
          j.copy,
          this.m.compose(this.v, this.q, this.s.setScalar(j.size)),
          true,
        );
      } else this.copies.hide(j.copy);
      if (!fly && !j.out) {
        j.out = true;
        this.spray.splash(
          j.x - Math.sin(j.yaw) * reach * 0.5,
          j.z - Math.cos(j.yaw) * reach * 0.5,
          0.8 * Math.sqrt(j.size),
          0.7 * j.size,
        );
      }
    }
  }
}
