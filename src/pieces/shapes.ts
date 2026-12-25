/**
 * Outlines. A shape says what kind of thing a piece is, so each belongs to one
 * kind and no other. A few are plain and have to be learned: a square is data, a
 * hexagon is a machine, a large round is a database, a small round is on the
 * move and a pill is a state. The rest are pictures of the thing, which a reader
 * should know with every word taken away.
 *
 * Distances are in records, measured from the center of the piece.
 */
import { size, type Material } from "./tokens";

type Point = readonly [x: number, y: number];

export type Shape =
  | "bubble"
  | "cloud"
  | "coin"
  | "heart"
  | "hexagon"
  | "house"
  | "lock"
  | "phone"
  | "robot"
  | "sheet"
  | "ticket"
  | "tunnel"
  | "window";

interface Form {
  /**
   * Its corners, clockwise. Left out when a width, a depth and a corner radius
   * already describe it.
   */
  outline?: (w: number, d: number) => readonly Point[];
  /** Cut out of the middle, the other way around. */
  hole?: (w: number, d: number) => readonly Point[];
  /** What is printed on every one of them, in pixels. A record is `u` wide. */
  detail?: (w: number, d: number, m: Material, u: number) => string;
  /** Space at the left, right, top and bottom where text does not fit. */
  clear?: readonly [left: number, right: number, top: number, bottom: number];
}

// ---- drawing an outline

/** Part of a circle. Angles run clockwise from the right, in degrees. */
export function arc(
  x: number,
  y: number,
  r: number,
  from: number,
  to: number,
): Point[] {
  // As many corners as keep the line within a fifteenth of a pixel of the curve.
  const each = (Math.acos(1 - Math.min(0.0015 / r, 0.1)) * 360) / Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / each));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [x + r * Math.cos(a), y + r * Math.sin(a)] as const;
  });
}
/** A curve that leaves `from` toward `a` and reaches `to` from `b`, without its first point. */
function curve(from: Point, a: Point, b: Point, to: Point): Point[] {
  return Array.from({ length: 9 }, (_, i) => {
    const t = (i + 1) / 9;
    const [p, q, r, s] = [
      (1 - t) ** 3,
      3 * t * (1 - t) ** 2,
      3 * t ** 2 * (1 - t),
      t ** 3,
    ] as const;
    return [
      from[0] * p + a[0] * q + b[0] * r + to[0] * s,
      from[1] * p + a[1] * q + b[1] * r + to[1] * s,
    ] as const;
  });
}
/** Straight lines from corner to corner. The third number rounds a corner. */
export function corners(
  list: readonly (readonly [x: number, y: number, r?: number])[],
): Point[] {
  const count = list.length;
  return list.flatMap(([x, y, r = 0], i): Point[] => {
    const toward = ([tx, ty]: readonly [number, number, number?]) => {
      const length = Math.hypot(tx - x, ty - y) || 1;
      return { x: (tx - x) / length, y: (ty - y) / length, length };
    };
    const a = toward(list[(i + count - 1) % count]!);
    const b = toward(list[(i + 1) % count]!);
    const half =
      Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y))) / 2;
    if (r <= 0 || half > 1.565) return [[x, y]];
    // A corner never takes more than half of the line on either side of it.
    const back = Math.min(r / Math.tan(half), a.length / 2, b.length / 2);
    const radius = back * Math.tan(half);
    const far = radius / Math.sin(half) / Math.hypot(a.x + b.x, a.y + b.y);
    const [cx, cy] = [x + (a.x + b.x) * far, y + (a.y + b.y) * far];
    const angle = (p: { x: number; y: number }) =>
      (Math.atan2(y + p.y * back - cy, x + p.x * back - cx) * 180) / Math.PI;
    const from = angle(a);
    let to = angle(b);
    if (to - from > 180) to -= 360;
    if (from - to > 180) to += 360;
    return arc(cx, cy, radius, from, to);
  });
}

/** Only the corners that a straight line between two others would miss. */
function needed(points: readonly Point[], off = 0.0015): Point[] {
  const [a, b] = [points[0]!, points[points.length - 1]!];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy) || 1;
  let [worst, at] = [off, 0];
  points.forEach(([x, y], i) => {
    const far = Math.abs(dx * (y - a[1]) - dy * (x - a[0])) / length;
    if (far > worst) [worst, at] = [far, i];
  });
  return at
    ? [
        ...needed(points.slice(0, at + 1), off).slice(0, -1),
        ...needed(points.slice(at), off),
      ]
    : [a, b];
}

/**
 * Three balls melted together, on a flat floor. Worked out once, 1 by 1, then
 * resized. The outer two are wide where an arrow arrives, near the middle.
 */
const cloud = ((): readonly Point[] => {
  const balls = [
    [-0.57, 0.18, 0.42],
    [-0.13, -0.08, 0.5],
    [0.5, 0.16, 0.44],
  ] as const;
  const [floor, thick, soft] = [0.6, 0.24, 0.09];
  const melt = (a: number, b: number) =>
    Math.min(a, b) - Math.max(soft - Math.abs(a - b), 0) ** 2 / soft / 4;
  /** How far a point is outside the cloud. */
  const outside = (x: number, y: number) => {
    const along = Math.max(balls[0][0], Math.min(balls[2][0], x));
    return Math.max(
      [
        ...balls.map(([bx, by, r]) => Math.hypot(x - bx, y - by) - r),
        Math.hypot(x - along, y - floor + thick) - thick,
      ].reduce(melt),
      y - floor,
    );
  };
  const middle = floor - 0.34;
  const around = Array.from({ length: 361 }, (_, i): Point => {
    const a = (i * Math.PI) / 180;
    let [inside, far] = [0, 2];
    for (let k = 0; k < 18; k++) {
      const r = (inside + far) / 2;
      if (outside(r * Math.cos(a), middle + r * Math.sin(a)) < 0) inside = r;
      else far = r;
    }
    return [inside * Math.cos(a), middle + inside * Math.sin(a)];
  });
  const points = [
    ...needed(around.slice(0, 181)).slice(0, -1),
    ...needed(around.slice(180)).slice(0, -1),
  ];
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, d] = [Math.max(...xs) - left, Math.max(...ys) - top];
  return points.map(([x, y]) => [(x - left) / w - 0.5, (y - top) / d - 0.5]);
})();

/** The right half of a heart, from the dip to the point. The left half mirrors it. */
const heart = ((): readonly Point[] => {
  const dip: Point = [0, -4.85];
  const half = [
    dip,
    ...curve(dip, [0.9, -6.25], [2.3, -7.15], [4, -7.15]),
    ...curve([4, -7.15], [6.2, -7.15], [8, -5.45], [8, -2.95]),
    ...curve([8, -2.95], [8, 0.45], [5.2, 3.35], [0, 7.15]),
  ];
  const left = half.slice(1, -1).reverse();
  return [...half, ...left.map(([x, y]) => [-x, y] as const)];
})();

const resized = (
  points: readonly Point[],
  w: number,
  d: number,
  from: readonly [w: number, d: number],
): Point[] => points.map(([x, y]) => [(x * w) / from[0], (y * d) / from[1]]);

// ---- printing on it

const n = (v: number): number => Math.round(v * 100) / 100;
/** A fine line that shows on white, on color and on black. */
const fine = (m: Material, path: string, width = 1, dashes = ""): string =>
  `<path d="${path}" fill="none" stroke="${m.print}" stroke-opacity=".48" stroke-width="${n(width)}"${dashes && ` stroke-dasharray="${dashes}"`} stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
const dot = (x: number, y: number, r: number, color: string, more = "") =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${color}"${more}/>`;

/** How much of each corner a ticket is missing, for its height. */
const BITE = 0.17;
/** How much of a sheet's corner is folded over. */
const foldOf = (w: number, d: number): number =>
  Math.min(w * 0.3, d * 0.3, 0.36);

// ---- the shapes

export const shapes: Readonly<Record<Shape, Form>> = {
  /** Something said. The tail points at whoever says it. */
  bubble: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      const tail = -x + Math.min(0.42, w * 0.3);
      return corners([
        [-x, -y, 0.24],
        [x, -y, 0.24],
        [x, y, 0.24],
        [tail + 0.3, y, 0.05],
        [tail - 0.08, y + 0.3, 0.05],
        [tail, y, 0.04],
        [-x, y, 0.24],
      ]);
    },
  },
  /** A computer somebody else runs. */
  cloud: {
    outline: (w, d) => resized(cloud, w, d, [1, 1]),
    clear: [0.38, 0.32, 0.24, 0],
  },
  /** Money. */
  coin: {
    detail: (w, _, m) => {
      const r = n(w * 0.4);
      const at = (x: number, y: number) => `${n(x * w)} ${n(y * w)}`;
      const dollar =
        `M${at(0.14, -0.12)}C${at(0.1, -0.21)} ${at(-0.15, -0.21)} ${at(-0.15, -0.09)}` +
        `S${at(0.15, -0.01)} ${at(0.15, 0.1)}S${at(-0.12, 0.21)} ${at(-0.16, 0.11)}` +
        `M${at(0, -0.26)}V${n(w * 0.26)}`;
      return (
        fine(m, `M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0`) +
        `<path d="${dollar}" fill="none" stroke="${m.print}" stroke-width="${n(Math.max(1.2, w * 0.045))}" stroke-linecap="round"/>`
      );
    },
  },
  /** A machine saying it is alive. */
  heart: {
    outline: (w, d) => resized(heart, w, d, [16, 14.3]),
    clear: [0.15, 0.15, 0, 0.12],
  },
  /** A machine or a program you run. */
  hexagon: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      // A long name makes it longer, and not sharper.
      const side = x - Math.min(w / 4, d * 0.2887);
      return corners([
        [x, 0, 0.17],
        [side, y, 0.17],
        [-side, y, 0.17],
        [-x, 0, 0.17],
        [-side, -y, 0.17],
        [side, -y, 0.17],
      ]);
    },
    clear: [0.15, 0.15, 0, 0],
  },
  /** Your own place. */
  house: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      const [eaves, wall] = [-y + d * 0.47, x - w * 0.11];
      return corners([
        [0, -y, 0.1],
        [x, eaves, 0.08],
        [wall, eaves + 0.01, 0.02],
        [wall, y, 0.12],
        [-wall, y, 0.12],
        [-wall, eaves + 0.01, 0.02],
        [-x, eaves, 0.08],
      ]);
    },
    detail: (w, d, m) => {
      const [x, y, high] = [w * 0.12, d / 2, d * 0.32];
      return fine(m, `M${n(-x)} ${n(y)}v${n(-high)}h${n(x * 2)}v${n(high)}`);
    },
  },
  /** Held, so nobody else can change it. */
  lock: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      const [top, bow] = [-y + w * 0.42, w * 0.345];
      return [
        ...arc(0, -y + bow, bow, 180, 360),
        [bow, top],
        ...corners([
          [x, top, 0.12],
          [x, y, 0.14],
          [-x, y, 0.14],
          [-x, top, 0.12],
        ]),
        [-bow, top],
      ];
    },
    hole: (w, d) => {
      const [top, bow] = [-d / 2 + w * 0.42, w * 0.345];
      const thin = w * 0.185;
      return [
        [bow - thin, top],
        ...arc(0, -d / 2 + bow, bow - thin, 360, 180),
        [thin - bow, top],
      ];
    },
  },
  /** What a person carries. */
  phone: {
    detail: (w, d, m, u) => {
      const inset = Math.max(3, w * 0.1);
      const [x, top, bottom] = [
        w / 2 - inset,
        -d / 2 + inset * 2,
        d / 2 - inset * 1.6,
      ];
      const c = u * 0.09;
      const turn = (dx: number, dy: number) =>
        `a${n(c)} ${n(c)} 0 0 1 ${n(dx * c)} ${n(dy * c)}`;
      return (
        fine(
          m,
          `M${n(-x + c)} ${n(top)}H${n(x - c)}${turn(1, 1)}V${n(bottom - c)}${turn(-1, 1)}H${n(-x + c)}${turn(-1, -1)}V${n(top + c)}${turn(1, -1)}`,
        ) +
        fine(
          m,
          `M${n(-w * 0.12)} ${n(-d / 2 + inset * 1.05)}H${n(w * 0.12)}`,
          Math.max(1.2, w * 0.045),
        )
      );
    },
    clear: [0.08, 0.08, 0.12, 0],
  },
  /** A model, or a program that acts for you. */
  robot: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      const ear = w * 0.085;
      const head = x - ear;
      const top = -y + ear * 2 + 0.1;
      const [up, down] = [top + (y - top) * 0.32, top + (y - top) * 0.72];
      const stem = 0.045;
      return [
        ...arc(0, -y + ear, ear, 112, 428),
        [stem, top],
        ...corners([
          [head, top, 0.27],
          [head, up, 0.02],
          [x, up, 0.07],
          [x, down, 0.07],
          [head, down, 0.02],
          [head, y, 0.27],
          [-head, y, 0.27],
          [-head, down, 0.02],
          [-x, down, 0.07],
          [-x, up, 0.07],
          [-head, up, 0.02],
          [-head, top, 0.27],
        ]),
        [-stem, top],
      ];
    },
    detail: (w, d, m) =>
      [-1, 1]
        .map((side) => dot(side * w * 0.17, d * 0.1, w * 0.07, m.print))
        .join(""),
  },
  /** A page or a file: anything written. */
  sheet: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      const fold = foldOf(w, d);
      return corners([
        [-x, -y, 0.1],
        [x - fold, -y, 0.03],
        [x, -y + fold, 0.03],
        [x, y, 0.1],
        [-x, y, 0.1],
      ]);
    },
    detail: (w, d, m, u) => {
      const fold = foldOf(w / u, d / u) * u;
      return fine(m, `M${n(w / 2 - fold)} ${n(-d / 2)}v${n(fold)}h${n(fold)}`);
    },
    clear: [0.12, 0.12, 0, 0],
  },
  /** Good for one use. A bite out of its edge makes it a puzzle piece, so only the corners go. */
  ticket: {
    outline: (w, d) => {
      const [r, soft] = [d * BITE, 0.035];
      const far = Math.sqrt(r * r + 2 * r * soft);
      const lean = (Math.asin(soft / (r + soft)) * 180) / Math.PI;
      return [
        [w, -d],
        [w, d],
        [-w, d],
        [-w, -d],
      ].flatMap(([x = 0, y = 0], i) => {
        const [cos, sin] = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ][i] as [number, number];
        const at = (a: number, b: number) =>
          [x / 2 + a * cos - b * sin, y / 2 + a * sin + b * cos] as const;
        const turn = i * 90;
        return [
          ...arc(...at(-far, soft), soft, turn + 270, turn + 360 - lean),
          ...arc(...at(0, 0), r, turn + 180 - lean, turn + 90 + lean),
          ...arc(...at(-soft, far), soft, turn + 270 + lean, turn + 360),
        ];
      });
    },
    detail: (w, d, m) => {
      const [x, y, inset, r] = [w / 2, d / 2, d * 0.1, d * (BITE + 0.1)];
      const far = Math.sqrt(r * r - inset * inset);
      const [left, right, top, low] = [far - x, x - far, far - y, y - far];
      const round = (toX: number, toY: number) =>
        `A${n(r)} ${n(r)} 0 0 0 ${n(toX)} ${n(toY)}`;
      return fine(
        m,
        `M${n(left)} ${n(inset - y)}H${n(right)}${round(x - inset, top)}` +
          `V${n(low)}${round(right, y - inset)}` +
          `H${n(left)}${round(inset - x, low)}` +
          `V${n(top)}${round(left, inset - y)}Z`,
      );
    },
    clear: [0.1, 0.1, 0, 0],
  },
  /** A way in from outside. */
  tunnel: {
    outline: (w, d) => {
      const [x, y] = [w / 2, d / 2];
      return [
        ...arc(0, -y + x, x, 180, 360),
        ...arc(x - 0.1, y - 0.1, 0.1, 0, 90),
        ...arc(-x + 0.1, y - 0.1, 0.1, 90, 180),
      ];
    },
    detail: (w, d, m) => {
      const [r, top] = [w * 0.29, -d / 2 + w * 0.53];
      return (
        `<path d="M${n(-r)} ${n(d / 2)}V${n(top)}A${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(top)}V${n(d / 2)}Z" fill="${m.print}"/>` +
        `<path d="M0 ${n(d / 2)}V${n(top)}" stroke="${m.face}" stroke-width="${n(w * 0.035)}" stroke-dasharray="${n(d * 0.12)} ${n(d * 0.09)}"/>`
      );
    },
  },
  /** A browser or an app. */
  window: {
    detail: (w, d, m, u) => {
      const bar = Math.max(7, d * 0.2);
      const size = Math.max(1, w * 0.0158);
      return (
        fine(m, `M${n(-w / 2)} ${n(-d / 2 + bar)}H${n(w / 2)}`) +
        [0, 1, 2]
          .map((i) =>
            dot(
              -w / 2 + u * 0.15 + i * size * 3.6 + size,
              (bar - d) / 2,
              size,
              m.print,
              ' fill-opacity=".48"',
            ),
          )
          .join("")
      );
    },
    clear: [0, 0, 0.28, 0],
  },
};

/** The size each kind of thing usually has. */
export const usual: Readonly<
  Record<
    Shape,
    { readonly w?: number; readonly d?: number; readonly r?: number }
  >
> = {
  bubble: size.bubble,
  cloud: size.cloud,
  coin: size.coin,
  heart: size.heart,
  hexagon: size.machine,
  house: size.home,
  lock: size.lock,
  phone: size.phone,
  robot: size.robot,
  sheet: size.sheet,
  ticket: size.ticket,
  tunnel: size.tunnel,
  window: size.screen,
};

const NONE = [0, 0, 0, 0] as const;
/** Space inside a shape where text does not fit. */
export const clearOf = (
  shape?: Shape,
): readonly [left: number, right: number, top: number, bottom: number] =>
  (shape && shapes[shape].clear) ?? NONE;

const known = new Map<string, readonly Point[]>();
/** The outline of a shape at one size, or null when its corners say it all. */
export function outlineOf(
  shape: Shape | undefined,
  w: number,
  d: number,
): readonly Point[] | null {
  const make = shape && shapes[shape].outline;
  if (!make) return null;
  const name = `${shape} ${w} ${d}`;
  let points = known.get(name);
  if (!points) {
    points = make(w, d);
    if (known.size > 400) known.clear();
    known.set(name, points);
  }
  return points;
}
/**
 * A line through points, `u` pixels to a record. It is written as steps, which
 * take less room than places, and to a tenth of a pixel, which is all a screen
 * can show.
 */
export function trail(points: readonly Point[], u = 1): string {
  let [x, y] = [0, 0];
  const write = (tenths: number) =>
    String(tenths / 10).replace(/^(-?)0\./, "$1.");
  const [start, ...steps] = points.flatMap(([px, py], i) => {
    const [nx, ny] = [Math.round(px * u * 10), Math.round(py * u * 10)];
    const [dx, dy] = [nx - x, ny - y];
    [x, y] = [nx, ny];
    return i && !dx && !dy ? [] : [`${write(dx)} ${write(dy)}`];
  });
  return `M${start}l${steps.join(" ")}`.replaceAll(" -", "-");
}
/** True when a line around the outside touches every corner. */
export const bulges = (points: readonly Point[]): boolean =>
  points.every(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    const [cx, cy] = points[(i + 2) % points.length]!;
    return (bx - ax) * (cy - by) - (by - ay) * (cx - bx) > -1e-6;
  });
/** One shape as SVG, `u` pixels to a record, around its center. */
export function shapeSvg(
  p: {
    w: number;
    d: number;
    r: number;
    shape?: Shape;
    points?: readonly Point[];
  },
  u: number,
  more = "",
): string {
  const points = p.points ?? outlineOf(p.shape, p.w, p.d);
  if (points) {
    const hole = p.shape && shapes[p.shape].hole?.(p.w, p.d);
    return `<path d="${trail(points, u)}Z${hole ? `${trail(hole, u)}Z` : ""}" ${more}/>`;
  }
  const [w, d] = [p.w * u, p.d * u];
  return p.r * 2 >= p.w - 1e-6 && p.w === p.d
    ? `<circle r="${n(w / 2)}" ${more}/>`
    : `<rect x="${n(-w / 2)}" y="${n(-d / 2)}" width="${n(w)}" height="${n(d)}" rx="${n(p.r * u)}" ${more}/>`;
}
/** How many times a direction fits between the middle of an outline and its edge. */
export function edgeOf(
  points: readonly Point[],
  dx: number,
  dy: number,
): number {
  let far = 0;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!;
    const cross = dx * (by - ay) - dy * (bx - ax);
    if (Math.abs(cross) < 1e-9) return;
    const along = (ax * dy - ay * dx) / cross;
    if (along >= -1e-6 && along <= 1 + 1e-6)
      far = Math.max(far, (ax * (by - ay) - ay * (bx - ax)) / cross);
  });
  return far;
}
