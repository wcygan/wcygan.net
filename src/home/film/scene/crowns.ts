/** Grows the kinds of trees, leaf by leaf, and works out how much light reaches each leaf. It takes a while, so it is done away from the page. */
import { FRAME } from "../draw/codes";
import type { Crown, Pixels } from "../draw/painter";
import { SUN as TO_SUN } from "../draw/sun";
import { DETAIL, Shape, clamp, lerp, mulberry, order } from "./kit";
import * as THREE from "./math";
import type { Blank } from "./prints";

const SUN = new THREE.Vector3(...TO_SUN);

/** Sprays of leaves: three broadleaf, one of needles. Red holds light and dark leaves, green their outline. */
export function makeLeaves(blank: Blank): Pixels {
  const size = 1024,
    { c } = blank(size, size),
    random = mulberry(3),
    half = size / 2;
  const leaf = (
    x: number,
    y: number,
    turn: number,
    l: number,
    w: number,
    tone: number,
  ) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = `rgb(${tone},${tone},${tone})`;
    c.beginPath();
    c.moveTo(-l, 0);
    c.quadraticCurveTo(-l * 0.2, -w * 1.7, l, 0);
    c.quadraticCurveTo(-l * 0.2, w * 1.7, -l, 0);
    c.fill();
    c.restore();
  };
  for (let cell = 0; cell < 4; cell++) {
    const cx = (cell % 2) * half + half / 2,
      cy = (cell >> 1) * half + half / 2;
    if (cell < 3) {
      // Leaves in small bunches, so the outline is ragged and light gets through.
      for (let b = 0; b < 46; b++) {
        const a = random() * 6.283,
          d = Math.sqrt(random()) * half * 0.38,
          bx = cx + Math.cos(a) * d,
          by = cy + Math.sin(a) * d,
          high = 0.5 - (by - cy) / half;
        for (let i = 0; i < 9; i++) {
          const t = random() * 6.283,
            r = 6 + random() * 24;
          leaf(
            bx + Math.cos(t) * r,
            by + Math.sin(t) * r,
            t + (random() - 0.5) * 1.6,
            9 + random() * 7,
            4 + random() * 2.5,
            Math.round(255 * clamp(0.3 + high * 0.28 + random() * 0.42)),
          );
        }
      }
    } else {
      // Needles along twigs that fan out from the bottom of the cell.
      for (let k = -4; k <= 4; k++)
        for (let i = 0; i < 46; i++) {
          const v = i / 45,
            spread = k * 0.17,
            x = cx + Math.sin(spread) * v * half * 0.86,
            y =
              cy +
              half * 0.46 -
              Math.cos(spread) * v * half * (0.9 - Math.abs(k) * 0.035),
            l = lerp(15, 7, v) * (0.8 + random() * 0.5),
            tone = Math.round(255 * clamp(0.35 + v * 0.3 + random() * 0.35));
          for (const side of [-1, 1])
            leaf(x, y, -Math.PI / 2 + spread + side * 0.85, l, 1.7, tone);
        }
    }
  }
  const from = c.getImageData(0, 0, size, size).data,
    data = new Uint8Array(size * size * 2);
  for (let i = 0; i < size * size; i++) {
    data[2 * i] = from[4 * i + 3] ? from[4 * i] : 150;
    data[2 * i + 1] = from[4 * i + 3];
  }
  return { width: size, height: size, data };
}

/** How one kind of tree grows. Lengths are shares of its height. */
interface Habit {
  /** Width of the crown. */
  wide: number;
  /** Where the crown begins above the ground. */
  low: number;
  /** Size of the rounded masses that make up the crown, and how many there are. */
  puff: number;
  clumps: number;
  cards: number;
  /** Outline: width at a height in the crown, 0 at its bottom to 1 at its top. */
  outline: (v: number) => number;
}

const round = (v: number) => Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2));
export const HABITS: Habit[] = [
  {
    wide: 0.78,
    low: 0.1,
    puff: 0.098,
    clumps: 38,
    cards: 1120,
    outline: (v) => round(clamp(v * 0.9 + 0.09)) ** 0.7,
  }, // spreading oak
  {
    wide: 0.62,
    low: 0.06,
    puff: 0.092,
    clumps: 36,
    cards: 1040,
    outline: (v) => round(clamp(v * 0.84 + 0.12)) ** 0.8 * (1.1 - v * 0.28),
  }, // maple, wider low down
  {
    wide: 0.66,
    low: 0.17,
    puff: 0.094,
    clumps: 32,
    cards: 960,
    outline: (v) => round(clamp(v * 0.88 + 0.1)) ** 0.7 * (0.68 + v * 0.42),
  }, // high-branched, wider at the top
  {
    wide: 0.5,
    low: 0.05,
    puff: 0.084,
    clumps: 36,
    cards: 980,
    outline: (v) => round(clamp(v * 0.8 + 0.14)) ** 0.8 * (1.08 - v * 0.34),
  }, // tall oval
  {
    wide: 0.72,
    low: 0.13,
    puff: 0.112,
    clumps: 24,
    cards: 900,
    outline: (v) => round(clamp(v * 0.9 + 0.09)) ** 0.7,
  }, // open, with a few big masses
];
export const BUSH: Habit = {
  wide: 0.95,
  low: 0.0,
  puff: 0.14,
  clumps: 22,
  cards: 680,
  outline: (v) => round(clamp(v * 0.66 + 0.3)) ** 0.8,
};
/** Pictures in order: five broadleaf trees, two firs, one bush, one stand of trees. */
export const FIR = HABITS.length,
  FIRS = 2,
  YOUNG = FIR + FIRS,
  STANDS = YOUNG + 1;
/** How many times as wide as high a stand is. */
export const BROAD = 2.7;

/** One crown as it grows. x and z run from -0.5 to 0.5 of its width, y from 0 to 1 of its height; light is worked out for each corner. */
class Grown {
  private readonly at: number[] = [];
  private readonly light: number[] = [];
  private readonly index: number[] = [];
  constructor(private readonly wide: number) {}
  corner(
    p: THREE.Vector3,
    u: number,
    v: number,
    sun: number,
    sky: number,
    tone: number,
    leaf: number,
  ) {
    this.at.push(p.x / this.wide, p.y, p.z / this.wide, u, v);
    this.light.push(
      clamp(sun) * 255,
      clamp(sky) * 255,
      clamp(tone) * 255,
      leaf * 255,
    );
  }
  /** `put` adds the four corners of a leaf in order. */
  leaf(put: () => void) {
    const i = this.at.length / 5;
    put();
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  wood(s: Shape, light: (p: THREE.Vector3) => [number, number]) {
    const { corners, index } = s.mesh(0),
      at = new Float32Array(corners),
      facing = new Int16Array(corners),
      first = this.at.length / 5,
      p = new THREE.Vector3(),
      f = new THREE.Vector3();
    for (const i of index) this.index.push(first + i);
    for (let i = 0; i < at.length / 8; i++) {
      p.fromArray(at, 8 * i);
      f.fromArray(facing, 16 * i + 6).divideScalar(32767);
      const [sun, sky] = light(p);
      this.corner(
        p,
        0,
        0,
        sun * Math.max(0, f.dot(SUN)),
        sky * (0.6 + 0.4 * f.y),
        0.5,
        0,
      );
    }
  }
  /** Pulls in the few leaves that stick out of the frame of the tree's picture, which would cut them off along a straight line. */
  private fit(wide: number) {
    const { at, light } = this;
    for (let i = 0; i < at.length / 5; i += 4) {
      if (!light[4 * i + 3]) return; // the wood comes after all leaves
      let x = 0,
        z = 0,
        out = 0,
        up = 0;
      for (let o = 5 * i; o < 5 * i + 20; o += 5) {
        const far = Math.hypot(at[o], at[o + 2]);
        x += at[o];
        z += at[o + 2];
        out = Math.max(out, far);
        up = Math.max(
          up,
          at[o + 1] * Math.cos(FRAME.tilt) + far * wide * Math.sin(FRAME.tilt),
        );
      }
      const some = (i * 0.1545) % 1, // or they would lie in a line again
        far = Math.hypot(x, z) || 1,
        back = Math.max(0, out - FRAME.half + 0.01 + 0.07 * some),
        down = Math.max(0, up - FRAME.low - FRAME.tall + 0.01 + 0.05 * some);
      for (let o = 5 * i; o < 5 * i + 20; o += 5) {
        if (out > FRAME.half - 0.01) {
          at[o] -= (x / far) * back;
          at[o + 2] -= (z / far) * back;
        }
        if (up > FRAME.low + FRAME.tall - 0.01) at[o + 1] -= down;
      }
    }
  }
  done(wide = this.wide): Crown {
    this.fit(wide);
    const n = this.at.length / 5,
      corners = new ArrayBuffer(24 * n),
      F = new Float32Array(corners),
      B = new Uint8Array(corners);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 5; k++) F[6 * i + k] = this.at[5 * i + k];
      for (let k = 0; k < 4; k++) B[24 * i + 20 + k] = this.light[4 * i + k];
    }
    return { corners, index: order(this.index, n), wide };
  }
}

function broad(habit: Habit, seed: number) {
  const random = mulberry(seed),
    crown = new Grown(habit.wide),
    half = habit.wide / 2,
    clumps: { at: THREE.Vector3; r: number; share: number }[] = [];
  // No tree is round. Each reaches farther to some sides, has a few arms that stick out, and leans a little.
  const [p1, p2, p3] = [0, 0, 0].map(() => random() * 6.283),
    lean = new THREE.Vector3(random() - 0.5, 0, random() - 0.5),
    reach = (a: number, v: number) =>
      0.95 +
      0.17 * Math.sin(a + p1 + v * 1.4) +
      0.13 * Math.sin(2 * a + p2 - v * 2.6) +
      0.08 * Math.sin(3 * a + p3 + v * 4);
  for (let i = 0; i < habit.clumps; i++) {
    const v = 1 - (i + 0.5) / habit.clumps,
      a = i * 2.39996 + random() * 0.9,
      r = habit.puff * (0.6 + random() * 0.8) * lerp(1.16, 0.8, v),
      out =
        Math.max(0, half * habit.outline(v) * reach(a, v) - r * 0.7) *
        (random() < 0.24 ? 0.6 : 0.86 + random() * 0.24);
    clumps.push({
      at: new THREE.Vector3(
        Math.cos(a) * out + lean.x * 0.12 * v,
        Math.min(
          1 - r * 0.86,
          lerp(habit.low + r * 0.8, 1 - r * 0.86, v) + (random() - 0.5) * 0.06,
        ),
        Math.sin(a) * out + lean.z * 0.12 * v,
      ),
      r,
      share: r * r,
    });
  }
  for (let i = 0; i < 4; i++)
    clumps.push({
      at: new THREE.Vector3(
        (random() - 0.5) * half * 0.6,
        lerp(habit.low + 0.14, 0.82, i / 3),
        (random() - 0.5) * half * 0.6,
      ),
      r: habit.puff * 1.25,
      share: habit.puff ** 2 * 0.5,
    });
  const ways = [
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-0.62, 0.66, 0.42).normalize(),
      new THREE.Vector3(0.6, 0.62, 0.5).normalize(),
    ],
    balls = Float64Array.from(
      clumps.flatMap(({ at: { x, y, z }, r }) => [x, y, z, r * r]),
    );
  /** How much light gets through the masses of leaves between a place and the sky in one direction. */
  const through = (p: THREE.Vector3, way: THREE.Vector3, density: number) => {
    const { x, y, z } = p,
      { x: a, y: b, z: c } = way;
    let sum = 0;
    for (let i = 0; i < balls.length; i += 4) {
      const u = balls[i] - x,
        v = balls[i + 1] - y,
        w = balls[i + 2] - z,
        far = u * a + v * b + w * c,
        inside = balls[i + 3] - (u * u + v * v + w * w - far * far);
      if (inside <= 0) continue;
      const h = Math.sqrt(inside);
      if (far > -h) sum += far + h - Math.max(0, far - h);
    }
    return Math.exp(-sum * density);
  };
  const light = (p: THREE.Vector3): [number, number] => [
    through(p, SUN, 13),
    (through(p, ways[0], 6) + through(p, ways[1], 6) + through(p, ways[2], 6)) /
      3,
  ];
  const total = clumps.reduce((n, k) => n + k.share, 0),
    heart = new THREE.Vector3(0, lerp(habit.low, 1, 0.42), 0),
    dir = new THREE.Vector3(),
    at = new THREE.Vector3(),
    n = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    tip = new THREE.Quaternion(),
    e = new THREE.Euler(),
    p = new THREE.Vector3(),
    Z = new THREE.Vector3(0, 0, 1);
  for (const { at: c, r, share } of clumps) {
    const out = c.clone().sub(heart).normalize(),
      many = Math.round((habit.cards * share) / total),
      hue = (random() - 0.5) * 0.18;
    for (let i = 0; i < many; i++) {
      do dir.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
      while (
        dir.lengthSq() > 1 ||
        dir.lengthSq() < 0.02 ||
        dir.dot(out) < -0.45 * random()
      );
      dir.normalize();
      const twig = random() < 0.16; // some leaves stand out from the rest, so the outline is loose
      at.copy(dir)
        .multiplyScalar(
          r *
            (twig ? 1.02 + 0.34 * random() : 0.5 + 0.55 * Math.sqrt(random())),
        )
        .add(c);
      n.copy(dir).multiplyScalar(0.8).addScaledVector(out, 0.5).normalize();
      q.setFromUnitVectors(Z, dir).multiply(
        tip.setFromEuler(
          e.set(
            (random() - 0.5) * 1.9,
            (random() - 0.5) * 1.9,
            random() * 6.283,
          ),
        ),
      );
      const s =
          (0.05 + random() * 0.022) *
          (habit.puff / 0.1) ** 0.6 *
          (twig ? 0.72 : 1),
        cell = Math.floor(random() * 3),
        tone = 0.5 + hue + (random() - 0.5) * 0.34,
        facing = 0.42 + 0.58 * Math.max(0, n.dot(SUN));
      const put = (x: number, y: number) => {
        p.set(x * s, y * s, 0)
          .applyQuaternion(q)
          .add(at);
        const [sun, sky] = light(p);
        crown.corner(
          p,
          (cell % 2) * 0.5 + (x + 1) * 0.25,
          (cell >> 1) * 0.5 + (y + 1) * 0.25,
          sun * facing,
          sky * (0.72 + 0.28 * n.y),
          tone,
          1,
        );
      };
      crown.leaf(() => {
        put(-1, -1);
        put(1, -1);
        put(1, 1);
        put(-1, 1);
      });
    }
  }
  // Trunk and limbs, each reaching for one mass of leaves.
  const wood = new Shape(DETAIL.usual, 1, -1),
    lift = habit.low + 0.1,
    bend = (random() - 0.5) * 0.03;
  wood.tube(
    [
      [0, -0.03, 0],
      [0.004, 0.02, 0],
      [bend * 0.4, lift * 0.6, 0],
      [bend, lift, 0],
      [bend * 1.4, 0.66, 0],
      [bend, 0.86, 0],
    ],
    (t) => (t < 0.05 ? 0.026 : lerp(0.0185, 0.003, t)),
    0xffffff,
    7,
    false,
  );
  clumps.slice(0, habit.clumps).forEach(({ at: c }, i) => {
    if (i < 3 || c.y > 0.9) return;
    const y = lerp(habit.low * 0.75 + 0.03, c.y, 0.32);
    wood.tube(
      [
        [bend * 0.8, y, 0],
        [lerp(bend, c.x, 0.4), lerp(y, c.y, 0.55), c.z * 0.4],
        [c.x, c.y, c.z],
      ],
      (t) => lerp(0.0085, 0.0022, t),
      0xffffff,
      5,
      false,
    );
  });
  crown.wood(wood, light);
  return crown.done(habit.wide);
}

/** A spruce: rings of drooping boughs around a straight stem. */
function fir(wide: number, rings: number, seed: number) {
  const random = mulberry(seed),
    crown = new Grown(wide),
    p = new THREE.Vector3(),
    out = new THREE.Vector3(),
    side = new THREE.Vector3(),
    sunward = new THREE.Vector3(SUN.x, 0, SUN.z).normalize();
  for (let i = 0; i < rings; i++) {
    const v = i / (rings - 1),
      y = 0.1 + 0.86 * v,
      r = (wide / 2) * (1 - v) ** 0.86 * (0.88 + random() * 0.2) + 0.012,
      many = Math.round(lerp(11, 5, v));
    for (let k = 0; k < many; k++)
      for (let layer = 0; layer < 2; layer++) {
        const a = ((k + layer * 0.5 + random() * 0.4) / many) * 6.283 + i * 1.1,
          reach = r * (layer ? 0.8 : 1.06),
          droop = (0.34 - 0.2 * v) * reach + 0.005,
          w = reach * 0.34 + 0.014,
          tone = 0.4 + random() * 0.3;
        out.set(Math.cos(a), 0, Math.sin(a));
        side.set(-out.z, 0, out.x);
        const sunny = clamp(0.42 + 0.72 * out.dot(sunward)),
          roll = (random() - 0.5) * 0.5;
        const put = (x: number, s: number) => {
          const edge = s ? 1 : 0.1;
          p.copy(out)
            .multiplyScalar(reach * edge)
            .addScaledVector(side, x * w);
          p.y =
            y +
            0.028 * (1 - s) -
            droop * s +
            x * w * roll +
            (layer ? 0.018 : 0);
          crown.corner(
            p,
            0.5 + (x + 1) * 0.25,
            0.5 + (1 - s) * 0.5,
            sunny * lerp(0.12, 1, s),
            lerp(0.14, 0.86, s) * lerp(0.7, 1, v),
            tone,
            1,
          );
        };
        crown.leaf(() => {
          put(-1, 0);
          put(-1, 1);
          put(1, 1);
          put(1, 0);
        });
      }
  }
  const wood = new Shape(DETAIL.usual, 1, -1);
  wood.tube(
    [
      [0, -0.03, 0],
      [0, 0.97, 0],
    ],
    (t) => lerp(0.014, 0.003, t),
    0xffffff,
    6,
    false,
  );
  crown.wood(wood, () => [0.25, 0.3]);
  return crown.done(0.4);
}

/** A stand of trees for the woods far away: the broadleaf trees again, close together, each with fewer but larger leaves. */
function stand(trees: Crown[]) {
  const random = mulberry(51),
    all = new Grown(BROAD),
    many = 19,
    p = new THREE.Vector3(),
    middle = new THREE.Vector3();
  for (let i = 0; i < many; i++) {
    const { corners, wide } = trees[i % trees.length],
      at = new Float32Array(corners),
      light = new Uint8Array(corners),
      away = Math.sqrt((i + 0.4) / many) * (BROAD / 2 - 0.24),
      tall = lerp(0.68, 0.96, random()) * (1 - 0.14 * away), // seen from above, those at the back rise over the others
      x = Math.cos(i * 2.39996) * away,
      z = Math.sin(i * 2.39996) * away,
      tone = (random() - 0.5) * 0.3;
    // A leaf has four corners of six numbers each. The wood comes after all leaves.
    for (let leaf = i % 7; light[96 * leaf + 23]; leaf += 7) {
      const put = (corner: number) => {
        const o = 6 * (4 * leaf + corner),
          [sun, sky, own] = light.subarray(4 * o + 20);
        p.fromArray(at, o).sub(middle).multiplyScalar(2.3).add(middle);
        p.set(p.x * wide * tall + x, p.y * tall, p.z * wide * tall + z);
        // The trees around it keep the light from its lower part.
        const up = clamp((p.y - 0.3) / 0.5);
        all.corner(
          p,
          at[o + 3],
          at[o + 4],
          (sun / 255) * up,
          (sky / 255) * lerp(0.3, 1, up),
          own / 255 + tone,
          1,
        );
      };
      middle.set(0, 0, 0);
      for (let c = 0; c < 4; c++)
        middle.add(p.fromArray(at, 6 * (4 * leaf + c)).multiplyScalar(0.25));
      all.leaf(() => {
        for (let c = 0; c < 4; c++) put(c);
      });
    }
  }
  return all.done(BROAD);
}

/** Every kind, in the order of the pictures. */
export function makeCrowns() {
  const trees = HABITS.map((h, i) => broad(h, 11 + i));
  return [
    ...trees,
    fir(0.42, 17, 31),
    fir(0.36, 19, 32),
    broad(BUSH, 41),
    stand(trees),
  ];
}
