/** Several parts in one file, each packed in its own way. The page can take them apart while they arrive: see `early`. */

/** What a part may be. A file of a block holds its shapes, its photo and its evening shade. */
export const KINDS = [
  "land",
  "block",
  "lite",
  "far",
  "clouds",
  "shapes",
  "photo",
  "shade",
] as const;
export type Kind = (typeof KINDS)[number];
export interface Part {
  kind: Kind;
  /** The number of a block, for a part about one. */ n: number;
  /** Which of the workers unpacks it at the start of a visit. */ worker?: number;
  bytes: Uint8Array<ArrayBuffer>;
}
/** The first byte says how many parts there are, and then there are so many bytes about each: its kind with its worker, two for the block's number and three for its size. */
const HEAD = 6;

export function bind(parts: Part[]) {
  const all = new Uint8Array(
    parts.reduce((sum, { bytes }) => sum + HEAD + bytes.length, 1),
  );
  let at = 1 + HEAD * parts.length;
  all[0] = parts.length;
  parts.forEach(({ kind, n, worker = 0, bytes }, i) => {
    const { length } = bytes;
    all.set(
      [
        KINDS.indexOf(kind) | (worker << 4),
        n & 255,
        n >> 8,
        length & 255,
        (length >> 8) & 255,
        length >> 16,
      ],
      1 + HEAD * i,
    );
    all.set(bytes, at);
    at += length;
  });
  return all;
}

export function unbind(all: Uint8Array): Part[] {
  let at = 1 + HEAD * all[0];
  return Array.from({ length: all[0] }, (_, i) => {
    const [kind, low, high, a, b, c] = all.subarray(1 + HEAD * i),
      size = a | (b << 8) | (c << 16);
    if (at + size > all.length) throw new Error("This file ends too early");
    return {
      kind: KINDS[kind & 15],
      n: low | (high << 8),
      worker: kind >> 4,
      bytes: all.slice(at, (at += size)),
    };
  });
}
