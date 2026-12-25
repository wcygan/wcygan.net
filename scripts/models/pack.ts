/**
 * Turns a design from Claude's 3D Builds into the small file that a post loads.
 *
 *   bun scripts/models/pack.ts replication DESIGN.json
 *   bun scripts/models/pack.ts commit-log DESIGN.json
 *
 * The design's own command writes DESIGN.json, with `--built DESIGN.json`.
 * `src/pieces/model/unpack.ts` reads the result.
 */
import { gzipSync } from "node:zlib";
import type { ModelPaint } from "../../src/pieces/model/unpack";

interface Recipe {
  output: string;
  /** Bodies that move, by the joint they move on. All others stay in place. */
  moves: Readonly<Record<string, readonly string[]>>;
  /** Bodies the page draws itself. */
  leaveOut?: readonly string[];
}
const RECIPES: Readonly<Record<string, Recipe>> = {
  replication: {
    output: "src/posts/replication.model.bin",
    moves: {
      write: ["write_lever"],
      network: ["barrier"],
      apply: ["apply_lever"],
    },
    leaveOut: ["marbles"],
  },
  "commit-log": {
    output: "src/posts/commit-log.model.bin",
    moves: {
      ...Object.fromEntries(
        [4, 5, 6].flatMap((n) => [
          [`lift${n}`, [`tile${n}.body`, `tile${n}.mark`]],
          [`flip${n}`, [`flag${n}.body`, `flag${n}.mark`]],
        ]),
      ),
      replay: ["wedge"],
      crash: ["crash_lever"],
    },
  },
};
/** The colors of a design, and what they mean here. */
const PAINTS: Readonly<Record<string, ModelPaint>> = {
  "#efede6": "board",
  "#ffffff": "record",
  "#2c2b27": "machine",
  "#ff7a45": "follow",
  "#b9b5a8": "pin",
  "#b9b8b2": "pin",
};

interface Design {
  bodies: { id: string; shape: string; matrix: number[]; color: string }[];
  shapes: Record<
    string,
    { positions: string; normals: string; indices: string }
  >;
  joints: { name: string; axis: [Vector, Vector] }[];
}
type Vector = [number, number, number];

const [name, file] = Bun.argv.slice(2);
const recipe = RECIPES[name ?? ""];
if (!recipe || !file) {
  console.error(
    `Usage: bun scripts/models/pack.ts ${Object.keys(RECIPES).join("|")} DESIGN.json`,
  );
  process.exit(1);
}
const design: Design = await Bun.file(file).json();

/** The design has z up. Here, as in Three.js, y is up. */
const turned = ([x, y, z]: Vector): Vector => [x, z, -y];
const bytes = (text: string) =>
  new Uint8Array(Buffer.from(text, "base64")).buffer;
const short = (v: Vector) => v.map((n) => Number(n.toFixed(5))) as Vector;

/** Folds a direction onto a square, so that two small numbers hold it. */
function fold([x, y, z]: Vector): [number, number] {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [u, v] = [x / size, y / size];
  if (z < 0)
    [u, v] = [
      (1 - Math.abs(v)) * (u < 0 ? -1 : 1),
      (1 - Math.abs(u)) * (v < 0 ? -1 : 1),
    ];
  return [Math.round(u * 511), Math.round(v * 511)];
}

const joints = Object.fromEntries(
  Object.keys(recipe.moves).map((joint) => {
    const found = design.joints.find((j) => j.name === joint);
    if (!found) throw new Error(`The design has no joint named ${joint}`);
    const [at, axis] = found.axis;
    return [
      joint,
      {
        at: short(turned(at)),
        axis: short(turned(axis)),
      },
    ];
  }),
);
const jointOf = new Map(
  Object.entries(recipe.moves).flatMap(([joint, ids]) =>
    ids.map((id) => [id, joint] as const),
  ),
);

/** Everything of one material that moves together becomes one part. */
const groups = new Map<string, Design["bodies"]>();
for (const body of design.bodies) {
  const id = body.id.split("#")[1]!;
  if (recipe.leaveOut?.includes(id.replace(/\[\d+\]$/, ""))) continue;
  const paint = /letters|mark|word/.test(id) ? "print" : PAINTS[body.color];
  if (!paint) throw new Error(`${id} has a color without a meaning`);
  const key = `${paint}/${jointOf.get(id) ?? ""}`;
  groups.set(key, [...(groups.get(key) ?? []), body]);
}

const streams: number[][] = [];
const parts = [...groups].map(([key, bodies]) => {
  const [paint, joint] = key.split("/") as [ModelPaint, string];
  const origin: Vector = joint ? joints[joint]!.at : [0, 0, 0];
  const points: Vector[] = [];
  const normals: Vector[] = [];
  const corners: number[] = [];
  for (const { matrix: m, shape } of bodies) {
    const mesh = design.shapes[shape]!;
    const p = new Float32Array(bytes(mesh.positions));
    const n = new Float32Array(bytes(mesh.normals));
    const first = points.length;
    const apply = (a: Float32Array, i: number, move: 0 | 1): Vector =>
      [0, 1, 2].map(
        (r) =>
          m[r]! * a[i]! +
          m[r + 4]! * a[i + 1]! +
          m[r + 8]! * a[i + 2]! +
          m[r + 12]! * move,
      ) as Vector;
    for (let i = 0; i < p.length; i += 3) {
      const at = turned(apply(p, i, 1));
      points.push(at.map((v, k) => v - origin[k]!) as Vector);
      normals.push(turned(apply(n, i, 0)));
    }
    for (const corner of new Uint32Array(bytes(mesh.indices)))
      corners.push(first + corner);
  }
  if (points.length > 0xffff) throw new Error(`${key} has too many points`);
  const [low, high] = [Math.min, Math.max].map((end) =>
    [0, 1, 2].map((k) => points.map((p) => p[k]!).reduce((a, b) => end(a, b))),
  ) as [Vector, Vector];
  const step = Math.max(...high.map((h, k) => h - low[k]!)) / 0x3fff;
  for (const k of [0, 1, 2])
    streams.push(points.map((p) => Math.round((p[k]! - low[k]!) / step)));
  const folded = normals.map(fold);
  streams.push(
    folded.map(([u]) => u),
    folded.map(([, v]) => v),
    corners,
  );
  return {
    paint,
    ...(joint ? { joint } : {}),
    points: points.length,
    corners: corners.length,
    low: short(low),
    step,
  };
});

/** Each number is stored as its distance from the one before, which packs well. */
const numbers = streams.flatMap((stream) =>
  stream.map((value, i) => (value - (stream[i - 1] ?? 0)) & 0xffff),
);
const header = new TextEncoder().encode(JSON.stringify({ joints, parts }));
const packed = gzipSync(
  Buffer.concat([
    new Uint8Array(new Uint32Array([header.length]).buffer),
    header,
    Uint8Array.from(numbers, (n) => n & 0xff),
    Uint8Array.from(numbers, (n) => n >> 8),
  ]),
  { level: 9 },
);
await Bun.write(recipe.output, packed);
const triangles = parts.reduce((sum, part) => sum + part.corners / 3, 0);
console.log(
  `${recipe.output}: ${(packed.length / 1024).toFixed(1)} KB, ${triangles} triangles in ${parts.length} parts`,
);
