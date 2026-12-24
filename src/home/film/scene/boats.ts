/** Shapes of the boats, piers' small craft and floats. Sizes are real; details are simplified. */
import {
  Shape,
  clamp,
  gloss,
  lerp,
  smooth,
  tinted,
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

const WHITE = 0xf4f3ee,
  CHROME = gloss(0xc9d0d4, 1),
  DARK = 0x23282c,
  NAVY = 0x141c2c,
  RED = 0xa8262b;

// ---- Planing hulls: runabouts, ski boats and the mahogany launch

interface Cockpit {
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
  crown?: number;
  side: Paint;
  bottom: Paint;
  deck: Paint;
  stripe?: Paint;
  rail?: Paint;
  /** Metres from the bow. */
  cockpits: Cockpit[];
  /** Fewer slices, for boats that come in hundreds. */
  plain?: boolean;
}

function planingHull(s: Shape, h: HullPlan) {
  const { length: L, beam, shoulder = 0.42, crown = 0.07 } = h,
    half = beam / 2,
    at = (fromBow: number) => clamp(1 - fromBow / L);
  const stops = new Set<number>(
    h.plain
      ? [0, 0.4, 0.62, 0.78, 0.9, 1]
      : [0, 0.12, 0.25, 0.4, 0.52, 0.64, 0.74, 0.82, 0.89, 0.94, 0.975, 1],
  );
  for (const c of h.cockpits) {
    stops.add(at(c.from));
    stops.add(at(c.to));
  }
  const T = [...stops].sort((a, b) => a - b);
  const plan = (t: number) =>
    (0.92 + 0.08 * smooth(0, 0.4, t)) *
    (t <= shoulder
      ? 1
      : Math.pow(
          Math.max(0, 1 - ((t - shoulder) / (1 - shoulder)) ** 2.15),
          0.72,
        ));
  const sheer = (t: number) => h.stern + (h.bow - h.stern) * t ** 1.6;
  const keel = (t: number) =>
    Math.min(
      sheer(t),
      -h.draft + (h.draft + h.bow) * Math.max(0, (t - 0.5) / 0.5) ** 2.7,
    );
  const chineY = (t: number) =>
    Math.min(sheer(t), lerp(-0.06, h.bow * 0.7, smooth(0.42, 1.04, t) ** 1.7));
  const z = (t: number) => L / 2 - t * L;
  const rows = T.map((t) => {
    const hb = half * plan(t),
      cb = hb * (0.93 - 0.2 * smooth(0.55, 1, t)),
      ys = sheer(t),
      yc = chineY(t),
      yk = keel(t),
      lean = 0.55 * t ** 7;
    const p = (x: number, y: number): V3 => [
      x,
      y,
      z(t) + lean * clamp((ys - y) / (ys + h.draft)),
    ];
    const waist = lerp(cb, hb, 0.5) - half * 0.05 * t * (1 - t) * 4 * t,
      wy = lerp(yc, ys, 0.52),
      line = lerp(yc, ys, 0.8),
      lx = lerp(waist, hb, 0.62);
    return [
      p(hb, ys),
      p(lx, line),
      p(waist, wy),
      p(cb, yc),
      p(0, yk),
      p(-cb, yc),
      p(-waist, wy),
      p(-lx, line),
      p(-hb, ys),
    ];
  });
  s.skin(rows, (_, j) =>
    j === 3 || j === 4
      ? h.bottom
      : (j === 1 || j === 6) && h.stripe
        ? h.stripe
        : h.side,
  );
  s.fan([...rows[0]].reverse(), h.side);
  // Deck, open where there is a cockpit.
  const inside = (t: number, u: number) =>
    h.cockpits.find((c) => t >= at(c.to) - 1e-6 && u <= at(c.from) + 1e-6);
  const deck = T.map((t) => {
    const hb = half * plan(t),
      ys = sheer(t),
      c = h.cockpits.find(
        (k) => t >= at(k.to) - 1e-6 && t <= at(k.from) + 1e-6,
      );
    const w = c ? Math.min(c.width / 2, hb * 0.86) : hb * 0.6,
      up = crown * clamp(hb / half);
    return [
      [-hb, ys, z(t)],
      [-w, ys + up * 0.7, z(t)],
      [0, ys + up, z(t)],
      [w, ys + up * 0.7, z(t)],
      [hb, ys, z(t)],
    ] as V3[];
  });
  s.skin(deck, (i, j) =>
    (j === 1 || j === 2) && inside(T[i], T[i + 1]) ? null : h.deck,
  );
  /** Half the hull's inside width at a height, so cockpits never come through the sides. */
  const inner = (i: number, y: number) => {
    const r = rows[i];
    for (let k = 4; k > 0; k--)
      if (y <= r[k - 1][1])
        return lerp(
          r[k][0],
          r[k - 1][0],
          clamp((y - r[k][1]) / (r[k - 1][1] - r[k][1] || 1)),
        );
    return r[0][0];
  };
  for (const c of h.cockpits) {
    const on = T.map((_, i) => i).filter(
      (i) => T[i] >= at(c.to) - 1e-6 && T[i] <= at(c.from) + 1e-6,
    );
    const top = on.map((i) => [deck[i][1], deck[i][3]]),
      low = on.map((i) => {
        const w = Math.min(deck[i][3][0] * 0.95, inner(i, c.floor) * 0.93),
          z = deck[i][0][2];
        return [
          [-w, c.floor, z],
          [w, c.floor, z],
        ] as V3[];
      }),
      n = on.length - 1;
    s.skin(
      on.map((_, i) => [top[i][0], low[i][0]]),
      c.inside,
    )
      .skin(
        on.map((_, i) => [low[i][1], top[i][1]]),
        c.inside,
      )
      .skin(low, c.sole);
    s.quad(low[0][0], low[0][1], top[0][1], top[0][0], c.inside).quad(
      low[n][1],
      low[n][0],
      top[n][0],
      top[n][1],
      c.inside,
    );
  }
  /** The line down the front of the bow, from the keel up. */
  const stem = T.filter((t) => t > 0.8).map((t) => rows[T.indexOf(t)][4]);
  if (h.rail)
    for (const k of [0, 8])
      s.tube(
        rows
          .slice(0, -1)
          .map((r) => [r[k][0] * 1.005, r[k][1] - 0.02, r[k][2]] as V3),
        0.028,
        h.rail,
        4,
        false,
      );
  return {
    stem,
    sheer: (fromBow: number) => sheer(at(fromBow)) + crown * 0.7,
    half: (fromBow: number) => half * plan(at(fromBow)),
    z: (fromBow: number) => z(at(fromBow)),
  };
}

/** A wraparound windshield: glass panes in a thin frame. */
function windshield(
  m: Model,
  z: number,
  y: number,
  half: number,
  height: number,
  frame: Paint,
  back = 0.9,
  rake = 0.45,
) {
  const foot: V3[] = [
    [-half, y - 0.03, z + back],
    [-half * 0.94, y, z + 0.16],
    [-half * 0.45, y + 0.02, z - 0.06],
    [half * 0.45, y + 0.02, z - 0.06],
    [half * 0.94, y, z + 0.16],
    [half, y - 0.03, z + back],
  ];
  const head = foot.map(
    ([x, fy, fz], i) =>
      [
        x * 0.9,
        fy + height * (i === 0 || i === 5 ? 0.28 : 1),
        fz + (i === 0 || i === 5 ? 0.12 : rake * height),
      ] as V3,
  );
  m.glass.skin([foot, head], gloss(0xffffff, 1));
  m.body.tube(head, 0.016, frame, 4);
  for (const i of [1, 2, 3, 4])
    m.body.tube([foot[i], head[i]], 0.014, frame, 4, false);
}

const bench = (
  s: Shape,
  x: number,
  y: number,
  z: number,
  width: number,
  paint: Paint,
  back: -1 | 0 | 1 = 1,
  accent: Paint = paint,
) => {
  s.soft([x, y - 0.13, z], [width, 0.3, 0.52], paint);
  if (back)
    s.soft([x, y + 0.2, z + back * 0.29], [width, 0.52, 0.14], accent, 0.05);
};

function outboard(s: Shape, z: number, y: number, cowl: Paint, x = 0) {
  s.soft([x, y + 0.42, z + 0.1], [0.42, 0.52, 0.56], cowl, 0.12)
    .box([x, y + 0.02, z + 0.06], [0.2, 0.44, 0.26], DARK)
    .box([x, y - 0.48, z + 0.1], [0.12, 0.7, 0.3], DARK);
}

const model = (length: number, beam: number): Model => ({
  body: new Shape(),
  glass: new Shape(),
  seats: [],
  length,
  beam,
});

/** Wakeboard boat with a tower, the usual way to pull a tube here. */
export function skiBoat(): Model {
  const m = model(6.9, 2.55),
    s = m.body,
    trim = 0x1f2529,
    seat = 0xe9e5da,
    dark = 0x3b4246;
  const h = planingHull(s, {
    length: 6.9,
    beam: 2.55,
    bow: 1.02,
    stern: 0.82,
    draft: 0.42,
    shoulder: 0.5,
    side: tinted(0.85),
    stripe: gloss(WHITE, 0.85),
    bottom: gloss(0x20262a, 0.6),
    deck: gloss(WHITE, 0.7),
    rail: trim,
    cockpits: [
      {
        from: 0.95,
        to: 2.35,
        width: 1.7,
        floor: 0.5,
        inside: seat,
        sole: 0x9b9486,
      },
      {
        from: 2.75,
        to: 6.05,
        width: 2.05,
        floor: 0.32,
        inside: seat,
        sole: 0x9b9486,
      },
    ],
  });
  windshield(m, h.z(2.62), h.sheer(2.7), 1.12, 0.5, trim, 1.0);
  s.soft([0.62, 0.95, h.z(2.95)], [0.74, 0.34, 0.4], dark, 0.08); // dash
  s.ball([0.62, 1.08, h.z(3.2)], [0.17, 0.17, 0.02], trim, 10, 4);
  bench(s, 0.62, 0.82, h.z(3.75), 0.6, seat, 1, trim);
  bench(s, -0.62, 0.8, h.z(3.4), 0.62, seat, -1, trim);
  s.soft([-0.72, 0.66, h.z(4.6)], [0.5, 0.4, 1.7], seat);
  bench(s, 0, 0.8, h.z(5.7), 1.9, seat, 1, trim);
  s.mirrored((k) =>
    s.soft([k * 0.42, 0.78, h.z(1.8)], [0.36, 0.26, 0.95], seat),
  );
  s.soft([0, h.sheer(6.5) + 0.02, h.z(6.45)], [1.95, 0.16, 0.72], trim, 0.07); // sun pad over the engine
  s.box([0, 0.24, 3.45 + 0.3], [2.2, 0.07, 0.66], 0x6f675a); // swim platform
  s.mirrored((k) => {
    const foot: V3 = [k * 1.18, 0.98, h.z(3.3)],
      rear: V3 = [k * 1.16, 0.92, h.z(4.4)];
    s.tube(
      [
        foot,
        [k * 1.1, 1.85, h.z(3.6)],
        [k * 0.86, 2.24, h.z(3.8)],
        [0, 2.3, h.z(3.85)],
      ],
      0.034,
      gloss(trim, 0.7),
      6,
    );
    s.tube(
      [rear, [k * 1.08, 1.75, h.z(4.05)], [k * 0.86, 2.2, h.z(3.95)]],
      0.03,
      gloss(trim, 0.7),
      6,
    );
    s.at({ x: k * 1.2, y: 1.7, z: h.z(3.95), roll: k * 0.12 }, () =>
      s.soft([0, 0, 0], [0.05, 0.34, 1.35], k > 0 ? 0xf2b632 : 0x3b9c8f, 0.02),
    ); // boards in the racks
  });
  s.quad(
    [-0.8, 2.3, h.z(4.6)],
    [0.8, 2.3, h.z(4.6)],
    [0.8, 2.34, h.z(3.6)],
    [-0.8, 2.34, h.z(3.6)],
    trim,
  );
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
export function bowrider(shade = true): Model {
  const m = model(6.3, 2.45),
    s = m.body,
    seat = 0xf0ece1;
  const h = planingHull(s, {
    length: 6.3,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.4,
    side: gloss(WHITE, 0.85),
    stripe: tinted(0.85),
    bottom: gloss(0xe2e2dc, 0.6),
    deck: gloss(WHITE, 0.75),
    rail: 0x30373b,
    cockpits: [
      {
        from: 0.9,
        to: 2.2,
        width: 1.55,
        floor: 0.5,
        inside: seat,
        sole: 0xb9b2a2,
      },
      {
        from: 2.5,
        to: 5.5,
        width: 1.95,
        floor: 0.32,
        inside: seat,
        sole: 0xb9b2a2,
      },
    ],
  });
  windshield(m, h.z(2.4), h.sheer(2.5), 1.08, 0.46, CHROME, 1.0);
  s.soft([0.58, 0.92, h.z(2.75)], [0.72, 0.32, 0.36], 0x4a5257, 0.08).ball(
    [0.58, 1.03, h.z(3.0)],
    [0.17, 0.17, 0.02],
    DARK,
    10,
    4,
  );
  bench(s, 0.58, 0.82, h.z(3.45), 0.58, seat, 1, tinted(0.2));
  bench(s, -0.58, 0.82, h.z(3.45), 0.58, seat, 1, tinted(0.2));
  bench(s, 0, 0.78, h.z(5.15), 1.8, seat, 1, tinted(0.2));
  s.mirrored((k) =>
    s.soft([k * 0.38, 0.76, h.z(1.72)], [0.34, 0.26, 0.85], seat),
  );
  outboard(s, 3.2, 0.45, DARK);
  if (shade) {
    const top = [
      [-1.05, 1.98],
      [-0.6, 2.1],
      [0, 2.14],
      [0.6, 2.1],
      [1.05, 1.98],
    ];
    s.skin(
      [h.z(2.9), h.z(3.8), h.z(4.8)].map((z, i) =>
        top.map(([x, y]) => [x, y + (i === 1 ? 0.05 : 0), z] as V3).reverse(),
      ),
      tinted(0.05),
    );
    s.mirrored((k) =>
      s.tube(
        [
          [k * 1.05, 1.98, h.z(2.9)],
          [k * 1.1, 0.86, h.z(3.85)],
          [k * 1.05, 1.98, h.z(4.8)],
        ],
        0.016,
        CHROME,
        4,
        false,
      ),
    );
  }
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
export function woodie(): Model {
  const m = model(7.4, 2.2),
    s = m.body,
    wood = gloss(0x74300f, 1),
    plank = gloss(0x8d4118, 1),
    leather = gloss(0xe6d6b4, 0.35);
  const h = planingHull(s, {
    length: 7.4,
    beam: 2.2,
    bow: 0.98,
    stern: 0.66,
    draft: 0.42,
    shoulder: 0.36,
    crown: 0.13,
    side: wood,
    stripe: wood,
    bottom: gloss(0x7c2a20, 0.5),
    deck: plank,
    rail: CHROME,
    cockpits: [
      {
        from: 2.75,
        to: 4.05,
        width: 1.62,
        floor: 0.2,
        inside: leather,
        sole: 0x5c2a14,
      },
      {
        from: 5.2,
        to: 6.25,
        width: 1.5,
        floor: 0.2,
        inside: leather,
        sole: 0x5c2a14,
      },
    ],
  });
  for (const x of [-0.62, -0.46, -0.3, -0.14, 0, 0.14, 0.3, 0.46, 0.62])
    for (const [a, b] of [
      [0.75 + Math.abs(x) * 1.2, 2.72],
      [4.1, 5.17],
      [6.3, 7.3],
    ]) {
      const y = (f: number) =>
        h.sheer(f) + 0.13 * 0.3 * (1 - (x / 0.9) ** 2) + 0.006;
      if (b > a)
        s.quad(
          [x - 0.008, y(b), h.z(b)],
          [x + 0.008, y(b), h.z(b)],
          [x + 0.008, y(a), h.z(a)],
          [x - 0.008, y(a), h.z(a)],
          0xe8cf9f,
        );
    }
  s.tube(
    h.stem.map(([x, y, z]) => [x, y, z - 0.012] as V3),
    0.028,
    CHROME,
    5,
  ); // cutwater
  windshield(m, h.z(2.62), h.sheer(2.65) + 0.03, 0.86, 0.34, CHROME, 0.3, 0.6);
  bench(s, 0, 0.62, h.z(3.72), 1.5, leather, 1);
  bench(s, 0, 0.6, h.z(5.95), 1.4, leather, 1);
  s.ball([0.42, 0.95, h.z(3.12)], [0.19, 0.19, 0.02], 0xf3efe4, 12, 4).tube(
    [
      [0.42, 0.95, h.z(3.12)],
      [0.42, 0.85, h.z(2.85)],
    ],
    0.02,
    CHROME,
    5,
  );
  s.mirrored((k) =>
    s.ball(
      [k * 0.45, h.sheer(1.4) + 0.03, h.z(1.4)],
      [0.05, 0.05, 0.12],
      CHROME,
      6,
      4,
    ),
  );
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
export function fishingBoat(): Model {
  const m = model(5.1, 1.95),
    s = m.body;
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
    cockpits: [
      {
        from: 1.55,
        to: 3.9,
        width: 1.55,
        floor: 0.12,
        inside: 0x6e7a70,
        sole: 0x59635b,
      },
    ],
  });
  for (const f of [1.1, 2.7, 4.2])
    s.post(0, h.z(f), 0.3, 0.86, 0.03, CHROME, 5)
      .soft([0, 0.92, h.z(f)], [0.42, 0.1, 0.4], 0x2c3a3f)
      .soft([0, 1.1, h.z(f) + 0.2], [0.42, 0.34, 0.06], 0x2c3a3f);
  outboard(s, 2.6, 0.3, 0x1b1f22);
  for (const [x, z, y] of [
    [0.8, -0.5, 1.5],
    [0.85, 1.2, 1.35],
  ])
    s.tube(
      [
        [x * 0.7, 0.5, z],
        [x * 2.2, y, z - 0.3],
        [x * 3.3, y + 0.12, z - 0.45],
      ],
      (t) => 0.014 - 0.009 * t,
      0x3a2c22,
      3,
      false,
    ); // rods
  m.seats = [
    { x: 0, y: 0.95, z: h.z(1.1), pose: "sit" },
    { x: 0, y: 0.95, z: h.z(4.2), yaw: 2.2, pose: "sit" },
  ];
  return m;
}

export function pontoon(): Model {
  const m = model(7.6, 2.6),
    s = m.body,
    seat = 0xe7e0d0,
    L = 7.6;
  s.mirrored((k) => {
    s.tube(
      [
        [k * 0.92, 0.12, L / 2],
        [k * 0.92, 0.12, -L / 2 + 0.9],
        [k * 0.92, 0.3, -L / 2 + 0.05],
      ],
      (t) => (t < 0.9 ? 0.32 : 0.05),
      gloss(0xb9c0c4, 0.7),
      10,
    );
    s.box([k * 1.27, 0.98, 0.35], [0.05, 0.62, 5.5], tinted(0.5), CHROME);
    s.tube(
      [
        [k * 1.27, 1.32, -2.4],
        [k * 1.27, 1.32, 3.1],
      ],
      0.025,
      CHROME,
      5,
    );
  });
  s.box([0, 0.56, 0], [2.6, 0.14, L], 0xcfd3d2, 0xa79d8a)
    .box([0, 0.98, -2.42], [2.5, 0.62, 0.05], tinted(0.5), CHROME)
    .box([-0.65, 0.98, 3.1], [1.25, 0.62, 0.05], tinted(0.5), CHROME);
  s.mirrored((k) => {
    s.soft([k * 0.93, 0.86, -1.3], [0.58, 0.44, 1.9], seat).soft(
      [k * 1.18, 1.16, -1.3],
      [0.12, 0.36, 1.9],
      seat,
      0.05,
    );
  });
  s.soft([-0.93, 0.86, 1.9], [0.58, 0.44, 1.8], seat).soft(
    [0.6, 1.05, 0.6],
    [0.7, 0.86, 0.5],
    0xd9d4c8,
    0.1,
  );
  bench(s, 0.6, 1.0, 1.35, 0.6, seat, 1);
  s.ball([0.6, 1.5, 0.9], [0.17, 0.17, 0.02], DARK, 10, 4);
  const top = [
    [-1.2, 2.72],
    [-0.7, 2.85],
    [0, 2.9],
    [0.7, 2.85],
    [1.2, 2.72],
  ];
  s.skin(
    [0.1, 1.5, 3.0].map((z, i) =>
      top.map(([x, y]) => [x, y + (i === 1 ? 0.06 : 0), z] as V3).reverse(),
    ),
    tinted(0.05),
  );
  s.mirrored((k) => {
    s.tube(
      [
        [k * 1.2, 2.72, 0.1],
        [k * 1.27, 1.3, 1.5],
        [k * 1.2, 2.72, 3.0],
      ],
      0.02,
      CHROME,
      5,
      false,
    );
  });
  outboard(s, L / 2, 0.42, 0xe8e8e4);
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

export function jetSki(): Model {
  const m = model(3.2, 1.2),
    s = m.body;
  planingHull(s, {
    length: 3.2,
    beam: 1.2,
    bow: 0.6,
    stern: 0.36,
    draft: 0.2,
    shoulder: 0.45,
    crown: 0.1,
    side: gloss(WHITE, 0.85),
    bottom: gloss(0x2b3034, 0.6),
    deck: tinted(0.9),
    stripe: tinted(0.9),
    cockpits: [],
  });
  // A hood that swells up to the bars, then a long saddle between two footwells.
  const hump = (
    [
      [-1.35, 0.1, 0.62],
      [-1.0, 0.26, 0.8],
      [-0.6, 0.3, 1.02],
      [-0.42, 0.24, 1.06],
      [-0.2, 0.2, 0.86],
    ] as const
  ).map(
    ([z, w, y]) =>
      [
        [w * 1.25, 0.5, z],
        [w, lerp(0.5, y, 0.7), z],
        [0, y, z],
        [-w, lerp(0.5, y, 0.7), z],
        [-w * 1.25, 0.5, z],
      ] as V3[],
  );
  s.skin(hump.map((r) => [...r].reverse()).reverse(), tinted(0.9)).soft(
    [0, 0.68, 0.5],
    [0.36, 0.44, 1.5],
    DARK,
    0.12,
  );
  s.mirrored((k) =>
    s.soft([k * 0.39, 0.47, 0.45], [0.26, 0.05, 1.5], 0x3b4246, 0.02),
  );
  s.tube(
    [
      [-0.36, 1.12, -0.36],
      [0, 1.08, -0.45],
      [0.36, 1.12, -0.36],
    ],
    0.025,
    DARK,
    5,
  );
  m.seats = [
    { x: 0, y: 0.92, z: 0.28, pose: "helm", wheel: [0, 1.13, -0.37, 0.31] },
    { x: 0, y: 0.92, z: 0.82, pose: "sit" },
  ];
  return m;
}

// ---- Paddled craft and floats

/** Kayaks (sit-in) and canoes: pointed at both ends. */
export function paddled(kind: "kayak" | "canoe"): Model {
  const canoe = kind === "canoe",
    L = canoe ? 5.0 : 4.2,
    B = canoe ? 0.9 : 0.66,
    m = model(L, B),
    s = m.body,
    high = canoe ? 0.36 : 0.24;
  const rows: V3[][] = [],
    top: V3[][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * 2 - 1,
      w = (B / 2) * Math.max(0.02, 1 - Math.abs(t) ** 2.2),
      y = high + Math.abs(t) ** 3 * (canoe ? 0.3 : 0.14),
      z = (-t * L) / 2,
      k = -0.1 + Math.abs(t) ** 4 * (high + 0.05);
    rows.push([
      [w, y, z],
      [w * 0.8, k * 0.3, z],
      [0, k, z],
      [-w * 0.8, k * 0.3, z],
      [-w, y, z],
    ]);
    top.push([
      [-w, y, z],
      [0, y + (canoe ? 0 : 0.07), z],
      [w, y, z],
    ]);
  }
  s.skin(rows, tinted(0.7));
  if (canoe) {
    s.skin(
      rows.map((r) =>
        r.map((p) => [p[0] * 0.93, p[1] + 0.03, p[2]] as V3).reverse(),
      ),
      0xb98a52,
    );
    for (const z of [-1.4, 0, 1.4])
      s.box([0, 0.3, z], [0.78, 0.04, 0.22], 0x9b6a35);
    m.seats = [
      { x: 0, y: 0.32, z: -1.4, pose: "sit" },
      { x: 0, y: 0.32, z: 1.4, pose: "sit" },
    ];
  } else {
    s.skin(top, (i, _) => (i === 5 || i === 6 ? null : tinted(0.7)));
    s.skin(
      [0, 1].map((k) =>
        Array.from({ length: 9 }, (_, j) => {
          const a = (j / 8) * Math.PI * 2;
          return [
            Math.cos(a) * 0.25,
            0.3 + k * 0.05,
            -Math.sin(a) * 0.42,
          ] as V3;
        }),
      ),
      DARK,
    );
    m.seats = [{ x: 0, y: 0.16, z: 0.12, pose: "sit" }];
  }
  return m;
}

export function paddleboard(): Model {
  const m = model(3.3, 0.8),
    s = m.body,
    rim = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2,
        c = Math.cos(a),
        k = Math.sin(a);
      return [
        Math.sign(c) * Math.abs(c) ** 0.8 * 0.4,
        0,
        -Math.sign(k) * Math.abs(k) ** 0.8 * 1.65,
      ] as V3;
    });
  const lift = (y: number, f: number) =>
    rim.map(([x, , z]) => [x * f, y + Math.max(0, -z - 1) * 0.12, z * f] as V3);
  s.skin(
    [lift(-0.03, 0.94), lift(0.06, 1), lift(0.1, 0.95)],
    tinted(0.6),
    true,
  ).fan(lift(0.1, 0.95), gloss(WHITE, 0.5));
  s.box([0, 0.104, 0.35], [0.56, 0.008, 1.7], tinted(0.1));
  m.seats = [{ x: 0, y: 0.11, z: 0.1, pose: "stand" }];
  return m;
}

/** Paddles. Kayak: two blades, held across. Canoe and board: one blade, hanging from the grip. */
export function paddle(kind: "kayak" | "canoe" | "board"): { body: Shape } {
  const s = new Shape(),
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
export function tube(riders: 1 | 2 | 3 = 2): Model {
  const w = riders === 1 ? 0.75 : riders === 2 ? 1.0 : 1.3,
    m = model(1.9, w * 2),
    s = m.body,
    rows: V3[][] = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2,
      c = Math.cos(a),
      k = Math.sin(a),
      x = Math.sign(c) * Math.abs(c) ** 0.75,
      z = Math.sign(k) * Math.abs(k) ** 0.75;
    rows.push(
      Array.from({ length: 9 }, (_, j) => {
        const b = (-j / 8) * Math.PI * 2,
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
    Math.floor(i / 3) % 2 ? tinted(0.45) : gloss(WHITE, 0.45),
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

export function swimRaft(): Model {
  const m = model(3, 3),
    s = m.body;
  s.mirrored((k) =>
    s.tube(
      [
        [k * 1.05, 0.02, -1.4],
        [k * 1.05, 0.02, 1.4],
      ],
      0.26,
      0x47708f,
      8,
    ),
  );
  s.box([0, 0.36, 0], [3, 0.14, 3], 0xe9e6dc, 0xded8c8);
  for (let i = 0; i < 9; i++)
    s.box([0, 0.435, -1.34 + i * 0.335], [2.9, 0.012, 0.29], 0xf3f0e6);
  s.mirrored((k) =>
    s.tube(
      [
        [k * 0.24, -0.3, 1.52],
        [k * 0.24, 1.15, 1.52],
        [k * 0.24, 1.2, 1.25],
        [k * 0.24, 0.42, 1.2],
      ],
      0.024,
      CHROME,
      5,
    ),
  );
  for (const y of [-0.1, 0.18])
    s.tube(
      [
        [-0.24, y, 1.52],
        [0.24, y, 1.52],
      ],
      0.02,
      CHROME,
      5,
    );
  return m;
}

export function buoy(kind: "mark" | "nowake" | "mooring"): Shape {
  const s = new Shape();
  if (kind === "mark")
    s.tube(
      [
        [0, -0.3, 0],
        [0, 0.1, 0],
        [0, 1.5, 0],
        [0, 1.62, 0],
      ],
      (t) => (t < 0.2 ? 0.4 : t < 0.9 ? 0.62 - t * 0.12 : 0.3),
      gloss(0xf26a1b, 0.4),
      12,
    );
  else if (kind === "nowake")
    s.tube(
      [
        [0, -0.4, 0],
        [0, 1.25, 0],
        [0, 1.32, 0],
      ],
      (t) => (t < 0.95 ? 0.14 : 0.06),
      WHITE,
      10,
    )
      .tube(
        [
          [0, 0.95, 0],
          [0, 1.05, 0],
        ],
        0.146,
        0xf26a1b,
        10,
        false,
      )
      .tube(
        [
          [0, 0.3, 0],
          [0, 0.4, 0],
        ],
        0.146,
        0xf26a1b,
        10,
        false,
      );
  else
    s.ball([0, 0.12, 0], 0.27, WHITE, 10, 6).tube(
      [
        [0, 0.06, 0],
        [0, 0.16, 0],
      ],
      0.276,
      0x2f6fb3,
      10,
      false,
    );
  return s;
}

// ---- Scows: flat, wide-bowed racing sailboats

export interface Rig {
  mast: number;
  foot: number;
  boom: number;
  z: number;
  jib: number;
  jibHigh: number;
  kite: number;
  bowsprit: number;
  roach: number;
}
export type ScowClass = "A" | "E" | "C";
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

export function scow(kind: ScowClass): Model {
  const { length: L, beam: B, rig } = SCOWS[kind],
    m = model(L, B),
    s = m.body,
    n = 16,
    rows: V3[][] = [],
    deck: V3[][] = [],
    free = 0.05 * L ** 0.95;
  const well = [0.3, 0.72]; // cockpit from stern, as a share of the length
  const T = [
    ...new Set([...Array.from({ length: n + 1 }, (_, i) => i / n), ...well]),
  ].sort((a, b) => a - b);
  for (const t of T) {
    const w =
        (B / 2) *
        (0.8 + 0.2 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5)) *
        (t < 0.55 ? 1 : 1 - 0.52 * ((t - 0.55) / 0.45) ** 2.3),
      z = L / 2 - t * L;
    const y = free * (0.86 + 0.18 * t * t),
      low =
        lerp(-0.1, y - 0.1, smooth(0.6, 1.02, t) ** 1.3) +
        0.1 * smooth(0.25, 0, t);
    rows.push([
      [w, y, z],
      [w * 0.97, low + (y - low) * 0.42, z],
      [w * 0.78, low + 0.015, z],
      [0, low - 0.03, z],
      [-w * 0.78, low + 0.015, z],
      [-w * 0.97, low + (y - low) * 0.42, z],
      [-w, y, z],
    ]);
    const open = t >= well[0] - 1e-6 && t <= well[1] + 1e-6,
      k = open ? B * 0.27 : w * 0.55;
    deck.push([
      [-w, y, z],
      [-k, y + 0.06, z],
      [0, y + 0.08, z],
      [k, y + 0.06, z],
      [w, y, z],
    ]);
  }
  s.skin(rows, (_, j) =>
    j === 0 || j === 5 ? tinted(0.9) : gloss(WHITE, 0.85),
  )
    .fan([...rows[0]].reverse(), gloss(WHITE, 0.8))
    .fan(rows[rows.length - 1], tinted(0.9));
  const inWell = (i: number) =>
    T[i] >= well[0] - 1e-6 && T[i + 1] <= well[1] + 1e-6;
  s.skin(deck, (i, j) =>
    inWell(i) && (j === 1 || j === 2) ? null : gloss(0xe9ebe9, 0.45),
  );
  const open = deck.filter(
      (_, i) => T[i] >= well[0] - 1e-6 && T[i] <= well[1] + 1e-6,
    ),
    down = (p: V3): V3 => [p[0], 0.06, p[2]];
  s.skin(
    open.map((q) => [q[1], down(q[1])]),
    0xdfe2df,
  )
    .skin(
      open.map((q) => [down(q[3]), q[3]]),
      0xdfe2df,
    )
    .skin(
      open.map((q) => [down(q[1]), down(q[3])]),
      0xc4c9c6,
    );
  s.quad(down(open[0][1]), down(open[0][3]), open[0][3], open[0][1], 0xdfe2df);
  // Mast, spreaders and stays. The boom moves with the sail, so it is drawn there.
  const top = rig.mast,
    black = gloss(0x3a4146, 0.6),
    hound = top * (rig.jibHigh || 0.8);
  s.tube(
    [
      [0, free, rig.z],
      [0, top * 0.6, rig.z + 0.02],
      [0, top, rig.z + top * 0.035],
    ],
    (t) => 0.055 * (L / 8.5) * (1 - t * 0.45),
    black,
    6,
  );
  s.tube(
    [
      [-0.42, hound * 0.55, rig.z + 0.12],
      [0, hound * 0.55, rig.z + 0.02],
      [0.42, hound * 0.55, rig.z + 0.12],
    ],
    0.018,
    black,
    4,
  );
  s.mirrored((k) => {
    s.tube(
      [
        [k * B * 0.42, free, rig.z + 0.3],
        [k * 0.42, hound * 0.55, rig.z + 0.12],
        [0, hound, rig.z + hound * 0.035],
      ],
      0.007,
      0x5c666b,
      3,
      false,
    );
  });
  if (rig.jib)
    s.tube(
      [
        [0, free * 1.05, rig.z - rig.jib],
        [0, hound, rig.z + hound * 0.035],
      ],
      0.008,
      0x5c666b,
      3,
      false,
    );
  // Crew sit along the high side.
  const { crew } = SCOWS[kind];
  m.seats = Array.from({ length: crew }, (_, i) => ({
    x: B * 0.44,
    y: free + 0.08,
    z: L * (0.24 - (i * 0.34) / Math.max(1, crew - 1)),
    pose: "rail" as const,
  }));
  return m;
}

/** A small cruising sailboat on its mooring: bare mast, covered mainsail, and the buoy it is tied to. */
export function sloop(): Model {
  const L = 7.6,
    B = 2.5,
    m = model(L, B),
    s = m.body,
    rows: V3[][] = [],
    deck: V3[][] = [],
    white = gloss(WHITE, 0.7),
    metal = gloss(0xb9bfc2, 0.6),
    T = [0, 0.08, 0.2, 0.36, 0.52, 0.68, 0.82, 0.93, 1],
    well = 0.36;
  for (const t of T) {
    const w =
        (B / 2) *
        (t < 0.42
          ? 0.74 + 0.26 * Math.sin((t / 0.42) * Math.PI * 0.5)
          : Math.max(0.015, 1 - ((t - 0.42) / 0.58) ** 2.1) ** 0.86),
      y = 0.8 + 0.3 * (t - 0.25) ** 2 * 1.6,
      z = L / 2 - t * L,
      low = lerp(-0.08, y - 0.12, smooth(0.8, 1.02, t) ** 1.5),
      over = 0.5 * smooth(0.7, 1, t) * 0.8;
    const at = (x: number, h: number): V3 => [
      x,
      h,
      z + over * clamp((y - h) / 1.1),
    ];
    rows.push([
      at(w, y),
      at(w * 0.985, y - 0.13),
      at(w * 0.9, lerp(low, y, 0.42)),
      at(w * 0.62, low),
      at(0, low - 0.3),
      at(-w * 0.62, low),
      at(-w * 0.9, lerp(low, y, 0.42)),
      at(-w * 0.985, y - 0.13),
      at(-w, y),
    ]);
    const k = t <= well ? Math.min(0.62, w * 0.62) : w * 0.6;
    deck.push([
      [-w, y, z],
      [-k, y + 0.05, z],
      [0, y + 0.07, z],
      [k, y + 0.05, z],
      [w, y, z],
    ]);
  }
  s.skin(rows, (_, j) =>
    j === 0 || j === 7 ? gloss(0x2c3a52, 0.6) : tinted(0.8),
  ).fan([...rows[0]].reverse(), tinted(0.8));
  s.skin(deck, (i, j) =>
    T[i + 1] <= well + 1e-6 && i > 0 && (j === 1 || j === 2)
      ? null
      : gloss(0xe6e4dc, 0.35),
  );
  // Cockpit with two benches, then the cabin.
  const back = deck[1],
    front = deck[3],
    floor = 0.36,
    down = (p: V3): V3 => [p[0], floor, p[2]];
  for (const j of [1, 3])
    s.quad(back[j], front[j], down(front[j]), down(back[j]), 0xdcd8cc);
  s.quad(back[1], back[3], down(back[3]), down(back[1]), 0xdcd8cc)
    .quad(front[1], front[3], down(front[3]), down(front[1]), 0x7a5230)
    .quad(
      down(back[1]),
      down(back[3]),
      down(front[3]),
      down(front[1]),
      0x8d6a43,
    );
  s.mirrored((k) =>
    s.box(
      [k * 0.5, 0.62, lerp(back[2][2], front[2][2], 0.5)],
      [0.3, 0.06, 1.9],
      0x9b7448,
    ),
  );
  s.skin(
    [
      [1.05, 0.7, 1.24],
      [0.2, 0.74, 1.3],
      [-0.9, 0.62, 1.24],
      [-1.55, 0.34, 1.02],
    ].map(
      ([z, w, y]) =>
        [
          [-w, 0.86, z],
          [-w * 0.86, y, z],
          [w * 0.86, y, z],
          [w, 0.86, z],
        ] as V3[],
    ),
    white,
  ).quad(
    [-0.7, 0.86, 1.05],
    [0.7, 0.86, 1.05],
    [0.6, 1.24, 1.05],
    [-0.6, 1.24, 1.05],
    white,
  );
  s.mirrored((k) =>
    s.box([k * 0.69, 1.07, 0.15], [0.02, 0.13, 1.2], gloss(0x26333c, 0.9)),
  );
  // Mast, stays, and the boom with its cover.
  const mast = -0.55,
    top = 10.1;
  s.tube(
    [
      [0, 1.2, mast],
      [0, top, mast + 0.12],
    ],
    (t) => 0.062 - 0.02 * t,
    metal,
    6,
  ).tube(
    [
      [-0.62, 5.8, mast + 0.12],
      [0, 5.8, mast + 0.05],
      [0.62, 5.8, mast + 0.12],
    ],
    0.022,
    metal,
    4,
  );
  s.tube(
    [
      [0, 1.0, -L / 2 + 0.1],
      [0, top - 0.6, mast + 0.1],
    ],
    0.009,
    0x6b7478,
    3,
    false,
  )
    .tube(
      [
        [0, 0.86, L / 2 - 0.05],
        [0, top, mast + 0.12],
      ],
      0.009,
      0x6b7478,
      3,
      false,
    )
    .mirrored((k) =>
      s.tube(
        [
          [k * 1.1, 0.84, mast + 0.25],
          [k * 0.62, 5.8, mast + 0.12],
          [0, top - 0.3, mast + 0.1],
        ],
        0.009,
        0x6b7478,
        3,
        false,
      ),
    );
  s.tube(
    [
      [0, 1.9, mast + 0.05],
      [0, 1.98, mast + 1.4],
      [0, 1.9, mast + 3.3],
    ],
    (t) => 0.15 - 0.075 * t,
    0x26456e,
    7,
  ).tube(
    [
      [0, 1.72, mast + 3.3],
      [0, 1.72, mast + 0.05],
    ],
    0.05,
    metal,
    5,
  );
  s.tube(
    [
      [0, 1.1, -L / 2 + 0.35],
      [0, 1.6, -L / 2 + 0.55],
      [0, 8.9, mast - 0.25],
    ],
    (t) => 0.05 - 0.02 * t,
    0xe6e2d6,
    5,
  ); // rolled-up jib
  // The buoy, just ahead.
  s.ball([0, 0.1, -L / 2 - 1.9], 0.27, WHITE, 8, 5)
    .tube(
      [
        [0, 0.05, -L / 2 - 1.9],
        [0, 0.15, -L / 2 - 1.9],
      ],
      0.276,
      0x2f6fb3,
      8,
      false,
    )
    .tube(
      [
        [0, 0.32, -L / 2 - 1.85],
        [0, 0.95, -L / 2 + 0.12],
      ],
      0.014,
      0xcfc9b8,
      3,
      false,
    );
  return m;
}

// ---- Things to float on

/** An inflatable ring, big enough to sit in. */
export function ring(
  width = 0.56,
  thick = 0.16,
  paint: Paint = tinted(0.5),
  every = 3,
): Shape {
  const s = new Shape(),
    n = 14,
    rows = Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return Array.from({ length: 8 }, (_, j) => {
        const b = (-j / 7) * Math.PI * 2;
        return [
          Math.cos(a) * (width + Math.cos(b) * thick),
          thick * 0.75 + Math.sin(b) * thick,
          Math.sin(a) * (width + Math.cos(b) * thick),
        ] as V3;
      });
    });
  return s.skin(rows, (i) =>
    Math.floor(i / every) % 2 ? gloss(WHITE, 0.5) : paint,
  );
}

export function flamingo(): Shape {
  const pink = gloss(0xf26d9a, 0.5),
    s = ring(0.62, 0.22, pink, 99);
  s.tube(
    [
      [0, 0.3, -0.72],
      [0, 0.78, -0.98],
      [0, 1.16, -0.86],
      [0, 1.24, -0.66],
      [0, 1.1, -0.58],
    ],
    (t) => 0.12 - 0.035 * t,
    pink,
    7,
  )
    .ball([0, 1.2, -0.66], [0.13, 0.13, 0.17], pink, 8, 5)
    .tube(
      [
        [0, 1.18, -0.8],
        [0, 1.1, -0.97],
      ],
      (t) => 0.055 - 0.04 * t,
      0x2b2320,
      5,
    );
  s.tube(
    [
      [0, 0.36, 0.74],
      [0, 0.62, 0.98],
    ],
    (t) => 0.15 - 0.1 * t,
    pink,
    6,
  );
  return s;
}

/** An air mattress with a pillow. */
export function lounger(): Shape {
  const s = new Shape(),
    c = tinted(0.5);
  for (let i = 0; i < 6; i++)
    s.soft(
      [0, 0.08, -0.62 + i * 0.29],
      [0.76, 0.17, 0.28],
      i % 2 ? gloss(WHITE, 0.5) : c,
      0.07,
    );
  return s.soft([0, 0.17, -0.88], [0.72, 0.2, 0.26], c, 0.09);
}

/** A floating foam mat, long enough for a few people. */
export function mat(): Shape {
  const s = new Shape(),
    rows = Array.from({ length: 9 }, (_, i) => {
      const z = -2.7 + i * 0.675,
        y = 0.05 + 0.018 * Math.sin(i * 1.9);
      return [
        [-0.92, y, z],
        [0, y + 0.012, z],
        [0.92, y, z],
      ] as V3[];
    });
  return s
    .skin([...rows].reverse(), gloss(0xf4b92e, 0.2))
    .skin(
      rows.map((r) => r.map(([x, y, z]) => [x, y - 0.05, z] as V3)),
      0x2b7fb8,
    )
    .skin(
      [
        rows.map((r) => r[2]),
        rows.map((r) => [r[2][0], r[2][1] - 0.05, r[2][2]] as V3),
      ],
      0x2b7fb8,
    )
    .skin(
      [
        rows.map((r) => [r[0][0], r[0][1] - 0.05, r[0][2]] as V3),
        rows.map((r) => r[0]),
      ],
      0x2b7fb8,
    );
}

// ---- The mail boat, laid out from a side-on photo of the Walworth and its published size (75 ft by 17 ft)

export const MAILBOAT = { length: 22.86, beam: 5.18 };

export function mailBoat(): Model {
  const L = MAILBOAT.length,
    half = MAILBOAT.beam / 2,
    m = model(L, MAILBOAT.beam),
    s = m.body,
    z = (fromBow: number) => fromBow - L / 2;
  const navy = gloss(NAVY, 0.8),
    white = gloss(0xe9e8e2, 0.4),
    wood = gloss(0x8b4219, 0.7),
    cream = 0xe6e0d0,
    floor = 0x8f8a7e,
    trim = gloss(RED, 0.5);
  // Hull: navy, red rail, white stripe, tan bottom at the waterline.
  const width = (f: number) =>
      half * (f < 7 ? 1 - (1 - f / 7) ** 2.1 : 1 - 0.1 * smooth(17, L, f)),
    sheer = (f: number) => 1.24 + 0.4 * (1 - f / L) ** 2;
  const F = [0, 0.35, 0.9, 1.7, 2.8, 4.2, 5.8, 7.5, 10, 13, 16, 19, 21.5, L],
    rows = F.map((f) => {
      const w = width(f),
        y = sheer(f),
        lean = 0.85 * Math.max(0, 1 - f / 3) ** 1.5,
        line = lerp(0.76, 1.06, (1 - f / L) ** 1.2);
      const p = (x: number, h: number): V3 => [
        x,
        h,
        z(f) + lean * clamp((y - h) / 2),
      ];
      const low = w * lerp(0.72, 0.95, clamp(f / 7)),
        right: V3[] = [
          p(w * 1.02, y),
          p(w * 1.02, y - 0.09),
          p(w, line + 0.035),
          p(w * 0.995, line - 0.035),
          p(lerp(low, w, 0.5), 0.12),
          p(low, 0.02),
          p(low * 0.86, -0.7),
        ];
      return [
        ...right,
        p(0, -1),
        ...right.map((q) => [-q[0], q[1], q[2]] as V3).reverse(),
      ];
    });
  s.skin(rows, (i, j) => {
    const k = Math.min(j, 13 - j);
    return k === 0
      ? trim
      : k === 2
        ? F[i] >= 1.7
          ? gloss(0xf1f0ea, 0.6)
          : navy
        : k === 4
          ? gloss(0xb4763f, 0.4)
          : k >= 5
            ? 0x7e4a2c
            : navy;
  });
  s.fan([...rows[rows.length - 1]].reverse(), navy);
  const deckRow = (f: number): V3[] => [
    [-width(f), sheer(f), z(f)],
    [width(f), sheer(f), z(f)],
  ];
  s.skin(
    [L, 21.5, 19, 16, 13, 10, 7.5, 5.8, 4.2, 2.8, 1.7, 0.9, 0.35, 0].map(
      deckRow,
    ),
    (i) => (i < 6 ? floor : gloss(0x5b6470, 0.4)),
  );
  // A band of wall between two heights, with a paint chosen by distance from the bow.
  const wall = (
    from: number,
    to: number,
    y0: (f: number) => number,
    y1: (f: number) => number,
    inset: number,
    paint: Paint,
    target = s,
    step = 1.6,
  ) => {
    const n = Math.max(1, Math.round((to - from) / step)),
      f = Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n)),
      x = (q: number) => Math.min(half - 0.05, width(q)) - inset;
    target.skin(
      f
        .map(
          (q) =>
            [
              [x(q), y1(q), z(q)],
              [x(q), y0(q), z(q)],
            ] as V3[],
        )
        .reverse(),
      paint,
    );
    target.skin(
      f
        .map(
          (q) =>
            [
              [-x(q), y0(q), z(q)],
              [-x(q), y1(q), z(q)],
            ] as V3[],
        )
        .reverse(),
      paint,
    );
  };
  const flat = (y: number) => () => y,
    sill = (f: number) => sheer(f) + 0.02,
    head = 2.42;
  // Main cabin: varnished posts, long windows, double doors, white windshield posts forward.
  wall(3.6, 18.35, sill, (f) => sheer(f) + 0.12, 0.12, gloss(0x7a3417, 0.7));
  wall(
    3.6,
    18.35,
    (f) => sheer(f) + 0.12,
    flat(head),
    0.14,
    gloss(0xffffff, 1),
    m.glass,
  );
  const posts = [
    3.9, 4.8, 6.35, 7.9, 9.35, 10.9, 12.4, 13.95, 15.5, 16.9, 17.4, 18.3,
  ];
  for (const f of posts)
    s.mirrored((k) =>
      s.box(
        [
          k * (Math.min(half - 0.05, width(f)) - 0.11),
          (sheer(f) + head) / 2,
          z(f),
        ],
        [0.09, head - sheer(f), f > 16.8 && f < 17 ? 0.5 : 0.11],
        f < 4.2 ? white : wood,
      ),
    );
  s.mirrored((k) => {
    const x = k * (half - 0.03);
    s.box([x, 1.74, z(8.6)], [0.09, 1.58, 1.3], wood);
    for (const d of [-0.32, 0.32])
      s.box(
        [x + k * 0.05, 1.95, z(8.6) + d],
        [0.012, 0.72, 0.4],
        gloss(0x30414a, 1),
      );
    s.box([x + k * 0.05, 1.74, z(8.6)], [0.012, 1.5, 0.025], 0x4b2410);
    s.box([x, 1.95, z(17.85)], [0.06, 0.8, 0.82], white);
    for (let i = 0; i < 4; i++)
      s.box(
        [x + k * 0.035, 1.68 + i * 0.18, z(17.85)],
        [0.02, 0.05, 0.7],
        0x9aa3a6,
      );
  });
  const w3 = half - 0.17,
    slope = (y: number) => z(lerp(2.9, 3.66, clamp((y - 1.6) / 0.85)));
  m.glass.skin(
    [
      [
        [-w3 * 0.72, 1.62, slope(1.6)],
        [w3 * 0.72, 1.62, slope(1.6)],
      ],
      [
        [-w3 * 0.82, head, slope(2.45)],
        [w3 * 0.82, head, slope(2.45)],
      ],
    ],
    gloss(0xffffff, 1),
  );
  for (const x of [-1, -0.33, 0.33, 1])
    s.tube(
      [
        [x * w3 * 0.72, 1.6, slope(1.6)],
        [x * w3 * 0.82, 2.46, slope(2.45)],
      ],
      0.045,
      white,
      5,
    );
  s.mirrored((k) =>
    m.glass.quad(
      [k * w3 * 0.72, 1.62, slope(1.6)],
      [k * (width(3.6) - 0.12), 1.62, z(3.7)],
      [k * (width(3.7) - 0.12), head, z(3.7)],
      [k * w3 * 0.82, head, slope(2.45)],
      gloss(0xffffff, 1),
    ),
  );
  // Lower roof with its navy edge.
  const roof = (
    from: number,
    to: number,
    y: number,
    thick: number,
    over: number,
    edge: Paint,
    top: Paint,
    round = 0,
  ) => {
    const f = Array.from({ length: 9 }, (_, i) => lerp(from, to, i / 8)),
      x = (q: number, i: number) =>
        Math.min(half, width(q) + 0.2) + over - (round && i === 0 ? round : 0);
    s.skin(
      f
        .map(
          (q, i) =>
            [
              [-x(q, i), y, z(q)],
              [-x(q, i), y + thick, z(q)],
              [0, y + thick + 0.07, z(q)],
              [x(q, i), y + thick, z(q)],
              [x(q, i), y, z(q)],
            ] as V3[],
        )
        .reverse(),
      (_, j) => (j === 0 || j === 3 ? edge : top),
    );
    s.skin(
      f
        .map(
          (q, i) =>
            [
              [x(q, i), y, z(q)],
              [-x(q, i), y, z(q)],
            ] as V3[],
        )
        .reverse(),
      0xd9d3c4,
    );
    for (const [q, i, k] of [
      [from, 0, 1],
      [to, 8, -1],
    ] as const)
      s.quad(
        [k * x(q, i), y, z(q)],
        [-k * x(q, i), y, z(q)],
        [-k * x(q, i), y + thick, z(q)],
        [k * x(q, i), y + thick, z(q)],
        edge,
      );
  };
  roof(3.45, 18.4, head, 0.2, 0.02, navy, 0xb9b6ab, 0.5);
  s.ball([0.5, 2.92, z(4.3)], [0.16, 0.16, 0.13], CHROME, 10, 6).post(
    0.5,
    z(4.3),
    2.66,
    2.84,
    0.04,
    CHROME,
  );
  // Upper deck: cream panels, wood rails, white posts and the navy canopy.
  const up = 2.72;
  wall(5.55, 17.7, flat(up + 0.02), flat(3.36), 0.06, cream);
  s.mirrored((k) => {
    for (const y of [3.42, 3.58])
      s.tube(
        [
          [k * (half - 0.08), y, z(5.6)],
          [k * (half - 0.08), y, z(17.7)],
        ],
        0.032,
        wood,
        5,
      );
    for (let i = 0; i < 9; i++) {
      const f = 6.35 + i * 1.41;
      s.box(
        [k * (half - 0.12), (3.36 + 4.46) / 2, z(f)],
        [0.055, 1.1, 0.07],
        white,
      );
    }
    s.tube(
      [
        [k * (half - 0.15), 3.3, z(5.4)],
        [k * (half - 0.1), 4.46, z(6.5)],
      ],
      0.028,
      white,
      5,
    );
  });
  const front: V3[] = [
    [-half + 0.06, up, z(4.75)],
    [half - 0.06, up, z(4.75)],
    [half - 0.06, 3.36, z(5.55)],
    [-half + 0.06, 3.36, z(5.55)],
  ];
  s.quad(front[1], front[0], front[3], front[2], cream);
  s.mirrored((k) =>
    s.tri(
      [k * (half - 0.06), up, z(4.75)],
      [k * (half - 0.06), 3.36, z(5.55)],
      [k * (half - 0.06), up, z(5.55)],
      cream,
    ),
  );
  s.tube(
    [
      [-half + 0.08, 3.42, z(5.6)],
      [half - 0.08, 3.42, z(5.6)],
    ],
    0.032,
    wood,
    5,
  );
  s.quad(
    [-half + 0.05, up, z(17.7)],
    [half - 0.05, up, z(17.7)],
    [half - 0.05, up, z(5.2)],
    [-half + 0.05, up, z(5.2)],
    floor,
  );
  s.at({ y: 3.62, z: z(5.42), pitch: -0.18 }, () =>
    s.box([0, 0, 0.03], [3.5, 0.5, 0.05], wood),
  ); // name board; the lettering is added with the boat
  const canopy = (f: number) => 4.46 + 0.22 * (1 - f / L);
  s.skin(
    [6.0, 6.5, 9, 12, 15, 18.45]
      .map(
        (f, i) =>
          [
            [-half + (i ? 0 : 0.35), canopy(f) - 0.05, z(f)],
            [-half + (i ? 0 : 0.35), canopy(f) + 0.12, z(f)],
            [0, canopy(f) + 0.3, z(f)],
            [half - (i ? 0 : 0.35), canopy(f) + 0.12, z(f)],
            [half - (i ? 0 : 0.35), canopy(f) - 0.05, z(f)],
          ] as V3[],
      )
      .reverse(),
    (_, j) => (j === 0 || j === 3 ? navy : 0x2d3a52),
  );
  s.skin(
    [6.0, 12, 18.45]
      .map(
        (f) =>
          [
            [half, canopy(f) - 0.04, z(f)],
            [-half, canopy(f) - 0.04, z(f)],
          ] as V3[],
      )
      .reverse(),
    0xa39d90,
  );
  // Stair house, its sloped white fairing, and the enclosed stern.
  s.mirrored((k) => {
    s.box([k * (half - 0.1), 3.6, z(17.75)], [0.1, 1.72, 0.1], wood)
      .box([k * (half - 0.1), 3.6, z(18.4)], [0.1, 1.72, 0.12], wood)
      .box([k * (half - 0.1), 3.05, z(18.08)], [0.07, 0.6, 0.6], wood);
    s.fan(
      [
        [k * (half - 0.12), 3.42, z(18.45)],
        [k * (half - 0.12), 3.42, z(19.8)],
        [k * (half - 0.12), 4.45, z(18.45)],
      ],
      white,
    );
    m.glass.quad(
      [k * (half - 0.12), 3.36, z(17.8)],
      [k * (half - 0.12), 3.36, z(18.36)],
      [k * (half - 0.12), 4.4, z(18.36)],
      [k * (half - 0.12), 4.4, z(17.8)],
      gloss(0xffffff, 1),
    );
  });
  s.quad(
    [-half + 0.12, 3.44, z(19.8)],
    [half - 0.12, 3.44, z(19.8)],
    [half - 0.12, 4.45, z(18.45)],
    [-half + 0.12, 4.45, z(18.45)],
    white,
  );
  wall(18.45, 22.35, (f) => sheer(f), flat(2.17), 0.04, white);
  wall(18.45, 22.35, flat(2.17), flat(3.22), 0.1, gloss(0xffffff, 1), m.glass);
  for (const f of [18.5, 19.95, 20.75, 21.5, 22.3])
    s.mirrored((k) =>
      s.box([k * (width(f) - 0.08), 2.7, z(f)], [0.08, 1.06, 0.09], white),
    );
  s.quad(
    [-width(22.3), 1.24, z(22.35)],
    [width(22.3), 1.24, z(22.35)],
    [width(22.3), 2.17, z(22.35)],
    [-width(22.3), 2.17, z(22.35)],
    white,
  );
  for (const x of [-0.9, -0.3, 0.3, 0.9])
    s.box([x * width(22.3), 2.7, z(22.32)], [0.08, 1.06, 0.08], white);
  roof(18.45, 22.5, 3.22, 0.18, 0.03, navy, 0xb9b6ab);
  // Decks inside, benches upstairs and down.
  s.quad(
    [-half + 0.2, 1.3, z(22.3)],
    [half - 0.2, 1.3, z(22.3)],
    [half - 0.2, 1.3, z(3.8)],
    [-half + 0.2, 1.3, z(3.8)],
    floor,
  );
  for (let i = 0; i < 8; i++)
    s.mirrored((k) => {
      const f = 6.9 + i * 1.32;
      s.box([k * 1.42, up + 0.42, z(f)], [1.8, 0.06, 0.42], 0x7b5637)
        .box([k * 1.42, up + 0.72, z(f) + 0.22], [1.8, 0.42, 0.05], 0x7b5637)
        .box([k * 1.42, up + 0.2, z(f)], [1.5, 0.4, 0.05], 0x4a4a48);
    });
  for (let i = 0; i < 6; i++)
    s.mirrored((k) => {
      const f = 10.2 + i * 1.2;
      s.box([k * 1.6, 1.72, z(f)], [1.2, 0.06, 0.42], 0x3d4654).box(
        [k * 1.6, 1.95, z(f) + 0.22],
        [1.2, 0.4, 0.05],
        0x3d4654,
      );
    });
  s.box([0.7, 1.75, z(4.5)], [1.1, 0.9, 0.5], wood); // helm
  // Rub rail, staffs, rails at the bow.
  s.box([0, 1.12, z(L) + 0.18], [half * 1.7, 0.22, 0.36], 0x2a2320);
  s.tube(
    [
      [0, 1.6, z(0.3)],
      [0, 3.55, z(0.12)],
    ],
    0.022,
    white,
    5,
  )
    .tube(
      [
        [0, 1.25, z(L) + 0.1],
        [0, 5.75, z(L) + 1.15],
      ],
      0.035,
      white,
      5,
    )
    .ball([0, 5.8, z(L) + 1.16], 0.07, 0xd6b04a, 6, 4);
  s.mirrored((k) =>
    s.tube(
      [
        [k * width(0.9) * 0.9, 1.6, z(0.95)],
        [k * width(0.9) * 0.9, 2.1, z(1.0)],
        [k * width(2.5) * 0.92, 2.1, z(2.6)],
        [k * width(2.5) * 0.92, 1.55, z(2.6)],
      ],
      0.018,
      CHROME,
      5,
    ),
  );
  for (let i = 0; i < 8; i++)
    for (const x of [-1.95, -1.2, 1.2, 1.95])
      m.seats.push({ x, y: up + 0.46, z: z(6.9 + i * 1.32), pose: "sit" });
  for (let i = 0; i < 6; i++)
    for (const x of [-1.7, 1.7])
      m.seats.push({ x, y: 1.76, z: z(10.2 + i * 1.2), pose: "sit" });
  m.seats.push({ x: 0.7, y: 1.3, z: z(5.15), pose: "stand" });
  return m;
}

// ---- Boats in their slips. There are hundreds, so they are plainer; each takes its color from the aerial photo.

/** A runabout under its fitted cover. */
export function coveredBoat(): Model {
  const m = model(6.4, 2.45),
    s = m.body;
  planingHull(s, {
    length: 6.4,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.3,
    side: gloss(WHITE, 0.7),
    stripe: tinted(0.7),
    bottom: gloss(0xe2e2dc, 0.5),
    deck: gloss(WHITE, 0.6),
    cockpits: [],
    plain: true,
  });
  const rows = [
    [3.1, 0.78, 1.04],
    [2, 1.15, 1.2],
    [0.4, 1.2, 1.62],
    [-0.6, 1.16, 1.58],
    [-1.8, 0.86, 1.2],
    [-2.7, 0.35, 1.06],
  ].map(
    ([z, x, y]) =>
      [
        [-x, 0.84, z],
        [-x * 0.7, lerp(0.9, y, 0.75), z],
        [0, y, z],
        [x * 0.7, lerp(0.9, y, 0.75), z],
        [x, 0.84, z],
      ] as V3[],
  );
  s.skin(rows, tinted(0.05));
  return m;
}

/** An open runabout. */
export function openBoat(): Model {
  const m = model(6.4, 2.45),
    s = m.body,
    seat = 0xe9e3d6;
  const h = planingHull(s, {
    length: 6.4,
    beam: 2.45,
    bow: 0.98,
    stern: 0.78,
    draft: 0.3,
    side: gloss(WHITE, 0.7),
    stripe: tinted(0.7),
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
    plain: true,
  });
  const y = h.sheer(2.4),
    g = gloss(0x3b4c55, 0.9),
    foot: V3[] = [
      [-1.06, y, h.z(3.3)],
      [-0.9, y, h.z(2.35)],
      [0.9, y, h.z(2.35)],
      [1.06, y, h.z(3.3)],
    ];
  s.skin(
    [
      foot,
      foot.map(
        ([x, , z], i) => [x * 0.92, y + (i % 3 ? 0.44 : 0.16), z + 0.2] as V3,
      ),
    ],
    g,
  );
  s.box([0, 0.7, h.z(5.2)], [1.8, 0.62, 0.62], seat)
    .box([0.55, 0.78, h.z(3.6)], [0.56, 0.78, 0.5], seat)
    .box([-0.55, 0.78, h.z(3.6)], [0.56, 0.78, 0.5], seat)
    .box([0, 0.86, h.z(2.62)], [1.8, 0.3, 0.34], 0x4a5257)
    .box([0, 0.72, 3.4], [0.42, 0.7, 0.5], 0x2b3236);
  return m;
}

/** A pontoon boat with its roof up. */
export function plainPontoon(): Model {
  const m = model(7.4, 2.55),
    s = m.body,
    rail = tinted(0.4);
  s.mirrored((k) => {
    s.tube(
      [
        [k * 0.9, 0.12, 3.7],
        [k * 0.9, 0.12, -2.9],
        [k * 0.9, 0.3, -3.65],
      ],
      (t) => (t < 0.9 ? 0.32 : 0.05),
      gloss(0xb9c0c4, 0.6),
      6,
    )
      .box([k * 1.24, 0.95, 0.35], [0.05, 0.66, 5.5], rail)
      .soft([k * 0.92, 0.86, -1.2], [0.56, 0.44, 2.1], 0xe7e0d0);
  });
  s.box([0, 0.55, 0], [2.55, 0.14, 7.4], 0xcfd3d2, 0xa79d8a)
    .box([0, 0.95, -2.42], [2.45, 0.66, 0.05], rail)
    .box([0, 0.95, 3.1], [2.45, 0.66, 0.05], rail)
    .box([0.6, 1.0, 0.8], [0.7, 0.8, 0.5], 0xd9d4c8)
    .box([0, 0.7, 3.8], [0.4, 0.8, 0.5], 0x2b3236);
  s.skin(
    [
      [3.0, 2.7],
      [1.5, 2.78],
      [0, 2.7],
    ].map(
      ([z, y]) =>
        [
          [-1.2, y - 0.14, z],
          [-0.6, y, z],
          [0.6, y, z],
          [1.2, y - 0.14, z],
        ] as V3[],
    ),
    tinted(0.05),
  ).mirrored((k) =>
    s.tube(
      [
        [k * 1.2, 2.56, 0],
        [k * 1.24, 1.28, 1.5],
        [k * 1.2, 2.56, 3],
      ],
      0.025,
      CHROME,
      3,
      false,
    ),
  );
  return m;
}
