import { Plane, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { flattenPath } from "./geometry";
import {
  buildModel,
  DIE_FACES,
  MODEL_IDS,
  type IdentityModelId,
} from "./models";
import { LOOP_SECONDS, orientationAt } from "./motion";
import { SOFT_SHADOW_CHUNK } from "./shadows";

type Triangle = [Vector3, Vector3, Vector3];

/** Every triangle of a model, whatever its color. */
function trianglesOf(id: IdentityModelId) {
  return buildModel(id).flatMap(({ geometry }) => {
    const position = geometry.getAttribute("position");
    return Array.from({ length: position.count / 3 }, (_, triangle) =>
      [0, 1, 2].map((corner) =>
        new Vector3().fromBufferAttribute(position, triangle * 3 + corner),
      ),
    ) as Triangle[];
  });
}

describe("identity model geometry", () => {
  it("flattens relative, smooth, and closed path commands", () => {
    const [square, curve] = flattenPath("M1 1h2v2H1zM0 0c0 1 1 1 1 0s1-1 1 0");
    expect(square).toEqual([
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
    ]);
    expect(curve!.at(-1)).toEqual([2, 0]);
  });

  it.each(MODEL_IDS)("builds %s within its view, with unit normals", (id) => {
    for (const { geometry } of buildModel(id)) {
      const values = [
        ...geometry.getAttribute("position").array,
        ...geometry.getAttribute("normal").array,
      ];
      expect(values.every(Number.isFinite)).toBe(true);
      geometry.computeBoundingSphere();
      expect(geometry.boundingSphere!.radius).toBeLessThan(1.35);
      const normal = geometry.getAttribute("normal");
      for (let i = 0; i < normal.count; i += 1)
        expect(
          Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)),
        ).toBeCloseTo(1, 4);
    }
  });

  it.each(MODEL_IDS)("keeps every color of %s level with its face", (id) => {
    // A dent or a raised mark would leave some point above another surface.
    const triangles = trianglesOf(id);
    const points = triangles.flat();
    const plane = new Plane();
    let highest = 0;
    for (const triangle of triangles) {
      plane.setFromCoplanarPoints(...triangle);
      for (const point of points)
        highest = Math.max(highest, plane.distanceToPoint(point));
    }
    expect(highest).toBeLessThan(0.001);
  });

  it.each(MODEL_IDS)("leaves no gap where the colors of %s meet", (id) => {
    const corners: Vector3[] = [];
    const cornerAt = (point: Vector3) => {
      const known = corners.findIndex(
        (corner) => corner.distanceToSquared(point) < 1e-10,
      );
      return known < 0 ? corners.push(point) - 1 : known;
    };
    // In a closed surface, each side is shared by a triangle running back.
    const unmatched = new Set<string>();
    for (const triangle of trianglesOf(id)) {
      const [a, b, c] = triangle.map(cornerAt);
      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, a],
      ])
        if (from !== to && !unmatched.delete(`${to} ${from}`))
          unmatched.add(`${from} ${to}`);
    }
    expect([...unmatched]).toEqual([]);
  });
});

describe("identity model motion", () => {
  it.each(MODEL_IDS)("loops %s without a jump", (id) => {
    const at = (seconds: number) =>
      orientationAt(id, seconds, new Quaternion());
    expect(at(0).angleTo(at(LOOP_SECONDS[id] - 1e-4))).toBeLessThan(0.001);
  });

  it("turns every die face toward the reader", () => {
    const orientation = new Quaternion();
    for (const { place } of DIE_FACES) {
      let best = -1;
      for (let seconds = 0; seconds < LOOP_SECONDS.projects; seconds += 0.1) {
        orientationAt("projects", seconds, orientation);
        const normal = new Vector3(...place([0, 0, 1]));
        best = Math.max(best, normal.applyQuaternion(orientation).z);
      }
      expect(best).toBeGreaterThan(0.6);
    }
  });
});

it("still finds the shadow lookup it replaces in Three.js", () => {
  expect(SOFT_SHADOW_CHUNK).toContain("SHADOW_REACH / shadowMapSize");
});
