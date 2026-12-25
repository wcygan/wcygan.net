/** What boats are made of: hulls that plane, windshields, seats, wheels, sun roofs and engines. Sizes are real. */
import {
  DETAIL,
  Shape,
  bend,
  clamp,
  gloss,
  lerp,
  smooth,
  type Paint,
  type V3,
} from "./kit";

export interface Seat {
  x: number;
  z: number;
  /** Height of the seat or floor above the water. */
  y: number;
  yaw?: number;
  pose?: "sit" | "stand" | "helm" | "kneel" | "rail";
  /** Where the driver's hands go: middle of the wheel or bars, and half the distance between the hands. */
  wheel?: readonly [x: number, y: number, z: number, half: number];
}
export interface Model {
  body: Shape;
  glass: Shape;
  seats: Seat[];
  length: number;
  beam: number;
}
export const model = (length: number, beam: number, detail: number): Model => ({
  body: new Shape(detail, length / 2),
  glass: new Shape(detail, length / 2),
  seats: [],
  length,
  beam,
});

export const WHITE = 0xf4f3ee,
  CREAM = 0xece7da,
  CHROME = gloss(0xc9d0d4, 1),
  STEEL = gloss(0xaeb6ba, 0.7),
  RUBBER = 0x1b1f22,
  DARK = 0x23282c,
  NAVY = 0x141c2c,
  RED = 0xa8262b,
  TEAK = 0x8d6a45;

interface Cockpit {
  /** Metres from the bow. */
  from: number;
  to: number;
  width: number;
  floor: number;
  inside: Paint;
  sole: Paint;
}
interface HullPlan {
  length: number;
  beam: number;
  bow: number;
  stern: number;
  draft: number;
  /** Where the sides start to curve in, 0 stern to 1 bow. */
  shoulder?: number;
  /** How round the bow is, seen from above. The smaller, the rounder. */
  full?: number;
  crown?: number;
  side: Paint;
  bottom: Paint;
  deck: Paint;
  stripe?: Paint;
  /** Thin lines above and below the stripe. */
  pin?: Paint;
  rail?: Paint;
  cockpits: Cockpit[];
}

/** The flat stern between the first slice of a hull, from starboard to port, and the first one of its deck, from port to starboard. */
export function close(s: Shape, hull: V3[], deck: V3[], paint: Paint) {
  const edge = [...hull, ...deck.slice(1)].reverse(),
    middle: V3 = [
      0,
      lerp(hull[0][1], hull[(hull.length - 1) / 2][1], 0.3),
      hull[0][2],
    ];
  for (let i = 1; i < edge.length; i++)
    s.tri(middle, edge[i - 1], edge[i], paint);
}

/** The white ball with a blue band that a boat is moored to. */
export const float = (s: Shape, at: V3) =>
  s.ball(at, 0.27, (h) => (Math.abs(h - 0.5) < 0.13 ? 0x2f6fb3 : WHITE), 10, 7);

/** A hull that rides on top of the water when it is fast, open where its cockpits are. */
export function planingHull(s: Shape, h: HullPlan) {
  const { length: L, shoulder = 0.42, full = 0.72, crown = 0.07, cockpits } = h,
    half = h.beam / 2,
    far = s.detail === DETAIL.far,
    near = s.detail === DETAIL.near,
    at = (fromBow: number) => clamp(1 - fromBow / L),
    z = (t: number) => L / 2 - t * L;
  // Where it is sliced, from the stern to the bow.
  const edges = [0, ...cockpits.flatMap((c) => [at(c.to), at(c.from)]), 1],
    others = s.pick(
      [0.5, 0.86],
      [0.5, 0.78, 0.92],
      [0.18, 0.36, 0.52, 0.66, 0.78, 0.87, 0.94, 0.98],
      [
        0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.57, 0.64, 0.7, 0.755, 0.805,
        0.85, 0.89, 0.925, 0.955, 0.977, 0.991,
      ],
    ),
    gap = s.pick(0.16, 0.05, 0.03, 0.012),
    T: number[] = [];
  for (const t of far ? [0, 1, ...others] : [...edges, ...others])
    if (T.every((u) => Math.abs(u - t) > gap)) T.push(t);
  T.sort((a, b) => a - b);

  const plan = (t: number) =>
      (0.92 + 0.08 * smooth(0, 0.4, t)) *
      (t <= shoulder
        ? 1
        : Math.max(0, 1 - ((t - shoulder) / (1 - shoulder)) ** 2.15) ** full),
    sheer = (t: number) => h.stern + (h.bow - h.stern) * t ** 1.6,
    keel = (t: number) =>
      Math.min(
        sheer(t),
        -h.draft + (h.draft + h.bow) * Math.max(0, (t - 0.54) / 0.46) ** 3,
      ),
    /** The edge between the bottom and the sides. It ends where it meets the stem. */
    chine = (t: number) =>
      Math.max(
        keel(t),
        Math.min(
          sheer(t),
          lerp(-0.05, h.bow * 0.62, smooth(0.45, 1.06, t) ** 1.7),
        ),
      );
  // Heights on the side: 1 at the top and 0 at the chine.
  const up: number[] = s.pick(
    [1, 0],
    h.stripe ? [1, 0.8, 0.52, 0] : [1, 0.5, 0],
    [1, 0.93, 0.8, 0.52, 0.25, 0],
    [1, 0.96, 0.9, 0.83, 0.8, 0.66, 0.52, 0.49, 0.37, 0.24, 0.12, 0.04, 0],
  );
  const rows = T.map((t) => {
    const hb = half * plan(t),
      ys = sheer(t),
      yc = chine(t),
      yk = keel(t),
      flare = smooth(0.5, 0.95, t),
      deep = yc - yk,
      cb = Math.min(
        hb * (0.93 - 0.2 * flare),
        deep / lerp(0.3, 1.2, smooth(0.45, 0.97, t)),
      ),
      lean = 0.62 * t ** 7,
      p = (x: number, y: number): V3 => [
        x,
        y,
        z(t) + lean * clamp((ys - y) / (ys + h.draft)),
      ],
      right = up.map((u) =>
        p(
          lerp(cb, hb, u ** (1 + 0.8 * flare)) +
            half * 0.035 * Math.sin(Math.PI * u) * (1 - flare),
          lerp(yc, ys, u),
        ),
      );
    if (near)
      // The flat edge of the chine, and a strake that throws the water aside.
      right.push(
        p(cb * 0.94, yc - deep * 0.02),
        p(cb * 0.6, yc - deep * 0.36),
        p(cb * 0.55, yc - deep * 0.47),
      );
    return [
      ...right,
      p(0, yk),
      ...right.map(([x, y, z]) => [-x, y, z] as V3).reverse(),
    ];
  });
  const across = rows[0].length;
  s.skin(rows, (_, j) => {
    const k = Math.min(j, across - 2 - j);
    if (k >= up.length - 1) return far ? null : h.bottom;
    const u = (up[k] + up[k + 1]) / 2;
    if (!h.stripe || far) return h.side;
    if (u < 0.8 && u > 0.52) return h.stripe;
    return near && h.pin && u < 0.83 && u > 0.49 ? h.pin : h.side;
  });

  // The deck, open where there is a cockpit.
  const holds = (t: number) =>
      cockpits.find((c) => t > at(c.to) - 1e-6 && t < at(c.from) + 1e-6),
    deck = T.map((t) => {
      const hb = half * plan(t),
        y = sheer(t),
        c = holds(t),
        k = clamp(hb / 0.3),
        w = c ? Math.min(c.width / 2, hb * 0.86) : hb * 0.6,
        rise = crown * clamp(hb / half),
        right: V3[] = near
          ? [
              [hb, y, z(t)],
              [hb - 0.012 * k, y + 0.022 * k, z(t)],
              [hb - 0.05 * k, y + 0.036 * k, z(t)],
              [w + 0.05 * k, y + rise * 0.7 + 0.012 * k, z(t)],
              [w + 0.016 * k, y + rise * 0.7 + 0.008 * k, z(t)],
              [w, y + rise * 0.7 - 0.012 * k, z(t)],
            ]
          : far && !cockpits.length
            ? [[hb, y, z(t)]]
            : [
                [hb, y, z(t)],
                [w, y + rise * 0.7, z(t)],
              ];
      return [
        ...right.map(([x, y, z]) => [-x, y, z] as V3),
        [0, y + rise, z(t)],
        ...right.reverse(),
      ] as V3[];
    }),
    middle = (deck[0].length - 1) / 2;
  s.skin(deck, (i, j) => {
    if (!cockpits.length || (j !== middle && j !== middle - 1)) return h.deck;
    const c = holds((T[i] + T[i + 1]) / 2);
    return !c ? h.deck : far ? c.sole : null;
  });

  close(s, rows[0], deck[0], h.side);

  /** Half the hull's inside width at a height, so cockpits never come through the sides. */
  const inner = (i: number, y: number) => {
    const r = rows[i];
    for (let k = (across - 1) / 2; k > 0; k--)
      if (y <= r[k - 1][1])
        return lerp(
          r[k][0],
          r[k - 1][0],
          clamp((y - r[k][1]) / (r[k - 1][1] - r[k][1] || 1)),
        );
    return r[0][0];
  };
  if (!far)
    for (const c of cockpits) {
      const on = T.map((_, i) => i).filter((i) => holds(T[i]) === c),
        walls = on.map((i) => {
          const [w, y, z] = deck[i][middle + 1],
            foot = Math.min(w * 0.95, inner(i, c.floor) * 0.93),
            right: V3[] = near
              ? [
                  [w, y, z],
                  [lerp(w, foot, 0.25), lerp(y, c.floor, 0.35), z],
                  [foot, c.floor + 0.09, z],
                  [foot - 0.03, c.floor + 0.02, z],
                  [foot - 0.09, c.floor, z],
                ]
              : [
                  [w, y, z],
                  [foot, c.floor, z],
                ];
          // The sides of the bow are hollow, so there is less room halfway down.
          const fits = right.map(
            ([x, y, z], k): V3 => [
              k ? Math.min(x, inner(i, y) * 0.95) : x,
              y,
              z,
            ],
          );
          return [
            ...fits.map(([x, y, z]) => [-x, y, z] as V3),
            ...fits.reverse(),
          ];
        }),
        sole = walls[0].length / 2 - 1;
      s.skin(walls, (_, j) => (j === sole ? c.sole : c.inside));
      s.fan(walls[0], c.inside).fan(
        [...walls[walls.length - 1]].reverse(),
        c.inside,
      );
    }

  /** The line down the front of the bow, from the keel up. */
  const stem = T.map((t, i) => [t, rows[i][(across - 1) / 2]] as const)
    .filter(([t]) => t > 0.78)
    .map(([, p]) => p);
  if (near) {
    const [, y, z] = rows[T.length - 2][(across - 1) / 2];
    s.ball([0, y - 0.05, z + 0.02], [0.022, 0.04, 0.05], CHROME); // to tie it up at the bow
  }
  if (h.rail && s.detail >= DETAIL.usual)
    for (const k of [0, across - 1]) {
      const edge = rows.map(
        (r) => [r[k][0] * 1.004, r[k][1] - 0.025, r[k][2]] as V3,
      );
      if (near) {
        const way = k ? edge : [...edge].reverse();
        s.sweep(
          way,
          [
            [0, 0.028],
            [0.02, 0.022],
            [0.028, 0],
            [0.02, -0.022],
            [0, -0.028],
            [-0.02, 0],
          ],
          h.rail,
        );
      } else s.tube(edge.slice(0, -1), 0.028, h.rail, 4, false);
    }
  return {
    stem,
    sheer: (fromBow: number) => sheer(at(fromBow)) + crown * 0.7,
    half: (fromBow: number) => half * plan(at(fromBow)),
    z: (fromBow: number) => z(at(fromBow)),
  };
}
export type Hull = ReturnType<typeof planingHull>;

/** A windshield that wraps around: curved panes in a thin frame. With `door`, the middle opens to the bow. */
export function windshield(
  m: Model,
  z: number,
  y: number,
  half: number,
  height: number,
  frame: Paint,
  back = 0.9,
  rake = 0.45,
  door = false,
) {
  const foot: V3[] = [
      [-half, y - 0.03, z + back],
      [-half * 0.96, y, z + 0.24],
      [-half * 0.52, y + 0.02, z - 0.04],
      [half * 0.52, y + 0.02, z - 0.04],
      [half * 0.96, y, z + 0.24],
      [half, y - 0.03, z + back],
    ],
    head = foot.map(
      ([x, fy, fz], i): V3 => [
        x * 0.9,
        fy + height * (i % 5 ? 1 : 0.3),
        fz + (i % 5 ? rake * height : 0.1),
      ],
    ),
    s = m.body,
    n = s.pick(1, 1, 2, 5),
    low = bend(foot, n),
    high = bend(head, n);
  m.glass.skin([low, high], gloss(0xffffff, 1));
  s.tube(high, 0.017, frame, 4).tube(low, 0.013, frame, 4, false);
  const post = (i: number) => s.tube([low[i], high[i]], 0.014, frame, 4, false);
  for (const i of [1, 2, 3, 4]) post(i * n);
  if (door && s.detail >= DETAIL.usual) {
    const mid = (row: V3[], x: number): V3 => {
      const [, , a, b] = row;
      return [x, a[1], lerp(a[2], b[2], 0.5)];
    };
    for (const x of [-0.27, 0.27])
      s.tube([mid(foot, x), mid(head, x * 0.95)], 0.013, frame, 4, false);
  }
}

/** A steering wheel in front of a driver who looks toward the bow. */
export function wheel(s: Shape, [x, y, z]: V3, radius = 0.17) {
  s.at({ x, y, z, pitch: 1.08 }, () => {
    const n = s.pick(5, 6, 10, 22),
      around = Array.from({ length: n }, (_, i): V3 => {
        const a = (i / n) * Math.PI * 2;
        return [radius * Math.cos(a), 0, radius * Math.sin(a)];
      });
    if (s.detail >= DETAIL.usual)
      s.sweep(around, s.outline(0.026, 0.026, 0.013), RUBBER, { round: true });
    for (const a of [0.5, 2.64, 4.71])
      s.tube(
        [
          [0, -0.02, 0],
          [radius * Math.cos(a), 0, radius * Math.sin(a)],
        ],
        0.011,
        STEEL,
        4,
        false,
      );
    s.ball([0, -0.012, 0], [0.04, 0.018, 0.04], DARK, 8, 4).tube(
      [
        [0, -0.02, 0],
        [0, -0.16, 0],
      ],
      0.02,
      DARK,
      5,
      false,
    );
  });
}

/** A dashboard with its instruments, for a driver who looks toward the bow. */
export function dash(
  s: Shape,
  [x, y, z]: V3,
  wide: number,
  paint: Paint,
  face: Paint = DARK,
) {
  s.soft([x, y, z], [wide, 0.3, 0.3], paint, 0.07);
  if (s.detail < DETAIL.near) return;
  s.at({ x, y: y + 0.02, z: z + 0.155, pitch: -0.3 }, () => {
    s.soft([0, 0, -0.012], [wide * 0.84, 0.2, 0.03], face, 0.012);
    for (const [u, r] of [
      [-0.2, 0.042],
      [-0.09, 0.034],
      [0.09, 0.034],
      [0.2, 0.042],
    ])
      s.at({ x: u, y: 0.045, z: 0.006, pitch: Math.PI / 2 }, () =>
        s
          .ball([0, 0, 0], [r, 0.006, r], CHROME, 8, 3)
          .ball([0, 0.003, 0], [r * 0.84, 0.006, r * 0.84], 0xe9ecec, 8, 3),
      );
    for (let i = -3; i <= 3; i++)
      s.box([i * 0.055, -0.05, 0.006], [0.026, 0.034, 0.012], 0x51585c);
  });
}

/** A bucket seat on its post. The sitter looks toward the bow, unless it is turned. */
export function chair(
  s: Shape,
  [x, y, z]: V3,
  paint: Paint,
  accent: Paint,
  { yaw = 0, wide = 0.56, floor = y - 0.45, back = 0.52 } = {},
) {
  s.at({ x, y, z, yaw }, () => {
    if (s.detail <= DETAIL.small) {
      s.box([0, -0.09, 0], [wide, 0.2, 0.5], paint).box(
        [0, back / 2, 0.27],
        [wide, back, 0.12],
        accent,
      );
      return;
    }
    const a = wide / 2;
    s.soft([0, -0.075, -0.02], [wide * 0.94, 0.17, 0.52], paint, 0.06, 0.02);
    for (const k of [-1, 1])
      s.sweep(
        bend(
          [
            [k * a * 0.93, 0.01, 0.2],
            [k * a * 0.95, 0.03, 0],
            [k * a * 0.88, -0.01, -0.25],
          ],
          s.pick(1, 1, 1, 3),
        ),
        s.outline(0.1, 0.17, 0.05, 0, -0.03),
        accent,
      );
    // The back wraps around the sitter.
    const n = s.pick(2, 2, 5, 12),
      turn = 1.12,
      arc = Array.from({ length: n + 1 }, (_, i): V3 => {
        const b = lerp(-turn, turn, i / n);
        return [a * 1.02 * Math.sin(b), 0, 0.03 + 0.27 * Math.cos(b)];
      }),
      low = (t: number) => 1 - 0.36 * Math.abs(2 * t - 1) ** 3;
    s.sweep(arc, s.outline(0.1, back, 0.05, 0.0, back / 2 - 0.02), accent, {
      size: low,
    });
    const pad = arc
      .slice(1, -1)
      .map(([u, v, w]): V3 => [u * 0.86, v, w - 0.05]);
    s.sweep(pad, s.outline(0.05, back * 0.8, 0.025, 0, back / 2), paint, {
      size: (t) => 1 - 0.16 * Math.abs(2 * t - 1) ** 3,
    });
    s.tube(
      [
        [0, -0.14, 0],
        [0, floor - y, 0],
      ],
      0.045,
      STEEL,
      6,
      false,
    );
  });
}

/** Upholstered seats along a path, with their backs to its right. `y` is where people sit. */
export function lounge(
  s: Shape,
  path: V3[],
  {
    y,
    floor,
    deep = 0.52,
    back = 0.42,
    paint,
    accent = paint,
    base = WHITE,
    every = 0.62,
  }: {
    y: number;
    floor: number;
    deep?: number;
    back?: number;
    paint: Paint;
    accent?: Paint;
    base?: Paint;
    /** Metres between two seams. */
    every?: number;
  },
) {
  if (s.detail === DETAIL.far) return;
  const way = (path.length > 2 ? bend(path, s.pick(1, 1, 2, 5)) : path).map(
      ([x, , z]): V3 => [x, y, z],
    ),
    plinth = y - 0.16 - floor;
  s.sweep(way, s.outline(deep, 0.17, 0.06, -deep / 2, -0.085), paint);
  if (plinth > 0.05 && s.detail >= DETAIL.usual)
    s.sweep(
      way,
      s.outline(
        deep - 0.08,
        plinth,
        0.01,
        -deep / 2 + 0.02,
        -0.16 - plinth / 2,
      ),
      base,
    );
  if (back)
    s.sweep(way, s.outline(0.13, back, 0.055, 0.045, back / 2 - 0.03), accent);
  if (s.detail < DETAIL.near) return;
  // Seams between the cushions, and piping along the top of the back.
  let gone = every / 2;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]],
      long = Math.hypot(b[0] - a[0], b[2] - a[2]),
      rx = -(b[2] - a[2]) / long,
      rz = (b[0] - a[0]) / long;
    for (; gone < long; gone += every) {
      const t = gone / long,
        p = (u: number, v: number): V3 => [
          lerp(a[0], b[0], t) + rx * u,
          y + v,
          lerp(a[2], b[2], t) + rz * u,
        ];
      s.tube(
        [
          p(-deep - 0.002, -0.12),
          p(-deep + 0.02, 0),
          p(-0.02, 0.001),
          p(-0.022, back ? back - 0.1 : 0),
          p(back ? 0.03 : -0.02, back ? back - 0.03 : 0),
        ],
        0.005,
        0x8f897c,
        4,
        false,
      );
    }
    gone -= long;
  }
}

/** A sun roof: cloth over hoops that spread from one place on each side. */
export function bimini(
  s: Shape,
  {
    half,
    foot,
    hoops,
    cloth,
    frame = CHROME,
    arch = 0.12,
  }: {
    /** Half its width, at the top. */
    half: number;
    /** Where the hoops stand on the starboard side. */
    foot: V3;
    /** Height and place of each hoop, from front to back. */
    hoops: readonly (readonly [y: number, z: number])[];
    cloth: Paint;
    frame?: Paint;
    /** How much higher it is in the middle. */
    arch?: number;
  },
) {
  const n = s.pick(2, 2, 4, 9),
    sag = s.pick(1, 1, 2, 5),
    over = (y: number, z: number, drop = 0) =>
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const u = (2 * i) / n - 1;
        return [u * half, y + arch * (1 - Math.abs(u) ** 2.6) - arch - drop, z];
      }),
    rows: V3[][] = [];
  hoops.forEach(([y, z], k) => {
    if (k) {
      const [a, b] = hoops[k - 1];
      for (let i = 1; i < sag; i++) {
        const t = i / sag;
        rows.push(
          over(lerp(a, y, t), lerp(b, z, t), 0.03 * Math.sin(Math.PI * t)),
        );
      }
    }
    rows.push(over(y, z));
  });
  rows.reverse();
  // Its upper side, its lower side, and a hem all around.
  s.skin(rows, cloth);
  if (s.detail >= DETAIL.usual) {
    const under = rows.map((r) => r.map(([x, y, z]): V3 => [x, y - 0.014, z]));
    s.skin(
      under.map((r) => [...r].reverse()),
      cloth,
    );
    const last = rows.length - 1,
      hem = [
        ...rows.map((r) => r[n]),
        ...rows[last].slice(0, n).reverse(),
        ...rows
          .slice(0, last)
          .map((r) => r[0])
          .reverse(),
        ...rows[0].slice(1, n),
      ];
    s.sweep(hem, s.outline(0.012, 0.06, 0.005, 0, -0.026), cloth, {
      round: true,
    });
  }
  for (const [y, z] of hoops)
    for (const k of [-1, 1])
      s.tube(
        [
          [k * foot[0], foot[1], foot[2]],
          [
            k * lerp(foot[0], half, 0.92),
            y - arch - 0.09,
            lerp(foot[2], z, 0.96),
          ],
          [k * half * 0.93, y - arch * 0.75, z],
        ],
        0.014,
        frame,
        4,
        false,
      );
  if (s.detail === DETAIL.near)
    for (const [y, z] of hoops)
      s.tube(
        over(y - 0.026, z).map(([x, y, z]): V3 => [x * 0.94, y, z]),
        0.014,
        frame,
        6,
        false,
      );
}

/** An outboard motor behind a transom at `z`. `y` is the top of the transom. */
export function outboard(
  s: Shape,
  z: number,
  y: number,
  cowl: Paint,
  x = 0,
  band: Paint = STEEL,
) {
  if (s.detail <= DETAIL.small) {
    s.box([x, y + 0.42, z + 0.12], [0.42, 0.5, 0.64], cowl).box(
      [x, y - 0.2, z + 0.1],
      [0.16, 0.8, 0.26],
      DARK,
    );
    return;
  }
  const ring = (
    h: number,
    wide: number,
    deep: number,
    back: number,
    r = 0.12,
  ) => s.round(x, y + h, z + 0.12 + back, wide, deep, r);
  s.loft(
    [
      ring(0.14, 0.26, 0.42, 0.02, 0.08),
      ring(0.2, 0.38, 0.58, 0.02),
      ring(0.33, 0.42, 0.64, 0.02),
      ring(0.36, 0.42, 0.645, 0.022),
      ring(0.55, 0.4, 0.62, 0.035),
      ring(0.67, 0.34, 0.54, 0.05),
      ring(0.73, 0.22, 0.4, 0.06),
    ],
    (i) => (i === 2 ? band : cowl),
    cowl,
  );
  s.loft(
    [
      ring(-0.75, 0.05, 0.2, 0.06, 0.02),
      ring(-0.42, 0.09, 0.24, 0.05, 0.04),
      ring(-0.1, 0.16, 0.26, 0.02, 0.06),
      ring(0.15, 0.2, 0.34, 0.02, 0.07),
    ],
    DARK,
  );
  s.box([x, y - 0.4, z + 0.2], [0.24, 0.02, 0.4], DARK) // the plate above the propeller
    .box([x, y - 0.02, z - 0.02], [0.24, 0.3, 0.1], DARK); // what holds it
}

/** A cleat to tie a rope to. It points along the boat. */
export function cleat(s: Shape, x: number, y: number, z: number, yaw = 0) {
  if (s.detail < DETAIL.near) return;
  s.at({ x, y, z, yaw }, () =>
    s
      .tube(
        [
          [0, 0.03, -0.09],
          [0, 0.034, 0],
          [0, 0.03, 0.09],
        ],
        (t) => 0.005 + 0.007 * Math.sin(Math.PI * t),
        CHROME,
        6,
      )
      .box([0, 0.014, 0], [0.02, 0.03, 0.05], CHROME),
  );
}

/** A platform to climb out of the water, with planks across. */
export function platform(
  s: Shape,
  y: number,
  z: number,
  wide: number,
  deep: number,
  paint: Paint = 0x3d4246,
  wood: Paint = TEAK,
) {
  s.soft([0, y, z], [wide, 0.07, deep], paint, 0.03);
  if (s.detail < DETAIL.near) return;
  const planks = Math.floor(deep / 0.085);
  for (let i = 0; i < planks; i++) {
    const w = z + ((i + 0.5) / planks - 0.5) * (deep - 0.1);
    s.box([0, y + 0.038, w], [wide - 0.16, 0.012, 0.062], wood);
  }
}

/** Slices through something that arches over the boat: [z, half its width, its foot, its top, how square it is]. */
export type Arch = readonly [
  z: number,
  half: number,
  low: number,
  high: number,
  square?: number,
];
/** A skin over arches, from the stern to the bow: hoods, saddles, cabins and decks. */
export function arched(
  s: Shape,
  arches: readonly Arch[],
  paint: Paint | ((row: number, column: number) => Paint | null),
  { x = 0, ends = true, across = s.pick(2, 4, 6, 12) } = {},
) {
  const rows = arches.map(([z, half, low, high, square = 2]) =>
      Array.from({ length: across + 1 }, (_, i): V3 => {
        const a = Math.PI * (1 - i / across),
          bow = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
        return [
          x + half * bow(Math.cos(a)),
          low + (high - low) * bow(Math.max(0, Math.sin(a))),
          z,
        ];
      }),
    ),
    end = typeof paint === "function" ? (paint(0, 0) ?? 0) : paint;
  s.skin(rows, paint);
  if (ends)
    s.fan([...rows[0]], end).fan([...rows[rows.length - 1]].reverse(), end);
  return s;
}
/** Goes smoothly through a list of arches in `n` steps from each to the next. */
export const arches = (list: readonly Arch[], n: number): Arch[] => {
  const a = bend(
      list.map(([z, half, low]) => [z, half, low] as V3),
      n,
    ),
    b = bend(
      list.map(([, , , high, square = 2]) => [high, square, 0] as V3),
      n,
    );
  return a.map(([z, half, low], i) => [z, half, low, b[i][0], b[i][1]]);
};
