/** Shapes of the boats, piers' small craft and floats. Sizes are real; details are simplified. */
import {
  CHROME,
  DARK,
  RUBBER,
  STEEL,
  WHITE,
  arched,
  arches,
  bimini,
  chair,
  cleat,
  dash,
  float,
  lounge,
  model,
  outboard,
  planingHull,
  platform,
  wheel,
  windshield,
  type Arch,
  type Model,
} from "./hull";
import {
  DETAIL,
  Shape,
  bend,
  clamp,
  gloss,
  lerp,
  smooth,
  tinted,
  type Paint,
  type V3,
} from "./kit";

/** Wakeboard boat with a tower, the usual way to pull a tube here. */
export function skiBoat(detail: number): Model {
  const m = model(6.9, 2.55, detail),
    s = m.body,
    trim = 0x1f2529,
    seat = 0xe4dfd3,
    accent = 0x2f363a,
    sole = 0x8b8374,
    black = gloss(trim, 0.7),
    near = detail === DETAIL.near;
  const h = planingHull(s, {
    length: 6.9,
    beam: 2.55,
    bow: 1.02,
    stern: 0.82,
    draft: 0.42,
    shoulder: 0.5,
    full: 0.6,
    side: tinted(0.85),
    stripe: gloss(WHITE, 0.85),
    pin: gloss(0xc9d0d4, 0.9),
    bottom: gloss(0x20262a, 0.6),
    deck: gloss(WHITE, 0.7),
    rail: trim,
    cockpits: [
      { from: 0.95, to: 2.35, width: 1.7, floor: 0.5, inside: seat, sole },
      { from: 2.75, to: 6.05, width: 2.05, floor: 0.32, inside: seat, sole },
    ],
  });
  windshield(m, h.z(2.62), h.sheer(2.7), 1.12, 0.46, trim, 1.0, 0.45, true);
  dash(s, [0.62, 0.95, h.z(2.95)], 0.72, accent);
  s.soft([-0.66, 0.9, h.z(2.95)], [0.62, 0.34, 0.3], accent, 0.07);
  wheel(s, [0.62, 1.1, h.z(3.24)]);
  chair(s, [0.62, 0.82, h.z(3.75)], seat, accent, { floor: 0.32 });
  // A lounge from the seat that looks back, along the port side, to the bench at the stern.
  lounge(
    s,
    [
      [-0.95, 0, h.z(3.12)],
      [-0.98, 0, h.z(4.4)],
      [-0.96, 0, h.z(5.5)],
      [-0.7, 0, h.z(5.94)],
      [0.7, 0, h.z(5.94)],
      [0.96, 0, h.z(5.6)],
      [0.97, 0, h.z(5.1)],
    ],
    { y: 0.8, floor: 0.32, deep: 0.5, back: 0.3, paint: seat, accent },
  );
  s.soft([-0.62, 0.98, h.z(3.08)], [0.56, 0.44, 0.13], accent, 0.05);
  // Cushions along both sides of the bow.
  s.mirrored((k) => {
    const way: V3[] = [
      [k * 0.76, 0, h.z(2.3)],
      [k * 0.68, 0, h.z(1.7)],
      [k * 0.42, 0, h.z(1.12)],
    ];
    lounge(s, k > 0 ? [...way] : [...way].reverse(), {
      y: 0.88,
      floor: 0.5,
      deep: 0.42,
      back: 0.2,
      paint: seat,
      accent,
    });
  });
  // The sun pad over the engine, in three parts.
  for (const x of [-0.64, 0, 0.64])
    s.soft(
      [x, h.sheer(6.5) + 0.03, h.z(6.46)],
      [0.62, 0.15, 0.72],
      x ? accent : seat,
      0.05,
      0.02,
    );
  platform(s, 0.24, 3.75, 2.2, 0.66);
  // The tower: two legs on each side, a bar across and a roof of cloth.
  const n = s.pick(1, 1, 2, 5);
  s.mirrored((k) => {
    s.tube(
      bend(
        [
          [k * 1.18, 0.98, h.z(3.2)],
          [k * 1.13, 1.72, h.z(3.5)],
          [k * 0.92, 2.2, h.z(3.76)],
          [0, 2.3, h.z(3.82)],
        ],
        n,
      ),
      0.036,
      black,
      6,
    );
    s.tube(
      bend(
        [
          [k * 1.17, 0.94, h.z(4.5)],
          [k * 1.1, 1.7, h.z(4.12)],
          [k * 0.92, 2.17, h.z(3.94)],
          [0, 2.26, h.z(3.98)],
        ],
        n,
      ),
      0.032,
      black,
      6,
    );
    // Boards in the racks, a little bent up at both ends.
    const board = k > 0 ? 0xf2b632 : 0x3b9c8f,
      x = k * 1.27;
    if (detail <= DETAIL.small)
      s.box([x, 1.7, h.z(3.95)], [0.05, 0.36, 1.3], board);
    else {
      const long = s.pick(0, 0, 6, 14),
        rows = Array.from({ length: long + 1 }, (_, i): V3[] => {
          const u = (2 * i) / long - 1,
            w = 0.21 * (1 - Math.abs(u) ** 5) ** 0.5 + 0.004,
            out = x + k * 0.09 * u * u,
            z = h.z(3.95) - u * 0.68;
          return [
            [out + 0.012, 1.7 + w, z],
            [out + 0.012, 1.7 - w, z],
            [out - 0.012, 1.7 - w, z],
            [out - 0.012, 1.7 + w, z],
          ];
        });
      s.skin(rows, (_, j) => gloss(j === 1 ? WHITE : board, 0.6), true);
      for (const v of [-0.3, 0.3])
        s.box([x + k * 0.05, 1.7, h.z(3.95) + v], [0.07, 0.15, 0.2], DARK).tube(
          [
            [k * 1.08, 1.5, h.z(3.95) + v],
            [x + k * 0.06, 1.48, h.z(3.95) + v],
          ],
          0.014,
          black,
          4,
        );
    }
    // Speakers under the bar.
    if (detail >= DETAIL.usual)
      s.tube(
        [
          [k * 0.62, 2.1, h.z(3.72)],
          [k * 0.62, 2.1, h.z(4.02)],
        ],
        0.095,
        black,
        8,
      );
    cleat(s, k * 1.02, h.sheer(2.2) - 0.01, h.z(2.2));
    cleat(s, k * 1.17, h.sheer(6.2) - 0.02, h.z(6.2));
  });
  bimini(s, {
    half: 0.9,
    foot: [0.9, 2.2, h.z(3.9)],
    hoops: [
      [2.42, h.z(3.2)],
      [2.46, h.z(3.9)],
      [2.4, h.z(4.75)],
    ],
    cloth: trim,
    frame: black,
    arch: 0.07,
  });
  if (near) {
    // Where the rope hangs, a mirror, and what the driver reaches for.
    s.tube(
      [
        [0, 2.28, h.z(3.98)],
        [0, 2.4, h.z(4.06)],
      ],
      0.02,
      CHROME,
      8,
    )
      .soft([0, 1.62, h.z(2.62)], [0.34, 0.12, 0.05], black, 0.03)
      .tube(
        [
          [0.95, 0.95, h.z(3.5)],
          [0.95, 1.12, h.z(3.44)],
        ],
        0.012,
        CHROME,
      )
      .ball([0.95, 1.14, h.z(3.43)], 0.026, DARK);
  }
  m.seats = [
    {
      x: 0.62,
      y: 0.82,
      z: h.z(3.75),
      pose: "helm",
      wheel: [0.62, 1.12, h.z(3.22), 0.15],
    },
    { x: -0.62, y: 0.8, z: h.z(3.45), yaw: Math.PI, pose: "sit" },
    { x: -0.45, y: 0.8, z: h.z(5.7), pose: "sit" },
    { x: 0.5, y: 0.8, z: h.z(5.7), pose: "sit" },
  ];
  return m;
}

/** Family bowrider with a folding shade. */
export function bowrider(detail: number, shade = true): Model {
  const m = model(6.3, 2.45, detail),
    s = m.body,
    seat = 0xece7db,
    accent = tinted(0.2),
    sole = 0xaaa290,
    near = detail === DETAIL.near;
  const h = planingHull(s, {
    length: 6.3,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.4,
    full: 0.62,
    side: gloss(WHITE, 0.85),
    stripe: tinted(0.85),
    pin: tinted(0.85, 0x8a8a8a),
    bottom: gloss(0xe2e2dc, 0.6),
    deck: gloss(WHITE, 0.75),
    rail: 0x30373b,
    cockpits: [
      { from: 0.9, to: 2.2, width: 1.55, floor: 0.5, inside: seat, sole },
      { from: 2.5, to: 5.5, width: 1.95, floor: 0.32, inside: seat, sole },
    ],
  });
  windshield(m, h.z(2.4), h.sheer(2.5), 1.08, 0.44, CHROME, 1.0, 0.45, true);
  dash(s, [0.58, 0.92, h.z(2.75)], 0.7, 0x4a5257);
  s.soft([-0.6, 0.88, h.z(2.75)], [0.62, 0.34, 0.3], 0x4a5257, 0.07);
  wheel(s, [0.58, 1.05, h.z(3.04)]);
  chair(s, [0.58, 0.82, h.z(3.45)], seat, accent, { floor: 0.32 });
  chair(s, [-0.58, 0.82, h.z(3.45)], seat, accent, { floor: 0.32 });
  lounge(
    s,
    [
      [-0.9, 0, h.z(4.6)],
      [-0.88, 0, h.z(5.1)],
      [-0.66, 0, h.z(5.4)],
      [0.66, 0, h.z(5.4)],
      [0.88, 0, h.z(5.1)],
      [0.9, 0, h.z(4.6)],
    ],
    { y: 0.78, floor: 0.32, deep: 0.5, back: 0.36, paint: seat, accent },
  );
  s.mirrored((k) => {
    const way: V3[] = [
      [k * 0.7, 0, h.z(2.14)],
      [k * 0.62, 0, h.z(1.6)],
      [k * 0.38, 0, h.z(1.06)],
    ];
    lounge(s, k > 0 ? way : [...way].reverse(), {
      y: 0.86,
      floor: 0.5,
      deep: 0.38,
      back: 0.18,
      paint: seat,
      accent,
    });
    cleat(s, k * 0.96, h.sheer(2.1) - 0.01, h.z(2.1));
    cleat(s, k * 1.12, h.sheer(5.8) - 0.02, h.z(5.8));
    // Rails to hold on to at the bow.
    s.tube(
      bend(
        [
          [k * 0.95, h.sheer(1.95), h.z(1.95)],
          [k * 0.9, h.sheer(1.8) + 0.1, h.z(1.75)],
          [k * 0.55, h.sheer(0.9) + 0.12, h.z(0.8)],
          [k * 0.4, h.sheer(0.5), h.z(0.5)],
        ],
        s.pick(1, 1, 2, 4),
      ),
      0.013,
      CHROME,
      4,
      false,
    );
  });
  s.soft(
    [0, h.sheer(5.9) + 0.02, h.z(5.86)],
    [1.7, 0.12, 0.5],
    seat,
    0.05,
    0.02,
  );
  s.mirrored((k) =>
    s.soft([k * 0.78, 0.3, 3.36], [0.72, 0.07, 0.42], gloss(WHITE, 0.6), 0.03),
  );
  outboard(s, 3.2, 0.45, DARK);
  if (shade)
    bimini(s, {
      half: 1.05,
      foot: [1.12, 0.86, h.z(3.85)],
      hoops: [
        [2.12, h.z(2.8)],
        [2.18, h.z(3.8)],
        [2.1, h.z(4.85)],
      ],
      cloth: tinted(0.05),
    });
  if (near)
    s.tube(
      [
        [0.93, 0.9, h.z(3.2)],
        [0.93, 1.06, h.z(3.14)],
      ],
      0.012,
      CHROME,
    ).ball([0.93, 1.08, h.z(3.13)], 0.026, DARK);
  m.seats = [
    {
      x: 0.58,
      y: 0.82,
      z: h.z(3.45),
      pose: "helm",
      wheel: [0.58, 1.07, h.z(3.02), 0.15],
    },
    { x: -0.58, y: 0.82, z: h.z(3.45), pose: "sit" },
    { x: -0.4, y: 0.78, z: h.z(5.15), pose: "sit" },
    { x: 0.42, y: 0.78, z: h.z(5.15), pose: "sit" },
  ];
  return m;
}

/** Varnished mahogany runabout, a familiar sight on this lake. */
export function woodie(detail: number): Model {
  const m = model(7.4, 2.2, detail),
    s = m.body,
    wood = gloss(0x74300f, 1),
    dark = gloss(0x5a230b, 1),
    plank = gloss(0x8d4118, 1),
    leather = gloss(0xe0cfab, 0.35),
    sole = 0x5c2a14;
  const h = planingHull(s, {
    length: 7.4,
    beam: 2.2,
    bow: 0.98,
    stern: 0.66,
    draft: 0.42,
    shoulder: 0.36,
    crown: 0.13,
    side: wood,
    bottom: gloss(0x7c2a20, 0.5),
    deck: plank,
    rail: CHROME,
    cockpits: [
      { from: 2.75, to: 4.05, width: 1.62, floor: 0.2, inside: leather, sole },
      { from: 5.2, to: 6.25, width: 1.5, floor: 0.2, inside: leather, sole },
    ],
  });
  // Pale seams between the planks of the deck, and dark boards along the edges.
  if (detail >= DETAIL.usual) {
    const near = detail === DETAIL.near,
      lines = near
        ? [
            -0.7, -0.6, -0.5, -0.4, -0.3, -0.2, -0.1, 0.1, 0.2, 0.3, 0.4, 0.5,
            0.6, 0.7,
          ]
        : [-0.62, -0.46, -0.3, -0.14, 0.14, 0.3, 0.46, 0.62],
      steps = near ? 8 : 2,
      wide = near ? 0.004 : 0.008;
    for (const x of lines)
      for (const [from, to] of [
        [0.75 + Math.abs(x) * 1.2, 2.72],
        [4.1, 5.17],
        [6.3, 7.36],
      ]) {
        const y = (f: number) =>
            h.sheer(f) +
            0.13 * 0.3 * (1 - (x / Math.max(0.5, h.half(f) * 0.6)) ** 2) +
            0.005,
          row = Array.from({ length: steps + 1 }, (_, i): V3[] => {
            const f = lerp(to, from, i / steps);
            return [
              [x - wide, y(f), h.z(f)],
              [x + wide, y(f), h.z(f)],
            ];
          });
        if (to > from) s.skin(row, 0xe8cf9f);
      }
  }
  s.tube(
    h.stem.map(([x, y, z]) => [x, y, z - 0.012] as V3),
    0.026,
    CHROME,
    5,
  ); // cutwater
  windshield(m, h.z(2.62), h.sheer(2.65) + 0.03, 0.86, 0.32, CHROME, 0.3, 0.6);
  for (const [f, y, wide] of [
    [3.98, 0.62, 0.74],
    [6.2, 0.6, 0.69],
  ])
    lounge(
      s,
      [
        [-wide, 0, h.z(f)],
        [wide, 0, h.z(f)],
      ],
      {
        y,
        floor: 0.2,
        deep: 0.5,
        back: 0.36,
        paint: leather,
        base: dark,
        every: 0.16,
      },
    );
  dash(s, [0, 0.86, h.z(2.86)], 1.5, dark, 0x2a1a10);
  wheel(s, [0.42, 0.98, h.z(3.15)], 0.19);
  s.mirrored((k) => {
    s.ball(
      [k * 0.45, h.sheer(1.4) + 0.035, h.z(1.4)],
      [0.05, 0.05, 0.12],
      CHROME,
      6,
      4,
    );
    cleat(s, k * 0.5, h.sheer(6.9) + 0.02, h.z(7.05));
    if (detail === DETAIL.near)
      for (let i = 0; i < 5; i++)
        s.box(
          [k * 0.36, h.sheer(4.6) + 0.045, h.z(4.35 + i * 0.12)],
          [0.3, 0.014, 0.045],
          CHROME,
        ); // vents over the engine
  });
  cleat(s, 0, h.sheer(0.9) + 0.03, h.z(0.95));
  m.seats = [
    {
      x: 0.42,
      y: 0.62,
      z: h.z(3.72),
      pose: "helm",
      wheel: [0.42, 1.0, h.z(3.15), 0.16],
    },
    { x: -0.35, y: 0.62, z: h.z(3.72), pose: "sit" },
    { x: 0.3, y: 0.6, z: h.z(5.95), pose: "sit" },
    { x: -0.35, y: 0.6, z: h.z(5.95), pose: "sit" },
  ];
  return m;
}

/** Low aluminum fishing boat. */
export function fishingBoat(detail: number): Model {
  const m = model(5.1, 1.95, detail),
    s = m.body,
    grip = 0x565f58,
    cushion = 0x2c3a3f;
  const h = planingHull(s, {
    length: 5.1,
    beam: 1.95,
    bow: 0.68,
    stern: 0.52,
    draft: 0.24,
    shoulder: 0.55,
    crown: 0.02,
    side: gloss(0x59685c, 0.4),
    stripe: gloss(0xc7ccc8, 0.7),
    bottom: 0x9ba3a2,
    deck: 0x7f8a80,
    rail: STEEL,
    cockpits: [
      {
        from: 1.55,
        to: 3.9,
        width: 1.55,
        floor: 0.12,
        inside: 0x6e7a70,
        sole: grip,
      },
    ],
  });
  for (const [f, yaw] of [
    [1.1, 0],
    [2.7, 0.3],
    [4.2, 2.2],
  ]) {
    chair(s, [0, 0.95, h.z(f)], cushion, 0x3d4d53, {
      yaw,
      wide: 0.46,
      floor: f === 2.7 ? 0.12 : 0.55,
      back: 0.4,
    });
  }
  outboard(s, 2.6, 0.3, RUBBER);
  // Boxes of tackle, a net, a motor at the bow for going slowly, and rods.
  s.soft([0.5, 0.24, h.z(3.4)], [0.36, 0.22, 0.5], 0x8a2f27, 0.03)
    .soft([-0.52, 0.22, h.z(1.95)], [0.32, 0.2, 0.42], 0xe5e2d8, 0.04)
    .tube(
      [
        [0.18, 0.72, h.z(0.75)],
        [0.22, 0.78, h.z(1.5)],
      ],
      0.028,
      DARK,
      5,
    )
    .soft([0.16, 0.76, h.z(0.62)], [0.14, 0.14, 0.26], DARK, 0.05);
  s.mirrored((k) => cleat(s, k * 0.8, h.sheer(3.9) + 0.01, h.z(4.05)));
  for (const [x, z, y] of [
    [0.8, -0.5, 1.5],
    [0.85, 1.2, 1.35],
    [-0.82, 1.35, 1.42],
  ])
    s.tube(
      bend(
        [
          [x * 0.7, 0.5, z],
          [x * 2.2, y, z - 0.3],
          [x * 3.3, y + 0.12, z - 0.45],
        ],
        s.pick(1, 1, 4, 8),
      ),
      (t) => (0.012 - 0.0095 * t) * s.pick(1, 1, 1, 0.75),
      0x54483c,
      3,
      false,
    );
  m.seats = [
    { x: 0, y: 0.95, z: h.z(1.1), pose: "sit" },
    { x: 0, y: 0.95, z: h.z(4.2), yaw: 2.2, pose: "sit" },
  ];
  return m;
}

/** A floating living room, for a slow evening with everyone. */
export function pontoon(detail: number): Model {
  const m = model(7.6, 2.6, detail),
    s = m.body,
    seat = 0xe3dccb,
    accent = 0x8b7f6c,
    L = 7.6,
    near = detail === DETAIL.near,
    panel = tinted(0.5);
  if (detail === DETAIL.far) {
    s.box([0, 0.2, 0.2], [2.3, 0.6, L - 0.5], STEEL)
      .box([0, 0.56, 0], [2.6, 0.14, L], 0xcfd3d2, 0x9c917c)
      .box([0, 0.96, 0.35], [2.5, 0.66, 5.5], panel, seat);
  }
  s.mirrored((k) => {
    if (detail === DETAIL.far) return;
    // A long float whose nose bends up.
    const n = s.pick(2, 3, 4, 9),
      nose = Array.from({ length: n }, (_, i) => (i + 1) / n),
      around = [
        0.32,
        0.32,
        ...nose.map((u) => 0.32 * Math.sqrt(1 - 0.98 * u ** 2.4)),
      ],
      way: V3[] = [
        [k * 0.92, 0.12, L / 2 - 0.05],
        [k * 0.92, 0.12, -L / 2 + 1.1],
        ...nose.map(
          (u): V3 => [k * 0.92, 0.12 + 0.22 * u * u, -L / 2 + 1.1 - 1.05 * u],
        ),
      ];
    if (detail <= DETAIL.small)
      s.box([k * 0.92, 0.16, 0.2], [0.6, 0.6, L - 0.6], STEEL);
    else
      s.tube(
        way,
        (t) => around[Math.round(t * (way.length - 1))],
        gloss(0xb9c0c4, 0.7),
        s.pick(5, 6, 10, 18),
      );
    // What holds the deck up.
    if (near)
      for (let z = -3; z <= 3.4; z += 0.8)
        s.box([k * 0.92, 0.46, z], [0.34, 0.12, 0.06], STEEL);
  });
  // The deck, with a rim of metal.
  const rim = (inset: number): V3[] => {
    const a = 1.3 - inset,
      b = L / 2 - inset,
      r = 0.28;
    return [
      [a, 0.57, b],
      [a, 0.57, -b + r],
      [a - r * 0.3, 0.57, -b + r * 0.3],
      [a - r, 0.57, -b],
      [-a + r, 0.57, -b],
      [-a + r * 0.3, 0.57, -b + r * 0.3],
      [-a, 0.57, -b + r],
      [-a, 0.57, b],
    ];
  };
  if (detail === DETAIL.small)
    s.box([0, 0.56, 0], [2.6, 0.14, L], 0xcfd3d2, 0x9c917c);
  else if (detail > DETAIL.small) {
    s.fan(
      rim(0.03).map(([x, , z]) => [x, 0.63, z] as V3),
      0x9c917c,
    ).fan(
      rim(0.03)
        .map(([x, , z]) => [x, 0.5, z] as V3)
        .reverse(),
      0x7d8488,
    );
    s.sweep(rim(0.02), s.outline(0.05, 0.14, 0.02), gloss(0xcfd3d2, 0.7), {
      round: true,
    });
    if (near)
      for (let x = -1.2; x <= 1.2; x += 0.12)
        s.box([x, 0.6315, 0], [0.008, 0.002, L - 0.3], 0x5f5747);
  }
  // Fences with round corners: a gate at the front, and one beside the engine.
  const corner = s.pick(1, 1, 3, 6),
    fence = (points: V3[]) => {
      if (detail === DETAIL.far) return;
      const way = points.length > 2 ? bend(points, corner) : points,
        band = (y: number, high: number, paint: Paint, thick = 0.035) =>
          s.sweep(way, s.outline(thick, high, 0.01, 0, y), paint);
      if (detail <= DETAIL.small) band(0.98, 0.62, panel);
      else {
        band(0.92, 0.46, panel);
        band(1.2, 0.09, gloss(0xd9dcdc, 0.7), 0.03);
      }
      for (const [y, r] of [
        [1.3, 0.024],
        [0.67, 0.018],
      ])
        s.tube(
          way.map(([x, , z]) => [x, y, z] as V3),
          r,
          CHROME,
          5,
        );
      if (near)
        way.forEach(([x, , z], i) => {
          if (i % corner === 0 || way.length < 4)
            s.tube(
              [
                [x, 0.63, z],
                [x, 1.3, z],
              ],
              0.02,
              CHROME,
              6,
              false,
            );
        });
    };
  s.mirrored((k) => {
    const way: V3[] = [
      [k * 1.25, 0, 3.1],
      [k * 1.25, 0, 1.6],
      [k * 1.25, 0, 0.1],
      [k * 1.25, 0, -1.2],
      [k * 1.25, 0, -2.2],
      [k * 1.12, 0, -2.42],
      [k * 0.4, 0, -2.44],
    ];
    fence(k > 0 ? way : [...way].reverse());
    // The two lounges at the front.
    const sofa: V3[] = [
      [k * 1.05, 0, -0.42],
      [k * 1.05, 0, -1.2],
      [k * 1.04, 0, -1.9],
      [k * 0.88, 0, -2.16],
      [k * 0.42, 0, -2.2],
    ];
    lounge(s, k > 0 ? sofa : [...sofa].reverse(), {
      y: 1.08,
      floor: 0.64,
      deep: 0.55,
      back: 0.34,
      paint: seat,
      accent,
      base: 0xcfc8b8,
    });
    cleat(s, k * 1.12, 0.64, -3.5);
    cleat(s, k * 1.12, 0.64, 3.5);
  });
  fence([
    [-1.25, 0, 3.12],
    [-0.62, 0, 3.12],
    [-0.02, 0, 3.12],
  ]);
  lounge(
    s,
    [
      [-1.05, 0, 0.95],
      [-1.05, 0, 1.8],
      [-1.04, 0, 2.6],
      [-0.88, 0, 2.88],
      [-0.1, 0, 2.92],
    ],
    {
      y: 1.08,
      floor: 0.64,
      deep: 0.55,
      back: 0.34,
      paint: seat,
      accent,
      base: 0xcfc8b8,
    },
  );
  // Where it is steered from.
  if (detail === DETAIL.small)
    s.box([0.6, 1.05, 0.6], [0.7, 0.86, 0.45], 0xd9d4c8);
  else if (detail > DETAIL.small) {
    s.loft(
      [
        s.round(0.62, 0.64, 0.6, 0.74, 0.46, 0.08),
        s.round(0.62, 1.2, 0.58, 0.74, 0.46, 0.08),
        s.round(0.62, 1.42, 0.52, 0.7, 0.34, 0.08),
        s.round(0.62, 1.47, 0.5, 0.62, 0.26, 0.08),
      ],
      gloss(0xd9d4c8, 0.5),
    );
    dash(s, [0.62, 1.3, 0.66], 0.64, 0x4a4f50);
    m.glass.skin(
      [
        [
          [0.28, 1.46, 0.42],
          [0.62, 1.46, 0.36],
          [0.96, 1.46, 0.42],
        ],
        [
          [0.32, 1.66, 0.5],
          [0.62, 1.7, 0.45],
          [0.92, 1.66, 0.5],
        ],
      ],
      gloss(0xffffff, 1),
    );
  }
  wheel(s, [0.6, 1.5, 0.95]);
  chair(s, [0.6, 1.0, 1.35], seat, accent, { floor: 0.64, wide: 0.6 });
  if (detail >= DETAIL.usual) {
    // A table with something to drink.
    s.tube(
      [
        [-0.1, 0.63, -1.35],
        [-0.1, 1.16, -1.35],
      ],
      0.035,
      CHROME,
      6,
      false,
    ).loft(
      [
        s.round(-0.1, 1.16, -1.35, 0.62, 0.46, 0.12),
        s.round(-0.1, 1.19, -1.35, 0.64, 0.48, 0.12),
      ],
      gloss(0x7a5b3c, 0.6),
    );
    for (const [x, z, paint] of [
      [-0.26, -1.42, 0xb23a2e],
      [0.02, -1.24, 0xe8e6dd],
      [0.06, -1.46, 0x2f6fb3],
    ])
      s.tube(
        [
          [x, 1.19, z],
          [x, 1.3, z],
        ],
        0.032,
        paint,
        7,
      );
    s.soft([0.95, 0.8, 2.6], [0.4, 0.34, 0.62], gloss(0x3f6f8f, 0.4), 0.05) // cooler
      .soft([0.95, 0.985, 2.6], [0.42, 0.05, 0.64], gloss(WHITE, 0.4), 0.02);
  }
  bimini(s, {
    half: 1.22,
    foot: [1.27, 1.3, 1.5],
    hoops: [
      [2.86, 0.05],
      [2.94, 1.05],
      [2.94, 2.0],
      [2.84, 3.05],
    ],
    cloth: tinted(0.05),
    arch: 0.16,
  });
  outboard(s, L / 2, 0.42, gloss(0xe8e8e4, 0.8), 0, 0x9aa2a6);
  if (near)
    // The ladder, folded up.
    for (const x of [0.78, 1.12])
      s.tube(
        [
          [x, 0.62, 3.78],
          [x, 0.7, 3.9],
          [x, 1.24, 3.86],
        ],
        0.016,
        CHROME,
        6,
      );
  m.seats = [
    { x: 0.6, y: 1.0, z: 1.35, pose: "helm", wheel: [0.6, 1.53, 0.93, 0.15] },
    { x: -0.88, y: 1.08, z: -1.7, yaw: -Math.PI / 2, pose: "sit" },
    { x: -0.88, y: 1.08, z: -0.9, yaw: -Math.PI / 2, pose: "sit" },
    { x: 0.88, y: 1.08, z: -1.4, yaw: Math.PI / 2, pose: "sit" },
    { x: -0.88, y: 1.08, z: 1.8, yaw: -Math.PI / 2, pose: "sit" },
    { x: 0.1, y: 0.63, z: -3.1, pose: "stand" },
  ];
  return m;
}

/** A jet ski for two: a hood that swells up to the bars, and a long saddle between two footwells. */
export function jetSki(detail: number): Model {
  const m = model(3.2, 1.2, detail),
    s = m.body,
    n = s.pick(1, 1, 2, 4),
    paint = tinted(0.9),
    black = gloss(0x23282c, 0.35);
  planingHull(s, {
    length: 3.2,
    beam: 1.2,
    bow: 0.6,
    stern: 0.36,
    draft: 0.2,
    shoulder: 0.45,
    full: 0.8,
    crown: 0.1,
    side: gloss(WHITE, 0.85),
    bottom: gloss(0x2b3034, 0.6),
    deck: paint,
    stripe: paint,
    pin: black,
    rail: black,
    cockpits: [],
  });
  // The hood, from the bars forward.
  arched(
    s,
    arches(
      [
        [-0.28, 0.27, 0.46, 0.98, 2.6],
        [-0.46, 0.33, 0.46, 1.03, 2.5],
        [-0.72, 0.37, 0.46, 0.96, 2.3],
        [-1.05, 0.31, 0.48, 0.8, 2.1],
        [-1.36, 0.16, 0.52, 0.66, 2],
      ],
      n,
    ),
    (i, j) => {
      const across = s.pick(2, 4, 6, 12);
      return detail === DETAIL.near &&
        i > 4 &&
        i < 12 &&
        (j === 3 || j === across - 4)
        ? black
        : paint;
    },
  );
  // The saddle: a little higher for the one behind.
  arched(
    s,
    arches(
      [
        [1.34, 0.14, 0.5, 0.78, 2.6],
        [1.18, 0.19, 0.48, 0.92, 2.7],
        [0.72, 0.2, 0.48, 0.93, 2.7],
        [0.52, 0.19, 0.48, 0.88, 2.7],
        [0.12, 0.17, 0.48, 0.88, 2.7],
        [-0.28, 0.16, 0.48, 0.93, 2.6],
      ],
      n,
    ),
    black,
  );
  arched(
    s,
    [
      [1.36, 0.24, 0.42, 0.6, 3],
      [-0.2, 0.27, 0.42, 0.64, 3],
    ],
    paint,
  );
  s.mirrored((k) => {
    s.soft([k * 0.4, 0.47, 0.45], [0.24, 0.05, 1.5], 0x3b4246, 0.02);
    // Grips, a mirror and a rubbing edge.
    s.tube(
      bend(
        [
          [0, 1.07, -0.46],
          [k * 0.18, 1.1, -0.42],
          [k * 0.38, 1.13, -0.36],
        ],
        n,
      ),
      0.018,
      black,
      6,
    ).tube(
      [
        [k * 0.25, 1.115, -0.4],
        [k * 0.4, 1.135, -0.355],
      ],
      0.026,
      RUBBER,
      7,
    );
    if (detail >= DETAIL.usual)
      s.soft([k * 0.34, 0.97, -0.72], [0.16, 0.1, 0.06], paint, 0.03).tube(
        [
          [k * 0.2, 0.86, -0.74],
          [k * 0.32, 0.95, -0.73],
        ],
        0.02,
        black,
        5,
      );
  });
  s.soft([0, 1.05, -0.47], [0.2, 0.09, 0.16], black, 0.04)
    .soft([0, 0.36, 1.66], [0.82, 0.05, 0.3], 0x3b4246, 0.02)
    .tube(
      [
        [-0.15, 0.95, 1.22],
        [0, 1.02, 1.3],
        [0.15, 0.95, 1.22],
      ],
      0.016,
      black,
      6,
    );
  m.seats = [
    { x: 0, y: 0.92, z: 0.28, pose: "helm", wheel: [0, 1.13, -0.37, 0.31] },
    { x: 0, y: 0.92, z: 0.82, pose: "sit" },
  ];
  return m;
}

// ---- Paddled craft and floats

/** Kayaks (sit-in) and canoes: pointed at both ends. */
export function paddled(detail: number, kind: "kayak" | "canoe"): Model {
  const canoe = kind === "canoe",
    L = canoe ? 5.0 : 4.2,
    B = canoe ? 0.9 : 0.66,
    m = model(L, B, detail),
    s = m.body,
    high = canoe ? 0.36 : 0.24,
    n = s.pick(4, 6, 12, 24),
    k = s.pick(1, 2, 3, 6),
    slices = Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * 2 - 1,
        u = Math.abs(t);
      return {
        z: (-t * L) / 2,
        half: (B / 2) * Math.max(0.02, 1 - u ** 2.2),
        edge: high + u ** 3 * (canoe ? 0.3 : 0.14),
        keel: -0.1 + u ** 4 * (high + (canoe ? 0.18 : 0.08)),
      };
    }),
    /** From the starboard edge under the boat to the other one. */
    shell = (inset: number) =>
      slices.map(({ z, half, edge, keel }) =>
        Array.from({ length: 2 * k + 1 }, (_, j): V3 => {
          const a = (Math.PI * j) / (2 * k),
            low = keel + inset;
          return [
            half *
              (1 - inset * 2) *
              Math.sign(Math.cos(a)) *
              Math.abs(Math.cos(a)) ** 0.62,
            edge - (edge - low) * Math.sin(a) ** 0.85,
            z,
          ];
        }),
      ),
    paint = tinted(0.7);
  s.skin(shell(0), paint);
  if (canoe) {
    const wood = 0xb98a52;
    s.skin(
      shell(0.02).map((r) => [...r].reverse()),
      wood,
    );
    for (const k of [-1, 1])
      s.tube(
        slices.map(({ z, half, edge }): V3 => [k * half, edge, z]),
        0.018,
        0x7b5230,
        4,
      );
    for (const z of [-1.4, 1.4]) {
      s.soft([0, 0.3, z], [0.54, 0.035, 0.26], 0xc9a871, 0.015);
      if (detail === DETAIL.near)
        for (const e of [-0.14, 0.14])
          s.box([0, 0.3, z + e], [0.58, 0.04, 0.03], 0x7b5230);
    }
    s.box([0, 0.34, 0], [0.86, 0.03, 0.07], 0x7b5230);
    if (detail === DETAIL.near)
      // Ribs
      for (let i = 3; i < n - 2; i++) {
        const { z, half, edge, keel } = slices[i];
        s.tube(
          Array.from({ length: 9 }, (_, j): V3 => {
            const a = (Math.PI * j) / 8;
            return [
              half *
                0.93 *
                Math.sign(Math.cos(a)) *
                Math.abs(Math.cos(a)) ** 0.62,
              edge - (edge - keel - 0.034) * Math.sin(a) ** 0.85,
              z,
            ];
          }),
          0.009,
          0x9b6a35,
          4,
          false,
        );
      }
    m.seats = [
      { x: 0, y: 0.32, z: -1.4, pose: "sit" },
      { x: 0, y: 0.32, z: 1.4, pose: "sit" },
    ];
  } else {
    // The deck rises to a rim around the one who sits there.
    const hole = (z: number) => Math.abs(z) < 0.42;
    s.skin(
      slices.map(({ z, half, edge }) =>
        Array.from({ length: 2 * k + 1 }, (_, j): V3 => {
          const u = j / k - 1;
          return [u * half, edge + 0.075 * (1 - u * u), z];
        }),
      ),
      (i, j) =>
        detail > DETAIL.far &&
        hole((slices[i].z + slices[i + 1].z) / 2) &&
        Math.abs((j + 0.5) / k - 1) < 0.72
          ? DARK
          : paint,
    );
    if (detail >= DETAIL.small)
      s.sweep(
        Array.from({ length: s.pick(4, 8, 10, 22) }, (_, i): V3 => {
          const a = (i / s.pick(4, 8, 10, 22)) * Math.PI * 2;
          return [0.24 * Math.cos(a), 0.31, 0.02 + 0.42 * Math.sin(a)];
        }),
        s.outline(0.035, 0.05, 0.015),
        DARK,
        { round: true },
      );
    if (detail >= DETAIL.usual) {
      s.soft([0, 0.36, 0.42], [0.36, 0.3, 0.06], RUBBER, 0.025);
      for (const [z, r] of [
        [-1.25, 0.11],
        [1.2, 0.13],
      ])
        s.ball([0, 0.335, z], [r, 0.02, r * 1.3], DARK, 10, 3);
      for (const z of [-0.95, -0.75, 0.75])
        for (const k of [-1, 1])
          s.tube(
            [
              [k * 0.2, 0.31, z - 0.1],
              [0, 0.335, z],
              [-k * 0.2, 0.31, z + 0.1],
            ],
            0.005,
            0x111416,
            3,
            false,
          );
    }
    m.seats = [{ x: 0, y: 0.16, z: 0.12, pose: "sit" }];
  }
  return m;
}

export function paddleboard(detail: number): Model {
  const m = model(3.3, 0.8, detail),
    s = m.body,
    n = s.pick(8, 12, 18, 40),
    rim = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2,
        c = Math.cos(a),
        k = Math.sin(a);
      return [
        Math.sign(c) * Math.abs(c) ** 0.8 * 0.4,
        0,
        -Math.sign(k) * Math.abs(k) ** 0.8 * 1.65,
      ] as V3;
    }),
    lift = (y: number, f: number) =>
      rim.map(
        ([x, , z]) => [x * f, y + Math.max(0, -z - 1) * 0.12, z * f] as V3,
      );
  s.skin(
    s.pick(
      [lift(-0.03, 0.94), lift(0.1, 1)],
      [lift(-0.03, 0.94), lift(0.1, 1)],
      [lift(-0.03, 0.94), lift(0.06, 1), lift(0.1, 0.95)],
      [
        lift(-0.03, 0.92),
        lift(-0.01, 0.98),
        lift(0.035, 1),
        lift(0.075, 0.99),
        lift(0.1, 0.95),
      ],
    ),
    tinted(0.6),
    true,
  ).fan(lift(0.1, detail >= DETAIL.usual ? 0.95 : 1), gloss(WHITE, 0.5));
  s.box([0, 0.104, 0.35], [0.56, 0.008, 1.7], tinted(0.1));
  if (detail === DETAIL.near) {
    for (let z = -0.44; z < 1.2; z += 0.1)
      s.box([0, 0.109, z], [0.55, 0.002, 0.012], 0x6b6f70);
    for (const k of [-1, 1])
      s.tube(
        [
          [k * 0.17, 0.11, -1.05],
          [0, 0.125, -0.9],
          [-k * 0.17, 0.11, -0.72],
        ],
        0.005,
        0x111416,
        4,
        false,
      );
    s.box([0, -0.12, 1.35], [0.014, 0.2, 0.2], DARK);
  }
  m.seats = [{ x: 0, y: 0.11, z: 0.1, pose: "stand" }];
  return m;
}

/** One ski for both feet, with its front turned up. */
export function waterSki(detail: number): Model {
  const m = model(1.74, 0.17, detail),
    s = m.body,
    n = s.pick(6, 8, 14, 32),
    rim = Array.from({ length: n }, (_, i): V3 => {
      const a = (i / n) * Math.PI * 2,
        k = -Math.sin(a);
      return [
        Math.cos(a) * 0.085 * (k > 0 ? 1 - 0.35 * k : 1),
        0,
        Math.sign(k) * Math.abs(k) ** 0.7 * 0.87,
      ];
    }),
    lift = (y: number, f: number) =>
      rim.map(
        ([x, , z]): V3 => [x * f, y + 0.2 * clamp((-z - 0.4) / 0.47) ** 2, z],
      );
  s.skin(
    s.pick(
      [lift(0, 1), lift(0.03, 1)],
      [lift(0, 1), lift(0.03, 1)],
      [lift(0, 0.9), lift(0.012, 1), lift(0.03, 0.94)],
      [lift(0, 0.88), lift(0.008, 1), lift(0.022, 1), lift(0.03, 0.92)],
    ),
    tinted(0.8),
    true,
  ).fan(lift(0.03, s.pick(1, 1, 0.94, 0.92)), gloss(WHITE, 0.7));
  if (detail >= DETAIL.usual)
    for (const z of [-0.14, 0.2])
      s.soft([0, 0.06, z], [0.13, 0.07, 0.24], RUBBER, 0.03);
  m.seats = [{ x: 0, y: 0.03, z: 0, pose: "stand" }];
  return m;
}

/** Paddles. Kayak: two blades, held across. Canoe and board: one blade, hanging from the grip. */
export function paddle(
  detail: number,
  kind: "kayak" | "canoe" | "board",
): { body: Shape } {
  const s = new Shape(detail, 1),
    long = PADDLE[kind],
    shaft = kind === "canoe" ? 0xb07a3f : 0x2b3034,
    blade =
      kind === "canoe" ? 0x9b6531 : kind === "kayak" ? 0xf2b632 : 0xf4f3ee;
  if (kind === "kayak")
    s.tube(
      [
        [-long / 2, 0, 0],
        [long / 2, 0, 0],
      ],
      0.017,
      shaft,
      5,
    ).mirrored((k) =>
      s.ball([k * (long / 2), 0, 0], [0.24, 0.095, 0.014], blade, 8, 4),
    );
  else
    s.tube(
      [
        [0, 0, 0],
        [0, 0.25 - long, 0],
      ],
      0.017,
      shaft,
      5,
    )
      .tube(
        [
          [-0.06, 0, 0],
          [0.06, 0, 0],
        ],
        0.02,
        shaft,
        5,
      )
      .ball([0, 0.22 - long, 0], [0.1, 0.25, 0.014], blade, 8, 5);
  return { body: s };
}
export const PADDLE = { kayak: 2.1, canoe: 1.42, board: 2.02 } as const;

/** Round towable tube: riders lie on it and hold the handles. */
export function tube(detail: number, riders: 1 | 2 | 3 = 2): Model {
  const w = riders === 1 ? 0.75 : riders === 2 ? 1.0 : 1.3,
    m = model(1.9, w * 2, detail),
    s = m.body,
    rows: V3[][] = [];
  const n = s.pick(8, 12, 24, 40),
    around = s.pick(4, 5, 7, 14);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2,
      c = Math.cos(a),
      k = Math.sin(a),
      x = Math.sign(c) * Math.abs(c) ** 0.75,
      z = Math.sign(k) * Math.abs(k) ** 0.75;
    rows.push(
      Array.from({ length: around + 1 }, (_, j) => {
        const b = (j / around) * Math.PI * 2,
          r = 0.25;
        return [
          x * (w - r + Math.cos(b) * r),
          0.24 + Math.sin(b) * r,
          z * (0.95 - r + Math.cos(b) * r),
        ] as V3;
      }),
    );
  }
  s.skin(rows, (i) =>
    Math.floor((i / n) * 8) % 2 ? tinted(0.45) : gloss(WHITE, 0.45),
  );
  for (let i = 0; i < riders; i++)
    for (const k of [-1, 1])
      s.tube(
        [
          [(i - (riders - 1) / 2) * 0.66 + k * 0.2 - 0.07, 0.47, -0.58],
          [(i - (riders - 1) / 2) * 0.66 + k * 0.2, 0.57, -0.56],
          [(i - (riders - 1) / 2) * 0.66 + k * 0.2 + 0.07, 0.47, -0.58],
        ],
        0.02,
        DARK,
        4,
        false,
      );
  s.skin(
    [
      [-1, 0.3],
      [1, 0.3],
    ].map(
      ([z]) =>
        [
          [-w * 0.8, 0.28, z * -0.7],
          [0, 0.24, z * -0.72],
          [w * 0.8, 0.28, z * -0.7],
        ] as V3[],
    ),
    tinted(0.2),
  );
  m.seats = Array.from({ length: riders }, (_, i) => ({
    x: (i - (riders - 1) / 2) * 0.66,
    y: 0.42,
    z: 0.3,
  }));
  return m;
}

export function swimRaft(detail: number): Model {
  const m = model(3, 3, detail),
    s = m.body,
    near = detail === DETAIL.near,
    blue = gloss(0x47708f, 0.4);
  // Two plastic floats with ribs, under a frame and planks with gaps between them.
  s.mirrored((k) => {
    s.tube(
      [
        [k * 1.05, 0.02, -1.4],
        [k * 1.05, 0.02, 1.4],
      ],
      0.26,
      blue,
      s.pick(3, 3, 8, 14),
    );
    if (near)
      for (const z of [-1.05, -0.35, 0.35, 1.05])
        s.tube(
          [
            [k * 1.05, 0.02, z - 0.05],
            [k * 1.05, 0.02, z + 0.05],
          ],
          0.275,
          blue,
          14,
        );
  });
  s.box([0, 0.35, 0], [2.96, 0.12, 2.96], 0xe9e6dc, 0x9b978a);
  for (let i = 0; i < 9; i++)
    if (detail >= DETAIL.usual)
      s.sweep(
        [
          [-1.5, 0.42, -1.34 + i * 0.335],
          [1.5, 0.42, -1.34 + i * 0.335],
        ],
        s.outline(0.31, 0.04, 0.014),
        i % 4 === 1 ? 0xeeeae0 : 0xf3f0e6,
      );
  s.mirrored((k) =>
    s.tube(
      bend(
        [
          [k * 0.24, -0.5, 1.56],
          [k * 0.24, 0.9, 1.56],
          [k * 0.24, 1.2, 1.44],
          [k * 0.24, 1.14, 1.22],
          [k * 0.24, 0.42, 1.18],
        ],
        s.pick(1, 1, 2, 5),
      ),
      0.024,
      CHROME,
      6,
    ),
  );
  for (const y of [-0.35, -0.1, 0.18])
    s.box([0, y, 1.56], [0.48, 0.03, 0.07], STEEL);
  if (near)
    for (const x of [-1.38, 1.38])
      for (const z of [-1.3, 1.3]) cleat(s, x, 0.44, z, Math.PI / 2);
  return m;
}

export function buoy(
  detail: number,
  kind: "mark" | "nowake" | "mooring",
): Shape {
  const s = new Shape(detail, kind === "mark" ? 1 : 0.4),
    orange = 0xf26a1b;
  /** Rounds stacked up: [height, radius]. */
  const turned = (
    rounds: [number, number][],
    paint: Paint | ((row: number) => Paint),
    around: number,
  ) =>
    s.skin(
      rounds.map(([y, r]) =>
        Array.from({ length: around }, (_, i): V3 => {
          const a = (-i / around) * 2 * Math.PI;
          return [r * Math.cos(a), y, r * Math.sin(a)];
        }),
      ),
      paint,
      true,
    );
  if (kind === "mark") {
    // The kind that a race goes around: full of air, with a strap around its waist and a handle on top.
    turned(
      [
        [-0.3, 0.42],
        [-0.12, 0.54],
        [0.1, 0.59],
        [0.7, 0.58],
        [0.78, 0.58],
        [1.3, 0.54],
        [1.48, 0.48],
        [1.58, 0.36],
        [1.62, 0.18],
        [1.63, 0.001],
      ],
      (row) => gloss(row === 3 ? WHITE : orange, 0.45),
      s.pick(5, 7, 12, 24),
    );
    s.tube(
      bend(
        [
          [-0.13, 1.6, 0],
          [-0.08, 1.7, 0],
          [0.08, 1.7, 0],
          [0.13, 1.6, 0],
        ],
        3,
      ),
      0.018,
      RUBBER,
      5,
    );
  } else if (kind === "nowake") {
    turned(
      [
        [-0.4, 0.14],
        [0.3, 0.142],
        [0.4, 0.142],
        [0.95, 0.142],
        [1.05, 0.142],
        [1.24, 0.138],
        [1.3, 0.1],
        [1.32, 0.001],
      ],
      (row) => gloss(row === 1 || row === 3 ? orange : WHITE, 0.35),
      s.pick(5, 6, 12, 20),
    );
    // The orange circle that means "slow down", on three sides.
    const n = s.pick(0, 0, 10, 24);
    for (const side of [0, 2.1, 4.2]) {
      const on = (r: number, a: number): V3 => {
        const turn = side - (r * Math.sin(a)) / 0.145;
        return [
          0.145 * Math.cos(turn),
          0.675 + r * Math.cos(a),
          0.145 * Math.sin(turn),
        ];
      };
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI,
          b = ((i + 1) / n) * 2 * Math.PI;
        s.quad(on(0.115, a), on(0.09, a), on(0.09, b), on(0.115, b), orange);
      }
    }
  } else float(s, [0, 0.12, 0]);
  return s;
}

// ---- Things to float on

/** An inflatable ring, big enough to sit in. */
export function ring(
  detail: number,
  width = 0.56,
  thick = 0.16,
  paint: Paint = tinted(0.5),
  /** Of its 14 parts, how many follow each other in one color. */
  every = 3,
): Shape {
  const s = new Shape(detail, width),
    n = s.pick(8, 10, 14, 28),
    around = s.pick(4, 5, 7, 14),
    rows = Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return Array.from({ length: around + 1 }, (_, j) => {
        const b = (j / around) * Math.PI * 2;
        return [
          Math.cos(a) * (width + Math.cos(b) * thick),
          thick * 0.75 + Math.sin(b) * thick,
          Math.sin(a) * (width + Math.cos(b) * thick),
        ] as V3;
      });
    });
  return s.skin(rows, (i) =>
    Math.floor((14 * i) / n / every) % 2 ? gloss(WHITE, 0.5) : paint,
  );
}

export function flamingo(detail: number): Shape {
  const pink = gloss(0xf26d9a, 0.5),
    pale = gloss(0xf9a9c4, 0.5),
    s = ring(detail, 0.62, 0.22, pink, 99),
    sides = s.pick(3, 4, 8, 14);
  // Its neck, a round head with a hooked beak, wings along the ring and a tail.
  s.tube(
    bend(
      [
        [0, 0.2, -0.7],
        [0, 0.52, -0.93],
        [0, 0.86, -0.98],
        [0, 1.14, -0.88],
        [0, 1.25, -0.7],
        [0, 1.2, -0.58],
      ],
      s.pick(1, 1, 2, 5),
    ),
    (t) => 0.15 - 0.055 * smooth(0, 0.6, t),
    pink,
    sides,
  )
    .ball([0, 1.2, -0.64], [0.125, 0.125, 0.16], pink, 10, 7)
    .tube(
      [
        [0, 1.19, -0.76],
        [0, 1.15, -0.87],
        [0, 1.08, -0.94],
      ],
      (t) => 0.072 - 0.022 * t,
      gloss(0xfbe3d6, 0.5),
      sides,
    )
    .tube(
      [
        [0, 1.09, -0.93],
        [0, 1.02, -0.96],
        [0, 0.95, -0.94],
      ],
      (t) => 0.052 - 0.04 * t,
      0x2b2320,
      sides,
    );
  s.mirrored((k) => {
    s.ball([k * 0.105, 1.24, -0.7], 0.024, 0x1c1a1a, 6, 4);
    for (const [z, y, long, paint] of [
      [0.02, 0.32, 0.4, pink],
      [0.2, 0.36, 0.3, pale],
    ] as const)
      s.at({ x: k * 0.78, y, z, roll: k * -0.35, pitch: -0.2 }, () =>
        s.ball([0, 0, 0], [0.075, 0.17, long], paint, 10, 6),
      );
  });
  for (const [x, y, paint] of [
    [-0.09, 0.42, pale],
    [0.09, 0.42, pale],
    [0, 0.5, pink],
  ] as const)
    s.at({ x, y, z: 0.86, pitch: -0.75 }, () =>
      s.ball([0, 0, 0], [0.09, 0.22, 0.07], paint, 8, 6),
    );
  return s;
}

/** An air mattress: tubes side by side, with a pillow and two arms to lean on. */
export function lounger(detail: number): Shape {
  const s = new Shape(detail, 0.9),
    c = tinted(0.5),
    white = gloss(WHITE, 0.5);
  if (detail <= DETAIL.small)
    return s
      .box([0, 0.08, 0.1], [0.76, 0.17, 1.74], c)
      .box([0, 0.17, -0.88], [0.72, 0.2, 0.26], c);
  /** A tube across, with ends like a sausage. */
  const tube = (
    y: number,
    z: number,
    long: number,
    r: number,
    paint: Paint,
  ) => {
    const n = s.pick(1, 1, 2, 4),
      path = Array.from({ length: 2 * n + 2 }, (_, i): [number, number] => {
        const k = i <= n ? n - i : i - n - 1,
          a = ((k / n) * Math.PI) / 2,
          x = long / 2 - r + r * Math.sin(a);
        return [i <= n ? -x : x, Math.max(0.05, Math.cos(a))];
      });
    s.tube(
      path.map(([x]): V3 => [x, y, z]),
      (t) => r * path[Math.round(t * (path.length - 1))][1],
      paint,
      s.pick(3, 3, 7, 12),
    );
  };
  for (let i = 0; i < 9; i++)
    tube(0.075, -0.66 + i * 0.185, 0.8, 0.102, i % 2 ? white : c);
  tube(0.17, -0.87, 0.76, 0.14, c);
  s.mirrored((k) =>
    s.at({ x: k * 0.42, y: 0.16, z: -0.12, yaw: Math.PI / 2 }, () =>
      tube(0, 0, 0.92, 0.09, white),
    ),
  );
  return s;
}

/** A floating foam mat, long enough for a few people, with round corners. */
export function mat(detail: number): Shape {
  const s = new Shape(detail, 2.7),
    n = s.pick(1, 3, 10, 22),
    half = 0.92,
    long = 2.7,
    corner = 0.28,
    z = Array.from({ length: n + 1 }, (_, i) => {
      const u = (2 * i) / n - 1;
      return long * Math.sign(u) * Math.abs(u) ** 0.8;
    }),
    row = (z: number, inset: number, up: number): V3[] => {
      const past = Math.max(0, Math.abs(z) - long + corner),
        x =
          half - corner + Math.sqrt(corner ** 2 - Math.min(corner, past) ** 2),
        y = 0.05 + 0.018 * Math.sin(z * 2.8) + up;
      return [-1, -0.5, 0, 0.5, 1].map((k) => [
        k * (x - inset),
        y + 0.012 * (1 - k * k),
        clamp(z, -long + inset, long - inset),
      ]);
    },
    top = z.map((v) => row(v, 0.012, 0)),
    edge = z.map((v) => row(v, 0, -0.012)),
    low = z.map((v) => row(v, 0, -0.05)),
    yellow = gloss(0xf4b92e, 0.2),
    blue = gloss(0x2b7fb8, 0.2);
  s.skin([...top].reverse(), yellow);
  /** All around, from one height to the next one below it. */
  const side = (a: V3[][], b: V3[][], paint: Paint) => {
    const around = (r: V3[][]) => [
      ...r.map((p) => p[4]),
      ...[...r[n]].reverse(),
      ...[...r].reverse().map((p) => p[0]),
      ...r[0],
    ];
    s.skin([around(a), around(b)], paint);
  };
  side(top, edge, yellow);
  side(edge, low, blue);
  if (detail === DETAIL.near)
    for (const v of [-2.35, 2.35])
      s.tube(
        [-0.6, -0.2, 0.2, 0.6].map((x): V3 => [x, row(v, 0, 0.012)[2][1], v]),
        0.014,
        RUBBER,
        5,
      );
  return s;
}

// ---- Boats in their slips. There are hundreds. Each takes its color from the aerial photo. The pontoon boats among them are the same as those that sail.

/** A runabout under its fitted cover. */
export function coveredBoat(detail: number): Model {
  const m = model(6.4, 2.45, detail),
    s = m.body,
    near = detail === DETAIL.near;
  planingHull(s, {
    length: 6.4,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.3,
    full: 0.62,
    side: gloss(WHITE, 0.7),
    stripe: tinted(0.7),
    pin: tinted(0.7, 0x8a8a8a),
    rail: 0x30373b,
    bottom: gloss(0xe2e2dc, 0.5),
    deck: gloss(WHITE, 0.6),
    cockpits: [],
  });
  // Two poles hold the cloth up, and between them it hangs a little.
  const cover: Arch[] =
    detail === DETAIL.far
      ? [
          [3.05, 0.95, 0.82, 1.02],
          [0, 1.2, 0.84, 1.6],
          [-2.7, 0.35, 0.92, 1.06],
        ]
      : [
          [3.12, 1.02, 0.8, 0.98, 3],
          [2.5, 1.18, 0.8, 1.12, 2.6],
          [1.2, 1.24, 0.82, 1.32, 2.2],
          [0.1, 1.25, 0.84, 1.66, 1.9],
          [-0.6, 1.2, 0.86, 1.6, 2],
          [-1.3, 1.04, 0.88, 1.3, 2.2],
          [-2.0, 0.76, 0.92, 1.16, 2.2],
          [-2.75, 0.3, 0.96, 1.06, 2],
        ];
  arched(s, near ? arches(cover, 3) : cover, tinted(0.05), {
    ends: false,
    across: s.pick(2, 4, 4, 16),
  });
  if (near) {
    // Straps that keep it down.
    for (const z of [2.1, 0.6, -0.9])
      s.mirrored((k) =>
        s.box([k * 1.225, 0.62, z], [0.012, 0.44, 0.035], RUBBER),
      );
    s.mirrored((k) => cleat(s, k * 0.78, 1.0, -2.1));
  }
  outboard(s, 3.24, 0.45, DARK);
  return m;
}

/** An open runabout. */
export function openBoat(detail: number): Model {
  const m = model(6.4, 2.45, detail),
    s = m.body,
    seat = 0xe9e3d6,
    accent = 0xb9ae98;
  const h = planingHull(s, {
    length: 6.4,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.3,
    full: 0.62,
    side: gloss(WHITE, 0.7),
    stripe: tinted(0.7),
    pin: tinted(0.7, 0x8a8a8a),
    rail: 0x30373b,
    bottom: gloss(0xe2e2dc, 0.5),
    deck: gloss(WHITE, 0.6),
    cockpits: [
      {
        from: 2.3,
        to: 5.6,
        width: 1.95,
        floor: 0.34,
        inside: seat,
        sole: 0xa79d8b,
      },
    ],
  });
  if (detail >= DETAIL.usual) {
    windshield(m, h.z(2.3), h.sheer(2.4), 1.06, 0.42, CHROME, 0.95);
    dash(s, [0.55, 0.9, h.z(2.66)], 0.7, 0x4a5257);
    s.soft([-0.55, 0.88, h.z(2.66)], [0.66, 0.3, 0.3], 0x4a5257, 0.06);
    wheel(s, [0.55, 1.03, h.z(2.95)]);
    for (const x of [-0.55, 0.55])
      chair(s, [x, 0.82, h.z(3.45)], seat, accent, { floor: 0.34 });
    lounge(
      s,
      [
        [-0.9, 0, h.z(4.7)],
        [-0.88, 0, h.z(5.2)],
        [-0.66, 0, h.z(5.5)],
        [0.66, 0, h.z(5.5)],
        [0.88, 0, h.z(5.2)],
        [0.9, 0, h.z(4.7)],
      ],
      { y: 0.8, floor: 0.34, deep: 0.5, back: 0.32, paint: seat, accent },
    );
    s.mirrored((k) => {
      cleat(s, k * 0.8, h.sheer(1.6), h.z(1.6));
      cleat(s, k * 1.1, h.sheer(6), h.z(6));
    });
  } else {
    const y = h.sheer(2.4);
    s.skin(
      [
        [
          [-1.06, y, h.z(2.8)],
          [0, y, h.z(2.35)],
          [1.06, y, h.z(2.8)],
        ],
        [
          [-0.95, y + 0.4, h.z(3)],
          [0, y + 0.42, h.z(2.55)],
          [0.95, y + 0.4, h.z(3)],
        ],
      ],
      gloss(0x3b4c55, 0.9),
    )
      .box([0, 0.7, h.z(5.2)], [1.8, 0.62, 0.62], seat)
      .box([0, 0.78, h.z(3.6)], [1.6, 0.7, 0.4], seat);
  }
  outboard(s, 3.24, 0.45, DARK);
  return m;
}
