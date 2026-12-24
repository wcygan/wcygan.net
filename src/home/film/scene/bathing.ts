/** People in and beside the water: swimming, floating, lying in the sun and jumping in. */
import { lerp, smooth } from "./kit";
import { Vector3, type Carrier } from "./math";
import {
  HAT,
  J,
  VEST,
  person,
  sit,
  stand,
  stride,
  wave,
  type Person,
} from "./people";
import type { P } from "./places";
import type { Spray } from "./wakes";

type Random = () => number;
const WET = { barefoot: true, bare: true, hat: HAT.none };

/** Arms and legs of someone keeping afloat. */
export function paddle(p: Person, t: number, seed: number) {
  const s = Math.sin(t * 2.6 + seed);
  p.joints.set([
    0.95 + 0.25 * s,
    0.55 + 0.4 * s,
    0.35,
    0.1,
    0.95 - 0.25 * s,
    0.55 - 0.4 * s,
    0.35,
    0.5 * Math.sin(t * 0.5 + seed),
    0.3 * s,
    0.5,
    -0.3 * s,
    0.5,
  ]);
}

/** Someone treading water: only head and shoulders show. */
export function swimmer(random: Random, x: number, z: number, on?: Carrier) {
  const seed = random() * 70,
    r = 0.7 + random() * 1.2,
    playful = random();
  return person(random, {
    on,
    size: 0.8 + random() * 0.24,
    wear: { ...WET, vest: playful > 0.86 ? VEST.orange : VEST.none },
    act: (p, t) => {
      const a = t * 0.16 + seed;
      p.x = x + Math.cos(a) * r;
      p.z = z + Math.sin(a * 1.3) * r;
      p.yaw = -a * 1.1;
      p.y = -1.36 * p.size + 0.035 * Math.sin(t * 1.9 + seed);
      paddle(p, t, seed);
      if (playful > 0.7 && Math.sin(t * 0.31 + seed) > 0.9) wave(p, t);
    },
  });
}

/** Someone swimming laps between two places. */
export function lapSwimmer(random: Random, [x0, z0]: P, [x1, z1]: P) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    way = Math.atan2(x0 - x1, z0 - z1),
    start = random() * long * 2,
    seed = random() * 6;
  return person(random, {
    wear: WET,
    act: (p, t) => {
      const u = (start + t * 0.95) % (2 * long),
        out = u < long,
        k = (out ? u : 2 * long - u) / long,
        a = t * 3.1 + seed,
        s = Math.sin(t * 9);
      p.x = lerp(x0, x1, k);
      p.z = lerp(z0, z1, k);
      p.y = -0.03 + 0.02 * Math.sin(a * 2);
      p.yaw = out ? way : way + Math.PI;
      p.pitch = -1.52;
      p.roll = 0.35 * Math.sin(a);
      p.joints.set([
        Math.PI - (a % (2 * Math.PI)),
        0.12,
        0.35,
        0,
        Math.PI - ((a + Math.PI) % (2 * Math.PI)),
        0.12,
        0.35,
        0,
        0.12 * s,
        0.15,
        -0.12 * s,
        0.15,
      ]);
    },
  });
}

/** Someone lying down, face up or face down, with their middle at (x, z). `yaw` 0 puts the head toward +z when face up. */
export function lying(
  random: Random,
  x: number,
  y: number,
  z: number,
  yaw: number,
  up: boolean,
  on?: Carrier,
) {
  const reach = up ? -0.8 : 0.8,
    seed = random() * 40;
  return person(random, {
    on,
    x: x + Math.sin(yaw) * reach,
    y: y + 0.12,
    z: z + Math.cos(yaw) * reach,
    yaw,
    pitch: up ? 1.5 : -1.5,
    wear: WET,
    act: (p, t) => {
      // On the back, with one knee up; or face down, kicking a foot now and then.
      const turn = 0.3 * Math.sin(t * 0.2 + seed),
        knee = 0.05 * Math.sin(t * 0.4 + seed);
      p.joints.set(
        up
          ? [
              0,
              0.34,
              0.04,
              0,
              0,
              0.42,
              0.05,
              turn,
              0.75 + knee,
              1.5 + knee * 2,
              0.02,
              0.04,
            ]
          : [
              2.4,
              0.3,
              0.3,
              0,
              2.4,
              0.3,
              0.6,
              turn,
              0,
              0.05 + 0.5 * Math.max(0, Math.sin(t * 0.5 + seed)),
              0,
              0.05,
            ],
      );
    },
  });
}

/** Sitting on something `y` metres high: `knees` 1.4 hangs the legs over an edge, 0.4 stretches them out. */
export function sitting(
  random: Random,
  x: number,
  y: number,
  z: number,
  yaw: number,
  {
    knees = 1.4,
    back = 0.1,
    swing = 0,
    on,
    wet = false,
  }: {
    knees?: number;
    back?: number;
    swing?: number;
    on?: Carrier;
    wet?: boolean;
  } = {},
) {
  const seed = random() * 90,
    chatty = random();
  return person(random, {
    on,
    x,
    z,
    yaw,
    wear: wet ? WET : {},
    act: (p, t) => {
      p.y = y + 0.1 - 0.92 * p.size;
      sit(p, knees, back);
      p.joints[J.turn] = Math.sin(t * 0.3 + seed) * 0.7;
      if (chatty > 0.6)
        p.joints[J.elbowR] = 1.1 + 0.5 * Math.sin(t * 1.7 + seed);
      if (chatty > 0.85 && Math.sin(t * 0.17 + seed) > 0.9) wave(p, t);
      if (swing) {
        const k = Math.sin(t * 1.6 + seed) * swing;
        p.joints[J.kneeL] = knees - 0.12 + k;
        p.joints[J.kneeR] = knees - 0.12 - k;
      }
    },
  });
}

/** Lying back in an inflatable ring, legs over its edge. */
export function inRing(random: Random, on: Carrier) {
  const seed = random() * 40;
  return person(random, {
    on,
    z: -0.05,
    pitch: 0.42,
    size: 0.9 + random() * 0.12,
    wear: WET,
    act: (p, t) => {
      p.y = 0.2 - 0.92 * p.size;
      p.joints.set([
        -0.25,
        1.15 + 0.08 * Math.sin(t * 0.8 + seed),
        0.3,
        -0.35,
        -0.25,
        1.15,
        0.3,
        0.6 * Math.sin(t * 0.21 + seed),
        1.35,
        1.0 + 0.2 * Math.sin(t * 1.3 + seed),
        1.3,
        0.9,
      ]);
      if (Math.sin(t * 0.19 + seed) > 0.94) wave(p, t);
    },
  });
}

export interface Leap {
  /** Where the run-up starts and where it ends. */ from: P;
  edge: P;
  /** Height of the deck. */ high: number;
  /** In the water, beside where they climb out. */ ladder: P;
  on?: Carrier;
}

/** Someone who runs, jumps in, swims back, climbs out and waits for another turn. `turn` counts from 0 to `of`. */
export function jumper(
  random: Random,
  leap: Leap,
  turn: number,
  of: number,
  spray: Spray,
) {
  const {
      high,
      ladder: [lx, lz],
      on,
    } = leap,
    long = Math.hypot(leap.edge[0] - leap.from[0], leap.edge[1] - leap.from[1]),
    ux = (leap.edge[0] - leap.from[0]) / long,
    uz = (leap.edge[1] - leap.from[1]) / long,
    lane = (turn - (of - 1) / 2) * 0.62;
  const x0 = leap.from[0] - uz * lane,
    z0 = leap.from[1] + ux * lane,
    x1 = leap.edge[0] - uz * lane * 0.8,
    z1 = leap.edge[1] + ux * lane * 0.8,
    yaw = Math.atan2(-ux, -uz),
    style = Math.floor(random() * 3),
    up = 3.1,
    run = long / (long > 3 ? 4 : 2.4),
    air = (up + Math.sqrt(up * up + 19.6 * (high + 0.5))) / 9.8,
    far = 3 * air;
  const px = x1 + ux * (far + 0.4),
    pz = z1 + uz * (far + 0.4),
    swim = Math.hypot(lx - px, lz - pz) / 0.8,
    dx = x0 - lx,
    dz = z0 - lz,
    back = Math.hypot(dx, dz),
    step = Math.min(0.9, back),
    ax = lx + (dx / back) * step,
    az = lz + (dz / back) * step,
    walk = Math.hypot(x0 - ax, z0 - az) / 1.1;
  const times = [run, air, 0.7, swim, 2.0, walk],
    loop = Math.max(14, times.reduce((a, b) => a + b, 0) * 1.12),
    seed = random() * 20,
    v = new Vector3();
  let before = 9;
  return person(random, {
    on,
    size: 0.72 + random() * 0.26,
    wear: { ...WET, vest: random() < 0.25 ? VEST.blue : VEST.none },
    act: (p, t) => {
      let u = (((t + (turn * loop) / of) % loop) + loop) % loop,
        k = 0;
      while (k < 6 && u >= times[k]) u -= times[k++];
      const share = k < 6 ? u / times[k] : 0;
      p.pitch = p.roll = 0;
      p.yaw = yaw;
      p.hidden = false;
      const low = -1.35 * p.size;
      if (k === 0) {
        p.x = lerp(x0, x1, share);
        p.z = lerp(z0, z1, share);
        p.y = high + 0.04 * Math.abs(Math.sin(u * 11));
        stride(p, u * 11 + turn, long > 3 ? 0.7 : 0.15);
      } else if (k === 1) {
        p.x = x1 + ux * 3 * u;
        p.z = z1 + uz * 3 * u;
        p.y = high + up * u - 4.9 * u * u;
        if (style === 0) {
          p.joints.set([
            1.2, 0.2, 1.7, 0.5, 1.2, 0.2, 1.7, 0, 2.1, 2.2, 2.1, 2.2,
          ]);
          p.pitch = -share;
        } // cannonball
        else if (style === 1)
          p.joints.set([
            0.3, 2.4, 0.2, 0, 0.3, 2.4, 0.2, 0, 0.5, 0.9, -0.4, 0.7,
          ]);
        // star
        else {
          p.pitch = -share * 2.3;
          p.joints.set([
            2.9, 0.1, 0.1, 0, 2.9, 0.1, 0.1, 0, 0.05, 0.1, 0.05, 0.1,
          ]);
        } // dive
      } else if (k === 2) {
        if (before === 1) {
          v.set(x1 + ux * far, 0, z1 + uz * far);
          if (on) v.applyMatrix4(on.matrixWorld);
          spray.splash(v.x, v.z, 0.9);
        }
        p.x = px;
        p.z = pz;
        p.y = low - 0.9 * (1 - share);
        p.hidden = share < 0.35;
        paddle(p, t, seed);
      } else if (k === 3) {
        p.x = lerp(px, lx, share);
        p.z = lerp(pz, lz, share);
        p.y = low + 0.03 * Math.sin(t * 3 + seed);
        p.yaw = Math.atan2(px - lx, pz - lz);
        paddle(p, t, seed);
      } else if (k === 4) {
        // up the ladder
        const q = smooth(0.7, 1, share);
        p.x = lerp(lx, ax, q);
        p.z = lerp(lz, az, q);
        p.y = lerp(low, high, smooth(0, 0.85, share));
        p.yaw = Math.atan2(-dx, -dz);
        const s = Math.sin(share * 14);
        p.joints.set([
          1.5 + 0.5 * s,
          0.05,
          0.7,
          0.15,
          1.5 - 0.5 * s,
          0.05,
          0.7,
          0,
          0.5 + 0.5 * s,
          0.9 + 0.5 * s,
          0.5 - 0.5 * s,
          0.9 - 0.5 * s,
        ]);
        if (share > 0.8) stand(p, t, seed);
      } else if (k === 5) {
        p.x = lerp(ax, x0, share);
        p.z = lerp(az, z0, share);
        p.y = high;
        p.yaw = Math.atan2(ax - x0, az - z0);
        stride(p, u * 5.2);
      } else {
        p.x = x0;
        p.z = z0;
        p.y = high;
        stand(p, t, seed);
        if (seed > 14) wave(p, t, true);
      }
      before = k;
    },
  });
}
