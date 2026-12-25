/**
 * Where things are around the lake. Piers, slips, boat lifts and moorings are where an aerial photo shows them, and come with each block.
 * The rest is listed here: the beaches, and the groups of boats that share an anchor.
 */
import type { Chart } from "../pack/lake";
import type { GroupId } from "./groups";
import { SPARE } from "../pack/lake";

export type P = readonly [x: number, z: number];

/** Height of every pier's deck above the lake. */
export const DECK = 0.62;
/** Height of the mail boat's cabin floor. It lies deep in the hull, so people step down into it. */
export const CABIN = 0.42;

/** A pier that gets mail. */
export interface MailStop {
  /** Where the boat brushes past the pier. */ edge: P;
  /** Straight out from there, over the water. */ out: P;
  box: P;
}
/** The piers in a list as in `Fine`. */
export const mailStops = (list: number[]): MailStop[] =>
  Array.from({ length: list.length / 5 }, (_, i) => {
    const [x, z, yaw, a, b] = list.slice(5 * i, 5 * i + 5);
    return {
      edge: [x, z],
      out: [-Math.sin(yaw), -Math.cos(yaw)],
      box: [a, b],
    };
  });

/** Boats at anchor, tied side by side or alone. Each has its place in the group, bow toward -z. */
export interface Party {
  id: GroupId;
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
    boats: [
      { kind: "pontoon", at: [-2.95, 0], color: 0x2f6fb3 },
      { kind: "bowrider", at: [0, 0.4], color: 0xf2efe6 },
      { kind: "ski", at: [2.95, 0.2], color: 0x3b9c8f },
      { kind: "bowrider", at: [5.9, 0.7], color: 0xc8343a },
    ],
  },
  {
    id: "east",
    boats: [
      { kind: "ski", at: [-1.5, 0], color: 0xf2b632 },
      { kind: "pontoon", at: [1.45, 0.3], color: 0x7c93a8 },
    ],
  },
  {
    id: "west",
    boats: [
      { kind: "woodie", at: [-1.3, 0] },
      { kind: "bowrider", at: [1.45, 0.5], color: 0x2f6fb3 },
    ],
  },
  {
    id: "lone",
    boats: [{ kind: "pontoon", at: [0, 0], color: 0xd9486a }],
  },
  {
    id: "north",
    boats: [
      { kind: "bowrider", at: [-2.95, 0.4], color: 0x23344f },
      { kind: "pontoon", at: [0, 0], color: 0xf2b632 },
      { kind: "bowrider", at: [2.95, 0.6], color: 0x3b9c8f },
    ],
  },
  {
    id: "corner",
    boats: [
      { kind: "woodie", at: [-2.8, 0.2] },
      { kind: "ski", at: [0, 0], color: 0x20364f },
      { kind: "pontoon", at: [3, 0.2], color: 0x5b8a92 },
    ],
  },
  {
    id: "south",
    boats: [
      { kind: "pontoon", at: [-4.4, 0], color: 0x7a2a30 },
      { kind: "ski", at: [-1.42, 0.2], color: 0xf7f4ea },
      { kind: "bowrider", at: [1.5, 0.6], color: 0xef7d32 },
      { kind: "pontoon", at: [4.45, 0.1], color: 0x3b9c8f },
    ],
  },
  {
    id: "point",
    boats: [
      { kind: "bowrider", at: [-1.48, 0.4], color: 0x2f6fb3 },
      { kind: "pontoon", at: [1.48, 0], color: 0xc9b48c },
    ],
  },
];

/** Boats with the engine off and people aboard. Without a heading they drift with the bow to the breeze. */
export interface Drifter {
  id: string;
  group: GroupId;
  kind: "fishing" | "pontoon" | "bowrider" | "ski";
  /** Its place in the group. */ at: P;
  heading?: number;
  color?: number;
}
export const DRIFTERS: Drifter[] = [
  {
    id: "angler",
    group: "anglers",
    kind: "fishing",
    at: [-14, -12],
    heading: 0.7,
  },
  {
    id: "angler-2",
    group: "anglers-2",
    kind: "fishing",
    at: [-20, 8],
    heading: 1.1,
  },
  {
    id: "angler-3",
    group: "anglers-2",
    kind: "fishing",
    at: [2, -16],
    heading: 2.6,
  },
  ...([2.2, -0.6, 1.6] as const).map(
    (heading, i): Drifter => ({
      id: `angler-${i + 4}`,
      group: `alone-${(i + 1) as 1 | 2 | 3}`,
      kind: "fishing",
      at: [0, 0],
      heading,
    }),
  ),
  ...(
    [
      ["pontoon", 0x2f6fb3],
      ["bowrider", 0xf7f4ea],
      ["bowrider", 0xd9486a],
      ["ski", 0x2f5f55],
    ] as const
  ).map(
    ([kind, color], i): Drifter => ({
      id: `drift-${i + 1}`,
      group: `drift-${(i + 1) as 1 | 2 | 3 | 4}`,
      kind,
      at: [0, 0],
      color,
    }),
  ),
];

/** A beach with sand. The lake lies to the left of the way along its edge. */
export interface Beach {
  name: string;
  from: P;
  to: P;
  /** Metres of sand from the water to its upper end. */ deep: number;
  /** Whether it has a rope around the water to swim in, and many people. */ big: boolean;
  /** Whether nobody watches over the swimmers of a big one. */ alone?: true;
}
export const BEACHES: Beach[] = [
  {
    name: "Williams Bay beach",
    from: [316.6, -535.4],
    to: [143.4, -551.8],
    deep: 12.5,
    big: true,
  },
  {
    name: "Fontana Beach",
    from: [-2764.6, 2862.8],
    to: [-2678, 3074.3],
    deep: 26,
    big: true,
  },
  {
    name: "Riviera Beach",
    from: [8248.9, -1988],
    to: [8019.4, -2109.2],
    deep: 15.4,
    big: true,
  },
  {
    name: "Big Foot Beach",
    from: [8235.5, 635.4],
    to: [8239.3, 535.1],
    deep: 10,
    big: true,
    alone: true,
  },
  {
    name: "Fontana",
    from: [-2691.2, 3108.7],
    to: [-2636.7, 3116.3],
    deep: 12.8,
    big: false,
  },
  {
    name: "the south side of the Narrows",
    from: [4587.8, 66.4],
    to: [4562.9, 93.3],
    deep: 14,
    big: false,
  },
  {
    name: "Cisco Bay",
    from: [2382.3, -333.1],
    to: [2355.4, -328.4],
    deep: 9,
    big: false,
  },
  {
    name: "Covenant Harbor",
    from: [7133, -1396],
    to: [7117.5, -1362.1],
    deep: 9,
    big: false,
  },
];

/** The middle of Yerkes Observatory: x, height of the ground, z. */
export const YERKES = [-1563, 55, 388] as const;

/** Something that boats keep away from: x, z, and how many metres. */
export type Berth = [x: number, z: number, away: number];

/** How much room a speeding boat has at each place: metres to spare after keeping a decent distance from everything. */
export class Waters {
  /** Groups of boats that stay where they are, for as long as they do. */
  berths: Berth[] = [];
  /** `chart` knows about the shore, the piers, the moorings and the beaches. */
  constructor(public chart: Chart) {}

  /** The room there would be without any berths. */
  open(x: number, z: number) {
    const { x: x0, z: z0, cell, columns, data } = this.chart,
      u = (x - x0) / cell,
      v = (z - z0) / cell;
    if (u < 0 || v < 0 || u >= columns - 1 || v >= data.length / columns - 1)
      return -99;
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * columns + i;
    return (
      2 *
        ((data[k] * (1 - a) + data[k + 1] * a) * (1 - b) +
          (data[k + columns] * (1 - a) + data[k + columns + 1] * a) * b) -
      SPARE
    );
  }

  /** How far the lake goes on from a place in the direction of `turn`, where 0 is north and a quarter turn is west. */
  reach(x: number, z: number, turn: number) {
    const u = -Math.sin(turn) * 80,
      v = -Math.cos(turn) * 80;
    let n = 1;
    while (n < 32 && this.open(x + u * n, z + v * n) > 1 - SPARE) n++;
    return n * 80;
  }

  /** Those that matter within so many metres of a place. */
  around(x: number, z: number, within: number) {
    return this.berths.filter(
      ([bx, bz, away]) => Math.hypot(bx - x, bz - z) < within + away,
    );
  }

  room(x: number, z: number, berths = this.berths) {
    let room = this.open(x, z);
    for (const [bx, bz, away] of berths) {
      const dx = x - bx,
        dz = z - bz,
        far = room + away;
      if (dx * dx + dz * dz < far * far)
        room = Math.sqrt(dx * dx + dz * dz) - away;
    }
    return room;
  }
}
