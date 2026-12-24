/**
 * Where things are around the bay. Piers, slips, boat lifts and moorings are where an aerial photo shows them, and come from land.json.
 * What is made up is listed here: where people have dropped anchor, the buoys, and the piers that get mail.
 */
import type { Lake } from "./lake";
import type { LandInfo } from "../pack/land";

export type P = readonly [x: number, z: number];

/** Height of every pier's deck above the lake. */
export const DECK = 0.62;

export interface MailStop {
  /** Where the boat brushes past the pier. */ edge: P;
  /** Straight out from there, over the water. */ out: P;
  box: P;
}
export const MAIL_STOPS: MailStop[] = [
  { edge: [448.95, -434.85], out: [-0.2525, 0.9676], box: [451.6, -441.2] }, // the northeast marina
  { edge: [78, -484.5], out: [0, 1], box: [80.6, -487] }, // the village pier
  { edge: [-118.45, -127], out: [1, 0], box: [-120.2, -131.6] }, // the west shore
];

/** Boats at anchor, tied side by side or alone. `x` and `z` are where the anchor holds; each boat has its place in the group, bow toward -z. */
export interface Party {
  id: string;
  x: number;
  z: number;
  boats: {
    kind: "pontoon" | "bowrider" | "ski" | "woodie";
    at: P;
    turned?: boolean;
    color?: number;
  }[];
}
export const PARTIES: Party[] = [
  {
    id: "cove",
    x: 196,
    z: -352,
    boats: [
      { kind: "pontoon", at: [-2.95, 0], color: 0x2f6fb3 },
      { kind: "bowrider", at: [0, 0.4], color: 0xf2efe6 },
      { kind: "ski", at: [2.95, 0.2], color: 0x3b9c8f },
      { kind: "bowrider", at: [5.9, 0.7], color: 0xc8343a },
    ],
  },
  {
    id: "east",
    x: 428,
    z: -276,
    boats: [
      { kind: "ski", at: [-1.5, 0], color: 0xf2b632 },
      { kind: "pontoon", at: [1.45, 0.3], color: 0x7c93a8 },
    ],
  },
  {
    id: "west",
    x: 34,
    z: -296,
    boats: [
      { kind: "woodie", at: [-1.3, 0] },
      { kind: "bowrider", at: [1.45, 0.5], color: 0x2f6fb3 },
    ],
  },
  {
    id: "lone",
    x: 322,
    z: -196,
    boats: [{ kind: "pontoon", at: [0, 0], color: 0xd9486a }],
  },
];

/** White buoys around the swimming beach, and at the ways into the marinas. */
export const SWIM_BUOYS: P[] = [
  [138, -521],
  [150, -503],
  [166, -499.5],
  [182, -498.5],
  [198, -498],
  [214, -497.5],
  [230, -497],
  [246, -496],
  [262, -494.5],
  [278, -492.5],
  [294, -490],
  [306, -502],
];
export const BUOYS: P[] = [
  [-66, -500],
  [372, -470],
  [-100, -92],
  [560, -120],
  [596, 160],
  [-150, 256],
];
/** Swim rafts. */
export const RAFTS: P[] = [
  [214, -518],
  [268, -509],
  [330, -520],
];

/** The Baja stays north of the first line, clear of the sailors, and out of the pocket behind the northeast moorings. */
const SOUTH = 236,
  POCKET: P = [486, -150],
  JETS: P = [545, 215];

/** A grid of places on the water. */
const X0 = -400,
  Z0 = -560,
  EACH = 8,
  COLS = 141,
  ROWS = 102;

/** How much room a speeding boat has at each place: metres to spare after keeping a decent distance from everything fixed. */
export function survey(lake: Lake, { piers, moorings }: LandInfo) {
  const out = new Float32Array(COLS * ROWS),
    // Where something lies, and how far to stay away from it.
    away: number[] = [];
  for (let i = 0; i < moorings.length; i += 2)
    away.push(moorings[i], moorings[i + 1], 38);
  for (const p of PARTIES) away.push(p.x, p.z + 4, 54);
  for (const [x, z] of [...SWIM_BUOYS, ...BUOYS]) away.push(x, z, 34);
  away.push(...JETS, 104); // where the jet skis play
  const spots = Float64Array.from(away),
    lines = Float64Array.from(piers);
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const x = X0 + i * EACH,
        z = Z0 + j * EACH;
      let d = Math.min(
        lake.shore(x, z) - 62,
        SOUTH - z,
        Math.max(POCKET[0] - x, z - POCKET[1]),
      );
      if (d > -20) {
        for (let k = 0; k < spots.length; k += 3) {
          const u = x - spots[k],
            v = z - spots[k + 1],
            far = d + spots[k + 2];
          if (u * u + v * v < far * far)
            d = Math.sqrt(u * u + v * v) - spots[k + 2];
        }
        for (let k = 0; k < lines.length; k += 5) {
          const u = x - lines[k],
            v = z - lines[k + 1],
            bx = lines[k + 2] - lines[k],
            bz = lines[k + 3] - lines[k + 1],
            far = d + 48;
          // Most piers lie much farther away than whatever is nearest.
          if (
            (u > far && u - bx > far) ||
            (u < -far && u - bx < -far) ||
            (v > far && v - bz > far) ||
            (v < -far && v - bz < -far)
          )
            continue;
          const t = Math.min(
              1,
              Math.max(0, (u * bx + v * bz) / (bx * bx + bz * bz)),
            ),
            p = u - bx * t,
            q = v - bz * t;
          d = Math.min(d, Math.sqrt(p * p + q * q) - 48);
        }
      }
      out[j * COLS + i] = d;
    }
  return out;
}

export class Waters {
  /** `spare` comes from `survey`. */
  constructor(private readonly spare: Float32Array) {}

  room(x: number, z: number) {
    const u = (x - X0) / EACH,
      v = (z - Z0) / EACH;
    if (u < 0 || v < 0 || u >= COLS - 1 || v >= ROWS - 1) return -99;
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * COLS + i,
      s = this.spare;
    return (
      (s[k] * (1 - a) + s[k + 1] * a) * (1 - b) +
      (s[k + COLS] * (1 - a) + s[k + COLS + 1] * a) * b
    );
  }
}
