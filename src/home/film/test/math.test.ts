/** The film's small math module does the same as three.js, which has much more than the film needs. */
import * as THREE from "three";
import { expect, test } from "vitest";
import { mulberry } from "../scene/kit";
import * as mine from "../scene/math";

const random = mulberry(4),
  some = () => (random() - 0.5) * 20,
  list = (v: {
    x: number;
    y: number;
    z: number;
    w?: number;
    elements?: undefined;
  }) => [v.x, v.y, v.z, ...(v.w === undefined ? [] : [v.w])];
function same(
  a: Parameters<typeof list>[0] | { elements: number[] },
  b: Parameters<typeof list>[0] | { elements: number[] },
) {
  const [x, y] = [a, b].map((v) => (v.elements ? v.elements : list(v)));
  x.forEach((n, i) => expect(n).toBeCloseTo(y[i], 8));
}
/** Does the same with both, for several random inputs. */
const both = (
  go: (
    m: typeof mine,
    point: () => mine.Vector3,
    turn: () => mine.Quaternion,
    move: () => mine.Matrix4,
  ) => Parameters<typeof same>[0],
) => {
  for (let round = 0; round < 20; round++) {
    const numbers = Array.from({ length: 60 }, some),
      [a, b] = [mine, THREE as unknown as typeof mine].map((m) => {
        let at = 0;
        const next = () => numbers[at++],
          point = () => new m.Vector3(next(), next(), next()),
          turn = () =>
            new m.Quaternion(next(), next(), next(), next()).normalize();
        return go(m, point, turn, () =>
          new m.Matrix4().compose(point(), turn(), point()),
        );
      });
    same(a, b);
  }
};

test("points", () => {
  both((_, p) => p().add(p()).sub(p()).multiply(p()));
  both((_, p) => p().addScaledVector(p(), 0.7).multiplyScalar(3));
  both((_, p) => p().divideScalar(1.7).cross(p()));
  both((m, p) => new m.Vector3().crossVectors(p(), p()).normalize());
  both((_, p) => p().lerp(p(), 0.3));
  both((m, p) => new m.Vector3().lerpVectors(p(), p(), 0.8));
  both((m, p) => new m.Vector3().setScalar(p().distanceTo(p())));
  both((m, p) => new m.Vector3(p().dot(p()), p().length(), p().lengthSq()));
  both((_, p, turn) => p().applyQuaternion(turn()));
  both((_, p, __, move) => p().applyMatrix4(move()));
  both((m, p) => new m.Vector3().fromArray([9, ...p().toArray(), 9], 1));
  both((m, p) => new m.Vector3().fromArray(p().toArray([1, 2, 3, 4], 1), 1));
});

test("turns", () => {
  for (const order of ["XYZ", "YXZ"] as const)
    both((m, p) => {
      const { x, y, z } = p();
      return new m.Quaternion().setFromEuler(new m.Euler(x, y, z, order));
    });
  both((_, __, turn) => turn().multiply(turn()).premultiply(turn()));
  both((_, __, turn) => turn().clone().invert());
  both((m, p) => new m.Quaternion().setFromAxisAngle(p().normalize(), 1.3));
  both((m, p) =>
    new m.Quaternion().setFromUnitVectors(p().normalize(), p().normalize()),
  );
  // Straight back, where any line across will do.
  both((m, p) => {
    const way = p().normalize();
    return new m.Quaternion().setFromUnitVectors(
      way,
      way.clone().multiplyScalar(-1),
    );
  });
});

test("moves", () => {
  both((_, __, ___, move) => move().multiply(move()).premultiply(move()));
  both((m, _, __, move) => new m.Matrix4().multiplyMatrices(move(), move()));
  both((_, __, ___, move) => move().clone().invert());
  both((m, _, __, move) => new m.Matrix4().fromArray(move().toArray([], 2), 2));
});
