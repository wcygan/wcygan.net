/** What is in baja.bin: the photo-based Baja 236. The stern faces +z. */
import type { Book } from "./book";
import { picks, rows } from "./lists";
import { mesh, type Mesh } from "./mesh";
import { skin } from "./skin";
import type { V } from "./land";

/** `lite` is a much simpler copy of the whole boat, for afar and for reflections. */
export const PARTS = ["body", "glass", "propeller", "wheel", "lite"] as const;
export type PartName = (typeof PARTS)[number];
/** Steps per metre in a part's `pos`. */
const FINE = 4000;
/** Four numbers per point, the last one unused, ready to hand to the graphics card. */
export interface Part {
  pos: Int16Array;
  facing: Int8Array;
  color: Uint8Array;
  index: Uint16Array | Uint32Array;
}
export interface Boat {
  /** Metres in one step of `pos`. */ step: number;
  /** The middle of the steering wheel, and the line it turns around. */ hub: V;
  axis: V;
  parts: Record<PartName, Part>;
}
/** For writing: places in half millimetres, which way each corner faces, and each place's red, green and blue. */
export interface BoatSource {
  hub: V;
  axis: V;
  parts: Record<
    PartName,
    {
      mesh: Mesh;
      facing: (corner: number) => ArrayLike<number>;
      color: Uint8Array;
    }
  >;
}

export function boat(book: Book, from?: BoatSource): Boat {
  const colors = new Map<number, number>();
  if (from)
    for (const { color } of Object.values(from.parts))
      for (let i = 0; i < color.length; i += 3) {
        const k = (color[i] << 16) | (color[i + 1] << 8) | color[i + 2];
        if (!colors.has(k)) colors.set(k, colors.size);
      }
  const [hub, axis] = book
    .part((c) =>
      rows(
        c,
        from &&
          [from.hub, from.axis].map((v) => v.map((n) => Math.round(n * 1e4))),
      ),
    )
    .map((row) => row.map((n) => n / 1e4) as V);
  const palette = book.part((c) =>
    rows(
      c,
      from && [...colors.keys()].map((k) => [k >> 16, (k >> 8) & 255, k & 255]),
    ),
  );
  const parts = Object.fromEntries(
    PARTS.map((name) => {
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
          mine![shape.tri[i]] = colors.get(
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
      return [name, out];
    }),
  ) as Record<PartName, Part>;
  return { step: 1 / FINE, hub, axis, parts };
}
