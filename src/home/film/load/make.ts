/** Turns the scene's files into what the graphics card and the scene need, and makes the parts that need no file. All of it runs in workers, so the page never stops for it, and just as well without them. */
import type { Crown, Pixels } from "../draw/painter";
import { close } from "../pack/around";
import { boat, lite } from "../pack/boat";
import { ReadBook } from "../pack/book";
import { land, woods, type Bay } from "../pack/land";
import { makeCrowns, makeLeaves } from "../scene/crowns";
import { HeightMap, type Heights } from "../scene/heights";
import { Lake } from "../scene/lake";
import {
  makeBaja,
  makeDetails,
  makeLite,
  makeModels,
  type Baja,
  type Details,
  type Lite,
  type Models,
} from "../scene/models";
import { makeNoise } from "../scene/noise";
import { survey } from "../scene/places";
import { blank, drawBoard, drawCloth } from "../scene/prints";
import { makeScenery, type Scenery } from "../scene/scenery";
import { makeWaves } from "../scene/waves";
import { plant, type Woods } from "../scene/woods";
import { heightsOf } from "./heights";

export interface Parts {
  land: {
    bay: Bay;
    heights: Heights;
    woods: Woods;
    /** How much room there is on the water. */ spare: Float32Array;
  };
  scenery: Scenery;
  lite: Lite;
  baja: Baja;
  details: Details;
  near: Pixels;
  far: Pixels;
  clouds: Pixels;
  shade: Pixels;
  trees: { crowns: Crown[]; leaves: Pixels };
  shapes: Models & {
    noise: Pixels;
    waves: Pixels;
    cloth: Pixels;
    board: Pixels;
  };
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
    const book = new ReadBook(new Uint8Array(bytes)),
      all = land(book),
      heights = heightsOf(all.near, 2),
      { near, far, ...rest } = all;
    give(
      "land",
      {
        bay: { ...rest, near: { area: near.area }, far: { area: far.area } },
        heights,
        woods: plant(all, woods(book), {
          near: new HeightMap(heights),
          far: new HeightMap(heightsOf(all.far, 12)),
        }),
        spare: survey(new Lake(all.shoreNear, all.shoreFar), all),
      },
      true,
    );
    give("scenery", makeScenery(all, heights));
  },
  lite: (bytes) => makeLite(lite(new ReadBook(new Uint8Array(bytes)))),
  baja: (bytes) => makeBaja(boat(new ReadBook(new Uint8Array(bytes)))),
  details: () => makeDetails(),
  near: open,
  far: open,
  async clouds(bytes) {
    const sky = await open(bytes);
    close(sky.data, sky.width, 4);
    return sky;
  },
  async shade(bytes) {
    const { width, height, data } = await open(bytes);
    return { width, height, data: data.filter((_, i) => i % 4 === 0) };
  },
  trees: () => ({ crowns: makeCrowns(), leaves: makeLeaves(blank) }),
  shapes: () => ({
    ...makeModels(),
    noise: makeNoise(),
    waves: makeWaves(),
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
