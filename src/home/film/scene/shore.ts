/** Life along the shore: people, boats at their piers and on moorings, buoys, flags, and everyone out for a walk. All of it comes and goes with its block. */
import { WIND } from "../draw/sun";
import type { View } from "../draw/view";
import { BLOCK, cornerOf } from "../pack/lake";
import { jumper, lapSwimmer, lying, sitting, swimmer } from "./bathing";
import type { Block } from "./block";
import { FLOATS, HARBOR, WHO, each, reachOf } from "./cast";
import type { Cloth, Patch } from "./cloth";
import type { Copies, Group } from "./copies";
import type { HeightMap } from "./heights";
import { clamp, lerp, mulberry, smooth, type V3 } from "./kit";
import * as THREE from "./math";
import {
  HAT,
  J,
  hold,
  person,
  sit,
  stand,
  stride,
  wave,
  type Crowd,
  type Person,
} from "./people";
import { Moored, SIZE, clears } from "./traffic";
import type { Spray } from "./wakes";
import type { Wind } from "./wind";

type Random = () => number;
/** A flag on a pole, or on a boat. */
interface Flag {
  x: number;
  y: number;
  z: number;
  /** Its picture, and its width in metres. */
  cell: number;
  wide: number;
  /** Poles only get their flag while they are among the nearest. */
  patch: Patch | null;
  on?: THREE.Carrier;
}
interface Float {
  slot: number;
  x: number;
  z: number;
  yaw: number;
  seed: number;
}
/** All that came with one block. */
interface Part {
  people: Person[];
  /** One person from each group out for a walk. */ strollers: Person[];
  /** Boats at piers. */ boats: Group;
  floats: Float[];
  flags: Flag[];
  moored: { craft: Moored; slot: number }[];
  dogs: number[];
  perches: V3[];
}

/** Rows and columns of points in a flag on a pole, and how many of those wave at once: the nearest. */
const FLAG = [5, 9] as const,
  POLES = 22;
/** One group is out for a walk on every so many metres of the footpath. */
const APART = 46;
/** Metres from the camera beyond which boats on moorings and flags move in only one of a few pictures. */
const FAR = 240,
  RARELY = 5;
/** Hulls of the boats on moorings. */
const HULLS = [0xf7f4ea, 0xf7f4ea, 0x23344f, 0xf7f4ea, 0x7a2a30, 0x2f5f55];
const UP = new THREE.Vector3(0, 1, 0);

export class Shore {
  private readonly parts = new Map<number, Part>();
  /** Flags on boats, and racing marks. */
  private readonly flags: Flag[] = [];
  private readonly marks: (Float & {
    at: () => readonly [x: number, z: number];
  })[] = [];
  /** Sheets for the flags on poles that nobody has now. */
  private readonly spare: Patch[];
  private turn = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  /** `lengths` are those of the shapes of HARBOR. */
  constructor(
    private readonly d: {
      cloth: Cloth;
      copies: Copies;
      crowd: Crowd;
      spray: Spray;
      wind: Wind;
      lengths: number[];
    },
  ) {
    this.spare = Array.from({ length: POLES }, () =>
      d.cloth.add(...FLAG, 0, 0xffffff, 0.8, true),
    );
    for (const p of this.spare) d.cloth.hide(p);
  }

  // ---- Coming and going

  arrive(b: Block, ground: HeightMap) {
    const { copies, crowd } = this.d,
      random = mulberry(b.n * 11 + 3),
      [x0, z0] = cornerOf(b.n),
      part: Part = {
        people: [],
        strollers: [],
        boats: copies.gather(
          [x0 + BLOCK / 2, 0, z0 + BLOCK / 2, BLOCK * 0.71 + 5],
          this.boats(b.boats),
        ),
        floats: [],
        flags: [],
        moored: [],
        dogs: [],
        perches: [],
      };
    each(b.people, 6, (row) => part.people.push(this.someone(random, row)));
    each(b.floats, 3, ([which, x, z]) =>
      part.floats.push({
        slot: copies.add(FLOATS[which]),
        x,
        z,
        yaw: random() * 6,
        seed: random() * 20,
      }),
    );
    each(b.flags, 5, ([x, y, z, cell, wide]) =>
      part.flags.push({ x, y, z, cell, wide, patch: null }),
    );
    each(b.perches, 3, ([x, y, z]) => part.perches.push([x, y, z]));
    each(b.moorings, 2, ([x, z], i) => {
      const kind = i % 4 === 3 ? "bowrider" : "sloop",
        color = HULLS[i % HULLS.length],
        craft = new Moored(
          `mooring-${b.n}-${i}`,
          kind,
          ...SIZE[kind]!,
          [x, z],
          undefined,
          color,
        );
      part.moored.push({ craft, slot: copies.add(kind, undefined, color) });
    });
    this.walkers(random, b.walk, ground, part);
    crowd.add(...part.people);
    this.parts.set(b.n, part);
    this.turn = 0;
  }

  leave(n: number) {
    const part = this.parts.get(n);
    if (!part) return;
    const { copies, crowd, cloth } = this.d;
    this.parts.delete(n);
    crowd.remove(part.people);
    copies.scatter(part.boats);
    copies.remove([
      ...part.floats.map((f) => f.slot),
      ...part.moored.map((m) => m.slot),
      ...part.dogs,
    ]);
    for (const { patch } of part.flags)
      if (patch) {
        cloth.hide(patch);
        this.spare.push(patch);
      }
  }

  private *boats(list: number[]) {
    const { lengths } = this.d;
    for (let i = 0; i < list.length; i += 7) {
      const [shape, x, y, z, yaw, length, color] = list.slice(i, i + 7),
        k = length / lengths[shape];
      yield [
        HARBOR[shape],
        this.m.compose(
          this.p.set(x, y, z),
          this.q.setFromAxisAngle(UP, yaw),
          this.s.set(k, 0.4 + 0.6 * k, k),
        ),
        color,
      ] as const;
    }
  }

  // ---- Who is there

  /** Everyone who is walking by now. */
  *strollers() {
    for (const p of this.parts.values()) yield* p.strollers;
  }
  /** Posts for gulls. */
  *perches() {
    for (const p of this.parts.values()) yield* p.perches;
  }
  /** Boats on moorings. */
  *moored() {
    for (const p of this.parts.values())
      for (const { craft } of p.moored) yield craft;
  }
  /** Height that clears every boat on a mooring near a place. */
  over(x: number, z: number) {
    let high = 0;
    for (const [n, { moored }] of this.parts) {
      const [x0, z0] = cornerOf(n);
      if (
        !moored.length ||
        x < x0 - 24 ||
        z < z0 - 24 ||
        x > x0 + BLOCK + 24 ||
        z > z0 + BLOCK + 24
      )
        continue;
      for (const { craft: c } of moored)
        if (Math.abs(x - c.x) < 24 && Math.abs(z - c.z) < 24)
          high = Math.max(high, clears(c, x - c.x, z - c.z));
    }
    return high;
  }

  // ---- People

  private someone(random: Random, [who, x, y, z, yaw, more]: number[]): Person {
    const ahead = [-Math.sin(yaw), -Math.cos(yaw)],
      right = [-ahead[1], ahead[0]];
    switch (who) {
      case WHO.dangles:
        return sitting(random, x, y, z, yaw, {
          swing: 0.25,
          wet: random() < 0.5,
        });
      case WHO.sits:
        return sitting(random, x, y, z, yaw, { back: 0.35 });
      case WHO.fishes:
        return angler(random, x, y, z, yaw);
      case WHO.rests:
      case WHO.sleeps:
        return lying(random, x, y, z, yaw, who === WHO.rests);
      case WHO.lounges:
        return sitting(random, x, y, z, yaw, {
          knees: 0.5 + random() * 0.6,
          back: 0.3,
          wet: true,
        });
      case WHO.wades:
        return child(random, x, y, z, yaw);
      case WHO.guards:
        return guard(random, x, y, z, yaw);
      case WHO.swims:
        return swimmer(random, x, z);
      case WHO.laps:
        return lapSwimmer(
          random,
          [x, z],
          [x + right[0] * more, z + right[1] * more],
        );
      case WHO.jumps: {
        const at = (u: number, v: number) =>
          [
            x + right[0] * u + ahead[0] * v,
            z + right[1] * u + ahead[1] * v,
          ] as const;
        return jumper(
          random,
          {
            from: at(0, -9.5),
            edge: at(0, -0.1),
            high: y,
            ladder: at(0.5, 0.5),
          },
          more,
          3,
          this.d.spray,
        );
      }
      default:
        return onlooker(random, x, y, z, yaw);
    }
  }

  /** Strollers, joggers, families and dogs on the public footpath. At the end of what is here of it they turn around. */
  private walkers(
    random: Random,
    path: number[],
    ground: HeightMap,
    part: Part,
  ) {
    let from = 0;
    for (let i = 2; i <= path.length; i += 2) {
      if (
        i < path.length &&
        Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]) < 8
      )
        continue;
      const piece = path.slice(from, i),
        long = (piece.length / 2 - 1) * 5;
      from = i;
      if (long < 40) continue;
      const groups = Math.floor(long / APART + random());
      for (let g = 0; g < groups; g++)
        this.stroll(random, piece, long, ground, part);
    }
  }
  private stroll(
    random: Random,
    path: number[],
    long: number,
    ground: HeightMap,
    part: Part,
  ) {
    const { copies } = this.d,
      n = path.length / 2,
      run = random() < 0.2 ? 0.55 + random() * 0.3 : 0,
      speed = run ? 2.5 + run * 1.3 : 1.05 + random() * 0.4,
      start = random() * 2 * long,
      size = run ? 1 : 1 + Math.floor(random() * 3),
      dog = !run && random() < 0.4,
      spot = { x: 0, z: 0, yaw: 0 };
    /** A place in the group: `ahead` metres before its middle, and `aside` metres to one side of the path. */
    const place = (t: number, ahead: number, aside: number) => {
      const u = (((start + speed * t) % (2 * long)) + 2 * long) % (2 * long),
        there = u < long,
        s = there ? u : 2 * long - u,
        /** Metres to the nearer end. */
        end = Math.min(u, Math.abs(long - u), 2 * long - u),
        k = clamp(s / 5, 0, n - 1.001),
        i = k | 0,
        f = k - i,
        a = 2 * Math.max(0, i - 1),
        b = 2 * Math.min(n - 1, i + 2),
        dx = path[b] - path[a],
        dz = path[b + 1] - path[a + 1],
        l = Math.hypot(dx, dz) || 1,
        way = there ? 1 : -1,
        ux = dx / l,
        uz = dz / l,
        // Everybody keeps to the right, and crosses over while turning.
        past = way * smooth(0, 1.6, end),
        side = aside + 0.35 * past,
        turning = 1 - smooth(0, 1.2, end),
        first = u < 1.2 || u > 2 * long - 1.2;
      spot.x =
        lerp(path[2 * i], path[2 * i + 2], f) + ux * ahead * past - uz * side;
      spot.z =
        lerp(path[2 * i + 1], path[2 * i + 3], f) +
        uz * ahead * past +
        ux * side;
      spot.yaw =
        Math.atan2(-ux * way, -uz * way) +
        // Half of the turn lies before the end, and half behind it.
        (turning * Math.PI * (u < long === first ? -1 : 1)) / 2;
      return spot;
    };
    const step = (x: number, z: number) =>
      Math.max(ground.at(x, z), 0.45) + 0.02;
    for (let k = 0; k < size; k++) {
      const child = size > 2 && k === 2,
        seed = random() * 40,
        aside = (k - (size - 1) / 2) * 0.72,
        pace = child ? 0.95 : 1.35,
        walker = person(random, {
          size: child ? 0.66 : 0.94 + random() * 0.12,
          wear: {
            hat: random() < 0.4 ? 1 + Math.floor(random() * 3) : HAT.none,
            dress: !run && random() < 0.22,
            bare: run > 0 && random() < 0.4,
          },
          act: (p, t) => {
            const beat =
              seed + (speed * t * Math.PI) / (pace * (0.62 + run * 0.4));
            Object.assign(p, place(t, 0, aside));
            p.y = step(p.x, p.z);
            stride(p, beat, run);
            if (!run) p.joints[J.turn] = 0.55 * Math.sin(t * 0.33 + seed);
            p.y += run * 0.05 * Math.abs(Math.sin(beat));
          },
        });
      part.people.push(walker);
      if (!run && !k) part.strollers.push(walker);
    }
    if (!dog) return;
    const slot = copies.add(
        "dog",
        undefined,
        [0xb98a4b, 0x2b2320, 0xe9dfc8, 0x7a4a26][Math.floor(random() * 4)],
      ),
      seed = random() * 9;
    part.dogs.push(slot);
    part.people.push(
      person(random, {
        hidden: true,
        act: (p, t) => {
          Object.assign(p, place(t, 1.5, 1.15));
          p.hidden = true;
          copies.move(
            slot,
            this.m.compose(
              this.p.set(
                p.x,
                step(p.x, p.z) + 0.03 * Math.abs(Math.sin(t * 9 + seed)),
                p.z,
              ),
              this.q.setFromEuler(
                this.e.set(
                  0.05 * Math.sin(t * 9 + seed),
                  p.yaw + 0.15 * Math.sin(t * 0.9 + seed),
                  0,
                ),
              ),
              this.one,
            ),
          );
        },
      }),
    );
  }

  // ---- Things that go with boats and races

  /** Flags carried by boats. */
  addFlag(cell: number, on: THREE.Carrier, [x, y, z]: V3, wide: number) {
    this.flags.push({
      patch: this.d.cloth.add(4, 7, cell, 0xffffff, 0.8, true),
      x,
      y,
      z,
      cell,
      wide,
      on,
    });
  }
  /** Orange racing marks, each with a function that tells where it is, because races move. */
  addMarks(marks: (() => readonly [x: number, z: number])[]) {
    marks.forEach((at, i) => {
      const [x, z] = at();
      this.marks.push({
        slot: this.d.copies.add("mark"),
        x,
        z,
        yaw: 0,
        seed: 7 * i,
        at,
      });
    });
  }

  // ---- Moving

  update(t: number, eye: { x: number; z: number }, view: View) {
    const { copies, wind } = this.d,
      gust = (x: number, z: number) => wind.at(x, z),
      turn = this.turn++;
    if (turn % 24 === 0) this.raise(eye);
    const near = (x: number, z: number) =>
      (x - eye.x) ** 2 + (z - eye.z) ** 2 < FAR * FAR;
    for (const f of this.marks) {
      [f.x, f.z] = f.at();
      this.rock(f, t);
    }
    for (const f of this.flags) this.blow(f, t, view);
    let i = turn;
    for (const part of this.parts.values()) {
      for (const f of part.floats) this.rock(f, t);
      for (const f of part.flags)
        if (f.patch && (++i % RARELY === 0 || turn < 2 || near(f.x, f.z)))
          this.blow(f, t, view);
      for (const { craft: c, slot } of part.moored) {
        if (++i % RARELY && turn >= 2 && !near(c.x, c.z)) continue;
        c.step(t, 0, gust);
        copies.move(
          slot,
          this.m.compose(
            this.p.set(c.x, c.y, c.z),
            this.q.setFromEuler(this.e.set(c.pitch, c.yaw, c.roll, "YXZ")),
            this.one,
          ),
        );
      }
    }
  }

  private rock(f: Float, t: number) {
    this.d.copies.move(
      f.slot,
      this.m.compose(
        this.p.set(f.x, 0.04 * Math.sin(t * 1.6 + f.seed), f.z),
        this.q.setFromEuler(
          this.e.set(
            0.05 * Math.sin(t * 1.3 + f.seed),
            f.yaw,
            0.05 * Math.sin(t * 1.7 + f.seed * 2),
          ),
        ),
        this.one,
      ),
    );
  }

  /** Gives the nearest poles their flags. */
  private raise(eye: { x: number; z: number }) {
    const { cloth } = this.d,
      all = [...this.parts.values()]
        .flatMap((p) => p.flags)
        .map((f) => ({ f, far: (f.x - eye.x) ** 2 + (f.z - eye.z) ** 2 }))
        .sort((a, b) => a.far - b.far)
        .map(({ f }) => f);
    for (const f of all.slice(POLES))
      if (f.patch) {
        cloth.hide(f.patch);
        this.spare.push(f.patch);
        f.patch = null;
      }
    for (const f of all.slice(0, POLES))
      if (!f.patch && this.spare.length) {
        f.patch = this.spare.pop()!;
        cloth.paint(f.patch, f.cell, true);
        this.turn = 1; // all of them move now
      }
  }

  private blow(f: Flag, t: number, view: View) {
    const { cloth, wind } = this.d,
      p = this.p.set(f.x, f.y, f.z),
      patch = f.patch!;
    if (f.on) p.applyMatrix4(f.on.matrixWorld);
    // It has to be there for the lake to mirror it, too.
    if (!view.sees(p.x, 0, p.z, p.y + 6)) {
      cloth.hide(patch);
      return;
    }
    const puff = wind.at(p.x, p.z),
      stiff = clamp(0.78 + 0.35 * puff + 0.12 * Math.sin(t * 0.6 + f.x)),
      wx = WIND[0],
      wz = WIND[1],
      high = f.wide * 0.53,
      { rows, cols } = patch;
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1),
        out = f.wide * u,
        ripple =
          Math.sin(t * (6.5 + 3 * puff) - u * 6.2 + f.x) *
          0.1 *
          f.wide *
          u *
          (0.8 + 0.5 * puff),
        drop = (1 - stiff) * out * 0.95 * u;
      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1),
          lag = Math.sin(t * 5 - u * 4 + v * 2 + f.z) * 0.02 * f.wide * u;
        cloth.set(
          patch,
          r,
          c,
          p.x + wx * out * (0.96 - drop * 0.1) - wz * (ripple + lag),
          p.y - v * high - drop,
          p.z + wz * out * (0.96 - drop * 0.1) + wx * (ripple + lag),
        );
      }
    }
  }
}

function onlooker(
  random: Random,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const seed = random() * 60;
  return person(random, {
    x,
    y,
    z,
    yaw,
    act: (p, t) => {
      stand(p, t, seed);
      if (Math.sin(t * 0.23 + seed) > 0.82) wave(p, t);
    },
  });
}

/** Someone with a fishing rod, which is there already. */
function angler(random: Random, x: number, y: number, z: number, yaw: number) {
  const out = (right: number, up: number, ahead: number) =>
      reachOf([x, y, z], yaw, right, up, ahead),
    seed = random() * 60;
  return person(random, {
    x,
    y,
    z,
    yaw,
    wear: { hat: random() < 0.7 ? HAT.navy : HAT.straw },
    act: (p, t) => {
      stand(p, t, seed);
      hold(p, 1, ...out(0.12, 1.04, 0.3));
      hold(p, -1, ...out(0.13, 1.16, 0.46));
    },
  });
}

/** A child in the shallow water. Those at its edge dig in the sand. `y` is the height of the ground. */
function child(random: Random, x: number, y: number, z: number, yaw: number) {
  const seed = random() * 30,
    size = 0.55 + random() * 0.45;
  return person(random, {
    size,
    x,
    z,
    y: Math.max(y, -0.32 * size),
    yaw,
    wear: { barefoot: true, bare: true },
    act: (p, t) => {
      stand(p, t, seed);
      if (seed > 19 && y > -0.1) {
        p.joints[J.lean] = 0.7;
        p.joints[J.armL] = p.joints[J.armR] =
          0.9 + 0.3 * Math.sin(t * 3 + seed);
        p.joints[J.kneeL] = p.joints[J.kneeR] = 0.6;
      } else if (Math.sin(t * 0.3 + seed) > 0.8) wave(p, t, true);
      else p.yaw = yaw + 0.5 * Math.sin(t * 0.4 + seed);
    },
  });
}

/** The lifeguard, up on their chair. */
function guard(random: Random, x: number, y: number, z: number, yaw: number) {
  return person(random, {
    x,
    z,
    yaw,
    wear: { top: 0xd9343a, bottom: 0xd9343a, hat: HAT.straw },
    act: (p, t) => {
      p.y = y + 1.92 - 0.92 * p.size;
      sit(p, 1.3);
      p.joints[J.turn] = Math.sin(t * 0.4) * 0.9;
    },
  });
}
