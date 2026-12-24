/** Every shape that comes in copies, ready for the graphics card. Making them takes a while, so it is done away from the page. */
import { MADE } from "../draw/codes";
import {
  STEP,
  type boat,
  type lite as readLite,
  type Part,
} from "../pack/boat";
import * as shapes from "./boats";
import type { Model, Seat } from "./boats";
import { Shape, order, type Mesh, type V3 } from "./kit";
import { figure } from "./people";
import { dogShape } from "./shore";
import { fishShape, gullShape } from "./wild";

/** A shape with places to sit. */
export interface Made {
  body: Mesh;
  glass: Mesh | null;
  seats: Seat[];
  length: number;
}

const BOATS: Record<string, () => Model> = {
  ski: shapes.skiBoat,
  bowrider: () => shapes.bowrider(true),
  open: () => shapes.bowrider(false),
  woodie: shapes.woodie,
  fishing: shapes.fishingBoat,
  pontoon: shapes.pontoon,
  jetski: shapes.jetSki,
  kayak: () => shapes.paddled("kayak"),
  canoe: () => shapes.paddled("canoe"),
  paddleboard: shapes.paddleboard,
  tube2: () => shapes.tube(2),
  tube3: () => shapes.tube(3),
  A: () => shapes.scow("A"),
  E: () => shapes.scow("E"),
  C: () => shapes.scow("C"),
  sloop: shapes.sloop,
  mail: shapes.mailBoat,
  raft: shapes.swimRaft,
  "harbor-0": shapes.coveredBoat,
  "harbor-1": shapes.openBoat,
  "harbor-2": shapes.plainPontoon,
};
const letters = () =>
  new Shape()
    .box([0, 0, 0], [0.26, 0.17, 0.05], 0xf5f1e4)
    .box([0.03, 0.02, -0.03], [0.24, 0.16, 0.02], 0xc9b48c);
/** The rest is varnish and paint too. */
const THINGS: Record<string, () => Shape> = {
  mark: () => shapes.buoy("mark"),
  nowake: () => shapes.buoy("nowake"),
  mooring: () => shapes.buoy("mooring"),
  dog: dogShape,
  letters,
  "oar-kayak": () => shapes.paddle("kayak").body,
  "oar-canoe": () => shapes.paddle("canoe").body,
  "oar-board": () => shapes.paddle("board").body,
  ring: () => shapes.ring(),
  flamingo: shapes.flamingo,
  lounger: shapes.lounger,
  mat: shapes.mat,
};
/** A pole one metre long and one thick to each side, to be stretched to the size of a boom. */
const spar = () =>
  new Shape().tube(
    [
      [0, 0, -0.5],
      [0, 0, 0.5],
    ],
    1,
    0x4a5257,
    6,
  );
const board = () =>
  new Shape().quad(
    [-1.7, -0.235, 0],
    [1.7, -0.235, 0],
    [1.7, 0.235, 0],
    [-1.7, 0.235, 0],
    0xffffff,
    [0, 0, 1, 0, 1, 1, 0, 1],
  );

export interface Models {
  made: Record<string, Made>;
  people: [near: Mesh, far: Mesh];
}

export function makeModels(): Models {
  const made: Record<string, Made> = {},
    plain = (name: string, body: Mesh) => {
      made[name] = { body, glass: null, seats: [], length: 0 };
    };
  for (const [name, make] of Object.entries(BOATS)) {
    const { body, glass, seats, length } = make();
    made[name] = {
      body: body.mesh(MADE.gloss),
      glass: glass.triangles ? glass.mesh(MADE.glass) : null,
      seats,
      length,
    };
  }
  for (const [name, make] of Object.entries(THINGS))
    plain(name, make().mesh(MADE.gloss));
  plain("spar", spar().mesh());
  plain("board", board().mesh(MADE.sign));
  plain("fish", fishShape().mesh());
  plain("gull", gullShape().mesh(MADE.gull));
  return { made, people: [figure(true), figure(false)] };
}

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
