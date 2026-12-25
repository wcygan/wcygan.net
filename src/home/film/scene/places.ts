/**
 * Where things are around the bay. Piers, slips, boat lifts and moorings are where an aerial photo shows them, and come from land.json.
 * What is made up is listed here: where people have dropped anchor, more boats on moorings, the buoys, and the piers that get mail.
 */
import type { Lake } from "./lake";
import type { LandInfo } from "../pack/land";

export type P = readonly [x: number, z: number];

/** Height of every pier's deck above the lake. */
export const DECK = 0.62;

/** Height of the mail boat's cabin floor. It lies deep in the hull, so people step down into it. */
export const CABIN = 0.42;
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
  {
    id: "north",
    x: 530,
    z: -310,
    boats: [
      { kind: "bowrider", at: [-2.95, 0.4], color: 0x23344f },
      { kind: "pontoon", at: [0, 0], color: 0xf2b632 },
      { kind: "bowrider", at: [2.95, 0.6], color: 0x3b9c8f },
    ],
  },
  {
    id: "corner",
    x: 533,
    z: -190,
    boats: [
      { kind: "woodie", at: [-2.8, 0.2] },
      { kind: "ski", at: [0, 0], color: 0x20364f },
      { kind: "pontoon", at: [3, 0.2], color: 0x5b8a92 },
    ],
  },
  {
    id: "south",
    x: 5,
    z: 272,
    boats: [
      { kind: "pontoon", at: [-4.4, 0], color: 0x7a2a30 },
      { kind: "ski", at: [-1.42, 0.2], color: 0xf7f4ea },
      { kind: "bowrider", at: [1.5, 0.6], color: 0xef7d32 },
      { kind: "pontoon", at: [4.45, 0.1], color: 0x3b9c8f },
    ],
  },
  {
    id: "point",
    x: -160,
    z: 474,
    boats: [
      { kind: "bowrider", at: [-1.48, 0.4], color: 0x2f6fb3 },
      { kind: "pontoon", at: [1.48, 0], color: 0xc9b48c },
    ],
  },
];

/** Boats with the engine off and people aboard. Without a heading they drift with the bow to the breeze. */
export interface Drifter {
  id: string;
  kind: "fishing" | "pontoon" | "bowrider" | "ski";
  at: P;
  heading?: number;
  color?: number;
}
export const DRIFTERS: Drifter[] = [
  { id: "angler", kind: "fishing", at: [-116, -436], heading: 0.7 },
  { id: "angler-2", kind: "fishing", at: [-88, -402], heading: 1.1 },
  { id: "angler-3", kind: "fishing", at: [46, -510], heading: 2.6 },
  { id: "angler-4", kind: "fishing", at: [546, -92], heading: 2.2 },
  { id: "angler-5", kind: "fishing", at: [-172, 402], heading: -0.6 },
  { id: "angler-6", kind: "fishing", at: [598, 322], heading: 1.6 },
  { id: "drift-1", kind: "pontoon", at: [92, 284], color: 0x2f6fb3 },
  { id: "drift-2", kind: "bowrider", at: [232, 350], color: 0xf7f4ea },
  { id: "drift-3", kind: "bowrider", at: [490, 328], color: 0xd9486a },
  { id: "drift-4", kind: "ski", at: [-100, 480], color: 0x2f5f55 },
  { id: "committee", kind: "pontoon", at: [486, 404], color: 0xf7f4ea }, // it runs the nearer race
];

/** On an evening in July more moorings are taken than when the photo was made. */
export const MOORINGS: P[] = [
  // west
  [-124, -375],
  [-132, -391],
  [-129, -242],
  [-146, -325],
  // northeast
  [587, -183],
  [562, -246],
  [579, -247],
  [596, -257],
  [605, -193],
  [547, -232],
  // east
  [639, -38],
  [642, 110],
  [631, 6],
  [638, -57],
  [636, 23],
  [631, -78],
  [642, 54],
  // southeast
  [614, 482],
  [619, 238],
  [603, 291],
  [597, 273],
  [638, 301],
  [618, 212],
  [616, 437],
  // southwest
  [-151, 200],
  [-188, 232],
  [-177, 257],
  [-166, 281],
  [-157, 299],
  [-179, 305],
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
  for (const [x, z] of [...MOORINGS, ...DRIFTERS.map((d) => d.at)])
    away.push(x, z, 38);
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
