/** Puts the stills of the five icons into the one small picture that is a part of the home page. Run it after making the .webp files again. */
import { join } from "node:path";
import sharp from "sharp";
import { HOME_LINKS } from "../src/home/links";

const FOLDER = "src/home/icons",
  /** Phones show them this large until the moving ones are there. */
  SIDE = 176;

const stills = await Promise.all(
    HOME_LINKS.map(async ({ icon }, n) => ({
      input: await sharp(join(FOLDER, `${icon}.webp`))
        .resize(SIDE, SIDE)
        .png()
        .toBuffer(),
      left: n * SIDE,
      top: 0,
    })),
  ),
  all = await sharp({
    create: {
      width: stills.length * SIDE,
      height: SIDE,
      channels: 4,
      background: "#0000",
    },
  })
    .composite(stills)
    .png()
    .toBuffer(),
  small = await sharp(all).avif({ quality: 48, effort: 9 }).toBuffer();
await Bun.write(join(FOLDER, "stills.avif"), small);
console.log(`${stills.length} icons in ${small.length} bytes`);
