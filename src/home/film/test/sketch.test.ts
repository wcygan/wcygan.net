/** The sketches in the page's HTML, which are there before the stills. */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, test } from "vitest";
import { OPENINGS, SHAPES, SKETCH } from "../openings";
import { DOTS, draw, sketch, waves } from "../sketch";
import SKETCHES from "../stills/sketches.json";

const { width, height } = DOTS;
/** The dots of a sketch, with four bytes each. */
function drawn(letters: string) {
  let dots = new Uint8ClampedArray();
  const canvas = {
    ...DOTS,
    getContext: () => ({
      createImageData: () => ({
        data: new Uint8ClampedArray(4 * width * height),
      }),
      putImageData: ({ data }: ImageData) => (dots = data),
    }),
  };
  draw(canvas as unknown as HTMLCanvasElement, letters, waves());
  return dots;
}

test("a sketch keeps the colors of a soft picture", () => {
  const picture = Array.from({ length: width * height }, (_, n) => {
      const x = (n % width) / width,
        y = Math.floor(n / width) / height;
      return [
        200 - 150 * y,
        120 + 60 * Math.sin(5 * x + 3 * y),
        90 + 100 * x * (1 - y),
      ];
    }).flat(),
    dots = drawn(sketch(picture, width, height));
  let most = 0;
  for (let n = 0; n < width * height; n++)
    for (let c = 0; c < 3; c++)
      most = Math.max(most, Math.abs(dots[4 * n + c] - picture[3 * n + c]));
  expect(most).toBeLessThan(16);
});

test("every place has a sketch of its own stills, and all together stay small", async () => {
  expect(SKETCHES).toHaveLength(OPENINGS.length);
  expect(JSON.stringify(SKETCHES).length).toBeLessThan(5_000);
  const { tall } = SHAPES,
    // The upright still is as high as the sketch, and shows the middle of its width.
    part = Math.round(
      (width * tall.up * tall.wide) / (SKETCH.up * SKETCH.wide),
    ),
    left = Math.round((width - part) / 2),
    off = await Promise.all(
      SKETCHES.map(async (letters, place) => {
        expect(letters).toHaveLength(waves().length);
        const dots = drawn(letters),
          still = await sharp(
            readFileSync(
              `src/home/film/stills/${String(place).padStart(2, "0")}-tall.avif`,
            ),
          )
            .resize(part, height, { fit: "fill" })
            .removeAlpha()
            .raw()
            .toBuffer();
        let sum = 0;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < part; x++)
            for (let c = 0; c < 3; c++)
              sum += Math.abs(
                dots[4 * (y * width + left + x) + c] -
                  still[3 * (y * part + x) + c],
              );
        return sum / still.length;
      }),
    );
  // If this fails, make the stills and the sketches again: bun scripts/film/stills.ts
  expect(Math.max(...off)).toBeLessThan(14);
  if (process.env.SHOW)
    console.log("off by", off.map((n) => n.toFixed(1)).join(" "));
});
