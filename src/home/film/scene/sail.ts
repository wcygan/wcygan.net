/** Boats with sails: flat racing scows, and the small cruisers on their moorings. The sails themselves are cloth, see cloth.ts. */
import {
  CHROME,
  DARK,
  RUBBER,
  STEEL,
  TEAK,
  WHITE,
  arched,
  arches,
  cleat,
  close,
  float,
  model,
  type Model,
} from "./hull";
import {
  DETAIL,
  bend,
  clamp,
  gloss,
  lerp,
  smooth,
  tinted,
  type Shape,
  type V3,
} from "./kit";

export interface Rig {
  mast: number;
  /** How far the mast leans back for each metre up. */
  rake: number;
  /** Height of the deck, and of the boom above it. */
  free: number;
  boom: number;
  foot: number;
  z: number;
  jib: number;
  jibHigh: number;
  kite: number;
  bowsprit: number;
  roach: number;
}
export type ScowClass = "A" | "E" | "C";
/** Height of a scow's deck, by its length. */
const low = (length: number) => 0.05 * length ** 0.95;
export const SCOWS: Record<
  ScowClass,
  { length: number; beam: number; crew: number; rig: Rig }
> = {
  A: {
    length: 11.58,
    beam: 2.51,
    crew: 6,
    rig: {
      mast: 13.6,
      rake: 0.035,
      free: low(11.58),
      foot: 5.5,
      boom: 1.05,
      z: -1.3,
      jib: 3.2,
      jibHigh: 0.74,
      kite: 0.96,
      bowsprit: 1.9,
      roach: 0.34,
    },
  },
  E: {
    length: 8.53,
    beam: 2.06,
    crew: 3,
    rig: {
      mast: 9.6,
      rake: 0.035,
      free: low(8.53),
      foot: 4.25,
      boom: 0.9,
      z: -0.95,
      jib: 2.45,
      jibHigh: 0.76,
      kite: 0.95,
      bowsprit: 1.3,
      roach: 0.3,
    },
  },
  C: {
    length: 6.1,
    beam: 2.03,
    crew: 2,
    rig: {
      mast: 7.5,
      rake: 0.035,
      free: low(6.1),
      foot: 4.3,
      boom: 0.72,
      z: -1.9,
      jib: 0,
      jibHigh: 0,
      kite: 0,
      bowsprit: 0,
      roach: 0.16,
    },
  },
};

/** The sails of a small cruiser. */
export const SLOOP: Rig = {
  mast: 10.1,
  rake: 0.013,
  free: 0.85,
  boom: 1.02,
  foot: 3.3,
  z: -0.55,
  jib: 3.1,
  jibHigh: 0.86,
  kite: 0,
  bowsprit: 0,
  roach: 0.1,
};

/** Wires and ropes. From afar they are too thin to see. */
const wire = (s: Shape, points: V3[], r = 0.006, paint = 0x5c666b) => {
  if (s.detail >= DETAIL.usual) s.tube(points, r, paint, 3, false);
};
/** From the starboard edge of a slice to the other one, given its starboard half and the point below its middle. */
const both = (right: V3[], middle: V3): V3[] => [
  ...right,
  middle,
  ...right.map(([x, y, z]) => [-x, y, z] as V3).reverse(),
];

/** Flat, with a wide round bow, two rudders and two boards that go down through the bottom. */
export function scow(detail: number, kind: ScowClass): Model {
  const { length: L, beam: B, crew, rig } = SCOWS[kind],
    m = model(L, B, detail),
    s = m.body,
    near = detail === DETAIL.near,
    { free } = rig,
    // The cockpit, from the stern, as a share of the length, and half its width.
    well = [0.3, 0.72] as const,
    open = B * 0.27,
    white = gloss(WHITE, 0.85),
    grip = gloss(0xdfe3e1, 0.25),
    inside = 0xd3d8d4;
  const others = s.pick(
      [0, 0.86, 1],
      [0, 0.15, 0.86, 0.96, 1],
      [0, 0.1, 0.2, 0.42, 0.55, 0.64, 0.8, 0.87, 0.93, 0.975, 1],
      [
        0, 0.05, 0.11, 0.17, 0.23, 0.36, 0.42, 0.48, 0.54, 0.6, 0.66, 0.77,
        0.81, 0.85, 0.885, 0.915, 0.94, 0.96, 0.976, 0.988, 0.996, 1,
      ],
    ),
    T = [...others, ...well].sort((a, b) => a - b),
    half = (t: number) =>
      (B / 2) *
      (0.8 + 0.2 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5)) *
      (t < 0.55 ? 1 : 1 - 0.4 * ((t - 0.55) / 0.45) ** 2.3) *
      Math.sqrt(1 - 0.86 * clamp((t - 0.86) / 0.14) ** 3.2),
    edge = (t: number) => free * (0.86 + 0.18 * t * t),
    z = (t: number) => L / 2 - t * L,
    isOpen = (t: number) => t > well[0] - 1e-6 && t < well[1] + 1e-6;
  const rows = T.map((t) => {
    const w = half(t),
      y = edge(t),
      low =
        lerp(-0.1, y - 0.1, smooth(0.6, 1.02, t) ** 1.3) +
        0.1 * smooth(0.25, 0, t),
      p = (x: number, h: number): V3 => [w * x, lerp(low, y, h), z(t)];
    return both(
      s.pick(
        [p(1, 1)],
        [p(1, 1), p(0.95, 0.2)],
        [p(1, 1), p(0.985, 0.55), p(0.95, 0.2), p(0.78, 0.02)],
        [
          p(1, 1),
          p(1.004, 0.9),
          p(1, 0.6),
          p(0.985, 0.55),
          p(0.968, 0.3),
          p(0.93, 0.12),
          p(0.86, 0.03),
          p(0.7, 0),
        ],
      ),
      [0, low - 0.03, z(t)],
    );
  });
  const across = rows[0].length,
    trim = s.pick(0, 0, 0, 2);
  s.skin(rows, (_, j) =>
    Math.min(j, across - 2 - j) <= trim ? tinted(0.9) : white,
  ).fan(rows[rows.length - 1], tinted(0.9));

  // The deck is a little higher in the middle, and rolls over into the cockpit.
  const deck = T.map((t): V3[] => {
      const w = half(t),
        y = edge(t),
        k = isOpen(t) ? open : w * 0.55,
        rise = 0.06 * clamp(w / 0.5),
        right: V3[] = near
          ? [
              [w, y, z(t)],
              [w - 0.014, y + 0.014, z(t)],
              [lerp(w, k, 0.16), y + rise * 0.35, z(t)],
              [lerp(w, k, 0.84), y + rise * 0.95, z(t)],
              [k + 0.02, y + rise + 0.008, z(t)],
              [k, y + rise - 0.012, z(t)],
            ]
          : [
              [w, y, z(t)],
              [k, y + rise, z(t)],
            ];
      return [
        ...right.map(([x, y, z]) => [-x, y, z] as V3),
        [0, y + rise * 1.3, z(t)],
        ...right.reverse(),
      ];
    }),
    middle = (deck[0].length - 1) / 2;
  close(s, rows[0], deck[0], white);
  s.skin(deck, (i, j) => {
    const mid = j === middle || j === middle - 1,
      inWell = isOpen((T[i] + T[i + 1]) / 2);
    if (mid && inWell) return detail > DETAIL.far ? null : inside;
    // Rough strips to stand on.
    return near && (j === 2 || j === deck[0].length - 4) ? grip : white;
  });
  if (detail > DETAIL.far) {
    const on = deck.filter((_, i) => isOpen(T[i])),
      floor = 0.05,
      walls = on.map((r) => {
        const [x, y, z] = r[middle + 1],
          right: V3[] = near
            ? [
                [x, y, z],
                [x * 0.985, floor + 0.05, z],
                [x * 0.94, floor, z],
              ]
            : [
                [x, y, z],
                [x * 0.96, floor, z],
              ];
        return [
          ...right.map(([x, y, z]) => [-x, y, z] as V3),
          ...right.reverse(),
        ];
      }),
      sole = walls[0].length / 2 - 1;
    s.skin(walls, (_, j) => (j === sole ? 0xb9c0bb : inside))
      .fan(walls[0], inside)
      .fan([...walls[walls.length - 1]].reverse(), inside);
  }
  if (detail >= DETAIL.usual) {
    const a = z(well[0]),
      b = z(well[1]);
    s.mirrored((k) => {
      // The cases of the boards. The one on the high side is pulled up.
      s.soft(
        [k * open * 0.72, free * 0.55, lerp(a, b, 0.62)],
        [0.09, free * 0.95, L * 0.11],
        white,
        0.03,
      ).box(
        [k * open * 0.72, free * (k > 0 ? 1.35 : 0.95), lerp(a, b, 0.62)],
        [0.03, free * 0.7, L * 0.07],
        gloss(0xe9ebe9, 0.6),
      );
      // Straps for the feet of whoever hangs out over the side.
      s.sweep(
        bend(
          [
            [k * open * 0.42, 0.08, a - 0.1],
            [k * open * 0.42, 0.2, a - 0.7],
            [k * open * 0.42, 0.2, b + 0.9],
            [k * open * 0.42, 0.08, b + 0.2],
          ],
          s.pick(1, 1, 1, 3),
        ),
        s.outline(0.06, 0.012, 0.003),
        0x31383c,
      );
      // Rudders, with their arms joined by a bar.
      const x = k * B * 0.27,
        stern = L / 2 - 0.3;
      s.box([x, -0.28, stern], [0.03, 0.62, 0.24], white)
        .tube(
          [
            [x, -0.1, stern],
            [x, free * 0.86 + 0.16, stern],
          ],
          0.022,
          CHROME,
          6,
        )
        .tube(
          [
            [x, free * 0.86 + 0.13, stern],
            [x * 0.9, free * 0.86 + 0.17, stern - 0.85],
          ],
          0.018,
          DARK,
          5,
        );
      cleat(s, k * open * 1.2, free + 0.05, lerp(a, b, 0.86));
    });
    s.tube(
      [
        [-B * 0.27, free * 0.86 + 0.17, L / 2 - 0.95],
        [B * 0.27, free * 0.86 + 0.17, L / 2 - 0.95],
      ],
      0.014,
      DARK,
      5,
    ).tube(
      // The rail that the main sheet runs along.
      [
        [-open, free * 0.92, a - 0.02],
        [open, free * 0.92, a - 0.02],
      ],
      0.02,
      STEEL,
      4,
    );
    if (near)
      for (const [x, y, w] of [
        [open * 0.8, free + 0.06, b - 0.15],
        [-open * 0.8, free + 0.06, b - 0.15],
      ])
        s.tube(
          [
            [x, y, w],
            [x, y + 0.09, w],
          ],
          (t) => 0.045 - 0.012 * Math.sin(Math.PI * t),
          CHROME,
          12,
        ); // winches
  }
  if (rig.bowsprit)
    s.tube(
      [
        [0, free * 1.12, z(0.86)],
        [0, free * 1.12, -L / 2 - rig.bowsprit * 0.35],
      ],
      0.035,
      DARK,
      6,
    );
  // Mast, spreaders and stays. The boom moves with the sail, so it is drawn there.
  const top = rig.mast,
    black = gloss(0x3a4146, 0.6),
    hound = top * (rig.jibHigh || 0.8),
    thick = 0.055 * (L / 8.5) * s.pick(1.5, 1.2, 1, 1),
    up = (h: number): V3 => [0, h, rig.z + top * 0.035 * (h / top) ** 1.6];
  s.tube(
    [free, top * 0.35, top * 0.6, top * 0.82, top].map(up),
    (t) => thick * (1 - t * 0.45),
    black,
    s.pick(3, 3, 6, 10),
  );
  const [, , at] = up(hound * 0.55),
    tips = (k: number): V3 => [k * 0.42, hound * 0.55 + 0.02, at + 0.1];
  if (detail >= DETAIL.usual)
    s.tube([tips(-1), up(hound * 0.55), tips(1)], 0.018, black, 4);
  s.mirrored((k) => {
    const foot: V3 = [k * B * 0.42, free, rig.z + 0.3];
    wire(s, [foot, tips(k), up(hound)]);
    if (near) wire(s, [foot, up(hound * 0.55)], 0.004);
  });
  if (rig.jib) wire(s, [[0, free * 1.05, rig.z - rig.jib], up(hound)], 0.007);
  if (near) {
    // The arrow that shows the wind.
    const [, y, w] = up(top);
    s.tube(
      [
        [0, y, w],
        [0, y + 0.3, w],
      ],
      0.005,
      DARK,
    ).box([0, y + 0.3, w + 0.05], [0.01, 0.05, 0.22], 0xc0392b);
  }
  // Crew sit along the high side.
  m.seats = Array.from({ length: crew }, (_, i) => ({
    x: B * 0.44,
    y: free + 0.08,
    z: L * (0.24 - (i * 0.34) / Math.max(1, crew - 1)),
    pose: "rail" as const,
  }));
  return m;
}

/** A small cruising sailboat. On its mooring it has a bare mast, a covered mainsail, and the buoy it is tied to. When it is `out`, its sails and its boom are drawn where they move. */
export function sloop(detail: number, out = false): Model {
  const L = 7.6,
    B = 2.5,
    m = model(L, B, detail),
    s = m.body,
    near = detail === DETAIL.near,
    far = detail === DETAIL.far,
    white = gloss(WHITE, 0.7),
    grip = gloss(0xe0ddd2, 0.3),
    metal = gloss(0xb9bfc2, 0.6),
    navy = 0x26456e,
    well = 0.36,
    T = s.pick(
      [0, 0.4, 0.76, 1],
      [0, 0.08, 0.36, 0.6, 0.84, 1],
      [0, 0.08, 0.2, 0.36, 0.52, 0.68, 0.82, 0.93, 1],
      [
        0, 0.04, 0.08, 0.14, 0.2, 0.28, 0.36, 0.43, 0.5, 0.57, 0.64, 0.7, 0.76,
        0.815, 0.865, 0.91, 0.945, 0.972, 0.99, 1,
      ],
    ),
    half = (t: number) =>
      (B / 2) *
      (t < 0.42
        ? 0.74 + 0.26 * Math.sin((t / 0.42) * Math.PI * 0.5)
        : Math.max(0.015, 1 - ((t - 0.42) / 0.58) ** 2.1) ** 0.86),
    edge = (t: number) => 0.8 + 0.3 * (t - 0.25) ** 2 * 1.6,
    z = (t: number) => L / 2 - t * L;
  const rows = T.map((t) => {
      const w = half(t),
        y = edge(t),
        low = lerp(-0.08, y - 0.12, smooth(0.8, 1.02, t) ** 1.5),
        over = 0.4 * smooth(0.7, 1, t) - 0.12 * smooth(0.12, 0, t),
        p = (x: number, h: number): V3 => [
          w * x,
          h,
          z(t) + over * clamp((y - h) / 1.1),
        ];
      return both(
        s.pick(
          [p(1, y)],
          [p(1, y), p(0.9, lerp(low, y, 0.42))],
          [
            p(1, y),
            p(0.985, y - 0.13),
            p(0.9, lerp(low, y, 0.42)),
            p(0.62, low),
          ],
          [
            p(1, y),
            p(1, y - 0.05),
            p(0.992, y - 0.13),
            p(0.988, y - 0.155),
            p(0.975, lerp(low, y, 0.62)),
            p(0.93, lerp(low, y, 0.42)),
            p(0.86, lerp(low, y, 0.24)),
            p(0.76, lerp(low, y, 0.1)),
            p(0.62, low),
          ],
        ),
        p(0, low - 0.3),
      );
    }),
    across = rows[0].length;
  s.skin(rows, (_, j) => {
    const k = Math.min(j, across - 2 - j);
    // A dark line below the edge.
    return k === s.pick(-1, -1, 0, 2) ? gloss(0x2c3a52, 0.6) : tinted(0.8);
  });
  const deck = T.map((t): V3[] => {
      const w = half(t),
        y = edge(t),
        k = t <= well + 1e-6 ? Math.min(0.62, w * 0.62) : w * 0.6,
        right: V3[] = near
          ? [
              [w, y, z(t)],
              [w - 0.012, y + 0.035, z(t)],
              [w - 0.05 * clamp(w / 0.2), y + 0.03, z(t)],
              [w - 0.06 * clamp(w / 0.2), y + 0.012, z(t)],
              [k, y + 0.05, z(t)],
            ]
          : [
              [w, y, z(t)],
              [k, y + 0.05, z(t)],
            ];
      return [
        ...right.map(([x, y, z]) => [-x, y, z] as V3),
        [0, y + 0.07, z(t)],
        ...right.reverse(),
      ];
    }),
    middle = (deck[0].length - 1) / 2,
    inWell = (i: number) => !far && T[i] > 0.07 && T[i + 1] < well + 0.01;
  close(s, rows[0], deck[0], tinted(0.8));
  s.skin(deck, (i, j) =>
    inWell(i) && (j === middle || j === middle - 1)
      ? null
      : near && (j < 2 || j > deck[0].length - 4)
        ? TEAK
        : near && (j === 3 || j === deck[0].length - 5)
          ? grip
          : white,
  );
  // The cockpit: two benches, a floor of teak, and a tiller.
  if (!far) {
    const back = deck[T.indexOf(0.08)],
      front = deck[T.indexOf(0.36)],
      p = (r: V3[], k: number, y: number | null): V3 => {
        const [x, top, z] = r[middle + k];
        return [x, y ?? top, z];
      },
      inside = 0xdcd8cc,
      floor = 0.36;
    for (const k of [-1, 1])
      s.quad(
        p(k > 0 ? front : back, k, null),
        p(k > 0 ? back : front, k, null),
        p(k > 0 ? back : front, k, floor),
        p(k > 0 ? front : back, k, floor),
        inside,
      );
    s.quad(
      p(back, -1, floor),
      p(back, 1, floor),
      p(back, 1, null),
      p(back, -1, null),
      inside,
    )
      .quad(
        p(front, 1, floor),
        p(front, -1, floor),
        p(front, -1, null),
        p(front, 1, null),
        0x7a5230,
      )
      .quad(
        p(back, -1, floor),
        p(back, 1, floor),
        p(front, 1, floor),
        p(front, -1, floor),
        TEAK,
      );
    const mid = lerp(back[0][2], front[0][2], 0.5);
    s.mirrored((k) =>
      s.box([k * 0.5, 0.58, mid], [0.3, 0.44, 2.0], inside, 0x9b7448),
    );
    if (detail >= DETAIL.usual) {
      s.mirrored((k) => {
        // The edge that keeps the water out, and the winches on it.
        s.sweep(
          [
            [k * 0.7, 0.93, back[0][2]],
            [k * 0.7, 0.96, mid],
            [k * 0.72, 1.0, front[0][2]],
          ],
          s.outline(0.06, 0.2, 0.025),
          white,
        ).tube(
          [
            [k * 0.76, 1.02, mid - 0.4],
            [k * 0.76, 1.16, mid - 0.4],
          ],
          (t) => 0.06 - 0.018 * Math.sin(Math.PI * t),
          CHROME,
          s.pick(4, 4, 6, 12),
        );
      });
      s.tube(
        bend(
          [
            [0, 0.98, back[0][2] + 0.2],
            [0, 0.95, back[0][2] - 0.3],
            [0, 1.06, back[0][2] - 1.0],
          ],
          s.pick(1, 1, 1, 4),
        ),
        (t) => 0.028 - 0.01 * t,
        TEAK,
        5,
      );
    }
  }
  // The cabin, its windows, hatches and handrails.
  if (detail <= DETAIL.small) s.box([0, 1.05, -0.2], [1.3, 0.4, 2.4], white);
  else {
    arched(
      s,
      arches(
        [
          [1.05, 0.72, 0.86, 1.27, 4.4],
          [0.2, 0.76, 0.86, 1.33, 4.4],
          [-0.9, 0.64, 0.86, 1.27, 4],
          [-1.45, 0.42, 0.9, 1.1, 3.4],
          [-1.72, 0.24, 0.93, 0.98, 2.6],
        ],
        s.pick(1, 1, 1, 4),
      ),
      white,
    );
    s.mirrored((k) => {
      for (const [z, long, x] of near
        ? [
            [0.62, 0.62, 0.738],
            [-0.12, 0.56, 0.737],
            [-0.72, 0.34, 0.675],
          ]
        : [[0.15, 1.2, 0.735]])
        s.at({ x: k * x, y: 1.08, z, yaw: k * (z < -0.5 ? 0.16 : 0.02) }, () =>
          s.soft([0, 0, 0], [0.035, 0.15, long], gloss(0x26333c, 0.95), 0.05),
        );
      if (near)
        s.tube(
          bend(
            [
              [k * 0.5, 1.3, 0.8],
              [k * 0.5, 1.37, 0.72],
              [k * 0.47, 1.37, -0.5],
              [k * 0.44, 1.28, -0.62],
            ],
            3,
          ),
          0.014,
          TEAK,
          6,
        );
    });
    s.soft([0, 1.335, 0.72], [0.62, 0.05, 0.62], gloss(0xe9e6dc, 0.4), 0.02)
      .soft([0, 1.27, -0.98], [0.46, 0.05, 0.42], gloss(0x33424c, 0.9), 0.02)
      .box([0, 1.06, 1.07], [0.5, 0.4, 0.03], 0x7a5230);
  }
  // Mast, stays, and the boom with its cover.
  const mast = -0.55,
    top = 10.1,
    thick = s.pick(0.085, 0.072, 0.062, 0.062);
  s.tube(
    [
      [0, 1.2, mast],
      [0, top, mast + 0.12],
    ],
    (t) => thick * (1 - 0.32 * t),
    metal,
    s.pick(3, 3, 6, 10),
  );
  if (detail >= DETAIL.usual)
    s.tube(
      [
        [-0.62, 5.8, mast + 0.12],
        [0, 5.8, mast + 0.05],
        [0.62, 5.8, mast + 0.12],
      ],
      0.022,
      metal,
      4,
    );
  if (out) {
    const { z, jib, jibHigh, rake } = SLOOP,
      hound = top * jibHigh;
    wire(s, [
      [0, 0.9, z - jib - 0.02],
      [0, hound, z + hound * rake],
    ]);
    const x = 0.56;
    m.seats = [
      // One at the tiller, two on the benches, all looking across.
      {
        x,
        y: 0.8,
        z: 2.75,
        yaw: Math.PI / 2,
        pose: "helm",
        wheel: [0.06, 0.98, 2.62, 0.05],
      },
      { x: -x, y: 0.8, z: 2.3, yaw: -Math.PI / 2, pose: "sit" },
      { x: -x, y: 0.8, z: 1.55, yaw: -Math.PI / 2, pose: "sit" },
    ];
  } else
    wire(s, [
      [0, 1.0, -L / 2 + 0.1],
      [0, top - 0.6, mast + 0.1],
    ]);
  wire(s, [
    [0, 0.86, L / 2 - 0.05],
    [0, top, mast + 0.12],
  ]);
  s.mirrored((k) => {
    wire(s, [
      [k * 1.1, 0.84, mast + 0.25],
      [k * 0.62, 5.8, mast + 0.12],
      [0, top - 0.3, mast + 0.1],
    ]);
    if (near)
      wire(s, [
        [k * 1.06, 0.84, mast + 0.45],
        [0, 5.7, mast + 0.06],
      ]);
  });
  if (!out) {
    if (far) s.box([0, 1.88, mast + 1.7], [0.2, 0.26, 3.2], navy);
    else
      s.tube(
        bend(
          [
            [0, 2.02, mast + 0.02],
            [0, 2.0, mast + 0.5],
            [0, 1.94, mast + 1.7],
            [0, 1.86, mast + 3.3],
          ],
          s.pick(1, 1, 1, 4),
        ),
        (t) => 0.17 - 0.095 * t,
        navy,
        7,
      ).tube(
        [
          [0, 1.72, mast + 3.4],
          [0, 1.72, mast + 0.05],
        ],
        0.045,
        metal,
        5,
      );
    // The rolled-up jib.
    s.tube(
      [
        [0, 1.1, -L / 2 + 0.35],
        [0, 1.6, -L / 2 + 0.55],
        [0, 8.9, mast - 0.25],
      ],
      (t) => s.pick(0.07, 0.06, 0.05, 0.05) * (1 - 0.4 * t),
      0xe6e2d6,
      5,
    );
  }
  if (near) {
    // Rails around the bow and the stern, posts along the sides, and lines between them.
    const edgeAt = (t: number, k: number, up: number): V3 => [
        k * (half(t) - 0.05),
        edge(t) + up,
        z(t),
      ],
      bow = [0.82, 0.9, 0.97],
      hoop = (up: number, r: number) =>
        s.tube(
          bend(
            [
              ...bow.map((t) => edgeAt(t, 1, up)),
              [0, edge(1) + up, -L / 2 - 0.02],
              ...[...bow].reverse().map((t) => edgeAt(t, -1, up)),
            ],
            4,
          ),
          r,
          CHROME,
          8,
        );
    hoop(0.56, 0.014);
    hoop(0.3, 0.01);
    const stern: V3[] = [
      edgeAt(0.13, 1, 0.56),
      edgeAt(0.03, 1, 0.56),
      [0.5, edge(0) + 0.56, L / 2 - 0.04],
      [-0.5, edge(0) + 0.56, L / 2 - 0.04],
      edgeAt(0.03, -1, 0.56),
      edgeAt(0.13, -1, 0.56),
    ];
    s.tube(bend(stern, 4), 0.014, CHROME, 8);
    s.mirrored((k) => {
      const posts = [0.03, 0.13, 0.34, 0.5, 0.66, 0.82, 0.95];
      for (const t of posts)
        s.tube([edgeAt(t, k, 0), edgeAt(t, k, 0.56)], 0.011, CHROME, 6);
      for (const up of [0.55, 0.3])
        wire(
          s,
          posts.slice(1, -1).map((t) => edgeAt(t, k, up)),
          0.004,
          0x9aa2a6,
        );
      cleat(s, k * 0.4, edge(0.9) + 0.06, z(0.88));
      cleat(s, k * 0.85, edge(0.02) + 0.04, z(0.035));
    });
    // An outboard, tilted up out of the water.
    s.at({ x: 0.55, y: 0.72, z: L / 2 + 0.22, pitch: 0.7 }, () =>
      s
        .soft([0, 0.28, 0], [0.24, 0.3, 0.36], RUBBER, 0.08)
        .box([0, -0.15, 0], [0.09, 0.6, 0.14], DARK),
    );
  }
  // The buoy, just ahead.
  if (!far && !out)
    float(s, [0, 0.1, -L / 2 - 1.9]).tube(
      bend(
        [
          [0, 0.32, -L / 2 - 1.85],
          [0, 0.52, -L / 2 - 0.9],
          [0, 0.98, -L / 2 + 0.12],
        ],
        s.pick(1, 1, 1, 5),
      ),
      0.014,
      0xcfc9b8,
      3,
      false,
    );
  return m;
}
