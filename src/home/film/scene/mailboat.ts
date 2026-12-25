/** The mail boat, laid out from a side-on photo of the Walworth and its published size: 75 feet by 17. */
import { CHROME, NAVY, RED, cleat, model, wheel, type Model } from "./hull";
import {
  DETAIL,
  clamp,
  gloss,
  lerp,
  smooth,
  type Paint,
  type Shape,
  type V3,
} from "./kit";
import { CABIN } from "./places";

export const MAILBOAT = { length: 22.86, beam: 5.18 };

const L = MAILBOAT.length,
  half = MAILBOAT.beam / 2,
  /** Heights: under the lower roof, the upper deck, and the top of the panels around it. */
  HEAD = 2.42,
  UP = 2.72,
  TOP = 3.36;
const navy = gloss(NAVY, 0.8),
  white = gloss(0xe9e8e2, 0.4),
  wood = gloss(0x8b4219, 0.7),
  dark = gloss(0x7a3417, 0.7),
  bench = gloss(0x7b5637, 0.35),
  pane = gloss(0xffffff, 1),
  brass = gloss(0xd6b04a, 0.9),
  cream = 0xe6e0d0,
  floor = 0x8f8a7e;

/** Everything is measured in metres from the bow: how far back that is, half the width of the hull there, and the height of its edge. */
const z = (f: number) => f - L / 2,
  width = (f: number) =>
    half * (f < 7 ? 1 - (1 - f / 7) ** 2.1 : 1 - 0.1 * smooth(17, L, f)),
  sheer = (f: number) => 1.24 + 0.4 * (1 - f / L) ** 2,
  /** Half the width of the cabins and of what stands on them. */
  side = (f: number) => Math.min(half - 0.05, width(f)),
  between = (from: number, to: number, n: number) =>
    Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n));

/** Navy, with a red rail, a white stripe and a tan bottom that shows at the waterline. */
function hull(s: Shape) {
  const fine = s.detail >= DETAIL.usual,
    many = s.pick(4, 8, 15, 30),
    // Round where the sides meet the stern.
    corner = 0.3,
    F = between(0, 1, many)
      .map((t) => t ** 1.6 * (fine ? L - corner : L))
      .concat(
        s
          .pick([], [], [0.5, 1], [0.3, 0.6, 0.85, 1])
          .map((t) => L - corner + t * corner),
      ),
    sides = (f: number): [x: number, high: number, below: Paint][] => {
      const tuck = Math.max(0, (f - L) / corner + 1),
        w = width(f) - (fine ? corner * (1 - Math.sqrt(1 - tuck * tuck)) : 0),
        y = sheer(f),
        line = lerp(0.76, 1.06, (1 - f / L) ** 1.2),
        low = w * lerp(0.72, 0.95, clamp(f / 7)),
        knee = lerp(low, w, 0.5),
        // The bow flares: its sides are hollow.
        flare = (t: number): [number, number, Paint] => [
          lerp(knee, w * 0.995, t ** (1 + 0.9 * clamp(1 - f / 6))),
          lerp(0.12, line - 0.035, t),
          navy,
        ],
        stripe = f >= 1.5 && f < L - corner ? gloss(0xf1f0ea, 0.6) : navy;
      return s.pick(
        [
          [w * 1.02, y, navy],
          [low, 0.04, 0x7e4a2c],
        ],
        [
          [w * 1.02, y, navy],
          [w, line + 0.035, stripe],
          [w * 0.995, line - 0.035, navy],
          [low, 0.04, 0x7e4a2c],
        ],
        [
          [w * 1.02, y, gloss(RED, 0.5)],
          [w * 1.02, y - 0.09, navy],
          [w, line + 0.035, stripe],
          [w * 0.995, line - 0.035, navy],
          flare(0.5),
          [knee, 0.12, gloss(0xb4763f, 0.4)],
          [low, 0.02, 0x7e4a2c],
          [low * 0.86, -0.7, 0x7e4a2c],
        ],
        [
          [w * 1.02, y, navy],
          [w, line + 0.035, stripe],
          [w * 0.995, line - 0.035, navy],
          flare(0.75),
          flare(0.5),
          flare(0.25),
          [knee, 0.12, gloss(0xb4763f, 0.4)],
          [low, 0.02, 0x7e4a2c],
          [low * 0.86, -0.7, 0x7e4a2c],
        ],
      );
    },
    cuts = F.map(sides),
    rows = cuts.map((cut, i) => {
      const f = F[i],
        lean = 0.85 * Math.max(0, 1 - f / 3) ** 1.5,
        right = cut.map(
          ([x, h]): V3 => [x, h, z(f) + lean * clamp((sheer(f) - h) / 2)],
        );
      return [
        ...right,
        ...(fine ? [[0, -1, z(f) + lean] as V3] : []),
        ...right.map(([x, h, q]): V3 => [-x, h, q]).reverse(),
      ];
    }),
    last = rows[0].length - 2;
  s.skin([...rows].reverse(), (i, j) => {
    const k = Math.min(j, last - j);
    return cuts[rows.length - 2 - i][k][2];
  });
  s.fan([...rows[rows.length - 1]].reverse(), navy);
  // The deck, dark ahead of the cabin. Beside the cabin only a strip of it is left.
  const deck = (from: number, to: number, paint: Paint, inner = 0) => {
    const f = between(to, from, s.pick(2, 4, 8, 14));
    s.mirrored((k) =>
      s.skin(
        f.map((q): V3[] => {
          const x = width(q) - (fine && q > L - corner ? 0.1 : 0),
            a: V3 = [k * (inner && side(q) - inner), sheer(q), z(q)],
            b: V3 = [k * x, sheer(q), z(q)];
          return k > 0 ? [a, b] : [b, a];
        }),
        paint,
      ),
    );
  };
  deck(18.35, L, floor);
  deck(3.6, 18.35, floor, fine ? 0.18 : 0);
  deck(0, 3.6, gloss(0x5b6470, 0.4));
  if (!fine) return;
  // A round rail all along the edge, a guard below it and a platform at the stern.
  s.mirrored((k) => {
    const along = F.filter((f) => f > 0.05);
    s.tube(
      along.map((f) => [k * (sides(f)[0][0] + 0.005), sheer(f) - 0.045, z(f)]),
      0.052,
      gloss(RED, 0.5),
      s.pick(3, 3, 5, 8),
    );
    if (s.detail === DETAIL.near)
      s.tube(
        F.filter((f) => f > 3 && f < L - corner).map((f) => [
          k * (width(f) * 1.01),
          0.46,
          z(f),
        ]),
        0.035,
        0x2a2320,
        6,
      );
  });
  s.soft([0, 1.12, z(L) + 0.16], [half * 1.66, 0.2, 0.36], 0x2a2320, 0.06);
}

/** A roof that follows the hull, with round edges, a little higher along the middle. `y` is its lower side. */
function roof(
  s: Shape,
  from: number,
  to: number,
  y: (f: number) => number,
  {
    thick,
    over,
    rise,
    front,
    top,
    under,
  }: {
    thick: number;
    over: (f: number) => number;
    rise: number;
    /** How round it is at the front. */ front: number;
    top: Paint;
    under: Paint;
  },
) {
  const n = s.pick(1, 1, 3, 6),
    long = s.pick(1, 2, 5, 9),
    /** Starboard from the stern to the bow, with how far each place is from the middle. */
    edge: [x: number, f: number][] = between(to, from + front, long).map(
      (f) => [over(f), f],
    );
  for (let i = 1; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2;
    edge.push([
      over(from + front) - front * (1 - Math.cos(a)),
      from + front * (1 - Math.sin(a)),
    ]);
  }
  const ring = (inset: number, up: number, narrow = 1) => {
      const right = edge.map(([x, f]): V3 => {
        const g = clamp(f, from + inset, to - inset),
          u = Math.max(0, x - inset) * narrow;
        return [u, y(g) + up + rise * (1 - narrow ** 2), z(g)];
      });
      return [...right, ...right.map(([a, b, c]): V3 => [-a, b, c]).reverse()];
    },
    rings = s.pick(
      [ring(0, 0), ring(0, thick)],
      [ring(0, 0), ring(0, thick)],
      [
        ring(0, 0),
        ring(0, thick * 0.7),
        ring(0.06, thick),
        ring(0.06, thick, 0.45),
      ],
      [
        ring(0.03, 0),
        ring(0, 0.03),
        ring(0, thick * 0.6),
        ring(0.02, thick * 0.85),
        ring(0.07, thick),
        ring(0.07, thick, 0.75),
        ring(0.07, thick, 0.45),
        ring(0.07, thick, 0.15),
      ],
    ),
    painted = s.pick(1, 1, 2, 4);
  s.skin(rings, (i) => (i < painted ? navy : top), true)
    .fan([...rings[0]].reverse(), under)
    .fan(rings[rings.length - 1], top);
}

/** A square post with round edges. Its ends are hidden in what it stands between. */
const stake = (
  s: Shape,
  [x, y, f]: V3,
  [wide, high, deep]: V3,
  paint: Paint,
  r = 0.025,
) =>
  s.detail <= DETAIL.small
    ? s.box([x, y, z(f)], [wide, high, deep], paint)
    : s.skin(
        [y - high / 2, y + high / 2].map((h) =>
          s.round(x, h, z(f), wide, deep, r),
        ),
        paint,
        true,
      );

/** A band of wall along both sides, between two heights. With `inside`, it is seen from the cabin. */
function wall(
  s: Shape,
  from: number,
  to: number,
  low: (f: number) => number,
  high: (f: number) => number,
  inset: number,
  paint: Paint,
  inside = false,
) {
  const f = between(
    to,
    from,
    Math.max(1, Math.round((to - from) / s.pick(20, 8, 1.8, 1))),
  );
  s.mirrored((k) =>
    s.skin(
      f.map((q): V3[] => {
        const x = k * (side(q) - inset),
          a: V3 = [x, high(q), z(q)],
          b: V3 = [x, low(q), z(q)];
        return k > 0 !== inside ? [a, b] : [b, a];
      }),
      paint,
    ),
  );
}

/** A life ring that hangs on a wall. `k` is the side of the boat it is on. */
function lifeRing(s: Shape, x: number, y: number, f: number, k: number) {
  const n = s.pick(0, 0, 2, 3),
    r = 0.27;
  if (!n) return;
  for (let i = 0; i < 8; i++) {
    const wide = i % 2 ? 0.3 : 0.485,
      middle = (i * Math.PI) / 4 + 0.4;
    s.tube(
      between(-wide, wide, n).map((a): V3 => {
        const b = middle + a;
        return [k * x, y + Math.cos(b) * r, z(f) + Math.sin(b) * r];
      }),
      i % 2 ? 0.066 : 0.062,
      i % 2 ? gloss(0xd9622b, 0.4) : gloss(0xf4f2ea, 0.4),
      s.pick(3, 3, 5, 6),
      false,
    );
  }
}

/** The long cabin with its varnished posts and large windows, and the white room at the stern. */
function cabin({ body: s, glass }: Model) {
  const near = s.detail === DETAIL.near,
    flat = (y: number) => () => y,
    fine = s.detail >= DETAIL.usual;
  wall(
    s,
    3.6,
    18.35,
    (f) => sheer(f) + 0.02,
    (f) => sheer(f) + 0.14,
    0.11,
    dark,
  );
  wall(s, 3.6, 18.35, flat(HEAD - 0.1), flat(HEAD), 0.11, dark);
  wall(glass, 3.6, 18.35, (f) => sheer(f) + 0.12, flat(HEAD), 0.14, pane);
  for (const f of [
    3.9, 4.8, 6.35, 7.9, 9.35, 10.9, 12.4, 13.95, 15.5, 16.9, 17.4, 18.3,
  ])
    s.mirrored((k) =>
      stake(
        s,
        [k * (side(f) - 0.11), (sheer(f) + HEAD) / 2, f],
        [0.1, HEAD - sheer(f), f === 16.9 ? 0.5 : 0.12],
        f < 4.2 ? white : wood,
      ),
    );
  s.mirrored((k) => {
    // Double doors with panes, brass handles and a step, and a vent farther back.
    const x = k * (half - 0.03);
    s.soft([x, 1.92, z(8.6)], [0.09, 1.02, 1.34], wood, 0.02);
    for (const d of [-0.32, 0.32]) {
      s.box(
        [x + k * 0.045, 2.03, z(8.6) + d],
        [0.03, 0.62, 0.42],
        gloss(0x30414a, 1),
      );
      if (near) {
        s.box([x + k * 0.045, 1.56, z(8.6) + d], [0.025, 0.2, 0.44], dark);
        s.tube(
          [
            [x + k * 0.05, 1.76, z(8.6) + d * 0.2],
            [x + k * 0.09, 1.8, z(8.6) + d * 0.2],
            [x + k * 0.09, 1.98, z(8.6) + d * 0.2],
            [x + k * 0.05, 2.02, z(8.6) + d * 0.2],
          ],
          0.012,
          brass,
          6,
        );
      }
    }
    s.box([x + k * 0.05, 1.92, z(8.6)], [0.014, 1, 0.022], 0x4b2410);
    // The mail jumper rides on this step.
    s.soft([k * (half + 0.17), 1.38, z(8.6)], [0.36, 0.05, 1.5], wood, 0.02);
    if (fine)
      for (const d of [-0.55, 0.55])
        s.tube(
          [
            [k * (half + 0.3), 1.35, z(8.6) + d],
            [k * half, 1.06, z(8.6) + d],
          ],
          0.022,
          CHROME,
          6,
        );
    s.soft([x, 1.95, z(17.85)], [0.07, 0.84, 0.86], white, 0.02);
    for (let i = 0; i < 6; i++)
      s.at(
        { x: x + k * 0.04, y: 1.66 + i * 0.115, z: z(17.85), roll: k * 0.5 },
        () => s.box([0, 0, 0], [0.05, 0.015, 0.7], 0x9aa3a6),
      );
  });

  // The windshield leans back between white posts.
  const w = half - 0.17,
    lean = (y: number) => z(lerp(2.9, 3.66, clamp((y - 1.6) / 0.85))),
    foot = (x: number): V3 => [x * w * 0.72, 1.62, lean(1.6)],
    brow = (x: number): V3 => [x * w * 0.82, HEAD, lean(2.45)];
  glass.quad(foot(-1), foot(1), brow(1), brow(-1), pane);
  for (const x of [-1, -0.33, 0.33, 1])
    s.tube([foot(x), brow(x)], 0.045, white, 6);
  s.tube([foot(-1), foot(1)], 0.04, white, 6);
  s.mirrored((k) => {
    const a: V3 = [k * (width(3.6) - 0.12), 1.62, z(3.7)],
      b: V3 = [k * (width(3.7) - 0.12), HEAD, z(3.7)];
    if (k > 0) glass.quad(foot(1), a, b, brow(1), pane);
    else glass.quad(a, foot(-1), brow(-1), b, pane);
    // Below it, the cabin's front.
    const down = (p: V3): V3 => [p[0], sheer(3.3) - 0.05, p[2]];
    if (k > 0) s.quad(down(foot(1)), down(a), a, foot(1), white);
    else s.quad(down(a), down(foot(-1)), foot(-1), a, white);
    if (k > 0) s.quad(down(foot(-1)), down(foot(1)), foot(1), foot(-1), white);
  });
  roof(s, 3.45, 18.4, flat(HEAD), {
    thick: 0.2,
    over: (f) => Math.min(half, width(f) + 0.2) + 0.02,
    rise: 0.07,
    front: 0.55,
    top: 0xb9b6ab,
    under: 0xd9d3c4,
  });

  // At the stern: white walls with windows all around.
  wall(s, 18.45, 22.35, sheer, flat(2.17), 0.04, white);
  wall(glass, 18.45, 22.35, flat(2.17), flat(3.22), 0.1, pane);
  for (const f of [18.5, 19.95, 20.75, 21.5, 22.3])
    s.mirrored((k) =>
      stake(s, [k * (side(f) - 0.08), 2.7, f], [0.08, 1.06, 0.09], white),
    );
  const back = side(22.3);
  s.quad(
    [-back, 1.2, z(22.35)],
    [back, 1.2, z(22.35)],
    [back, 2.17, z(22.35)],
    [-back, 2.17, z(22.35)],
    white,
  );
  glass.quad(
    [-back + 0.1, 2.17, z(22.32)],
    [back - 0.1, 2.17, z(22.32)],
    [back - 0.1, 3.22, z(22.32)],
    [-back + 0.1, 3.22, z(22.32)],
    pane,
  );
  for (const x of [-0.9, -0.3, 0.3, 0.9])
    stake(s, [x * back, 2.7, 22.32], [0.08, 1.06, 0.08], white);
  if (fine) {
    s.tube(
      [
        [-back, 2.17, z(22.36)],
        [back, 2.17, z(22.36)],
      ],
      0.03,
      wood,
      6,
    );
    s.mirrored((k) =>
      s.tube(
        between(18.45, 22.35, 3).map(
          (f): V3 => [k * (side(f) - 0.02), 2.17, z(f)],
        ),
        0.03,
        wood,
        6,
      ),
    );
  }
  roof(s, 18.45, 22.55, flat(3.22), {
    thick: 0.18,
    over: (f) => Math.min(half, width(f) + 0.2) + 0.03,
    rise: 0.06,
    front: 0.02,
    top: 0xb9b6ab,
    under: 0xd9d3c4,
  });
}

/** The open deck upstairs, under its canopy, and the house over the stairs. */
function upstairs({ body: s, glass }: Model) {
  const near = s.detail === DETAIL.near,
    fine = s.detail >= DETAIL.usual,
    flat = (y: number) => () => y,
    edge = (f: number) => side(f) - 0.06,
    canopy = (f: number) => 4.42 + 0.22 * (1 - f / L);
  wall(s, 5.55, 17.7, flat(UP - 0.05), flat(TOP), 0.06, cream);
  wall(s, 5.6, 17.7, flat(UP), flat(TOP), 0.09, 0xe4ddcd, true);
  s.mirrored((k) => {
    const path = (y: number, from = 17.7) =>
      between(from, 5.6, s.pick(1, 1, 3, 6)).map(
        (f): V3 => [k * edge(f), y, z(f)],
      );
    // A wide wooden rail with a pipe above it.
    if (fine) s.sweep(path(3.39), s.outline(0.13, 0.055, 0.02), wood);
    s.tube(path(3.62), 0.026, wood, 6);
    for (let i = 0; i < 9; i++) {
      const f = 6.35 + i * 1.41;
      stake(
        s,
        [k * (edge(f) - 0.04), (TOP + canopy(f)) / 2, f],
        [0.06, canopy(f) - 3.34, 0.075],
        white,
      );
      // Battens on the panels, where the posts stand.
      if (near)
        stake(
          s,
          [k * (edge(f) + 0.005), 3.04, f],
          [0.03, 0.62, 0.07],
          cream,
          0.012,
        );
    }
    s.tube(
      [
        [k * (edge(5.6) - 0.04), 3.3, z(5.4)],
        [k * (edge(6.5) - 0.02), canopy(6.5), z(6.5)],
      ],
      0.028,
      white,
      6,
    );
    for (const f of [7.75, 11.98, 16.2])
      lifeRing(s, edge(f) + 0.06, 3.03, f, k);
  });
  // The panel in front leans back. The name board stands on it; its lettering is added with the boat.
  const front = (k: number, y: number, back = 0): V3 => [
    k * (half - 0.06),
    y,
    z(lerp(4.75, 5.55, (y - UP) / (TOP - UP)) + back),
  ];
  s.quad(
    front(-1, UP, 0.05),
    front(1, UP, 0.05),
    front(1, TOP, 0.05),
    front(-1, TOP, 0.05),
    cream,
  );
  s.quad(front(-1, UP), front(1, UP), front(1, TOP), front(-1, TOP), cream);
  s.mirrored((k) =>
    s.tri(
      ...((k < 0
        ? [front(k, UP), [k * (half - 0.06), UP, z(5.55)], front(k, TOP)]
        : [front(k, TOP), [k * (half - 0.06), UP, z(5.55)], front(k, UP)]) as [
        V3,
        V3,
        V3,
      ]),
      cream,
    ),
  );
  if (fine)
    s.sweep(
      [
        [half - 0.06, 3.39, z(5.6)],
        [-half + 0.06, 3.39, z(5.6)],
      ],
      s.outline(0.13, 0.055, 0.02),
      wood,
    );
  s.at({ y: 3.62, z: z(5.42), pitch: -0.18 }, () =>
    s.soft([0, 0, 0.03], [3.56, 0.54, 0.05], wood, 0.02),
  );
  s.quad(
    [-half + 0.05, UP, z(17.7)],
    [half - 0.05, UP, z(17.7)],
    [half - 0.05, UP, z(5.2)],
    [-half + 0.05, UP, z(5.2)],
    floor,
  );
  roof(s, 5.95, 18.5, canopy, {
    thick: 0.16,
    over: () => half + 0.02,
    rise: 0.2,
    front: 0.5,
    top: 0x2d3a52,
    under: 0xb9b2a3,
  });
  if (fine) {
    // Beams, and lamps along the middle.
    for (let i = 0; i < 9; i++) {
      const f = 6.35 + i * 1.41;
      s.box([0, canopy(f) - 0.035, z(f)], [2 * half - 0.3, 0.07, 0.07], cream);
      if (i % 2)
        s.ball(
          [0, canopy(f) - 0.13, z(f)],
          [0.12, 0.07, 0.12],
          gloss(0xffe9bd, 0.3),
          8,
          4,
        );
    }
    s.mirrored((k) =>
      s.box([k * 1.3, canopy(12) - 0.03, z(12.2)], [0.05, 0.05, 11.6], cream),
    );
  }

  // The house over the stairs, and the white fairing that slopes down behind it.
  s.mirrored((k) => {
    const x = half - 0.12;
    for (const f of [17.75, 18.4])
      stake(s, [k * (half - 0.1), 3.6, f], [0.1, 1.72, 0.11], wood);
    s.soft([k * (half - 0.1), 3.05, z(18.08)], [0.07, 0.6, 0.6], wood, 0.02);
    const fairing: V3[] = [
      [k * x, 3.42, z(18.45)],
      [k * x, 3.42, z(19.8)],
      [k * x, 4.45, z(18.45)],
    ];
    s.fan(k > 0 ? [...fairing].reverse() : fairing, white);
    const window: V3[] = [
      [k * x, TOP, z(18.36)],
      [k * x, TOP, z(17.8)],
      [k * x, 4.4, z(17.8)],
      [k * x, 4.4, z(18.36)],
    ];
    glass.fan(k > 0 ? window : [...window].reverse(), pane);
    if (fine) s.tube([fairing[1], fairing[2]], 0.035, white, 6);
  });
  const x = half - 0.12;
  s.quad(
    [-x, 3.42, z(19.8)],
    [x, 3.42, z(19.8)],
    [x, 4.45, z(18.45)],
    [-x, 4.45, z(18.45)],
    white,
  );
}

/** Slatted benches upstairs, plain ones below, and the captain's place. */
function seats({ body: s, seats }: Model) {
  const fine = s.detail >= DETAIL.usual,
    level = (y: number, from: number, to: number) => {
      const a = side(from) - 0.15,
        b = side(to) - 0.15;
      s.quad(
        [-b, y, z(to)],
        [b, y, z(to)],
        [a, y, z(from)],
        [-a, y, z(from)],
        floor,
      );
    };
  if (fine) {
    level(1.3, 18.35, 22.3);
    level(CABIN, 5, 18.35);
    level(CABIN, 3.7, 5);
    wall(
      s,
      3.7,
      18.35,
      () => CABIN,
      (f) => sheer(f) + 0.14,
      0.16,
      0xe4ddcd,
      true,
    );
    // The dashboard, and the stairs up to the room at the stern.
    const w = side(3.75) - 0.15,
      e = side(18.35) - 0.15;
    s.quad(
      [w, CABIN, z(3.75)],
      [-w, CABIN, z(3.75)],
      [-w, 1.62, z(3.72)],
      [w, 1.62, z(3.72)],
      dark,
    ).quad(
      [-e, CABIN, z(18.34)],
      [-e, 1.3, z(18.34)],
      [e, 1.3, z(18.34)],
      [e, CABIN, z(18.34)],
      0xe4ddcd,
    );
    for (const i of [0, 1, 2])
      s.box(
        [0, CABIN + 0.11 + 0.22 * i, z(17.75 + 0.2 * i)],
        [1, 0.22, 1.2 - 0.4 * i],
        wood,
      );
  }
  for (let i = 0; i < 8; i++) {
    const f = 6.9 + i * 1.32;
    s.mirrored((k) => {
      const x = k * 1.42;
      if (s.detail === DETAIL.near) {
        for (const d of [-0.15, 0, 0.15])
          s.box([x, UP + 0.42, z(f) + d], [1.8, 0.04, 0.12], bench);
        for (const h of [0.56, 0.7, 0.84])
          s.box(
            [x, UP + h, z(f) + 0.2 + 0.2 * (h - 0.5)],
            [1.8, 0.1, 0.03],
            bench,
          );
        for (const e of [-0.8, 0.8]) {
          s.box([x + e, UP + 0.2, z(f)], [0.05, 0.4, 0.4], 0x4a4a48);
          s.box([x + e, UP + 0.68, z(f) + 0.26], [0.05, 0.5, 0.04], 0x4a4a48);
        }
      } else
        s.box([x, UP + 0.42, z(f)], [1.8, 0.06, 0.42], bench)
          .box([x, UP + 0.72, z(f) + 0.22], [1.8, 0.42, 0.05], bench)
          .box([x, UP + 0.2, z(f)], [1.5, 0.4, 0.05], 0x4a4a48);
    });
    for (const x of [-1.95, -1.2, 1.2, 1.95])
      seats.push({ x, y: UP + 0.46, z: z(f), pose: "sit" });
  }
  for (let i = 0; i < 6; i++) {
    const f = 10.2 + i * 1.2;
    s.mirrored((k) => {
      if (!fine) return; // They are below the deck then.
      const cushion = (y: number, back: number, high: number, deep: number) =>
        s.sweep(
          [-0.6, 0.6].map((x): V3 => [k * 1.6 + x, y, z(f) + back]),
          s.outline(deep, high, 0.05),
          0x5d7288,
        );
      cushion(CABIN + 0.38, 0, 0.14, 0.44);
      cushion(CABIN + 0.68, 0.23, 0.46, 0.09);
      s.box([k * 1.6, CABIN + 0.16, z(f)], [1, 0.32, 0.3], 0x5f5b52);
    });
    for (const x of [-1.7, 1.7])
      seats.push({ x, y: CABIN + 0.46, z: z(f), pose: "sit" });
  }
  s.soft([0.7, CABIN + 0.5, z(4.5)], [1.1, 1, 0.5], wood, 0.04);
  if (s.detail === DETAIL.near) wheel(s, [0.7, CABIN + 1.04, z(4.82)], 0.26);
  seats.push({ x: 0.7, y: CABIN, z: z(5.15), pose: "stand" });
}

/** Rails and staffs, lights, a horn, and what lies on the deck. */
function fittings(s: Shape) {
  const near = s.detail === DETAIL.near;
  // The flag at the stern is added with the boat.
  s.tube(
    [
      [0, 1.6, z(0.3)],
      [0, 3.55, z(0.12)],
    ],
    0.022,
    white,
    6,
  )
    .tube(
      [
        [0, 1.25, z(L) + 0.1],
        [0, 5.75, z(L) + 1.15],
      ],
      0.035,
      white,
      6,
    )
    .ball([0, 5.8, z(L) + 1.16], 0.07, brass, 6, 4);
  // The searchlight on the roof.
  s.ball([0.5, 2.92, z(4.3)], [0.16, 0.16, 0.13], CHROME, 10, 6).post(
    0.5,
    z(4.3),
    2.62,
    2.84,
    0.04,
    CHROME,
  );
  // Rails around the bow.
  const inside = (f: number) => Math.max(0, width(f) - 0.1),
    rail = [3.1, 2.4, 1.7, 1.1, 0.62, 0.36];
  s.mirrored((k) => {
    for (const h of near ? [0.3, 0.6] : [0.6])
      s.tube(
        rail.map(
          (f): V3 => [
            k * inside(f),
            sheer(f) + h * smooth(3.1, 2.5, f) + 0.01,
            z(f),
          ],
        ),
        0.019,
        CHROME,
        6,
      );
    for (const f of rail.slice(1))
      s.post(k * inside(f), z(f), sheer(f), sheer(f) + 0.6, 0.016, CHROME, 5);
    if (!near) return;
    s.soft(
      [k * 1.5, 2.72, z(3.75)],
      [0.09, 0.1, 0.16],
      gloss(k > 0 ? 0x2f9e5b : 0xc0322e, 0.8),
      0.03,
    );
    cleat(s, k * (width(2) - 0.22), sheer(2) + 0.01, z(2));
    cleat(s, k * (width(20) - 0.02), sheer(20) + 0.01, z(20));
    // Bitts with a bar across.
    s.post(k * 0.16, z(1.9), sheer(1.9), sheer(1.9) + 0.34, 0.055, white, 8);
  });
  if (!near) return;
  s.tube(
    [
      [-0.32, sheer(1.9) + 0.25, z(1.9)],
      [0.32, sheer(1.9) + 0.25, z(1.9)],
    ],
    0.028,
    CHROME,
    8,
  );
  for (const [r, h] of [
    [0.2, 0.03],
    [0.16, 0.075],
    [0.12, 0.12],
  ])
    s.tube(
      between(0, 2 * Math.PI, 14).map(
        (a): V3 => [
          -0.62 + Math.cos(a) * r,
          sheer(2.6) + h,
          z(2.65) + Math.sin(a) * r,
        ],
      ),
      0.024,
      0xd9cfb4,
      6,
      false,
    );
  // Two horns and the white light above the canopy.
  for (const x of [-0.12, 0.12])
    s.tube(
      [
        [x, 2.86, z(4.75)],
        [x, 2.86, z(4.45)],
        [x, 2.86, z(4.32)],
      ],
      (t) => 0.02 + 0.06 * t ** 3,
      brass,
      8,
    );
  s.post(0, z(6.6), 4.75, 5.25, 0.02, white, 6).ball(
    [0, 5.28, z(6.6)],
    0.06,
    gloss(0xfff3d6, 0.5),
    6,
    4,
  );
}

export function mailBoat(detail: number): Model {
  const m = model(L, MAILBOAT.beam, detail);
  hull(m.body);
  cabin(m);
  upstairs(m);
  seats(m);
  fittings(m.body);
  return m;
}
