/** Turns the scene's files into what the graphics card and the scene need, and makes the parts that need no file. All of it runs in workers, so the page never stops for it, and just as well without them. */
import type { Crown, Pixels } from "../draw/painter";
import { boat } from "../pack/boat";
import { ReadBook } from "../pack/book";
import { land, type Bay } from "../pack/land";
import { makeCrowns, makeLeaves } from "../scene/crowns";
import type { Heights } from "../scene/heights";
import { Lake } from "../scene/lake";
import { makeBaja, makeModels, type Baja, type Models } from "../scene/models";
import { makeNoise } from "../scene/noise";
import { survey } from "../scene/places";
import { blank, drawBoard, drawCloth } from "../scene/prints";
import { makeScenery, type Scenery } from "../scene/scenery";
import { heightsOf } from "./heights";

export interface Parts {
  land: {
    bay: Bay;
    heights: Heights;
    /** How much room there is on the water. */ spare: Float32Array;
  };
  scenery: Scenery;
  baja: Baja;
  near: Pixels;
  far: Pixels;
  clouds: Pixels;
  shade: Pixels;
  trees: { crowns: Crown[]; leaves: Pixels };
  shapes: Models & { noise: Pixels; cloth: Pixels; board: Pixels };
}
export type PartName = keyof Parts;
/** One piece of work makes one part, but the land gives the scenery too, a little later. */
export type JobName = Exclude<PartName, "scenery">;
/** Hands over a finished part. With `keep`, whoever made it still needs it. */
export type Give = <N extends PartName>(
  name: N,
  part: Parts[N],
  keep?: boolean,
) => void;

const MAKERS: {
  [N in JobName]: (
    bytes: ArrayBuffer,
    give: Give,
  ) => Parts[N] | Promise<Parts[N]> | void;
} = {
  land(bytes, give) {
    const all = land(new ReadBook(new Uint8Array(bytes))),
      heights = heightsOf(all.near),
      { near, far, ...rest } = all;
    give(
      "land",
      {
        bay: { ...rest, near: { area: near.area }, far: { area: far.area } },
        heights,
        spare: survey(new Lake(all.shoreNear, all.shoreFar), all),
      },
      true,
    );
    give("scenery", makeScenery(all, heights));
  },
  baja: (bytes) => makeBaja(boat(new ReadBook(new Uint8Array(bytes)))),
  near: open,
  far: open,
  clouds: open,
  async shade(bytes) {
    const { width, height, data } = await open(bytes);
    return { width, height, data: data.filter((_, i) => i % 4 === 0) };
  },
  trees: () => ({ crowns: makeCrowns(), leaves: makeLeaves(blank) }),
  shapes: () => ({
    ...makeModels(),
    noise: makeNoise(),
    cloth: pixels(drawCloth(blank)),
    board: pixels(drawBoard(blank)),
  }),
};
export async function make<N extends JobName>(
  name: N,
  bytes: ArrayBuffer,
  give: Give,
) {
  const part = await MAKERS[name](bytes, give);
  if (part) give(name, part as Parts[N]);
}

const pixels = ({
  canvas: { width, height },
  c,
}: ReturnType<typeof blank>): Pixels => ({
  width,
  height,
  data: new Uint8Array(c.getImageData(0, 0, width, height).data.buffer),
});

/** Opens a picture and turns it over, because graphics cards count rows from the bottom. */
async function open(bytes: ArrayBuffer): Promise<Pixels> {
  const picture = await createImageBitmap(
      new Blob([bytes], { type: "image/avif" }),
      {
        imageOrientation: "flipY",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      },
    ),
    paper = blank(picture.width, picture.height);
  paper.c.drawImage(picture, 0, 0);
  picture.close();
  return pixels(paper);
}
