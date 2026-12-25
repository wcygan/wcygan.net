/** The clouds, from the workshop's painting of them. */
import { join } from "node:path";
import sharp from "sharp";
import { GAP } from "../../src/home/film/draw/codes";
import { close } from "../../src/home/film/pack/around";
import { avif } from "./files";

interface Photo {
  data: Buffer;
  width: number;
  height: number;
}
const pixels = async (picture: sharp.Sharp): Promise<Photo> => {
  const { data, info } = await picture
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

/** In the workshop's picture, four dots share the difference between their colors, which leaves small steps. This makes them smooth. */
async function smooth({ data, width, height }: Photo): Promise<Photo> {
  const w = width / 2,
    h = height / 2,
    light = (i: number) =>
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2],
    /** How much more red, and how much more blue, there is than light. */
    shared = new Float32Array(w * h * 2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x),
        to = 2 * ((y >> 1) * w + (x >> 1));
      shared[to] += (data[i] - light(i)) / 4;
      shared[to + 1] += (data[i + 2] - light(i)) / 4;
    }
  /** Between the middles of the four nearest groups of dots. */
  const at = (x: number, y: number, c: number) => {
      const u = (x - 0.5) / 2,
        v = Math.min(h - 1, Math.max(0, (y - 0.5) / 2)),
        i = Math.floor(u),
        j = Math.min(h - 2, Math.floor(v)),
        // The picture goes all around the horizon.
        get = (a: number, b: number) => shared[2 * (b * w + ((a + w) % w)) + c],
        mix = (a: number, b: number, k: number) => a + (b - a) * k;
      return mix(
        mix(get(i, j), get(i + 1, j), u - i),
        mix(get(i, j + 1), get(i + 1, j + 1), u - i),
        v - j,
      );
    },
    to = Buffer.alloc(data.length),
    byte = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 3 * (y * width + x),
        l = light(i),
        red = at(x, y, 0),
        blue = at(x, y, 1);
      to[i] = byte(l + red);
      to[i + 1] = byte(l - (0.299 * red + 0.114 * blue) / 0.587);
      to[i + 2] = byte(l + blue);
    }
  return { data: to, width, height };
}

/**
 * Turns the clouds until their picture begins and ends in a gap between them. Its three colors are really light, cover and
 * haze. If four dots had to share them, Safari would give the clouds square edges.
 */
export async function sky(workshop: string) {
  const { data, width, height } = await smooth(
      await pixels(
        sharp(join(workshop, "bay-view/src/files/clouds.avif")).removeAlpha(),
      ),
    ),
    row = 3 * width,
    from = 3 * Math.round(GAP * width),
    turned = Buffer.alloc(data.length);
  close(data, width, 3);
  for (let at = 0; at < data.length; at += row) {
    data.copy(turned, at, at + from, at + row);
    data.copy(turned, at + row - from, at, at + from);
  }
  return avif(sharp(turned, { raw: { width, height, channels: 3 } }), 40, true);
}
