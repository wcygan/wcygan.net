import { type Matrix4, Triangle, Vector3 } from "three";
import {
  createBench,
  type Bench,
  type Placed,
} from "../../src/pieces/model/bench";

/**
 * Finds parts that run into each other, and parts that touch nothing. Parts on the
 * same joint may share space, because they are one piece.
 */

interface Part {
  name: string;
  joint?: string;
  paint: string;
  triangles: Float32Array;
  /** Points all over its surface. */
  points: Float32Array;
}
interface Seen {
  part: Part;
  triangles: Float32Array;
  points: Float32Array;
  low: Vector3;
  high: Vector3;
}

export function partsOf(build: (bench: Bench) => void): Part[] {
  const placed: Placed[] = [];
  build(createBench((one) => placed.push(one)));
  return placed
    .filter(({ paint }) => paint !== "print")
    .map(({ positions, corners, joint, paint }) => {
      const triangles = new Float32Array(corners.length * 3);
      corners.forEach((corner, i) => {
        for (const k of [0, 1, 2])
          triangles[i * 3 + k] = positions[corner * 3 + k]!;
      });
      const points: number[] = [];
      const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
      let owed = 0;
      for (let i = 0; i < triangles.length; i += 9) {
        a.fromArray(triangles, i);
        b.fromArray(triangles, i + 3).sub(a);
        c.fromArray(triangles, i + 6).sub(a);
        owed += b.clone().cross(c).length() / 2 / 5;
        for (let n = 0; owed >= 1 && n < 60; n += 1, owed -= 1) {
          let [u, v] = [(n * 0.754877) % 1, (n * 0.56984) % 1];
          if (u + v > 1) [u, v] = [1 - u, 1 - v];
          points.push(
            a.x + b.x * u + c.x * v,
            a.y + b.y * u + c.y * v,
            a.z + b.z * u + c.z * v,
          );
        }
      }
      if (!points.length) points.push(...a.toArray());
      const name = joint ? `${joint} (${paint})` : `a fixed part (${paint})`;
      return {
        name,
        joint,
        paint,
        triangles,
        points: new Float32Array(points),
      };
    });
}

const moved = (list: Float32Array, by: Matrix4) => {
  const next = new Float32Array(list.length);
  const point = new Vector3();
  for (let i = 0; i < list.length; i += 3)
    point.fromArray(list, i).applyMatrix4(by).toArray(next, i);
  return next;
};
/** Whether a point is inside: a line from it leaves the skin an odd number of times. */
function inside(p: Vector3, list: Float32Array) {
  let crossed = 0;
  // Slightly off the axes, so that it doesn't run along an edge.
  const [dy, dz] = [0.00137, 0.00211];
  for (let i = 0; i < list.length; i += 9) {
    const y = (j: number) => list[i + j * 3 + 1]! - p.y - dy * (list[i + j * 3]! - p.x); // prettier-ignore
    const z = (j: number) => list[i + j * 3 + 2]! - p.z - dz * (list[i + j * 3]! - p.x); // prettier-ignore
    const [y0, z0, y1, z1, y2, z2] = [y(0), z(0), y(1), z(1), y(2), z(2)];
    const [a, b, c] = [y0 * z1 - y1 * z0, y1 * z2 - y2 * z1, y2 * z0 - y0 * z2];
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)))
      continue;
    const all = a + b + c;
    if (Math.abs(all) < 1e-9) continue;
    const x = (b * list[i]! + c * list[i + 3]! + a * list[i + 6]!) / all;
    if (x > p.x) crossed += 1;
  }
  return crossed % 2 === 1;
}
const triangle = new Triangle();
const nearest = new Vector3();
function distance(p: Vector3, list: Float32Array, enough = 0) {
  let best = Infinity;
  for (let i = 0; i < list.length; i += 9) {
    triangle.a.fromArray(list, i);
    triangle.b.fromArray(list, i + 3);
    triangle.c.fromArray(list, i + 6);
    best = Math.min(
      best,
      triangle.closestPointToPoint(p, nearest).distanceTo(p),
    );
    if (best < enough) break;
  }
  return best;
}

export function check(
  parts: readonly Part[],
  /** Where a joint is now, or nothing when it isn't shown. */
  where: (joint?: string) => Matrix4 | undefined,
) {
  const seen = parts.flatMap((part): Seen[] => {
    const by = where(part.joint);
    if (!by) return [];
    const points = moved(part.points, by);
    const triangles = moved(part.triangles, by);
    const [low, high] = [
      new Vector3(Infinity, Infinity, Infinity),
      new Vector3(-Infinity, -Infinity, -Infinity),
    ];
    const point = new Vector3();
    for (let i = 0; i < triangles.length; i += 3) {
      point.fromArray(triangles, i);
      low.min(point);
      high.max(point);
    }
    return [{ part, points, triangles, low, high }];
  });
  const close = (a: Seen, b: Seen, by: number) =>
    a.low.x < b.high.x + by && b.low.x < a.high.x + by &&
    a.low.y < b.high.y + by && b.low.y < a.high.y + by &&
    a.low.z < b.high.z + by && b.low.z < a.high.z + by; // prettier-ignore
  const within = (p: Vector3, b: Seen, by = 0) =>
    p.x > b.low.x - by && p.x < b.high.x + by &&
    p.y > b.low.y - by && p.y < b.high.y + by &&
    p.z > b.low.z - by && p.z < b.high.z + by; // prettier-ignore

  const runs = new Map<string, { deep: number; at: Vector3 }>();
  const point = new Vector3();
  for (const a of seen)
    for (const b of seen) {
      if (a === b || a.part.joint === b.part.joint || !close(a, b, 0)) continue;
      const every = Math.max(1, Math.floor(a.points.length / 3 / 500));
      for (let i = 0; i < a.points.length; i += 3 * every) {
        point.fromArray(a.points, i);
        if (!within(point, b) || !inside(point, b.triangles)) continue;
        const deep = distance(point, b.triangles);
        const pair = [a.part.name, b.part.name].sort().join(" and ");
        if (deep > (runs.get(pair)?.deep ?? 0.8))
          runs.set(pair, { deep, at: point.clone() });
      }
    }
  const floats: string[] = [];
  for (const a of seen) {
    if (a.low.y < 0.5) continue;
    const touches = seen.some((b) => {
      if (a === b || !close(a, b, 0.8)) return false;
      const touch = (one: Seen, other: Seen) => {
        for (let i = 0; i < one.points.length; i += 3) {
          point.fromArray(one.points, i);
          if (!within(point, other, 0.8)) continue;
          if (distance(point, other.triangles, 0.8) < 0.8) return true;
          if (inside(point, other.triangles)) return true;
        }
        return false;
      };
      return touch(a, b) || touch(b, a);
    });
    if (!touches) {
      const middle = a.low.clone().add(a.high).multiplyScalar(0.5);
      floats.push(`${a.part.name} at ${round(middle)}`);
    }
  }
  return {
    runs: [...runs]
      .sort(([, a], [, b]) => b.deep - a.deep)
      .slice(0, 10)
      .map(
        ([pair, { deep, at }]) =>
          `${pair} by ${deep.toFixed(1)} mm at ${round(at)}`,
      ),
    floats,
  };
}
const round = (at: Vector3) =>
  `[${at
    .toArray()
    .map((v) => Math.round(v))
    .join(", ")}]`;
