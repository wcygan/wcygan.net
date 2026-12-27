/** Makes the blurred pictures that are part of the page: one of every opening in both shapes, all of them in one small file. `bay-view.css` says how they are shown. A second file has the color at the upper edge of each upright one. */
import { join } from "node:path";
import sharp from "sharp";
import { BLUR, OPENINGS } from "../../src/home/film/openings";
import { avif } from "./files";

const { wide, high } = BLUR;

/** The middles of the outer dots lie on the picture's edge, so that nothing of its neighbours shows there. */
async function dots(still: string) {
  const { width, height } = await sharp(still).metadata(),
    beside = Math.round(width / (wide - 1) / 2),
    above = Math.round(height / (high - 1) / 2),
    more = await sharp(still)
      .extend({
        left: beside,
        right: beside,
        top: above,
        bottom: above,
        extendWith: "mirror",
      })
      .png()
      .toBuffer();
  return sharp(more).resize(wide, high, { fit: "fill" }).png().toBuffer();
}

export async function blur(stills: string, to: string, tops: string) {
  const all = await Promise.all(
      ["tall", "wide"].flatMap((shape, row) =>
        OPENINGS.map(async (_, n) => ({
          input: await dots(
            join(stills, `${String(n).padStart(2, "0")}-${shape}.avif`),
          ),
          left: n * wide,
          top: row * high,
        })),
      ),
    ),
    sheet = await sharp({
      create: {
        width: OPENINGS.length * wide,
        height: 2 * high,
        channels: 3,
        background: "#000",
      },
    })
      .composite(all)
      .png()
      .toBuffer(),
    small = await avif(sharp(sheet), 50, true),
    row = await sharp(sheet)
      .extract({ left: 0, top: 0, width: OPENINGS.length * wide, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer(),
    // A phone shows about the middle half.
    shown = Array.from({ length: wide / 2 }, (_, x) => wide / 4 + x),
    colors = OPENINGS.map(
      (_, n) =>
        "#" +
        [0, 1, 2]
          .map((c) =>
            Math.round(
              shown.reduce((sum, x) => sum + row[3 * (n * wide + x) + c], 0) /
                shown.length,
            )
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
    );
  await Promise.all([
    Bun.write(to, small),
    Bun.write(tops, `${JSON.stringify(colors, null, 2)}\n`),
  ]);
  return small.length;
}
