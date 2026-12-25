/** Where the scripts put the film's files, and how they make pictures small. */
import { join } from "node:path";
import type { Sharp } from "sharp";

export const FILES = join(import.meta.dir, "../../src/home/film/files/lake");

/** With `whole`, every dot keeps its own color instead of sharing one with three others. */
export const avif = async (picture: Sharp, quality: number, whole = false) =>
  new Uint8Array(
    await picture
      .removeAlpha()
      .avif({
        quality,
        effort: 8,
        chromaSubsampling: whole ? "4:4:4" : "4:2:0",
      })
      .toBuffer(),
  );

export const say = (what: string, bytes: number) =>
  console.log(`${what}: ${bytes.toLocaleString("en")} bytes`);
