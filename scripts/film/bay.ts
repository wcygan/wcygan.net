/** Reads and writes the parts of src/home/film/files/bay.bin, for the scripts that make them. */
import { join } from "node:path";
import { bind, unbind, type Packed } from "../../src/home/film/pack/bay";

const file = join(import.meta.dir, "../../src/home/film/files/bay.bin");

export const parts = async () => unbind(await Bun.file(file).bytes());

/** Puts new parts in the place of the old ones, and tells how large they are. */
export async function replace(news: Partial<Record<Packed, Uint8Array>>) {
  const before = await parts(),
    all = bind({ ...before, ...news });
  await Bun.write(file, all);
  for (const [name, bytes] of Object.entries(news))
    console.log(
      `${name}: ${bytes.length} bytes, before ${before[name as Packed].length}`,
    );
  console.log(`bay.bin: ${all.length} bytes`);
}
