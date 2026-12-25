import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three";

/**
 * Small solid modeler for the homepage identity models. Each solid is an
 * outline swept along a rounded profile, then capped, so rounded edges keep
 * exact analytic normals and flat faces stay perfectly flat.
 */

export type Point = readonly [number, number];
type Vec3 = readonly [number, number, number];
/** Moves face-local geometry onto the solid. Must be a rotation. */
export type Placement = (point: Vec3) => Vec3;

/** One ring of a sweep: distance out from the outline, height, and normal. */
export type ProfileStep = {
  out: number;
  z: number;
  /** Normal split into its outward and upward parts. */
  normal: Point;
};

const FRONT: Placement = (point) => point;
/** Half turn about the vertical axis, so artwork also reads from the back. */
const BACK: Placement = ([x, y, z]) => [-x, y, -z];
export const BOTH_SIDES: readonly Placement[] = [FRONT, BACK];

/** Outline corners sharper than this keep a crisp vertical edge. */
const CREASE_COSINE = Math.cos((32 * Math.PI) / 180);
const MAX_MITER = 2.5;

export class Surface {
  readonly positions: number[] = [];
  readonly normals: number[] = [];

  /** Adds a triangle, orienting it to agree with its normals. */
  triangle(points: readonly Vec3[], normals: readonly Vec3[]) {
    const [a, b, c] = points as [Vec3, Vec3, Vec3];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const cross = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ] as const;
    if (Math.hypot(...cross) < 1e-10) return;
    let facing = 0;
    for (const n of normals)
      facing += n[0] * cross[0] + n[1] * cross[1] + n[2] * cross[2];
    for (const index of facing < 0 ? [0, 2, 1] : [0, 1, 2]) {
      this.positions.push(...points[index]!);
      this.normals.push(...normals[index]!);
    }
  }

  quad(points: readonly Vec3[], normals: readonly Vec3[]) {
    const pick = <T>(list: readonly T[], ids: number[]) =>
      ids.map((id) => list[id]!);
    this.triangle(pick(points, [0, 1, 2]), pick(normals, [0, 1, 2]));
    this.triangle(pick(points, [0, 2, 3]), pick(normals, [0, 2, 3]));
  }

  /**
   * Sweeps a counterclockwise outline through a profile. To give one rim two
   * colors, sweep only its sides from point `first` up to point `last`.
   */
  sweep(
    outline: readonly Point[],
    profile: readonly ProfileStep[],
    place: Placement = FRONT,
    first = 0,
    last = outline.length,
  ) {
    const { edges, miters } = outlineFrame(outline);
    const count = outline.length;
    for (let i = first; i < last; i += 1) {
      const next = (i + 1) % count;
      const edge = edges[i]!;
      const startSide = sideNormal(edge, edges[(i + count - 1) % count]!);
      const endSide = sideNormal(edge, edges[next]!);
      for (let step = 1; step < profile.length; step += 1) {
        const low = profile[step - 1]!;
        const high = profile[step]!;
        const at = (index: number, ring: ProfileStep) => {
          const [x, y] = offsetPoint(outline[index]!, miters[index]!, ring.out);
          return place([x, y, ring.z]);
        };
        const facing = (side: Point, { normal }: ProfileStep) =>
          place([side[0] * normal[0], side[1] * normal[0], normal[1]]);
        this.quad(
          [at(i, low), at(next, low), at(next, high), at(i, high)],
          [
            facing(startSide, low),
            facing(endSide, low),
            facing(endSide, high),
            facing(startSide, high),
          ],
        );
      }
    }
  }

  /** Fills an outline, less its holes, with a flat upward face. */
  cap(
    outline: readonly Point[],
    z: number,
    holes: readonly (readonly Point[])[] = [],
    place: Placement = FRONT,
  ) {
    const toVectors = (points: readonly Point[]) =>
      points.map(([x, y]) => new Vector2(x, y));
    const all = [outline, ...holes].flat();
    const up = place([0, 0, 1]);
    // These come out counterclockwise. Keep the ones with no area, which close
    // the seam where the corners of several outlines share a line.
    for (const index of ShapeUtils.triangulateShape(
      toVectors(outline),
      holes.map(toVectors),
    ).flat()) {
      this.positions.push(...place([...all[index]!, z]));
      this.normals.push(...up);
    }
  }

  toGeometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(this.positions), 3),
    );
    geometry.setAttribute(
      "normal",
      new BufferAttribute(new Float32Array(this.normals), 3),
    );
    return geometry;
  }
}

function sideNormal(edge: Point, neighbour: Point): Point {
  if (edge[0] * neighbour[0] + edge[1] * neighbour[1] < CREASE_COSINE)
    return edge;
  const x = edge[0] + neighbour[0];
  const y = edge[1] + neighbour[1];
  const length = Math.hypot(x, y);
  return [x / length, y / length];
}

function outlineFrame(outline: readonly Point[]) {
  const edges = outline.map(([x, y], index): Point => {
    const [nextX, nextY] = outline[(index + 1) % outline.length]!;
    const length = Math.hypot(nextX - x, nextY - y);
    return [(nextY - y) / length, (x - nextX) / length];
  });
  const miters = edges.map((edge, index): Point => {
    const previous = edges[(index + edges.length - 1) % edges.length]!;
    const x = edge[0] + previous[0];
    const y = edge[1] + previous[1];
    const scale = 1 / (1 + edge[0] * previous[0] + edge[1] * previous[1]);
    const length = Math.hypot(x, y) * scale;
    // `!(… <= …)` also catches the NaN of an outline that doubles back.
    const limit = !(length <= MAX_MITER) ? MAX_MITER / length || 0 : 1;
    return [x * scale * limit, y * scale * limit];
  });
  return { edges, miters };
}

const offsetPoint = (point: Point, miter: Point, distance: number): Point => [
  point[0] + miter[0] * distance,
  point[1] + miter[1] * distance,
];

/** Moves an outline away from the material it encloses. */
export function offsetOutline(outline: readonly Point[], distance: number) {
  const { miters } = outlineFrame(outline);
  return outline.map((point, index) =>
    offsetPoint(point, miters[index]!, distance),
  );
}

/** A vertical wall that rolls over into the top face with the given radius. */
export function roundedWall(
  bottom: number,
  top: number,
  radius: number,
  steps = 8,
): ProfileStep[] {
  const profile: ProfileStep[] = [{ out: 0, z: bottom, normal: [1, 0] }];
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * (Math.PI / 2);
    profile.push({
      out: radius * (Math.cos(angle) - 1),
      z: top + radius * (Math.sin(angle) - 1),
      normal: [Math.cos(angle), Math.sin(angle)],
    });
  }
  return profile;
}

/** Points along a unit circle, counterclockwise and short of the end angle. */
export const arc = (start: number, end: number, steps: number): Point[] =>
  Array.from({ length: steps }, (_, step) => {
    const angle = start + ((end - start) * step) / steps;
    return [Math.cos(angle), Math.sin(angle)];
  });

export const circle = ([x, y]: Point, radius: number, steps = 64): Point[] =>
  arc(0, Math.PI * 2, steps).map(([across, up]) => [
    x + across * radius,
    y + up * radius,
  ]);

/** Replaces each corner of a polygon with an arc-like curve. */
export function roundCorners(
  polygon: readonly Point[],
  radius: number,
  steps = 10,
): Point[] {
  return polygon.flatMap((corner, index) => {
    const before = polygon[(index + polygon.length - 1) % polygon.length]!;
    const after = polygon[(index + 1) % polygon.length]!;
    const direction = (to: Point) => {
      const x = to[0] - corner[0];
      const y = to[1] - corner[1];
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length, length };
    };
    const a = direction(before);
    const b = direction(after);
    const halfAngle =
      Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y))) / 2;
    const reach = Math.min(
      radius / Math.tan(halfAngle),
      a.length * 0.49,
      b.length * 0.49,
    );
    const fit = reach * Math.tan(halfAngle);
    const toCenter = Math.hypot(reach, fit);
    const bisector = Math.hypot(a.x + b.x, a.y + b.y);
    const center: Point = [
      corner[0] + ((a.x + b.x) / bisector) * toCenter,
      corner[1] + ((a.y + b.y) / bisector) * toCenter,
    ];
    const start = Math.atan2(
      corner[1] + a.y * reach - center[1],
      corner[0] + a.x * reach - center[0],
    );
    let sweep =
      Math.atan2(
        corner[1] + b.y * reach - center[1],
        corner[0] + b.x * reach - center[0],
      ) - start;
    if (sweep > Math.PI) sweep -= Math.PI * 2;
    if (sweep < -Math.PI) sweep += Math.PI * 2;
    return Array.from({ length: steps + 1 }, (_, step): Point => {
      const angle = start + (sweep * step) / steps;
      return [
        center[0] + Math.cos(angle) * fit,
        center[1] + Math.sin(angle) * fit,
      ];
    });
  });
}

/**
 * Flattens SVG path data to outlines, one per subpath. Supports the commands
 * the two logos use: M, L, H, V, C, S and Z in either case.
 */
export function flattenPath(data: string, curveSteps = 14): Point[][] {
  const tokens = data.match(/[a-z]|-?(?:\d+\.\d+|\.\d+|\d+)/gi) ?? [];
  const outlines: Point[][] = [];
  let outline: Point[] = [];
  let index = 0;
  let command = "";
  let [x, y] = [0, 0];
  let handle: Point | null = null;

  const add = (nextX: number, nextY: number) => {
    const last = outline.at(-1);
    if (!last || Math.hypot(last[0] - nextX, last[1] - nextY) > 1e-3)
      outline.push([nextX, nextY]);
    [x, y] = [nextX, nextY];
  };
  const number = () => Number(tokens[index++]);

  while (index < tokens.length) {
    if (/[a-z]/i.test(tokens[index]!)) command = tokens[index++]!;
    const relative = command === command.toLowerCase();
    const baseX = relative ? x : 0;
    const baseY = relative ? y : 0;
    const point = (): Point => [baseX + number(), baseY + number()];
    let nextHandle: Point | null = null;

    switch (command.toUpperCase()) {
      case "M":
        outline = [];
        outlines.push(outline);
        add(...point());
        command = relative ? "l" : "L";
        break;
      case "L":
        add(...point());
        break;
      case "H":
        add(baseX + number(), y);
        break;
      case "V":
        add(x, baseY + number());
        break;
      case "C":
      case "S": {
        const [x0, y0] = [x, y];
        const first: Point =
          command.toUpperCase() === "C"
            ? point()
            : handle
              ? [2 * x - handle[0], 2 * y - handle[1]]
              : [x, y];
        const second = point();
        const end = point();
        for (let step = 1; step <= curveSteps; step += 1) {
          const t = step / curveSteps;
          const s = 1 - t;
          const blend = (a: number, b: number, c: number, d: number) =>
            s ** 3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t ** 3 * d;
          add(
            blend(x0, first[0], second[0], end[0]),
            blend(y0, first[1], second[1], end[1]),
          );
        }
        nextHandle = second;
        break;
      }
      case "Z": {
        const start = outline[0]!;
        const last = outline.at(-1)!;
        [x, y] = start;
        if (
          outline.length > 1 &&
          Math.hypot(last[0] - start[0], last[1] - start[1]) < 1e-3
        )
          outline.pop();
        break;
      }
      default:
        throw new Error(`Unsupported path command "${command}"`);
    }
    handle = nextHandle;
  }
  return outlines;
}
