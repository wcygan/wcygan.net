/** What is in lite.bin and baja.bin: the photo-based Baja 236, first as a simple copy that comes quickly, then with everything. The stern faces +z. */
import type { Book } from "./book";
import { picks, rows } from "./lists";
import { mesh, type Mesh } from "./mesh";
import { skin } from "./skin";

export type V = [x: number, y: number, z: number];

/** `lite` is a much simpler copy of the whole boat, for afar and for reflections. */
const DETAILED = ["body", "glass", "propeller", "wheel"] as const;
type Detailed = (typeof DETAILED)[number];
export type PartName = Detailed | "lite";
/** Steps per metre in a part's `pos`. */
const FINE = 4000;
/** Four numbers per point, the last one unused, ready to hand to the graphics card. */
export interface Part {
  pos: Int16Array;
  facing: Int8Array;
  color: Uint8Array;
  index: Uint16Array | Uint32Array;
}
/** Where the middles of the propeller and the steering wheel are, and the line that the wheel turns around. */
export interface Turning {
  screw: V;
  hub: V;
  axis: V;
}
/** For writing: places in half millimetres, which for the propeller and the wheel begin at their middles, which way each corner faces, and each place's red, green and blue. */
export interface BoatSource extends Turning {
  parts: Record<
    PartName,
    {
      mesh: Mesh;
      facing: (corner: number) => ArrayLike<number>;
      color: Uint8Array;
    }
  >;
}

/** The colors of some parts, each with its number. */
function inks(from?: BoatSource, names: readonly PartName[] = []) {
  const known = new Map<number, number>();
  for (const name of from ? names : []) {
    const { color } = from!.parts[name];
    for (let i = 0; i < color.length; i += 3) {
      const k = (color[i] << 16) | (color[i + 1] << 8) | color[i + 2];
      if (!known.has(k)) known.set(k, known.size);
    }
  }
  return known;
}

function tell(
  book: Book,
  names: readonly PartName[],
  from?: BoatSource,
): Part[] {
  const known = inks(from, names),
    palette = book.part((c) =>
      rows(
        c,
        from &&
          [...known.keys()].map((k) => [k >> 16, (k >> 8) & 255, k & 255]),
      ),
    );
  return names.map((name) => {
    const source = from?.parts[name],
      shape = book.part((c) => mesh(c, source?.mesh)),
      { index, place, facing } = book.part((c) =>
        skin(c, shape, source && ((i) => source.facing(shape.source[i]))),
      );
    // Colors are told place by place, in the order the places were found.
    let mine: Uint8Array | undefined;
    if (source) {
      mine = new Uint8Array(shape.at.length / 3);
      shape.source.forEach((corner, i) => {
        const p = 3 * source.mesh.tri[corner],
          { color } = source;
        mine![shape.tri[i]] = known.get(
          (color[p] << 16) | (color[p + 1] << 8) | color[p + 2],
        )!;
      });
    }
    const color = book.part((c) => picks(c, shape.at.length / 3, mine)),
      n = place.length,
      out: Part = {
        pos: new Int16Array(4 * n),
        facing: new Int8Array(4 * n),
        color: new Uint8Array(4 * n).fill(255),
        index: n < 65536 ? Uint16Array.from(index) : index,
      };
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        out.pos[4 * i + k] = shape.at[3 * place[i] + k] * 2;
        out.facing[4 * i + k] = Math.round(facing[3 * i + k] * 127);
        out.color[4 * i + k] = palette[color[place[i]]][k];
      }
    return out;
  });
}

/** Metres in one step of a part's `pos`. */
export const STEP = 1 / FINE;
export function lite(book: Book, from?: BoatSource): Turning & { lite: Part } {
  const [screw, hub, axis] = book
      .part((c) =>
        rows(
          c,
          from &&
            [from.screw, from.hub, from.axis].map((v) =>
              v.map((n) => Math.round(n * 1e4)),
            ),
        ),
      )
      .map((row) => row.map((n) => n / 1e4) as V),
    [part] = tell(book, ["lite"], from);
  return { screw, hub, axis, lite: part };
}
export function boat(book: Book, from?: BoatSource): Record<Detailed, Part> {
  const [body, glass, propeller, wheel] = tell(book, DETAILED, from);
  return { body, glass, propeller, wheel };
}
