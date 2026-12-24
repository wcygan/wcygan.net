/** Boats in their slips and on lifts, where the aerial photo shows them and in the colors it shows. */
import type { LandInfo } from "../pack/land";
import type { Copies } from "./copies";
import { clamp, gloss, mulberry, type Shape, type V3 } from "./kit";
import { Matrix4, Quaternion, Vector3 } from "./math";

/** How far a lift raises its boat out of the water. */
const RAISED = 1.0;
const BRIGHT = [0x1f3c66, 0x7a2a30, 0x2f6fb3, 0x2f5f55, 0xc0392b, 0x5b8a92];

/** `lengths` are those of the three shapes called harbor-0 to harbor-2, and `things` takes the lifts' frames and canopies. */
export function harbor(
  { slips, covers }: LandInfo,
  copies: Pick<Copies, "add">,
  lengths: number[],
  things: Shape,
) {
  const random = mulberry(23),
    up = new Vector3(0, 1, 0),
    m = new Matrix4(),
    q = new Quaternion(),
    at = new Vector3(),
    scale = new Vector3();
  const put = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    length: number,
    color: number,
  ) => {
    const pick = random(),
      kind = length > 6.4 && pick < 0.2 ? 2 : pick < 0.74 ? 0 : 1,
      size = length / lengths[kind];
    q.setFromAxisAngle(
      up,
      yaw + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.03,
    );
    m.compose(
      at.set(x, y - 0.03 * random(), z),
      q,
      scale.set(size, 0.4 + 0.6 * size, size),
    );
    copies.add(
      `harbor-${kind}`,
      m,
      random() < 0.24 ? BRIGHT[Math.floor(random() * BRIGHT.length)] : color,
    );
  };
  /** The color in the photo. Nearly black ones are mostly shade, so they get a little light. */
  const seen = (r: number, g: number, b: number) => {
    const k = Math.max(0, 92 - (r + g + b) / 3) * 0.8,
      part = (v: number) => Math.round(clamp(v, 0, 255));
    return (part(r + k * 0.8) << 16) | (part(g + k) << 8) | part(b + k * 1.2);
  };
  for (let i = 0; i < slips.length; i += 7)
    put(
      slips[i],
      0,
      slips[i + 1],
      slips[i + 2],
      slips[i + 3],
      seen(slips[i + 4], slips[i + 5], slips[i + 6]),
    );
  for (let i = 0; i < covers.length; i += 7) {
    const [x, z, long, wide, r, g, b] = covers.slice(i, i + 7),
      color = (r << 16) | (g << 8) | b,
      striped = random() < 0.14,
      n = Math.max(1, Math.round(wide / 5.5));
    canopy(things, x, z, 0, long, wide, 3.9, color, striped ? 0xf4f1e8 : color);
    for (let k = 0; k < n; k++) {
      const v = z + ((k + 0.5) / n - 0.5) * wide;
      for (const s of [-1, 1])
        things
          .box(
            [x, RAISED - 0.36, v + s * 0.72],
            [long * 0.62, 0.1, 0.2],
            0x4b5a66,
          )
          .box(
            [x, 0.22, v + s * (wide / n / 2 - 0.3)],
            [long * 0.8, 0.12, 0.12],
            gloss(0xaab2b6, 0.6),
          );
      put(
        x,
        RAISED,
        v,
        Math.PI / 2,
        Math.min(7.4, long * 0.66),
        seen(214, 214, 210),
      );
    }
  }
}

/** A fabric roof on posts, over a boat lift. The long side runs along local x. `second` makes it striped. */
function canopy(
  s: Shape,
  x: number,
  z: number,
  yaw: number,
  l: number,
  w: number,
  h: number,
  color: number,
  second = color,
) {
  s.at({ x, z, yaw }, () => {
    const n = second === color ? 4 : 8,
      arc: [number, number][] = [
        [-0.5, -0.55],
        [-0.5, -0.12],
        [-0.3, 0.32],
        [0, 0.45],
        [0.3, 0.32],
        [0.5, -0.12],
        [0.5, -0.55],
      ];
    const rows = Array.from({ length: n + 1 }, (_, i) =>
      arc.map(([v, y]) => [(i / n - 0.5) * l, h - 0.45 + y, v * w] as V3),
    );
    s.skin(rows, (i) => (i % 2 ? second : color));
    for (const u of [-0.42, 0, 0.42])
      for (const v of [-0.49, 0.49])
        s.post(u * l, v * w, -1.2, h - 0.9, 0.05, gloss(0xb8bfc3, 0.6), 4);
  });
}
