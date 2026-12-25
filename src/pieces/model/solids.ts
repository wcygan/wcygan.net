import { ShapeUtils, Vector2 } from "three";
import { fillet, type Point, type Vector } from "./path";

/**
 * Solid parts for a model, each made from a few numbers. Lengths are in
 * millimeters and angles in degrees. A part stands on its bottom: you give its
 * outline as seen from above, and it rises from there. `Bench` puts it in place.
 */
export interface Solid {
  /** x to the right, y up, z toward the reader. */
  readonly positions: number[];
  readonly normals: number[];
  /** Three for each triangle, counterclockwise as seen from outside. */
  readonly corners: number[];
}

interface Edges {
  /** How far its edges are rounded. Light catches them, so few should be sharp. */
  round?: number;
  /** Outlines that go all the way through. */
  holes?: readonly (readonly Point[])[];
}

const RADIANS = Math.PI / 180;
/** Edges that turn more than this stay crisp. */
const CRISP = Math.cos(32 * RADIANS);
const empty = (): Solid => ({ positions: [], normals: [], corners: [] });

// ---- outlines, counterclockwise as seen from above

/** How many straight pieces a full circle needs to look round. */
const steps = (radius: number) =>
  Math.min(112, Math.max(20, Math.round((2 * Math.PI * radius) / 1.1 / 4) * 4));

/** Part of a circle, both ends included. It may run either way. */
export function arc(
  radius: number,
  from: number,
  to: number,
  [x, y]: Point = [0, 0],
): Point[] {
  const count = Math.max(
    2,
    Math.ceil((steps(radius) * Math.abs(to - from)) / 360),
  );
  return Array.from({ length: count + 1 }, (_, i): Point => {
    const angle = (from + ((to - from) * i) / count) * RADIANS;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}
export const circle = (radius: number, middle: Point = [0, 0]): Point[] =>
  arc(radius, 0, 360, middle).slice(0, -1);
/** Straight lines from corner to corner, with every corner rounded. */
export const polygon = (corners: readonly Point[], round = 0): Point[] =>
  round
    ? fillet(corners, round, { closed: true }).map(([x, y]) => [x!, y!])
    : corners.map(([x, y]) => [x, y]);
/** A rectangle around a middle. */
export const rect = (
  width: number,
  depth: number,
  round = 0,
  [x, y]: Point = [0, 0],
): Point[] => {
  const [w, d] = [width / 2, depth / 2];
  return polygon(
    [
      [x - w, y - d],
      [x + w, y - d],
      [x + w, y + d],
      [x - w, y + d],
    ],
    Math.min(round, w * 0.98, d * 0.98),
  );
};
/** A piece of a ring, or of a pie when `inner` is 0. Angles run counterclockwise from the right. */
export function sector(
  inner: number,
  outer: number,
  from: number,
  to: number,
  round = 0,
): Point[] {
  const points = [
    ...arc(outer, from, to),
    ...(inner ? arc(inner, to, from) : [[0, 0] as const]),
  ];
  return round ? trimmed(points, round) : points;
}
/** A cog. Two of them mesh when `tooth`, the width of a tooth and its gap, is the same. */
export function cog(teeth: number, tooth: number): Point[] {
  const middle = pitch(teeth, tooth);
  const deep = tooth * 0.36;
  const each = 360 / teeth;
  return Array.from({ length: teeth }, (_, i) => i * each).flatMap((at) => {
    const polar = (radius: number, part: number): Point => {
      const angle = (at + part * each) * RADIANS;
      return [radius * Math.cos(angle), radius * Math.sin(angle)];
    };
    return [
      polar(middle - deep, -0.36),
      polar(middle + deep, -0.13),
      polar(middle + deep, 0.13),
      polar(middle - deep, 0.36),
    ];
  });
}
/** From the middle of a cog to the middle of its teeth. */
export const pitch = (teeth: number, tooth: number) =>
  (teeth * tooth) / (2 * Math.PI);
/** An arrow to the right, around its middle. */
export function arrow(length: number, width: number, line = width * 0.36) {
  const [l, head] = [length / 2, Math.min(width * 0.72, length * 0.6)];
  return polygon([
    [-l, -line / 2],
    [l - head, -line / 2],
    [l - head, -width / 2],
    [l, 0],
    [l - head, width / 2],
    [l - head, line / 2],
    [-l, line / 2],
  ]);
}
export const moved = (outline: readonly Point[], [x, y]: Point): Point[] =>
  outline.map(([a, b]) => [a + x, b + y]);
export const rotated = (outline: readonly Point[], angle: number): Point[] => {
  const [c, s] = [Math.cos(angle * RADIANS), Math.sin(angle * RADIANS)];
  return outline.map(([x, y]) => [x * c - y * s, x * s + y * c]);
};
/** Rounds only the corners that are sharp, and leaves curves alone. */
function trimmed(points: readonly Point[], round: number): Point[] {
  const count = points.length;
  const at = (i: number) => points[((i % count) + count) % count]!;
  const between = (a: Point, b: Point, part: number): Point => [
    a[0] + (b[0] - a[0]) * part,
    a[1] + (b[1] - a[1]) * part,
  ];
  const gone = new Set<number>();
  const bends = new Map<number, Point[]>();
  points.forEach((corner, i) => {
    const [a, b] = [at(i - 1), at(i + 1)];
    const [u, v] = [
      [corner[0] - a[0], corner[1] - a[1]] as const,
      [b[0] - corner[0], b[1] - corner[1]] as const,
    ];
    const straight =
      (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
    if (straight > CRISP) return;
    // Walk along the outline to where the bend begins, and leave out what is passed.
    const walk = (way: 1 | -1) => {
      let left = round;
      for (let k = i; ; k += way) {
        const [from, to] = [at(k), at(k + way)];
        const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (far >= left) return between(from, to, left / far);
        left -= far;
        gone.add((((k + way) % count) + count) % count);
      }
    };
    const [from, to] = [walk(-1), walk(1)];
    bends.set(
      i,
      Array.from({ length: 7 }, (_, k) => {
        const t = k / 6;
        return between(between(from, corner, t), between(corner, to, t), t);
      }),
    );
  });
  return points.flatMap(
    (point, i) => bends.get(i) ?? (gone.has(i) ? [] : [point]),
  );
}

/** Without points that lie on the one before. */
const distinct = (points: readonly Point[], closed: boolean) =>
  points.filter(([x, y], i) => {
    const before = points[i - 1] ?? (closed ? points.at(-1) : undefined);
    return !before || Math.hypot(x - before[0], y - before[1]) > 1e-4;
  });
const area = (outline: readonly Point[]) =>
  outline.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length]!;
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);
/** An outline that runs around its inside, or around a hole. */
const facing = (outline: readonly Point[], way: 1 | -1) => {
  const points = distinct(outline, true);
  return area(points) * way > 0 ? points : points.toReversed();
};

// ---- walls and lids

/** One side of a corner of an outline: where it is, and where it faces. */
interface Column {
  at: Point;
  /** How it moves when the outline grows by one. */
  grows: Point;
  faces: Point;
}
/** The straight pieces of an outline, each from one column to another. */
function columns(outline: readonly Point[], closed: boolean) {
  const count = outline.length;
  const edges = Array.from({ length: closed ? count : count - 1 }, (_, i) => {
    const [x, y] = outline[i]!;
    const [nextX, nextY] = outline[(i + 1) % count]!;
    const long = Math.hypot(nextX - x, nextY - y) || 1;
    return [(nextY - y) / long, (x - nextX) / long] as const;
  });
  const list: Column[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  outline.forEach((at, i) => {
    const after = edges[i] ?? (closed ? edges[0] : undefined);
    const before = edges[i - 1] ?? (closed ? edges.at(-1) : undefined);
    const [a, b] = [before ?? after!, after ?? before!];
    const cosine = a[0] * b[0] + a[1] * b[1];
    const sum = [a[0] + b[0], a[1] + b[1]] as const;
    const far = Math.min(1 / Math.max(1 + cosine, 0.01), 2.5);
    const grows = [sum[0] * far, sum[1] * far] as const;
    const add = (faces: Point) => list.push({ at, grows, faces }) - 1;
    const smooth = cosine >= CRISP;
    const long = Math.hypot(...sum) || 1;
    const both = [sum[0] / long, sum[1] / long] as const;
    const end = add(smooth ? both : a);
    if (before) ends[(i + edges.length - 1) % edges.length] = end;
    if (after) starts[i] = smooth ? end : add(b);
  });
  return { list, faces: edges.map((_, i) => [starts[i]!, ends[i]!] as const) };
}

/** One step on the way up a wall: how far out it is, how high, and where it faces. */
interface Ring {
  out: number;
  up: number;
  faces: Point;
}
const quarter = (radius: number) =>
  radius <= 0 ? 0 : radius < 0.7 ? 2 : radius < 1.6 ? 4 : radius < 5 ? 6 : 10;
/** A straight wall that is rounded at its bottom and at its top. */
function wallRings(height: number, bottom: number, top: number): Ring[] {
  const rounding = (radius: number, way: 1 | -1): Ring[] => {
    const count = quarter(radius);
    if (!count) return [{ out: 0, up: 0, faces: [1, 0] }];
    return Array.from({ length: count + 1 }, (_, i) => {
      const angle = ((i / count) * Math.PI) / 2;
      return {
        out: radius * (Math.cos(angle) - 1),
        up: way * radius * (Math.sin(angle) - 1),
        faces: [Math.cos(angle), way * Math.sin(angle)],
      };
    });
  };
  return [
    ...rounding(bottom, -1).toReversed(),
    ...rounding(top, 1).map((ring) => ({ ...ring, up: height + ring.up })),
  ];
}

function addWall(
  { positions, normals, corners }: Solid,
  outline: readonly Point[],
  rings: readonly Ring[],
) {
  const { list, faces } = columns(outline, true);
  const first = positions.length / 3;
  for (const { out, up, faces: way } of rings)
    for (const { at, grows, faces: side } of list) {
      positions.push(at[0] + grows[0] * out, up, -(at[1] + grows[1] * out));
      normals.push(side[0] * way[0], way[1], -side[1] * way[0]);
    }
  for (let ring = 1; ring < rings.length; ring += 1)
    for (const [start, end] of faces) {
      const [low, high] = [first + (ring - 1) * list.length, first + ring * list.length] as const; // prettier-ignore
      corners.push(low + start, low + end, high + end);
      corners.push(low + start, high + end, high + start);
    }
}
const grown = (outline: readonly Point[], by: number): Point[] => {
  if (!by) return [...outline];
  const { list } = columns(outline, true);
  // A crisp corner is there twice, with the same place.
  return list
    .filter(({ at }, i) => at !== list[i - 1]?.at)
    .map(({ at, grows }) => [at[0] + grows[0] * by, at[1] + grows[1] * by]);
};
function addLid(
  { positions, normals, corners }: Solid,
  outline: readonly Point[],
  holes: readonly (readonly Point[])[],
  up: number,
  way: 1 | -1,
) {
  const flat = [outline, ...holes].map((points) =>
    points.map(([x, y]) => new Vector2(x, y)),
  );
  const [around, ...inside] = flat as [Vector2[], ...Vector2[][]];
  const all = flat.flat();
  const first = positions.length / 3;
  for (const { x, y } of all) {
    positions.push(x, up, -y);
    normals.push(0, way, 0);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(around, inside)) {
    const [p, q, r] = [all[a!]!, all[b!]!, all[c!]!];
    const left = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
    if (left * way > 0) corners.push(first + a!, first + b!, first + c!);
    else corners.push(first + a!, first + c!, first + b!);
  }
}

// ---- solids

/** Anything with one outline all the way up. Its corners should be rounder than its edges. */
export function slab(
  outline: readonly Point[],
  height: number,
  { round = 0.8, holes = [] }: Edges = {},
): Solid {
  const solid = empty();
  const edge = Math.min(round, height / 2 - 1e-3);
  const rings = wallRings(height, edge, edge);
  const around = facing(outline, 1);
  const inside = holes.map((hole) => facing(hole, -1));
  for (const loop of [around, ...inside]) addWall(solid, loop, rings);
  const lids = [around, ...inside].map((loop) => grown(loop, -edge));
  addLid(solid, lids[0]!, lids.slice(1), height, 1);
  addLid(solid, lids[0]!, lids.slice(1), 0, -1);
  return solid;
}
/** A box. `corner` rounds it as seen from above, `round` its edges. */
export const block = (
  width: number,
  height: number,
  depth: number,
  { corner = 1.6, round = 0.8 }: { corner?: number; round?: number } = {},
) =>
  slab(rect(width, depth, Math.max(corner, round * 1.05)), height, { round });
export const rod = (radius: number, height: number, round = 0.5) =>
  slab(circle(radius), height, { round: Math.min(round, radius * 0.9) });
export const ring = (
  outer: number,
  inner: number,
  height: number,
  round = 0.6,
) =>
  slab(circle(outer), height, {
    holes: [circle(inner)],
    round: Math.min(round, (outer - inner) * 0.45),
  });
/** Only a flat face, for ink and paint. It lies just above what it is on. */
export function flat(
  outline: readonly Point[],
  holes: readonly (readonly Point[])[] = [],
): Solid {
  const solid = empty();
  addLid(solid, facing(outline, 1), holes, 0.12, 1);
  return solid;
}

/**
 * A part turned on a lathe: a knob, a cup, a bell. You give its outside from the
 * bottom to the top as `[radius, height]`. For a hollow one, go over the rim and
 * down the inside again.
 */
export function turned(
  side: readonly Point[],
  { round = 0 }: { round?: number } = {},
): Solid {
  const solid = empty();
  const { positions, normals, corners } = solid;
  const [bottom, top] = [side[0]!, side.at(-1)!];
  const whole: Point[] = [
    ...(bottom[0] > 1e-6 ? [[0, bottom[1]] as const] : []),
    ...side,
    ...(top[0] > 1e-6 ? [[0, top[1]] as const] : []),
  ];
  const line = round
    ? fillet(whole, round).map(([r, h]): Point => [Math.max(0, r!), h!])
    : whole;
  const { list, faces } = columns(distinct(line, false), false);
  const around = steps(Math.max(...line.map(([radius]) => radius)));
  for (let i = 0; i <= around; i += 1) {
    const [c, s] = [
      Math.cos((i / around) * 2 * Math.PI),
      Math.sin((i / around) * 2 * Math.PI),
    ];
    for (const { at, faces: way } of list) {
      positions.push(at[0] * c, at[1], -at[0] * s);
      normals.push(way[0] * c, way[1], -way[0] * s);
    }
  }
  for (let i = 0; i < around; i += 1)
    for (const [start, end] of faces) {
      const [a, b] = [i * list.length, (i + 1) * list.length] as const;
      if (list[start]!.at[0] > 1e-6)
        corners.push(a + start, b + start, b + end);
      if (list[end]!.at[0] > 1e-6) corners.push(a + start, b + end, a + end);
    }
  return solid;
}
/** A ball around its middle. */
export const ball = (radius: number): Solid => {
  const count = Math.max(12, Math.round(steps(radius) / 2.4));
  return turned(
    Array.from({ length: count + 1 }, (_, i): Point => {
      const angle = (i / count - 0.5) * Math.PI;
      return [
        i % count ? radius * Math.cos(angle) : 0,
        radius * Math.sin(angle),
      ];
    }),
  );
};

const minus = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector): Vector => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
/** A wire, a pipe or a string along a line. Points are where you want it, so give no place. */
export function tube(
  points: readonly Vector[],
  radius: number,
  { closed = false }: { closed?: boolean } = {},
): Solid {
  const solid = empty();
  const { positions, normals, corners } = solid;
  const count = points.length;
  const sides = Math.max(8, Math.min(20, Math.round(steps(radius) / 2)));
  const along = points.map((_, i) => {
    const before = points[closed ? (i + count - 1) % count : Math.max(0, i - 1)]!; // prettier-ignore
    const after = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)]!; // prettier-ignore
    return unit(minus(after, before));
  });
  // Carry one direction along the line, so that the tube doesn't twist.
  let side: Vector = unit(
    cross(along[0]!, Math.abs(along[0]![1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]),
  );
  const frames = along.map((way) => {
    const off = dot(side, way);
    side = unit(minus(side, [way[0] * off, way[1] * off, way[2] * off]));
    return { way, side, up: cross(way, side) };
  });
  let loops = 0;
  const loop = (i: number, tilt: number) => {
    const { way, side: a, up: b } = frames[i]!;
    const [wide, on] = [Math.cos(tilt), Math.sin(tilt)];
    for (let k = 0; k <= sides; k += 1) {
      const angle = (k / sides) * 2 * Math.PI;
      const [c, s] = [Math.cos(angle) * wide, Math.sin(angle) * wide];
      for (const j of [0, 1, 2] as const) {
        const faces = a[j] * c + b[j] * s + way[j] * on;
        normals.push(faces);
        positions.push(points[i]![j] + faces * radius);
      }
    }
    loops += 1;
  };
  const caps = [3, 2, 1].map((k) => (k / 3) * (Math.PI / 2));
  if (!closed) for (const tilt of caps) loop(0, -tilt);
  points.forEach((_, i) => loop(i, 0));
  if (closed) loop(0, 0);
  else for (const tilt of caps.toReversed()) loop(count - 1, tilt);
  for (let i = 0; i + 1 < loops; i += 1)
    for (let k = 0; k < sides; k += 1) {
      const [low, high] = [i * (sides + 1) + k, (i + 1) * (sides + 1) + k];
      corners.push(low, low + 1, high + 1, low, high + 1, high);
    }
  return solid;
}
/** A spring that stands up. */
export const coil = (
  radius: number,
  height: number,
  turns: number,
  wire = 0.8,
): Solid =>
  tube(
    Array.from({ length: Math.round(turns * 18) + 1 }, (_, i): Vector => {
      const part = i / Math.round(turns * 18);
      const angle = part * turns * 2 * Math.PI;
      return [
        radius * Math.cos(angle),
        wire + part * (height - 2 * wire),
        -radius * Math.sin(angle),
      ];
    }),
    wire,
  );
