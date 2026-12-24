/** What is in bay.bin, the one file with everything that the first picture needs. */

/** Its parts lie in the order in which they are worked on: the most work waits for the land, and none for the clouds. */
export const PACKED = [
  "land",
  "shade",
  "lite",
  "near",
  "far",
  "clouds",
] as const;
export type Packed = (typeof PACKED)[number];

/** The sizes of all parts come first, three bytes each, and then the parts. The page takes them apart in `early`, while they arrive. */
export function bind(parts: Record<Packed, Uint8Array>) {
  const all = new Uint8Array(
    PACKED.reduce((sum, name) => sum + 3 + parts[name].length, 0),
  );
  let at = 3 * PACKED.length;
  PACKED.forEach((name, n) => {
    const { length } = parts[name];
    all.set([length & 255, (length >> 8) & 255, length >> 16], 3 * n);
    all.set(parts[name], at);
    at += length;
  });
  return all;
}

export function unbind(all: Uint8Array) {
  let at = 3 * PACKED.length;
  return Object.fromEntries(
    PACKED.map((name, n) => {
      const size = all[3 * n] | (all[3 * n + 1] << 8) | (all[3 * n + 2] << 16);
      return [name, all.slice(at, (at += size))];
    }),
  ) as Record<Packed, Uint8Array<ArrayBuffer>>;
}
