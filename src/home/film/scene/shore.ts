/** The shoreline: piers, buoys and flags, the village beach, and everyone walking, sitting and fishing along it. */
import { jumper, lapSwimmer, lying, sitting, swimmer } from "./bathing";
import { WIND } from "../draw/sun";
import type { View } from "../draw/view";
import type { Cloth, Patch } from "./cloth";
import type { Copies } from "./copies";
import {
  Shape,
  clamp,
  gloss,
  lerp,
  mulberry,
  tinted,
  type Paint,
  type V3,
} from "./kit";
import type { Lake } from "./lake";
import * as THREE from "./math";
import type { LandInfo } from "../pack/land";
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
import { BUOYS, DECK, MAIL_STOPS, RAFTS, SWIM_BUOYS } from "./places";
import { CELL } from "./prints";
import type { Spray } from "./wakes";
import type { Wind } from "./wind";

interface Flag {
  patch: Patch;
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
  on?: THREE.Carrier;
}
/** The free end of a pier: its middle, the way it points and its width. */
interface End {
  x: number;
  z: number;
  ux: number;
  uz: number;
  width: number;
}

export class Shore {
  /** One person from each group out for a walk. */
  readonly strollers: Person[] = [];
  /** Tops of a few pilings, for the gulls. */
  readonly perches: V3[] = [];
  private readonly flags: Flag[] = [];
  private readonly floats: {
    slot: number;
    x: number;
    z: number;
    yaw: number;
    seed: number;
  }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  /** `things` collects furniture, posts and lifts, to be drawn all at once. */
  constructor(
    private readonly d: {
      land: LandInfo;
      lake: Lake;
      ground: (x: number, z: number) => number;
      cloth: Cloth;
      copies: Copies;
      crowd: Crowd;
      spray: Spray;
      wind: Wind;
      wood: Shape;
      things: Shape;
    },
  ) {
    const { wood, things } = d,
      random = mulberry(41);
    const ends = this.piers(wood, things);
    this.beach(things, random);
    this.idlers(things, random, ends);
    this.bathers(random);
    this.walkers(random, d.land.walk, 112);
    this.float(things, random);
    this.poles(things);
  }

  // ---- Things

  /** Decks and posts. Returns the ends that nothing else is built onto. */
  private piers(s: Shape, things: Shape): End[] {
    const { piers } = this.d.land,
      all = Array.from({ length: piers.length / 5 }, (_, i) => {
        const [x0, z0, x1, z1, width] = piers.slice(5 * i, 5 * i + 5),
          long = Math.hypot(x1 - x0, z1 - z0);
        return {
          x0,
          z0,
          x1,
          z1,
          width,
          long,
          ux: (x1 - x0) / long,
          uz: (z1 - z0) / long,
        };
      }),
      ends: End[] = [];
    /** Whether another piece covers a place, with some room to spare. `near` are those that could. */
    const covered = (x: number, z: number, near: typeof all, spare: number) =>
      near.some((p) => {
        const u = clamp((x - p.x0) * p.ux + (z - p.z0) * p.uz, 0, p.long);
        return (
          Math.hypot(x - p.x0 - p.ux * u, z - p.z0 - p.uz * u) <
          p.width / 2 + spare
        );
      });
    all.forEach((piece, i) => {
      const { x0, z0, x1, z1, width, long, ux, uz } = piece,
        near = all.filter(
          (p) =>
            p !== piece &&
            Math.hypot(p.x0 + p.x1 - x0 - x1, p.z0 + p.z1 - z0 - z1) <
              p.long + p.width + long + width + 4,
        );
      // Pieces that cross differ a little in height, so their boards don't flicker through each other.
      const yaw = Math.atan2(ux, uz),
        way = (((yaw % Math.PI) + Math.PI) % Math.PI) / Math.PI,
        y = DECK - 0.11 - 0.014 * (i % 4);
      s.at({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw }, () =>
        s.box(
          [0, y, 0],
          [width, 0.22, long],
          { hex: 0xa9a192, gloss: way },
          { hex: 0xd9d1c0, gloss: way },
        ),
      );
      // Marinas stand on pilings, private piers on thin pipes.
      const marina =
          (z0 < -470 && x0 < 140) || (x0 > 390 && x0 < 470 && z0 < -430),
        gap = marina ? 6 : 5;
      for (let k = 1.4; k < long; k += gap)
        for (const e of [-1, 1]) {
          const x = x0 + ux * k - e * uz * (width / 2 + (marina ? 0.08 : 0)),
            z = z0 + uz * k + e * ux * (width / 2 + (marina ? 0.08 : 0));
          if (covered(x, z, near, 0.1)) continue;
          if (marina) {
            things
              .post(x, z, -2, DECK + 1.05, 0.12, 0x7d6a55, 6)
              .post(x, z, DECK + 1.05, DECK + 1.12, 0.135, 0xefece2, 6);
            if (
              this.perches.length < 8 &&
              long > 20 &&
              k > long * 0.5 &&
              (Math.round(k / gap) + i + e) % 4 === 0
            )
              this.perches.push([x, DECK + 1.12, z]);
          } else
            things.post(
              x,
              z,
              -1.8,
              DECK + (Math.round(k / gap) % 3 === 0 ? 0.55 : 0.04),
              0.045,
              gloss(0xd3d6d4, 0.4),
              4,
            );
        }
      if (long > 5)
        for (const [x, z, k] of [
          [x0, z0, -1],
          [x1, z1, 1],
        ] as const)
          if (this.d.lake.shore(x, z) > 12 && !covered(x, z, near, 0.9))
            ends.push({ x, z, ux: ux * k, uz: uz * k, width });
    });
    // Mailboxes at the piers the mail boat serves. The village pier has lamps and benches.
    for (const {
      box: [x, z],
    } of MAIL_STOPS) {
      const y = DECK + 1.02,
        arch = [
          [-0.12, 0],
          [-0.12, 0.13],
          [-0.092, 0.205],
          [-0.035, 0.245],
          [0.035, 0.245],
          [0.092, 0.205],
          [0.12, 0.13],
          [0.12, 0],
        ],
        ends = [-0.27, 0.27].map((k) =>
          arch.map(([a, b]) => [x + a, y + b, z + k] as V3),
        ),
        blue = gloss(0x2f4d86, 0.5);
      things
        .post(x, z, DECK, y, 0.045, 0xf1efe8)
        .skin(ends, blue, true)
        .fan(ends[1], blue)
        .fan([...ends[0]].reverse(), blue)
        .box([x + 0.135, y + 0.2, z - 0.1], [0.018, 0.2, 0.05], 0xd8343a)
        .box([x + 0.137, y + 0.28, z - 0.06], [0.02, 0.06, 0.09], 0xd8343a);
    }
    for (const [z, e] of [
      [-541, 1],
      [-528, -1],
      [-515, 1],
      [-497, -1],
    ] as const) {
      const x = 73.8 + (3.8 * (z + 548)) / 61.4 + e * 2.2;
      things
        .post(x, z, DECK, 3.7, 0.055, 0x2c3a36, 6)
        .ball([x, 3.86, z], 0.19, gloss(0xfff1cf, 0.8), 8, 6)
        .post(x, z, DECK, DECK + 0.3, 0.11, 0x2c3a36, 6);
    }
    for (const [x, z, yaw] of [
      [73.4, -520, -Math.PI / 2],
      [78.8, -499.5, Math.PI / 2],
      [73.2, -486.9, Math.PI],
    ] as const)
      bench(things, x, DECK, z, yaw);
    return ends;
  }

  private poles(s: Shape) {
    const { ground: y, cloth } = this.d;
    const pole = (
      x: number,
      z: number,
      high: number,
      flags: [cell: number, wide: number, down: number][],
    ) => {
      const h = Math.max(y(x, z), 0.4);
      s.post(x, z, h, h + high, 0.07, gloss(0xf4f3ee, 0.6), 8).ball(
        [x, h + high + 0.08, z],
        0.12,
        gloss(0xd6b04a, 0.9),
        8,
        5,
      );
      for (const [cell, wide, down] of flags)
        this.flags.push({
          patch: cloth.add(5, 9, cell, 0xffffff, 0.8, true),
          x,
          y: h + high - down,
          z,
          wide,
          high: wide * 0.53,
        });
    };
    pole(262, -556, 12, [[CELL.usa, 3, 0.2]]);
    pole(69, -553, 11, [[CELL.usa, 2.6, 0.2]]);
    pole(471, -501, 12, [
      [CELL.usa, 2.8, 0.2],
      [CELL.burgee, 1.8, 2.2],
    ]);
    for (const [x, z] of [
      [641, -214],
      [675, -19],
      [676, 285],
      [-197, -329],
      [-184, -123],
      [-184, 58],
      [-207, 221],
    ])
      pole(x, z, 7.5, [[CELL.usa, 1.7, 0.15]]);
  }

  /** Flags carried by boats. */
  addFlag(cell: number, on: THREE.Carrier, at: V3, wide: number) {
    this.flags.push({
      patch: this.d.cloth.add(4, 7, cell, 0xffffff, 0.8, true),
      x: at[0],
      y: at[1],
      z: at[2],
      wide,
      high: wide * 0.53,
      on,
    });
  }

  /** Buoys and rafts that rock on the water, and the rope around the swimming area. */
  private float(s: Shape, random: () => number) {
    const add = (name: string, x: number, z: number, color = 0xffffff) =>
      this.floats.push({
        slot: this.d.copies.add(name, undefined, color),
        x,
        z,
        yaw: random() * 6,
        seed: random() * 20,
      });
    for (const [x, z] of BUOYS) add("nowake", x, z);
    for (const [x, z] of SWIM_BUOYS) add("mooring", x, z);
    for (const [x, z] of RAFTS) add("raft", x, z);
    s.tube(
      SWIM_BUOYS.map(([x, z]): V3 => [x, 0.02, z]),
      0.03,
      0xe9e4d4,
      4,
      false,
    );
    for (let i = 0; i < SWIM_BUOYS.length - 1; i++)
      for (let k = 1; k < 8; k++) {
        const [a, b] = SWIM_BUOYS[i],
          [c, d] = SWIM_BUOYS[i + 1];
        s.box(
          [lerp(a, c, k / 8), 0.05, lerp(b, d, k / 8)],
          [0.3, 0.13, 0.13],
          k % 2 ? 0x2f6fb3 : 0xf4f1e8,
        );
      }
  }

  /** Orange racing marks. */
  addMarks(marks: readonly (readonly [number, number])[]) {
    for (const [x, z] of marks)
      this.floats.push({
        slot: this.d.copies.add("mark"),
        x,
        z,
        yaw: 0,
        seed: x,
      });
  }

  // ---- People

  /** The village beach on a warm evening: umbrellas, towels, children at the water's edge and a lifeguard. */
  private beach(s: Shape, random: () => number) {
    const { ground, crowd, lake } = this.d,
      colors = [0xe4573d, 0x2f8fd0, 0xf2b632, 0x3b9c8f, 0xd9486a],
      white = 0xf7f4ea;
    const edge = (x: number) => {
      let z = -520;
      while (z > -575 && lake.shore(x, z) > 0) z -= 0.5;
      return z;
    };
    for (let i = 0; i < 22; i++) {
      const x = 159 + i * 4.25 + random() * 1.6,
        z = edge(x) - (i % 2 ? 3.4 : 8.2) - random() * 2.6,
        h = ground(x, z),
        color = colors[i % 5],
        kind = i % 4;
      if (Math.abs(x - 210) < 4) continue;
      if (kind < 2) this.umbrella(s, x, h, z, color);
      if (kind === 2)
        for (const k of [-1, 1]) {
          adirondack(s, x + k * 0.8, h, z, Math.PI - k * 0.12, color);
          if (random() < 0.85)
            crowd.add(
              sitting(
                random,
                x + k * 0.8,
                h + 0.36,
                z - 0.05,
                Math.PI - k * 0.12,
                { back: 0.35 },
              ),
            );
        }
      else
        for (const k of [-1, 1]) {
          s.box(
            [x + k * 1.3, h + 0.03, z + 0.4],
            [0.85, 0.03, 1.8],
            k > 0 ? white : color,
          );
          const pose = random();
          if (pose < 0.3)
            crowd.add(
              lying(
                random,
                x + k * 1.3,
                h + 0.03,
                z + 0.4,
                Math.PI,
                pose < 0.18,
              ),
            );
          else if (pose < 0.85)
            crowd.add(
              sitting(
                random,
                x + k * 1.3,
                h + 0.05,
                z + 0.2,
                Math.PI + (random() - 0.5) * 0.6,
                { knees: 0.5 + random() * 0.6, back: 0.3, wet: true },
              ),
            );
        }
    }
    for (let i = 0; i < 18; i++) {
      const x = 156 + i * 5.4 + random() * 4,
        deep = random() * 3,
        z = edge(x) - 0.8 + deep,
        seed = random() * 30,
        small = 0.55 + random() * 0.45;
      crowd.add(
        person(random, {
          size: small,
          x,
          z,
          y: Math.max(ground(x, z), -0.32 * small),
          yaw: random() * 6,
          wear: { barefoot: true, bare: true },
          act: (p, t) => {
            stand(p, t, seed);
            if (seed > 19 && deep < 1) {
              p.joints[J.lean] = 0.7;
              p.joints[J.armL] = p.joints[J.armR] =
                0.9 + 0.3 * Math.sin(t * 3 + seed);
              p.joints[J.kneeL] = p.joints[J.kneeR] = 0.6;
            } else if (Math.sin(t * 0.3 + seed) > 0.8) wave(p, t, true);
            else p.yaw += 0.004 * Math.sin(t * 0.4 + seed);
          },
        }),
      );
    }
    {
      const x = 210,
        z = edge(x) - 3.4,
        h = ground(x, z);
      for (const [a, b] of [
        [-0.6, 0.5],
        [0.6, 0.5],
        [-0.6, -0.7],
        [0.6, -0.7],
      ])
        s.tube(
          [
            [x + a, h, z + b],
            [x + a * 0.6, h + 1.75, z + b * 0.5],
          ],
          0.05,
          white,
          4,
        );
      s.box([x, h + 1.78, z], [0.9, 0.08, 0.8], white).box(
        [x, h + 2.2, z - 0.36],
        [0.9, 0.8, 0.06],
        0xd9343a,
      );
      crowd.add(
        person(random, {
          x,
          z,
          yaw: Math.PI,
          wear: { top: 0xd9343a, bottom: 0xd9343a, hat: HAT.straw },
          act: (p, t) => {
            p.y = h + 1.92 - 0.92 * p.size;
            sit(p, 1.3);
            p.joints[J.turn] = Math.sin(t * 0.4) * 0.9;
          },
        }),
      );
    }
  }

  private umbrella(s: Shape, x: number, h: number, z: number, color: number) {
    const top = h + 2.05,
      rim = (r: number, y: number) =>
        Array.from({ length: 10 }, (_, i) => {
          const a = (-i / 10) * Math.PI * 2;
          return [x + Math.cos(a) * r, y, z + Math.sin(a) * r] as V3;
        });
    s.post(x, z, h, top, 0.025, 0xf2efe6, 5).skin(
      [rim(1.25, top - 0.36), rim(0.7, top - 0.08), rim(0.03, top)],
      (_, i) => (i % 2 ? color : 0xf7f3e8),
      true,
    );
  }

  /** In the swimming area: on the rafts, jumping off the swim piers, swimming laps, and just cooling off. */
  private bathers(random: () => number) {
    const { crowd, spray } = this.d;
    for (const [x, z] of RAFTS) {
      crowd.add(
        lying(random, x - 0.6, 0.46, z + 0.2, 0.3, false),
        sitting(random, x + 0.9, 0.44, z + 1.35, Math.PI, {
          knees: 1.2,
          swing: 0.2,
          wet: true,
        }),
      );
      if (x < 300)
        crowd.add(
          sitting(random, x + 0.1, 0.44, z + 1.38, Math.PI + 0.1, {
            knees: 1.2,
            swing: 0.25,
            wet: true,
          }),
        );
      for (let i = 0; i < 2; i++)
        crowd.add(
          swimmer(
            random,
            x + Math.cos(i * 2.4 + 1) * (3.6 + random() * 2),
            z + Math.sin(i * 2.4 + 1) * (3.4 + random() * 2),
          ),
        );
    }
    for (const [from, edge, ladder] of [
      [
        [245, -515.5],
        [243.4, -504.8],
        [241.2, -508],
      ],
      [
        [292.8, -509.6],
        [291.1, -498.8],
        [288.9, -502],
      ],
    ] as const)
      for (let i = 0; i < 3; i++)
        crowd.add(
          jumper(random, { from, edge, high: DECK, ladder }, i, 3, spray),
        );
    for (const [x, z] of [
      [164, -533],
      [173, -541],
      [181, -528],
      [190, -536],
      [197, -543],
      [203, -530],
      [222, -538],
      [228, -527],
      [236, -534],
      [252, -531],
      [259, -520],
      [277, -524],
      [283, -512],
      [176, -513],
      [238, -511],
    ])
      crowd.add(swimmer(random, x, z));
    crowd.add(lapSwimmer(random, [170, -506], [284, -500]));
    crowd.add(lapSwimmer(random, [160, -511], [232, -503.5]));
  }

  /** People at the ends of piers: feet over the edge, in chairs to watch the sun go down, or with a fishing rod. */
  private idlers(s: Shape, random: () => number, ends: End[]) {
    const { crowd } = this.d,
      taken = MAIL_STOPS.flatMap((m) => [m.edge, m.box]);
    const dangle = (x: number, z: number, yaw: number) =>
      crowd.add(
        sitting(random, x, DECK, z, yaw, { swing: 0.25, wet: random() < 0.5 }),
      );
    for (const { x, z, ux, uz, width } of ends) {
      const pick = random(),
        yaw = Math.atan2(-ux, -uz),
        at = (along: number, across: number) =>
          [x + ux * along - uz * across, z + uz * along + ux * across] as const;
      if (pick > 0.72 || taken.some(([a, b]) => Math.hypot(x - a, z - b) < 9))
        continue;
      if (pick < 0.34)
        for (const k of width > 1.9 ? [-0.42, 0.36] : [0])
          dangle(...at(-0.1, k), yaw + (random() - 0.5) * 0.2);
      else if (pick < 0.52 && width > 1.7)
        for (const k of [-1, 1]) {
          const [a, b] = at(-1.1, k * Math.min(0.55, width / 2 - 0.45));
          adirondack(
            s,
            a,
            DECK,
            b,
            yaw - k * 0.1,
            [0xf4f1e8, 0x3b9c8f, 0xe4573d][Math.floor(random() * 3)],
          );
          if (random() < 0.8)
            crowd.add(
              sitting(random, a, DECK + 0.36, b, yaw - k * 0.1, { back: 0.35 }),
            );
        }
      else if (pick < 0.62) this.angler(s, random, ...at(-0.6, 0), yaw);
      else this.onlooker(random, ...at(-1.2, 0.3), yaw + random() - 0.5);
    }
    // The village pier and the marina, where the picture may open.
    // Nobody dangles their feet where the mail boat brushes past.
    const west = Math.PI / 2;
    this.angler(s, random, 70.1, -485.15, west - 0.3);
    this.angler(s, random, 87.45, -485.8, 0.3 - west);
    dangle(69.7, -487.05, west);
    dangle(69.7, -486.2, west + 0.1);
    dangle(87.9, -487.2, -west);
    for (const [x, z, yaw] of [
      [455.5, -459.6, 2.7],
      [456.7, -460.6, 2.3],
      [450.6, -442.6, 3.2],
      [78.9, -494, 2.9],
      [78.5, -491.2, 3.4],
      [103, -531, 3],
      [130.4, -539.4, 2.8],
      [131.8, -540, 3.3],
      [15.4, -500, 2.6],
      [463.2, -489, 2.4],
    ] as const)
      this.onlooker(random, x, z, yaw);
    // Out on a pier in the northeast somebody is fishing with a child beside them, and two friends sit at the end of the last one.
    this.angler(s, random, 548.7, -434.1, 1.85);
    dangle(549.45, -432.8, 2.3);
    dangle(574.62, -400.42, west + 0.02);
    dangle(574.65, -399.6, west + 0.16);
  }

  private onlooker(random: () => number, x: number, z: number, yaw: number) {
    const seed = random() * 60;
    this.d.crowd.add(
      person(random, {
        x,
        y: DECK,
        z,
        yaw,
        act: (p, t) => {
          stand(p, t, seed);
          if (Math.sin(t * 0.23 + seed) > 0.82) wave(p, t);
        },
      }),
    );
  }

  private angler(
    s: Shape,
    random: () => number,
    x: number,
    z: number,
    yaw: number,
  ) {
    const c = Math.cos(yaw),
      n = Math.sin(yaw),
      out = (r: number, h: number, f: number): V3 => [
        x + r * c - f * n,
        DECK + h,
        z - r * n - f * c,
      ];
    s.tube(
      [out(0.12, 1.02, 0.28), out(0.13, 1.5, 0.95), out(0.13, 2.25, 2.5)],
      (t) => 0.015 - 0.01 * t,
      0x3a2c22,
      4,
      false,
    ).soft(out(0.7, 0.16, -0.1), [0.4, 0.32, 0.3], 0xf4f1e8, 0.04);
    this.d.crowd.add(
      person(random, {
        x,
        y: DECK,
        z,
        yaw,
        wear: { hat: random() < 0.7 ? HAT.navy : HAT.straw },
        act: (p, t) => {
          stand(p, t, x);
          const at = out(0.12, 1.04, 0.3),
            on = out(0.13, 1.16, 0.46);
          hold(p, 1, ...at);
          hold(p, -1, ...on);
        },
      }),
    );
  }

  /** Strollers, joggers, families and dogs on the public footpath. */
  private walkers(random: () => number, path: number[], groups: number) {
    const { crowd, copies, ground } = this.d,
      n = path.length / 3,
      span = (n - 4) * 4,
      busy =
        (path.findIndex((v, i) => i % 3 === 0 && path[i + 1] < -440) / 3) * 4;
    /** Stand `aside` metres to the right of the path, `s` metres along it. */
    const spot = (
      s: number,
      aside: number,
      p: { x: number; y: number; z: number; yaw: number },
      way: number,
    ) => {
      const i = clamp(Math.floor(s / 4) + 1, 1, n - 3),
        f = s / 4 - Math.floor(s / 4),
        a = 3 * i,
        x = lerp(path[a], path[a + 3], f),
        z = lerp(path[a + 1], path[a + 4], f);
      const dx = lerp(path[a + 3] - path[a - 3], path[a + 6] - path[a], f),
        dz = lerp(path[a + 4] - path[a - 2], path[a + 7] - path[a + 1], f),
        l = Math.hypot(dx, dz) || 1;
      p.x = x - (dz / l) * aside;
      p.z = z + (dx / l) * aside;
      p.y = Math.max(ground(p.x, p.z), 0.45) + 0.02;
      p.yaw = Math.atan2(-dx * way, -dz * way);
    };
    for (let g = 0; g < groups; g++) {
      // Half of them near the village and the beach.
      const run = random() < 0.2 ? 0.55 + random() * 0.3 : 0,
        way = random() < 0.5 ? 1 : -1,
        speed = run ? 2.5 + run * 1.3 : 1.05 + random() * 0.4,
        start =
          g % 2
            ? busy + random() * 640
            : ((g + random() * 0.8) / groups) * span,
        size = run ? 1 : 1 + Math.floor(random() * 3),
        dog = !run && random() < 0.4;
      const along = (t: number, ahead = 0) =>
        (((start + way * (speed * t + ahead)) % span) + span) % span;
      for (let k = 0; k < size; k++) {
        const child = size > 2 && k === 2,
          seed = random() * 40,
          aside = (k - (size - 1) / 2) * 0.72 + way * 0.35,
          step = child ? 0.95 : 1.35;
        const walker = crowd.add(
          person(random, {
            size: child ? 0.66 : 0.94 + random() * 0.12,
            wear: {
              hat: random() < 0.4 ? 1 + Math.floor(random() * 3) : HAT.none,
              dress: !run && random() < 0.22,
              bare: run > 0 && random() < 0.4,
            },
            act: (p, t) => {
              const u = along(t),
                beat =
                  seed + (speed * t * Math.PI) / (step * (0.62 + run * 0.4));
              spot(u, aside, p, way);
              stride(p, beat, run);
              if (!run) p.joints[J.turn] = 0.55 * Math.sin(t * 0.33 + seed);
              p.y += run * 0.05 * Math.abs(Math.sin(beat));
              p.hidden = u < 4 || u > span - 4;
            },
          }),
        );
        if (!run && !k) this.strollers.push(walker);
      }
      if (dog) {
        const slot = copies.add(
            "dog",
            undefined,
            [0xb98a4b, 0x2b2320, 0xe9dfc8, 0x7a4a26][g % 4],
          ),
          seed = random() * 9;
        crowd.add(
          person(random, {
            hidden: true,
            act: (p: Person, t) => {
              spot(along(t, 1.5), way * 1.15, p, way);
              copies.move(
                slot,
                this.m.compose(
                  this.p.set(
                    p.x,
                    p.y + 0.03 * Math.abs(Math.sin(t * 9 + seed)),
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
              p.hidden = true;
            },
          }),
        );
      }
    }
  }

  update(t: number, view: View) {
    const { copies, cloth, wind } = this.d;
    for (const f of this.floats)
      copies.move(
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
    for (const f of this.flags) {
      const p = this.p.set(f.x, f.y, f.z);
      if (f.on) p.applyMatrix4(f.on.matrixWorld);
      // It has to be there for the lake to mirror it, too.
      if (!view.sees(p.x, 0, p.z, p.y + 6)) {
        cloth.hide(f.patch);
        continue;
      }
      const puff = wind.at(p.x, p.z),
        stiff = clamp(0.78 + 0.35 * puff + 0.12 * Math.sin(t * 0.6 + f.x)),
        wx = WIND[0],
        wz = WIND[1],
        { rows, cols } = f.patch;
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
            f.patch,
            r,
            c,
            p.x + wx * out * (0.96 - drop * 0.1) - wz * (ripple + lag),
            p.y - v * f.high - drop,
            p.z + wz * out * (0.96 - drop * 0.1) + wx * (ripple + lag),
          );
        }
      }
    }
  }
}

function bench(s: Shape, x: number, y: number, z: number, yaw: number) {
  s.at({ x, y, z, yaw }, () =>
    s
      .box([0, 0.42, 0], [1.5, 0.05, 0.4], 0xd8d2c2)
      .box([0, 0.72, 0.2], [1.5, 0.3, 0.04], 0xd8d2c2)
      .box([-0.65, 0.2, 0], [0.06, 0.4, 0.4], 0x8f9698)
      .box([0.65, 0.2, 0], [0.06, 0.4, 0.4], 0x8f9698),
  );
}
function adirondack(
  s: Shape,
  x: number,
  y: number,
  z: number,
  yaw: number,
  paint: Paint,
) {
  s.at({ x, y, z, yaw }, () => {
    s.quad(
      [-0.3, 0.26, 0.35],
      [0.3, 0.26, 0.35],
      [0.3, 0.4, -0.35],
      [-0.3, 0.4, -0.35],
      paint,
    ).quad(
      [-0.32, 0.26, 0.3],
      [0.32, 0.26, 0.3],
      [0.3, 1.05, 0.68],
      [-0.3, 1.05, 0.68],
      paint,
    );
    for (const k of [-1, 1])
      s.box([k * 0.4, 0.55, 0], [0.13, 0.03, 0.85], paint)
        .box([k * 0.36, 0.27, -0.33], [0.05, 0.54, 0.1], paint)
        .box([k * 0.36, 0.27, 0.36], [0.05, 0.54, 0.1], paint);
  });
}

/** A small dog, nose toward -z. */
export function dogShape(detail: number) {
  const s = new Shape(detail, 0.6),
    c = tinted(0.1);
  s.soft([0, 0.4, 0], [0.2, 0.22, 0.55], c, 0.08)
    .soft([0, 0.58, -0.34], [0.16, 0.18, 0.2], c, 0.06)
    .soft([0, 0.53, -0.47], [0.09, 0.09, 0.14], c, 0.03)
    .tube(
      [
        [0, 0.46, 0.26],
        [0, 0.66, 0.42],
      ],
      0.025,
      c,
      4,
    );
  for (const x of [-0.07, 0.07]) {
    for (const z of [-0.2, 0.2]) s.post(x, z, 0, 0.36, 0.03, c, 4);
    s.box([x, 0.68, -0.31], [0.05, 0.09, 0.04], c);
  }
  return s;
}
