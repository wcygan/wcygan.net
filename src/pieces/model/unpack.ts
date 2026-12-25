import type { Vector } from "./path";

/**
 * What a part is made of. `follow` is orange and `second` is blue, as in the flat
 * pictures. `machine` is black: whatever a reader can press or pull. `well` is an
 * empty place, `pin` is steel, and `print` is ink.
 */
export type ModelPaint =
  | "board"
  | "record"
  | "machine"
  | "follow"
  | "second"
  | "well"
  | "glass"
  | "pin"
  | "print";

export interface ModelPart {
  paint: ModelPaint;
  /** What it moves on. A part without one stays where it is. */
  joint?: string;
  positions: Float32Array;
  normals: Float32Array;
  corners: Uint16Array | Uint32Array;
}
/** Text on a part. It lies on something flat, or is wrapped around it. */
export interface Print {
  text: string;
  /** How high its capital letters are. */
  size: number;
  paint: ModelPaint;
  align: "left" | "center" | "right";
  joint?: string;
  /** Its middle, and which way is right, up and out of it. */
  at: Vector;
  right: Vector;
  top: Vector;
  out: Vector;
  /** The radius of an upright cylinder that it is wrapped around, or a lying one. */
  bend?: number;
  roll?: number;
  /** Whether all its letters are equally wide. */
  mono?: boolean;
}
/** Lengths are in millimeters, and y is up. */
export interface ModelShapes {
  /**
   * Where each moving part turns or slides, and the direction of its axis. `on` is
   * another joint that carries it.
   */
  joints: Readonly<Record<string, { at: Vector; axis: Vector; on?: string }>>;
  parts: readonly ModelPart[];
  prints?: readonly Print[];
}

interface Header {
  joints: ModelShapes["joints"];
  parts: (Pick<ModelPart, "paint" | "joint"> & {
    points: number;
    corners: number;
    low: Vector;
    step: number;
  })[];
}

/**
 * Reads the shapes of a model that was designed elsewhere. `scripts/models/pack.ts`
 * writes them: whole numbers, each stored as its distance from the one before, and
 * zipped.
 */
export function decode(file: ArrayBuffer): ModelShapes {
  const length = new DataView(file).getUint32(0, true);
  const { joints, parts }: Header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, 4, length)),
  );
  const numbers = new Uint8Array(file, 4 + length);
  const count = numbers.length / 2;
  let at = 0;
  const read = (many: number, use: (value: number, i: number) => void) => {
    let value = 0;
    for (let i = 0; i < many; i += 1, at += 1) {
      value = (value + numbers[at]! + (numbers[at + count]! << 8)) & 0xffff;
      use(value, i);
    }
  };
  const signed = (value: number) => (value > 0x7fff ? value - 0x10000 : value);

  return {
    joints,
    parts: parts.map(({ paint, joint, points, corners, low, step }) => {
      const positions = new Float32Array(points * 3);
      const normals = new Float32Array(points * 3);
      const order = new Uint16Array(corners);
      for (const k of [0, 1, 2])
        read(points, (value, i) => {
          positions[i * 3 + k] = low[k]! + value * step;
        });
      for (const k of [0, 1])
        read(points, (value, i) => {
          normals[i * 3 + k] = signed(value) / 511;
        });
      // Unfold the square into a direction again.
      for (let i = 0; i < normals.length; i += 3) {
        let [x, y] = [normals[i]!, normals[i + 1]!];
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0)
          [x, y] = [
            (1 - Math.abs(y)) * (x < 0 ? -1 : 1),
            (1 - Math.abs(x)) * (y < 0 ? -1 : 1),
          ];
        const size = Math.hypot(x, y, z);
        normals.set([x / size, y / size, z / size], i);
      }
      read(corners, (value, i) => {
        order[i] = value;
      });
      return { paint, joint, positions, normals, corners: order };
    }),
  };
}

export async function unpack(url: string): Promise<ModelShapes> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`No model at ${url}`);
  const file = response.body.pipeThrough(new DecompressionStream("gzip"));
  return decode(await new Response(file).arrayBuffer());
}
