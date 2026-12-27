/** Small things that people sit on or under, and their dogs. */
import { Shape, gloss, tinted, type Paint, type V3 } from "./kit";

/** A wooden garden chair. */
export function chair(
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

export function bench(s: Shape, x: number, y: number, z: number, yaw: number) {
  s.at({ x, y, z, yaw }, () =>
    s
      .box([0, 0.42, 0], [1.5, 0.05, 0.4], 0xd8d2c2)
      .box([0, 0.72, 0.2], [1.5, 0.3, 0.04], 0xd8d2c2)
      .box([-0.65, 0.2, 0], [0.06, 0.4, 0.4], 0x8f9698)
      .box([0.65, 0.2, 0], [0.06, 0.4, 0.4], 0x8f9698),
  );
}

export function lamp(s: Shape, x: number, y: number, z: number) {
  const iron = 0x2c3a36;
  s.post(x, z, y, y + 3.08, 0.055, iron, 6)
    .ball([x, y + 3.24, z], 0.19, gloss(0xfff1cf, 0.8), 8, 6)
    .post(x, z, y, y + 0.3, 0.11, iron, 6);
}

export function umbrella(
  s: Shape,
  x: number,
  y: number,
  z: number,
  color: number,
) {
  const top = y + 2.05,
    rim = (r: number, high: number) =>
      Array.from({ length: 10 }, (_, i) => {
        const a = (-i / 10) * Math.PI * 2;
        return [x + Math.cos(a) * r, high, z + Math.sin(a) * r] as V3;
      });
  s.post(x, z, y, top, 0.025, 0xf2efe6, 5).skin(
    [rim(1.25, top - 0.36), rim(0.7, top - 0.08), rim(0.03, top)],
    (_, i) => (i % 2 ? color : 0xf7f3e8),
    true,
  );
}

/** Where the lifeguard sits. */
export function lookout(
  s: Shape,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const white = 0xf7f4ea;
  s.at({ x, y, z, yaw }, () => {
    for (const [a, b] of [
      [-0.6, 0.7],
      [0.6, 0.7],
      [-0.6, -0.5],
      [0.6, -0.5],
    ])
      s.tube(
        [
          [a, 0, b],
          [a * 0.6, 1.75, b * 0.5],
        ],
        0.05,
        white,
        4,
      );
    s.box([0, 1.78, 0], [0.9, 0.08, 0.8], white).box(
      [0, 2.2, 0.36],
      [0.9, 0.8, 0.06],
      0xd9343a,
    );
  });
}

/** A flagpole. The flag hangs from its top. */
export function pole(s: Shape, x: number, y: number, z: number, high: number) {
  s.post(x, z, y, y + high, 0.07, gloss(0xf4f3ee, 0.6), 8).ball(
    [x, y + high + 0.08, z],
    0.12,
    gloss(0xd6b04a, 0.9),
    8,
    5,
  );
}

/** The mailbox on a pier, `yaw` with its flag to the right. */
export function mailbox(
  s: Shape,
  x: number,
  y: number,
  z: number,
  yaw: number,
) {
  const high = 1.02,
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
      arch.map(([a, b]) => [a, high + b, k] as V3),
    ),
    blue = gloss(0x2f4d86, 0.5);
  s.at({ x, y, z, yaw }, () =>
    s
      .post(0, 0, 0, high, 0.045, 0xf1efe8)
      .skin(ends, blue, true)
      .fan(ends[1], blue)
      .fan([...ends[0]].reverse(), blue)
      .box([0.135, high + 0.2, -0.1], [0.018, 0.2, 0.05], 0xd8343a)
      .box([0.137, high + 0.28, -0.06], [0.02, 0.06, 0.09], 0xd8343a),
  );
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
