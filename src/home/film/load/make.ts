/** Turns the scene's files into what the graphics card and the scene need, and makes the parts that need no file. All of it runs in workers, so the page never stops for it, and just as well without them. */
import type { Crown, Pixels } from "../draw/painter";
import { close } from "../pack/around";
import { boat, lite } from "../pack/boat";
import { ReadBook } from "../pack/book";
import { unbind } from "../pack/bundle";
import { BLOCK, cornerOf, fine, land } from "../pack/lake";
import { DOTS, makeBlock, type Block } from "../scene/block";
import { makeCrowns, makeLeaves } from "../scene/crowns";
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
import { Outline } from "../scene/outline";
import { blank, drawBoard, drawCloth } from "../scene/prints";
import { makeWaves } from "../scene/waves";
import { makeWorld, type World } from "../scene/world";

/** Some come more than once. Number 0 of the land, its photo and the clouds holds what a visit begins with, and number 1 all there is. */
export interface Parts {
  /** The lake as it is seen from far away. */
  land: World;
  /** The aerial photo of all of it. */
  far: Pixels;
  clouds: Pixels;
  /** The block with that number, up close. */
  block: Block;
  /** Coded distances to the shore in that block. The land with number 1 has to come first. */
  shore: Uint8Array;
  lite: Lite;
  baja: Baja;
  trees: { crowns: Crown[]; leaves: Pixels };
  shapes: Models & {
    noise: Pixels;
    waves: Pixels;
    cloth: Pixels;
    board: Pixels;
  };
  /** Boats and people as they look from close by. Nobody is there for some seconds. */
  details: Details;
}
export type JobName = keyof Parts;

/** The outline of the lake, once it is here. */
let outline: Outline | null = null;

const MAKERS: {
  [N in JobName]: (
    bytes: Uint8Array<ArrayBuffer>,
    n: number,
  ) => Parts[N] | Promise<Parts[N]>;
} = {
  land(bytes) {
    const all = land(new ReadBook(bytes));
    if (all.outline.length) outline = new Outline(all.outline);
    return makeWorld(all, outline);
  },
  far: (bytes) => open(bytes),
  async clouds(bytes) {
    const sky = await open(bytes, true);
    close(sky.data, sky.width, 4);
    return sky;
  },
  async block(bytes, n) {
    const { shapes, photo, shade } = Object.fromEntries(
        unbind(bytes).map((part) => [part.kind, part.bytes]),
      ),
      [seen, dark] = await Promise.all([open(photo), open(shade)]);
    return makeBlock(
      n,
      fine(new ReadBook(shapes), n),
      seen,
      dark.data.filter((_, i) => i % 4 === 0),
    );
  },
  shore(_, n) {
    if (!outline) throw new Error("Nobody knows yet where the shore is");
    return outline.chart(...cornerOf(n), BLOCK / DOTS, DOTS, DOTS);
  },
  lite: (bytes) => makeLite(lite(new ReadBook(bytes))),
  baja: (bytes) => makeBaja(boat(new ReadBook(bytes))),
  trees: () => ({ crowns: makeCrowns(), leaves: makeLeaves(blank) }),
  shapes: () => ({
    ...makeModels(),
    noise: makeNoise(),
    waves: makeWaves(),
    cloth: pixels(drawCloth(blank)),
    board: pixels(drawBoard(blank)),
  }),
  details: () => makeDetails(),
};
/** `n` tells which one, for parts that come more than once. */
export const make = async <N extends JobName>(
  name: N,
  n: number,
  bytes: ArrayBuffer,
): Promise<Parts[N]> => MAKERS[name](new Uint8Array(bytes), n);

const pixels = ({
  canvas: { width, height },
  c,
}: ReturnType<typeof blank>): Pixels => ({
  width,
  height,
  data: new Uint8Array(c.getImageData(0, 0, width, height).data.buffer),
});

/** Opens a picture. Graphics cards count its rows from the bottom, so one that is not a map has to be turned over. */
async function open(
  bytes: Uint8Array<ArrayBuffer>,
  over = false,
): Promise<Pixels> {
  const picture = await createImageBitmap(
      new Blob([bytes], { type: "image/avif" }),
      {
        ...(over && { imageOrientation: "flipY" }),
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      },
    ),
    paper = blank(picture.width, picture.height);
  paper.c.drawImage(picture, 0, 0);
  picture.close();
  return pixels(paper);
}
