import { describe, expect, it } from "vitest";
import { MeshBasicMaterial, Vector3 } from "three";
import { assemble } from "./bench";
import { Glide, Path, Player, Swing, type Script } from "./index";
import { createRig } from "./rig";
import {
  arrow,
  ball,
  block,
  coil,
  cog,
  flat,
  pitch,
  rect,
  ring,
  rod,
  sector,
  slab,
  tube,
  turned,
  type Solid,
} from "./solids";

/** How much is inside a solid. It only comes out right without holes in its skin. */
function volume({ positions, corners }: Solid) {
  let sum = 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < corners.length; i += 3) {
    a.fromArray(positions, corners[i]! * 3);
    b.fromArray(positions, corners[i + 1]! * 3);
    c.fromArray(positions, corners[i + 2]! * 3);
    sum += a.dot(b.cross(c)) / 6;
  }
  return sum;
}
/** Every triangle faces the same way as its corners say. */
function outward({ positions, normals, corners }: Solid) {
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new Vector3());
  let wrong = 0;
  for (let i = 0; i < corners.length; i += 3) {
    a!.fromArray(positions, corners[i]! * 3);
    b!.fromArray(positions, corners[i + 1]! * 3).sub(a!);
    c!.fromArray(positions, corners[i + 2]! * 3).sub(a!);
    const face = b!.cross(c!);
    if (face.length() < 1e-7) continue;
    n!.set(0, 0, 0);
    for (const k of [0, 1, 2])
      n!.add(new Vector3().fromArray(normals, corners[i + k]! * 3));
    if (face.dot(n!) < 0) wrong += 1;
  }
  return wrong;
}

const solids: Record<string, [Solid, number]> = {
  "a box": [block(20, 10, 30, { corner: 0, round: 0 }), 6000],
  "a rounded box": [block(20, 10, 30, { corner: 2, round: 1 }), 5930],
  "a rod": [rod(5, 20, 0), Math.PI * 25 * 20],
  "a ring": [ring(10, 6, 4, 0), Math.PI * 64 * 4],
  "a frame": [
    slab(rect(40, 30, 3), 5, { holes: [rect(30, 20, 2)], round: 0 }),
    (40 * 30 - 30 * 20 - (4 - Math.PI) * (9 - 4)) * 5,
  ],
  "a slice": [slab(sector(5, 15, 10, 100), 4, { round: 0 }), Math.PI * 200],
  "a cog": [
    slab(cog(12, 6), 4, { round: 0.3 }),
    Math.PI * pitch(12, 6) ** 2 * 3.8,
  ],
  "an arrow": [slab(arrow(20, 8), 2, { round: 0.2 }), 126],
  "a ball": [ball(10), (4 / 3) * Math.PI * 1000],
  "a cone": [
    turned([
      [10, 0],
      [0, 30],
    ]),
    Math.PI * 1000,
  ],
  "a cup": [
    turned(
      [
        [10, 0],
        [10, 20],
        [8, 20],
        [8, 2],
      ],
      { round: 0.4 },
    ),
    Math.PI * (100 * 20 - 64 * 18),
  ],
  "a wire": [
    tube(
      [
        [0, 0, 0],
        [40, 0, 0],
      ],
      2,
    ),
    Math.PI * 4 * 40 + (4 / 3) * Math.PI * 8,
  ],
  "a spring": [
    coil(8, 30, 6, 0.8),
    0.92 * Math.PI * 0.64 * 2 * Math.PI * 8 * 6,
  ],
};

describe.each(Object.entries(solids))("%s", (_, [solid, expected]) => {
  it("is closed, and has the right size", () => {
    expect(solid.positions.every(Number.isFinite)).toBe(true);
    expect(volume(solid) / expected).toBeGreaterThan(0.93);
    expect(volume(solid) / expected).toBeLessThan(1.05);
  });
  it("faces outward everywhere", () => {
    expect(outward(solid)).toBe(0);
    for (let i = 0; i < solid.normals.length; i += 3)
      expect(Math.hypot(...solid.normals.slice(i, i + 3))).toBeCloseTo(1, 3);
  });
});

describe("the bench", () => {
  const center = (positions: ArrayLike<number>) => {
    const sums = [0, 0, 0];
    for (let i = 0; i < positions.length; i += 1) sums[i % 3]! += positions[i]!;
    return sums.map((sum) => Math.round((sum * 30) / positions.length) / 10);
  };
  it("stands a part on its bottom, whichever way it looks", () => {
    const at = [5, 6, 7] as const;
    const middle = (up: "x" | "-x" | "y" | "-y" | "z" | "-z") => {
      const { parts } = assemble(({ add, block }) =>
        add(block(4, 10, 6), "board", { at, up }),
      );
      return center(parts[0]!.positions);
    };
    expect(middle("y")).toEqual([5, 11, 7]);
    expect(middle("-y")).toEqual([5, 1, 7]);
    expect(middle("x")).toEqual([10, 6, 7]);
    expect(middle("-x")).toEqual([0, 6, 7]);
    expect(middle("z")).toEqual([5, 6, 12]);
    expect(middle("-z")).toEqual([5, 6, 2]);
  });
  it("keeps an outline upright when it looks at the reader or to a side", () => {
    // It points right and up, so its middle is there too.
    const wedge = [
      [0, 0],
      [10, 0],
      [10, 10],
    ] as const;
    const at = (up: "x" | "-x" | "y" | "z", spin = 0) => {
      const { parts } = assemble(({ add }) =>
        add(flat(wedge), "print", { up, spin }),
      );
      return center(parts[0]!.positions).map(
        (v) => Math.sign(Math.round(v)) + 0,
      );
    };
    expect(at("z")).toEqual([1, 1, 0]);
    expect(at("y")).toEqual([1, 0, -1]);
    expect(at("x")).toEqual([0, 1, -1]);
    expect(at("-x")).toEqual([0, 1, 1]);
    expect(at("z", 90)).toEqual([-1, 1, 0]);
  });
  it("lets a joint carry another one", () => {
    const shapes = assemble(({ joint, add, rod }) => {
      joint("arm", { at: [0, 50, 0], axis: "z" });
      joint("cup", { at: [30, 50, 0], axis: "y", on: "arm" });
      add(rod(2, 10), "pin", { at: [30, 50, 0], on: "cup" });
    });
    const { rig, model, find } = createRig(
      shapes,
      () => new MeshBasicMaterial(),
    );
    const where = () => {
      model.updateMatrixWorld(true);
      const place = new Vector3().setFromMatrixPosition(
        find("cup").group.matrixWorld,
      );
      return place.toArray().map((v) => Math.round(v) + 0);
    };
    expect(where()).toEqual([30, 50, 0]);
    rig.turn("arm", 90);
    expect(where()).toEqual([0, 80, 0]);
    rig.slide("cup", 10);
    expect(where()).toEqual([-10, 80, 0]);
    rig.turn("arm", 0);
    rig.place("cup", [1, 2, 3]);
    expect(where()).toEqual([1, 2, 3]);
  });
  it("lets a string reach from one place to another", () => {
    const shapes = assemble(({ joint, add, rod }) => {
      joint("string");
      add(rod(0.5, 100), "print", { on: "string" });
    });
    const { rig, model, find } = createRig(
      shapes,
      () => new MeshBasicMaterial(),
    );
    rig.span("string", [10, 20, 30], [10, 60, 0]);
    model.updateMatrixWorld(true);
    const end = new Vector3(0, 100, 0).applyMatrix4(
      find("string").group.matrixWorld,
    );
    expect(end.toArray().map((v) => Math.round(v) + 0)).toEqual([10, 60, 0]);
  });
});

describe("a path", () => {
  it("knows how long it is, and where something on it is", () => {
    const path = new Path([
      [0, 0, 0],
      [30, 0, 0],
      [30, 40, 0],
    ]);
    expect(path.long).toBe(70);
    expect(path.at(0)).toEqual([0, 0, 0]);
    expect(path.at(50)).toEqual([30, 20, 0]);
    expect(path.at(500)).toEqual([30, 40, 0]);
    expect(path.way(50)).toEqual([0, 1, 0]);
  });
  it("cuts its corners round", () => {
    const corners = [
      [0, 0, 0],
      [30, 0, 0],
      [30, 40, 0],
    ] as const;
    const path = new Path(corners, 10);
    expect(path.long).toBeCloseTo(70 - 20 + (Math.PI / 2) * 10, 1);
    for (const [x, y] of path.points)
      if (x > 20 && y < 10)
        expect(Math.hypot(x - 20, y - 10)).toBeCloseTo(10, 5);
  });
});

describe("movement", () => {
  const until = (
    part: { step(seconds: number): boolean },
    look: () => void = () => {},
  ) => {
    let seconds = 0;
    while (part.step(1 / 240) && seconds < 60) {
      look();
      seconds += 1 / 240;
    }
    return seconds;
  };
  it("glides to a goal without going past it, and stops there", () => {
    const arm = new Glide(0, { fast: 200 });
    arm.goal = 90;
    let most = 0;
    const seconds = until(arm, () => (most = Math.max(most, arm.at)));
    expect(most).toBeLessThanOrEqual(90.001);
    expect(arm.at).toBe(90);
    expect(seconds).toBeGreaterThan(0.45);
    expect(seconds).toBeLessThan(0.9);
  });
  it("can change its mind on the way", () => {
    const arm = new Glide(0, { fast: 200 });
    arm.goal = 90;
    for (let i = 0; i < 60; i += 1) arm.step(1 / 240);
    arm.goal = 0;
    until(arm);
    expect(arm.at).toBe(0);
  });
  it("swings before it rests", () => {
    const beam = new Swing(0, { loose: 0.8 });
    beam.goal = 10;
    let most = 0;
    const seconds = until(beam, () => (most = Math.max(most, beam.at)));
    expect(most).toBeGreaterThan(12);
    expect(beam.at).toBe(10);
    expect(seconds).toBeLessThan(5);
  });
  it("plays a script, and waits for what it asks", () => {
    const arm = new Glide(0, { fast: 100 });
    const player = new Player();
    const did: string[] = [];
    function* serve(): Script {
      arm.goal = 50;
      yield () => arm.still;
      did.push(`there at ${arm.at}`);
      yield 0.5;
      did.push("done");
    }
    player.play(serve());
    let seconds = 0;
    while (player.step(1 / 240)) {
      arm.step(1 / 240);
      seconds += 1 / 240;
    }
    expect(did).toEqual(["there at 50", "done"]);
    expect(seconds).toBeGreaterThan(1);
    expect(player.busy).toBe(false);
  });
});
