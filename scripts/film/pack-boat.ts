/**
 * Makes the Baja of the film on the home page from the full model in the workshop: a simple copy in src/home/film/files/lite.bin, and one with everything in baja.bin.
 * The simple one travels in the file that a visit begins with, so run starts.ts next.
 * That has 424,000 triangles, far more than anyone can see here, so each of its 544 pieces is simplified by itself, as far as its own tolerance allows.
 * Usage: bun scripts/film/pack-boat.ts ../baja-boat-236
 */
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { MeshoptSimplifier } from "meshoptimizer";
import {
  boat,
  lite,
  type BoatSource,
  type PartName,
  type V,
} from "../../src/home/film/pack/boat";
import { WriteBook } from "../../src/home/film/pack/book";

/**
 * How far a piece of the boat may shift, and how far it is lifted off what it lies on, both in millimetres; the first name that fits counts.
 * From where the camera comes closest, 3 mm are about one pixel. The stripes lie just above the hull, so the two must not come closer than that, or the hull breaks through them.
 */
const CARE: [name: RegExp, shift: number, lift?: number][] = [
  [/script/, 0.6, 4],
  [/ wave$|^Magenta band$/, 0.5, 4],
  [/lettering|name badge/, 1.2, 2],
  [/non-skid/, 2, 3],
  [/^Hull and deck/, 1.6],
  [/recess|Cabin port/, 1.6],
  [
    /seat.*(blue|pink|teal|wave|band)|panels|border|inlay|of the seat back/i,
    1.8,
    2,
  ],
  [
    /screws|snaps|washers|Trim ram|bellows|cord|Cord|clips|needles|slots|bolts/,
    6,
  ],
  [/piping|seams|seam|binding|insert/, 4],
  [/frame/, 2.4],
];
const careOf = (name: string) =>
  CARE.find(([known]) => known.test(name)) ?? ([/./, 2.6] as const);
/** For the simple copy, which is only seen from afar and in the lake: small pieces go, the stripes stay. `small` is how far whatever sits on the hull may shift. */
const FAR = {
  smallest: 1,
  shift: 26,
  small: 70,
  stripes: 9,
  lift: 18,
  facing: 0.003,
};
/** Pieces smaller than this many metres are left out, because they would never fill two pixels. */
const TINY = 0.016;
/** Small print on the stern drive, which is under water. */
const UNSEEN = /^(Trim ram|Drive) lettering/;

interface Piece {
  name: string;
  group: Exclude<PartName, "lite">;
  color: V;
  points: number;
  corners: number;
  at: number;
  facing: number;
  index: number;
}

const workshop = process.argv[2];
if (!workshop)
  throw new Error("Usage: bun scripts/film/pack-boat.ts <workshop>");
const from = join(workshop, ".local/bay-view"),
  { hub, axis, pieces } = (await Bun.file(join(from, "baja.json")).json()) as {
    hub: V;
    axis: V;
    pieces: Piece[];
  },
  packed = inflateSync(
    new Uint8Array(await Bun.file(join(from, "baja.bin")).arrayBuffer()),
  ),
  data = packed.buffer.slice(
    packed.byteOffset,
    packed.byteOffset + packed.byteLength,
  ) as ArrayBuffer,
  spent = new Map<string, number>();
await MeshoptSimplifier.ready;

/** All pieces of one part as a single mesh, with a color for each place and the way each corner faces. */
function part(which: PartName): BoatSource["parts"][PartName] {
  // One place for every spot, to half a millimetre. Pieces never share one, so a color cannot run from one into the next.
  const at: number[] = [],
    color: number[] = [],
    tri: number[] = [],
    faces: number[] = [],
    far = which === "lite";
  for (const { name, group, color: paint, points, corners, ...own } of pieces) {
    if (UNSEEN.test(name) || (far ? group === "glass" : group !== which))
      continue;
    const xyz = new Float32Array(data, own.at, points * 3),
      facing = new Float32Array(data, own.facing, points * 3),
      index = new Uint32Array(data, own.index, corners),
      [, care, up = 0] = careOf(name),
      stripe = up === 4 && !/script/.test(name),
      low = [9, 9, 9],
      high = [-9, -9, -9];
    for (let i = 0; i < points * 3; i++) {
      low[i % 3] = Math.min(low[i % 3], xyz[i]);
      high[i % 3] = Math.max(high[i % 3], xyz[i]);
    }
    const size = Math.max(...low.map((v, k) => high[k] - v));
    if (size < TINY) continue;
    if (
      far &&
      (size < FAR.smallest ||
        (up > 0 && !stripe) ||
        /seam|piping|cord|insert/i.test(name))
    )
      continue;
    const shift = far
        ? stripe
          ? FAR.stripes
          : /Dash|frame|sill|rail|recess|platform|Canopy/.test(name)
            ? FAR.small
            : FAR.shift
        : care,
      lift = (far && stripe ? FAR.lift : up) / 1000,
      [kept] = MeshoptSimplifier.simplifyWithAttributes(
        index,
        xyz,
        3,
        facing,
        3,
        Array<number>(3).fill(far ? FAR.facing : 0.012),
        null,
        0,
        shift / 1000,
        far
          ? ["ErrorAbsolute", "Prune", "Permissive"]
          : ["ErrorAbsolute", "Prune"],
      );
    // The way off the surface at each spot. The big outer triangles decide, not the thin rim, or the lift would push the outline sideways.
    const spotOf = (v: number) =>
        [0, 1, 2].map((k) => Math.round(xyz[3 * v + k] * 1e5)).join(),
      off = new Map<string, number[]>();
    if (lift)
      for (let i = 0; i < corners; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => 3 * index[i + k]),
          u = [0, 1, 2].map((k) => xyz[b + k] - xyz[a + k]),
          v = [0, 1, 2].map((k) => xyz[c + k] - xyz[a + k]),
          way = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ];
        for (let k = 0; k < 3; k++) {
          const spot = spotOf(index[i + k]),
            sum = off.get(spot) ?? [0, 0, 0];
          off.set(
            spot,
            sum.map((n, j) => n + way[j]),
          );
        }
      }
    const raised = (v: number) => {
        const way = off.get(spotOf(v)),
          long = lift / (way ? Math.hypot(...way) || 1 : 1);
        return [0, 1, 2].map((k) => xyz[3 * v + k] + (way ? way[k] * long : 0));
      },
      known = new Map<string, number>(),
      placeOf = (v: number) => {
        const spot = raised(v).map((n) => Math.round(n * 2000)),
          key = spot.join();
        let n = known.get(key);
        if (n === undefined) {
          known.set(key, (n = at.length / 3));
          at.push(...spot);
          color.push(...paint);
        }
        return n;
      };
    for (let i = 0; i < kept.length; i += 3) {
      const v = kept.slice(i, i + 3),
        t = Array.from(v, placeOf);
      if (new Set(t).size < 3) continue;
      tri.push(...t);
      for (const p of v)
        faces.push(facing[3 * p], facing[3 * p + 1], facing[3 * p + 2]);
      if (!far) spent.set(name, (spent.get(name) ?? 0) + 1);
    }
  }
  console.log(which.padEnd(10), tri.length / 3, "triangles");
  return {
    mesh: { at: Int32Array.from(at), tri: Uint32Array.from(tri) },
    facing: (corner) => faces.slice(3 * corner, 3 * corner + 3),
    color: Uint8Array.from(color),
  };
}

function written(name: string, tell: (book: WriteBook) => void) {
  const book = new WriteBook();
  tell(book);
  console.log(
    `${name}: parts of`,
    book.sizes.map((n) => (n / 1000).toFixed(1)).join(", "),
    "kB",
  );
  return book.finish();
}
const parts = Object.fromEntries(
  (["lite", "body", "glass", "propeller", "wheel"] as const).map((name) => [
    name,
    part(name),
  ]),
) as BoatSource["parts"];
// What turns is drawn around its own middle.
const around = ({ mesh: { at } }: { mesh: { at: Int32Array } }, to?: V): V => {
  const middle = [0, 1, 2].map((k) => {
    if (to) return Math.round(to[k] * 2000);
    const own = at.filter((_, i) => i % 3 === k);
    return Math.round((Math.min(...own) + Math.max(...own)) / 2);
  });
  for (let i = 0; i < at.length; i++) at[i] -= middle[i % 3];
  return middle.map((n) => n / 2000) as V;
};
const source: BoatSource = {
  parts,
  axis,
  screw: around(parts.propeller),
  hub: around(parts.wheel, hub),
};
await Bun.write(
  new URL("../../src/home/film/files/lite.bin", import.meta.url),
  written("From afar", (book) => lite(book, source)),
);
await Bun.write(
  new URL("../../src/home/film/files/baja.bin", import.meta.url),
  written("Up close", (book) => boat(book, source)),
);
console.log(
  [...spent]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([name, n]) => `${name} ${n}`)
    .join(", "),
);
