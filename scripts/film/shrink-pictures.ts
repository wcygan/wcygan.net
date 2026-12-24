/**
 * Makes the photos of the land and the clouds in src/home/film/files/bay.bin as small as they can be without anyone seeing it in the film, from the workshop's larger ones.
 * The film draws grass and stands of trees over these photos, so it needs none of the detail that is under them.
 * Run it again when one of the workshop's pictures has changed, after bring-land.ts, and then make the stills again.
 * Usage: bun scripts/film/shrink-pictures.ts ../baja-boat-236
 */
import { join } from "node:path";
import sharp from "sharp";
import { GAP } from "../../src/home/film/draw/codes";
import { close } from "../../src/home/film/pack/around";
import { ReadBook } from "../../src/home/film/pack/book";
import { land, woods } from "../../src/home/film/pack/land";
import { parts, replace } from "./bay";

const workshop = process.argv[2];
if (!workshop)
  throw new Error("Say where the workshop is, such as ../baja-boat-236");
const from = join(workshop, "bay-view/src/files");

interface Photo {
  data: Buffer;
  width: number;
  height: number;
}
const open = (name: string) => sharp(join(from, `${name}.avif`)).removeAlpha();
const pixels = async (picture: sharp.Sharp): Promise<Photo> => {
  const { data, info } = await picture
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const picture = ({ data, width, height }: Photo) =>
  sharp(data, { raw: { width, height, channels: 3 } });

/** Mixes two pictures. `share` tells for each place how much of the second one shows, from 0 to 1. */
function blend(a: Photo, b: Photo, share: (place: number) => number): Photo {
  const data = Buffer.alloc(a.data.length);
  for (let i = 0; i < data.length; i += 3) {
    const k = share(i / 3);
    for (let c = i; c < i + 3; c++)
      data[c] = a.data[c] * (1 - k) + b.data[c] * k;
  }
  return { ...a, data };
}

const packed = async (picture: sharp.Sharp, quality: number) =>
  new Uint8Array(
    await picture
      .avif({ quality, effort: 9, chromaSubsampling: "4:2:0" })
      .toBuffer(),
  );

/** The shader draws every blade of grass itself. From the photo it only takes how light a lawn is. */
async function near() {
  const photo = await pixels(open("near")),
    even = await pixels(open("near").median(5).blur(1.2)),
    grass = (place: number) => {
      const [red, green, blue] = even.data.subarray(3 * place, 3 * place + 3);
      return Math.min(1, Math.max(0, (green - Math.max(red, blue)) / 12 - 0.5));
    };
  return packed(picture(blend(photo, even, grass)), 30);
}

/** Stands of trees hide the photo of the woods. */
async function far() {
  const photo = await pixels(open("far")),
    { width, height } = photo,
    book = new ReadBook((await parts()).land);
  land(book); // comes before the woods
  const { columns, data } = woods(book),
    hidden = await sharp(Buffer.from(data.map((v) => v * 255)), {
      raw: { width: columns, height: data.length / columns, channels: 1 },
    })
      .resize(width, height, { fit: "fill", kernel: "cubic" })
      .blur(2)
      .toColourspace("b-w")
      .raw()
      .toBuffer();
  return packed(
    picture(
      blend(photo, await pixels(open("far").blur(9)), (place) =>
        Math.min(1, hidden[place] / 200),
      ),
    ),
    25,
  );
}

/** Turns the clouds until their picture begins and ends in a gap between them. */
async function sky() {
  const { data, width, height } = await pixels(open("clouds")),
    row = 3 * width,
    from = 3 * Math.round(GAP * width),
    turned = Buffer.alloc(data.length);
  close(data, width, 3);
  for (let at = 0; at < data.length; at += row) {
    data.copy(turned, at, at + from, at + row);
    data.copy(turned, at + row - from, at, at + from);
  }
  return packed(picture({ data: turned, width, height }), 40);
}

const [nearby, beyond, clouds] = await Promise.all([near(), far(), sky()]);
await replace({ near: nearby, far: beyond, clouds });
