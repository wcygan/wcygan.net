/** How high things are around the bay. */
import type { Bay } from "../pack/land";
import type { HeightMap } from "./heights";

/** How high the land and the houses on it are. */
export class Relief {
  private readonly roofs = new Map<
    number,
    [
      x: number,
      z: number,
      cos: number,
      sin: number,
      long: number,
      wide: number,
      top: number,
    ][]
  >();

  constructor(
    { houses }: Bay,
    private readonly heights: HeightMap,
  ) {
    for (let n = 0; n < houses.length; n += 12) {
      const [x, z, a, l, w, base, , ridge] = houses.slice(n, n + 8),
        R = Math.hypot(l, w) + 3; // The camera stays this clear of them.
      for (let i = Math.floor((x - R) / 40); i <= Math.floor((x + R) / 40); i++)
        for (
          let j = Math.floor((z - R) / 40);
          j <= Math.floor((z + R) / 40);
          j++
        ) {
          const k = i * 4096 + j;
          (this.roofs.get(k) ?? this.roofs.set(k, []).get(k)!).push([
            x,
            z,
            Math.cos(a),
            Math.sin(a),
            l + 3,
            w + 3,
            base + ridge,
          ]);
        }
    }
  }

  /** Height of the ground above the lake, around the bay. */
  readonly ground = (x: number, z: number) =>
    Math.abs(x) > 760 || Math.abs(z) > 760 ? 0 : this.heights.at(x, z);

  /** Height of whatever a camera would bump into: a roof, or the ground. */
  readonly top = (x: number, z: number) => {
    let y = this.ground(x, z);
    for (const [hx, hz, c, s, l, w, top] of this.roofs.get(
      Math.floor(x / 40) * 4096 + Math.floor(z / 40),
    ) ?? []) {
      const dx = x - hx,
        dz = z - hz;
      if (Math.abs(dx * c - dz * s) < l && Math.abs(dx * s + dz * c) < w)
        y = Math.max(y, top);
    }
    return y;
  };
}
