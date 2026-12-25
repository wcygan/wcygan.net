import type { Point, Vector } from "./path";
import * as solids from "./solids";
import type { Solid } from "./solids";
import type { ModelPaint, ModelPart, ModelShapes, Print } from "./unpack";

type Direction = "x" | "-x" | "y" | "-y" | "z" | "-z" | Vector;

/** Where something goes. Say where it is on the finished model, even on a joint. */
export interface Placing {
  /** The middle of its bottom. */
  at?: Vector;
  /**
   * Where its top looks: "y" is up, "z" toward the reader, "x" to the right. A
   * part that looks at the reader keeps the top of its outline up.
   */
  up?: Direction;
  /** Degrees around that, counterclockwise as seen from there. */
  spin?: number;
  /** The joint it moves with. Without one it never moves. */
  on?: string;
}

const RADIANS = Math.PI / 180;
const DIRECTIONS: Readonly<Record<string, Vector>> = {
  x: [1, 0, 0],
  "-x": [-1, 0, 0],
  y: [0, 1, 0],
  "-y": [0, -1, 0],
  z: [0, 0, 1],
  "-z": [0, 0, -1],
};
const vector = (way: Direction): Vector => {
  const [x, y, z] = typeof way === "string" ? DIRECTIONS[way]! : way;
  const long = Math.hypot(x, y, z);
  return [x / long, y / long, z / long];
};
const add3 = (a: Vector, b: Vector, by = 1): Vector => [
  a[0] + b[0] * by,
  a[1] + b[1] * by,
  a[2] + b[2] * by,
];

/** Right, up and out, for something that looks one way and is turned around it. */
function frame(up: Direction = "y", spin = 0) {
  const out = vector(up);
  const level = Math.abs(out[1]) > 0.9999;
  const rise = add3([0, 1, 0], out, -out[1]);
  const top: Vector = level ? [0, 0, -Math.sign(out[1])] : vector(rise);
  const right: Vector = [
    top[1] * out[2] - top[2] * out[1],
    top[2] * out[0] - top[0] * out[2],
    top[0] * out[1] - top[1] * out[0],
  ];
  const [c, s] = [Math.cos(spin * RADIANS), Math.sin(spin * RADIANS)];
  const mix = (a: number, b: number): Vector =>
    add3([right[0] * a, right[1] * a, right[2] * a], top, b);
  return { right: mix(c, s), top: mix(-s, c), out };
}

/** Text on a model. `size` is how high its capital letters are. */
export interface Printing extends Placing {
  /** Black ink, unless it is on something black. */
  paint?: ModelPaint;
  align?: "left" | "center" | "right";
  /** Wraps it around an upright cylinder of this radius, such as a cup. */
  bend?: number;
  /** Wraps it around a lying cylinder of this radius, such as a counter's wheel. */
  roll?: number;
  /** Letters that are all equally wide, for code and pictures made of letters. */
  mono?: boolean;
}

/** A part in its place on its joint. */
export interface Placed extends Solid {
  paint: ModelPaint;
  joint?: string;
}

/**
 * Where the parts of a model are put together. A post's `build` gets one. Draw
 * every part where it stands on the finished model, with the desk at 0, and say
 * which joint it moves with.
 */
export function createBench(note?: (placed: Placed) => void) {
  const joints: Record<string, { at: Vector; axis: Vector; on?: string }> = {};
  const groups = new Map<
    string,
    Omit<ModelPart, "positions" | "normals" | "corners"> & Solid
  >();
  const prints: Print[] = [];
  const origin = (on?: string): Vector => {
    if (!on) return [0, 0, 0];
    const joint = joints[on];
    if (!joint) throw new Error(`Make the joint "${on}" before its parts`);
    return joint.at;
  };

  /**
   * Something that moves. It turns around its axis through `at`, or slides along
   * it. On another joint, it goes along with that one.
   */
  const joint = (
    name: string,
    {
      at = [0, 0, 0],
      axis = "y",
      on,
    }: { at?: Vector; axis?: Direction; on?: string } = {},
  ) => {
    if (joints[name]) throw new Error(`There are two joints named "${name}"`);
    origin(on);
    joints[name] = { at, axis: vector(axis), ...(on ? { on } : {}) };
  };
  const add = (
    solid: Solid,
    paint: ModelPaint,
    { at = [0, 0, 0], up, spin, on }: Placing = {},
  ) => {
    const { right, top, out } = frame(up, spin);
    const from = add3(at, origin(on), -1);
    const key = `${paint}/${on ?? ""}`;
    let group = groups.get(key);
    if (!group) {
      group = { paint, joint: on, positions: [], normals: [], corners: [] };
      groups.set(key, group);
    }
    const first = group.positions.length / 3;
    const { positions: p, normals: n } = solid;
    for (let i = 0; i < p.length; i += 3)
      for (const k of [0, 1, 2] as const) {
        const [a, b, c] = [right[k], out[k], -top[k]] as const;
        group.positions.push(
          from[k] + p[i]! * a + p[i + 1]! * b + p[i + 2]! * c,
        );
        group.normals.push(n[i]! * a + n[i + 1]! * b + n[i + 2]! * c);
      }
    for (const corner of solid.corners) group.corners.push(first + corner);
    note?.({
      paint,
      joint: on,
      positions: group.positions.slice(first * 3),
      normals: [],
      corners: solid.corners,
    });
  };
  const print = (
    text: string,
    size: number,
    {
      at = [0, 0, 0],
      up,
      spin,
      on,
      paint = "print",
      align = "center",
      bend,
      roll,
      mono,
    }: Printing = {},
  ) => {
    prints.push({
      text,
      size,
      paint,
      align,
      at: add3(at, origin(on), -1),
      ...frame(up, spin),
      ...(on ? { joint: on } : {}),
      ...(bend ? { bend } : {}),
      ...(roll ? { roll } : {}),
      ...(mono ? { mono } : {}),
    });
  };

  return {
    ...solids,
    joint,
    add,
    print,

    // ---- what every model has the same

    /** What a model stands on. Its top is at `height`. */
    base(
      width: number,
      depth: number,
      {
        height = 12,
        corner = 14,
        at = [0, 0, 0],
      }: { height?: number; corner?: number; at?: Vector } = {},
    ) {
      const outline = solids.rect(width, depth, corner);
      add(solids.slab(outline, height, { round: 2 }), "board", { at });
    },
    /**
     * An arm with a ball at its end, to push over. It stands up from its joint at
     * `at`, and `lean` tilts it, counterclockwise as seen along `axis`.
     */
    lever(
      name: string,
      {
        at,
        axis = "z",
        long = 34,
        lean = 0,
        thick = 2.6,
        on,
      }: {
        at: Vector;
        axis?: Direction;
        long?: number;
        lean?: number;
        thick?: number;
        on?: string;
      },
    ) {
      joint(name, { at, axis, on });
      const { right, top, out } = frame(axis);
      // Up, as far as the axis allows.
      const [c, s] = [Math.cos(lean * RADIANS), Math.sin(lean * RADIANS)];
      const up = vector(
        add3([top[0] * c, top[1] * c, top[2] * c], right, -s) as Vector,
      );
      const across = (length: number) => add3(at, out, -length / 2);
      add(solids.rod(thick * 1.9, thick * 3.2, 0.8), "machine", {
        at: across(thick * 3.2),
        up: out,
        on: name,
      });
      add(solids.rod(thick, long, 0.4), "machine", { at, up, on: name });
      add(solids.ball(thick * 2.6), "machine", {
        at: add3(at, up, long),
        on: name,
      });
    },
    /** A round button in a collar. Slide it by about -2.5 when it is pressed. */
    button(
      name: string,
      {
        at,
        up = "y",
        radius = 9,
        on,
      }: { at: Vector; up?: Direction; radius?: number; on?: string },
    ) {
      joint(name, { at, axis: up, on });
      add(solids.ring(radius + 3, radius + 0.5, 2.6, 0.9), "record", {
        at,
        up,
        on,
      });
      const cap: Point[] = [
        [radius, 0],
        [radius, 5.2],
        [radius * 0.5, 6.1],
        [0, 6.3],
      ];
      add(solids.turned(cap, { round: 1.3 }), "machine", { at, up, on: name });
    },
    /** A knob to turn, with a white line that shows where it points: up at first. */
    knob(
      name: string,
      {
        at,
        up = "z",
        radius = 11,
        high = 9,
        on,
      }: {
        at: Vector;
        up?: Direction;
        radius?: number;
        high?: number;
        on?: string;
      },
    ) {
      joint(name, { at, axis: up, on });
      const grip = Array.from({ length: 144 }, (_, i): Point => {
        const angle = (i / 144) * 2 * Math.PI;
        const r = radius - 0.55 * (1 + Math.cos(angle * 18)) * 0.5;
        return [r * Math.cos(angle), r * Math.sin(angle)];
      });
      const { out, top } = frame(up);
      add(solids.slab(grip, high, { round: 1 }), "machine", {
        at,
        up,
        on: name,
      });
      const line = solids.rect(1.6, radius * 0.62, 0.7);
      add(solids.flat(line), "record", {
        at: add3(add3(at, out, high), top, radius * 0.52),
        up,
        on: name,
      });
    },
    /** A handle that goes around. It starts at the top. */
    crank(
      name: string,
      {
        at,
        up = "z",
        arm = 20,
        on,
      }: { at: Vector; up?: Direction; arm?: number; on?: string },
    ) {
      joint(name, { at, axis: up, on });
      const { out, top } = frame(up);
      const bar = solids.moved(solids.rect(8, arm + 8, 3.9), [0, arm / 2]);
      add(solids.slab(bar, 3.6, { round: 0.9 }), "machine", {
        at,
        up,
        on: name,
      });
      add(solids.rod(2.6, 6, 0.4), "machine", {
        at: add3(add3(at, top, arm), out, 3),
        up,
        on: name,
      });
      const grip: Point[] = [
        [3.4, 0],
        [4.6, 5],
        [4.4, 11],
        [2.6, 14],
      ];
      add(solids.turned(grip, { round: 1.6 }), "machine", {
        at: add3(add3(at, top, arm), out, 7),
        up,
        on: name,
      });
    },

    shapes: (): ModelShapes => ({
      joints,
      prints,
      parts: [...groups.values()].map(
        ({ paint, joint: on, positions, normals, corners }) => ({
          paint,
          ...(on ? { joint: on } : {}),
          positions: new Float32Array(positions),
          normals: new Float32Array(normals),
          corners: new Uint32Array(corners),
        }),
      ),
    }),
  };
}

/** Everything that a post builds its model with. */
export type Bench = Omit<ReturnType<typeof createBench>, "shapes">;

export function assemble(build: (bench: Bench) => void): ModelShapes {
  const bench = createBench();
  build(bench);
  return bench.shapes();
}
