/** The summer breeze, plus the gusts a moving pointer sends across the water. */
import { GUSTS } from "../draw/codes";
import { WIND } from "../draw/light";

/** The breeze comes from the west-southwest, as it often does here in summer. */
export const WIND_FROM = (250 * Math.PI) / 180;

interface Gust {
  x: number;
  z: number;
  r: number;
  k: number;
  dx: number;
  dz: number;
  age: number;
}

export class Wind {
  private readonly gusts: Gust[] = Array.from({ length: GUSTS }, () => ({
    x: 0,
    z: 0,
    r: 1,
    k: 0,
    dx: 0,
    dz: 0,
    age: 99,
  }));
  private next = 0;
  /** For the shaders: x, z, radius and strength of each gust, and its direction. */
  readonly now = new Float32Array(4 * GUSTS);
  readonly ways = new Float32Array(2 * GUSTS);

  /** Blow at a place on the lake. (dx, dz) is the way the pointer moved. */
  blow(
    x: number,
    z: number,
    dx: number,
    dz: number,
    radius: number,
    strength: number,
  ) {
    const l = Math.hypot(dx, dz) || 1,
      g = this.gusts[(this.next = (this.next + 1) % GUSTS)];
    Object.assign(g, {
      x,
      z,
      r: radius,
      k: Math.min(1.1, strength),
      dx: dx / l,
      dz: dz / l,
      age: 0,
    });
  }

  update(dt: number) {
    this.gusts.forEach((g, i) => {
      g.age += dt;
      // A gust spreads and drifts with the breeze as it fades.
      g.x += (WIND[0] * 5 + g.dx * 7) * dt;
      g.z += (WIND[1] * 5 + g.dz * 7) * dt;
      g.r += g.r * 0.16 * dt;
      const rise = Math.min(1, g.age / 0.35),
        fall = Math.exp(-Math.max(0, g.age - 0.5) * 0.9),
        k = g.k * rise * fall;
      this.now.set([g.x, g.z, g.r, k > 0.01 ? k : 0], 4 * i);
      this.ways.set([g.dx, g.dz], 2 * i);
    });
  }

  /** Extra wind at a place: 0 when calm, about 1 in the middle of a gust. */
  at(x: number, z: number) {
    let sum = 0;
    for (const g of this.gusts) {
      if (g.age > 6 || g.k <= 0) continue;
      const d = ((x - g.x) ** 2 + (z - g.z) ** 2) / (g.r * g.r);
      if (d < 4)
        sum +=
          g.k *
          Math.min(1, g.age / 0.35) *
          Math.exp(-Math.max(0, g.age - 0.5) * 0.9) *
          Math.exp(-d * 1.6);
    }
    return sum;
  }
}
