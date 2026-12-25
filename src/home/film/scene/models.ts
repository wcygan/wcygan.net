/** Every shape that comes in copies, ready for the graphics card. Making them takes a while, so it is done away from the page. */
import { MADE } from "../draw/codes";
import {
  STEP,
  type boat,
  type lite as readLite,
  type Part,
} from "../pack/boat";
import * as boats from "./boats";
import { mailBoat } from "./mailboat";
import type { Model as Drawn, Seat } from "./hull";
import type { Model } from "./copies";
import { dogShape } from "./furniture";
import { DETAIL, DETAILS, Shape, order, type Mesh, type V3 } from "./kit";
import { figure } from "./figure";
import { shadeNooks } from "./nooks";
import * as sail from "./sail";
import { fishShape, gullShape } from "./wild";

/** A shape with places to sit. */
export interface Made {
  /** One for each amount of DETAIL. Some may be missing. */
  models: (Model | null)[];
  seats: Seat[];
  length: number;
}

const BOATS: Record<string, (detail: number) => Drawn> = {
  ski: boats.skiBoat,
  bowrider: boats.bowrider,
  open: (detail) => boats.bowrider(detail, false),
  woodie: boats.woodie,
  fishing: boats.fishingBoat,
  pontoon: boats.pontoon,
  jetski: boats.jetSki,
  kayak: (detail) => boats.paddled(detail, "kayak"),
  canoe: (detail) => boats.paddled(detail, "canoe"),
  paddleboard: boats.paddleboard,
  tube2: (detail) => boats.tube(detail, 2),
  tube3: (detail) => boats.tube(detail, 3),
  skier: boats.waterSki,
  A: (detail) => sail.scow(detail, "A"),
  E: (detail) => sail.scow(detail, "E"),
  C: (detail) => sail.scow(detail, "C"),
  sloop: sail.sloop,
  sail: (detail) => sail.sloop(detail, true),
  mail: mailBoat,
  raft: boats.swimRaft,
  "harbor-0": boats.coveredBoat,
  "harbor-1": boats.openBoat,
};
/** The rest is varnish and paint too. */
const THINGS: Record<string, (detail: number) => Shape> = {
  mark: (detail) => boats.buoy(detail, "mark"),
  nowake: (detail) => boats.buoy(detail, "nowake"),
  mooring: (detail) => boats.buoy(detail, "mooring"),
  dog: dogShape,
  "oar-kayak": (detail) => boats.paddle(detail, "kayak").body,
  "oar-canoe": (detail) => boats.paddle(detail, "canoe").body,
  "oar-board": (detail) => boats.paddle(detail, "board").body,
  ring: (detail) => boats.ring(detail),
  flamingo: boats.flamingo,
  lounger: boats.lounger,
  mat: boats.mat,
};
/** These are so simple that they look the same from everywhere. */
const SIMPLE: Record<string, () => Mesh> = {
  letters: () =>
    new Shape()
      .box([0, 0, 0], [0.26, 0.17, 0.05], 0xf5f1e4)
      .box([0.03, 0.02, -0.03], [0.24, 0.16, 0.02], 0xc9b48c)
      .mesh(MADE.gloss),
  /** A pole one metre long and one thick to each side, to be stretched to the size of a boom. */
  spar: () =>
    new Shape()
      .tube(
        [
          [0, 0, -0.5],
          [0, 0, 0.5],
        ],
        1,
        0x4a5257,
        6,
      )
      .mesh(),
  board: () =>
    new Shape()
      .quad(
        [-1.7, -0.235, 0],
        [1.7, -0.235, 0],
        [1.7, 0.235, 0],
        [-1.7, 0.235, 0],
        0xffffff,
        [0, 0, 1, 0, 1, 1, 0, 1],
      )
      .mesh(MADE.sign),
  fish: () => fishShape().mesh(),
  gull: () => gullShape().mesh(MADE.gull),
};

export interface Models {
  made: Record<string, Made>;
  /** One for each amount of DETAIL. */
  people: Mesh[];
}
/** The same shapes with more detail. */
export interface Details {
  models: Record<string, (Model | null)[]>;
  /** The amount of DETAIL of each, and the figure itself. */
  people: [detail: number, figure: Mesh][];
}

/** Boats and things with some amounts of DETAIL. */
function build(details: readonly number[]) {
  const made: Record<string, Made> = {},
    empty = () => Array.from({ length: DETAILS }, (): Model | null => null);
  for (const [name, make] of Object.entries(BOATS)) {
    const models = empty();
    for (const detail of details) {
      const { body, glass, seats, length } = make(detail);
      models[detail] = {
        body: body.mesh(MADE.gloss),
        glass:
          detail >= DETAIL.usual && glass.triangles
            ? glass.mesh(MADE.glass)
            : null,
      };
      made[name] = { models, seats, length };
    }
    const { [DETAIL.usual]: usual, [DETAIL.near]: near } = models;
    if (usual && near) shadeNooks([usual.body, near.body], usual.body);
  }
  made["harbor-2"] = made.pontoon;
  for (const [name, make] of Object.entries(THINGS)) {
    const models = empty();
    for (const detail of details)
      models[detail] = { body: make(detail).mesh(MADE.gloss) };
    made[name] = { models, seats: [], length: 0 };
  }
  return made;
}

/** All that the first picture needs, where everything is far away. */
export function makeModels(): Models {
  const made = build([DETAIL.far, DETAIL.small]);
  for (const [name, make] of Object.entries(SIMPLE))
    made[name] = { models: [{ body: make() }], seats: [], length: 0 };
  return { made, people: [figure(DETAIL.far), figure(DETAIL.small)] };
}
/** The same up close. */
export const makeDetails = (): Details => ({
  models: Object.fromEntries(
    Object.entries(build([DETAIL.usual, DETAIL.near])).map(
      ([name, { models }]) => [name, models],
    ),
  ),
  people: [DETAIL.usual, DETAIL.near].map((detail) => [detail, figure(detail)]),
});

/** The photo-based Baja from afar: a much simpler copy of it all. It comes quickly, and with it where two parts turn. */
export interface Lite {
  lite: Mesh;
  propellerAt: V3;
  wheelAt: V3;
  /** The line the steering wheel turns around. */ axis: V3;
}
/** The same boat up close: its body, its glass, and what turns, each drawn around its own middle. */
export interface Baja {
  body: Mesh;
  glass: Mesh;
  propeller: Mesh;
  wheel: Mesh;
}
/** The model floats this much too high. */
const SINK = 0.46;

function hull(
  { pos, facing, color, index }: Part,
  made: number = MADE.baja,
  sink = SINK,
): Mesh {
  const n = pos.length / 4,
    corners = new ArrayBuffer(32 * n),
    F = new Float32Array(corners),
    S = new Int16Array(corners),
    B = new Uint8Array(corners);
  let reach = 0;
  for (let i = 0; i < n; i++) {
    const a = (F[8 * i] = pos[4 * i] * STEP),
      b = (F[8 * i + 1] = pos[4 * i + 1] * STEP - sink),
      c = (F[8 * i + 2] = pos[4 * i + 2] * STEP);
    reach = Math.max(reach, a * a + b * b + c * c);
    for (let k = 0; k < 3; k++) {
      S[16 * i + 6 + k] = facing[4 * i + k] * 258;
      B[32 * i + 20 + k] = color[4 * i + k];
    }
    S[16 * i + 9] = made * 258;
    B[32 * i + 23] = 255;
  }
  return { corners, index: order(index, n), reach: Math.sqrt(reach) };
}
export function makeLite({
  lite,
  screw,
  hub,
  axis,
}: ReturnType<typeof readLite>): Lite {
  const at = ([x, y, z]: V3): V3 => [x, y - SINK, z],
    ahead = axis[2] < 0 ? -1 : 1;
  return {
    lite: hull(lite),
    propellerAt: at(screw),
    wheelAt: at(hub),
    axis: axis.map((v) => v * ahead) as unknown as V3,
  };
}
export const makeBaja = ({
  body,
  glass,
  propeller,
  wheel,
}: ReturnType<typeof boat>): Baja => ({
  body: hull(body),
  glass: hull(glass, MADE.glass),
  propeller: hull(propeller, MADE.baja, 0),
  wheel: hull(wheel, MADE.baja, 0),
});
