/** Summer evenings at anchor: floats, swimmers and people jumping in around the boats that share an anchor. */
import { inRing, jumper, lying, sitting, swimmer } from "./bathing";
import type { Copies } from "./copies";
import { mulberry } from "./kit";
import { Euler, Matrix4, Quaternion, Vector3, type Carrier } from "./math";
import type { Crowd } from "./people";
import type { P } from "./places";
import type { Fleet, Swing } from "./traffic";
import type { Spray } from "./wakes";

type FloatKind = "ring" | "lounger" | "mat" | "flamingo";
interface Camp {
  floats: [
    kind: FloatKind,
    x: number,
    z: number,
    yaw: number,
    color?: number,
  ][];
  swimmers: P[];
  /** Run-up, edge, height and way out for people who jump in. */ leaps: {
    from: P;
    edge: P;
    high: number;
    ladder: P;
    people: number;
  }[];
}

/** Places are metres from the anchor's middle: x across the boats, z toward their sterns. */
const CAMPS: Record<string, Camp> = {
  cove: {
    floats: [
      ["mat", 0.6, 9.6, 0.15],
      ["ring", -4.6, 8.2, 0.4, 0xe4573d],
      ["ring", 5.2, 8.4, 2.1, 0x2f8fd0],
      ["flamingo", -2.6, 13.2, -0.6],
      ["lounger", 8.8, 6.6, 1.2, 0x3b9c8f],
      ["ring", 9.8, 1.4, 0.9, 0xf2b632],
    ],
    swimmers: [
      [-6.4, 5.4],
      [-1.9, 6.2],
      [3.4, 6.4],
      [4.4, 12.4],
      [7.4, 11],
      [-7.8, -1.2],
      [2.6, 14.4],
    ],
    leaps: [
      {
        from: [-3.3, -2.75],
        edge: [-3.3, -3.74],
        high: 0.63,
        ladder: [-4.75, -3.3],
        people: 2,
      },
      {
        from: [3.3, 3.75],
        edge: [3.3, 4.2],
        high: 0.3,
        ladder: [2.4, 4.75],
        people: 1,
      },
    ],
  },
  east: {
    floats: [
      ["lounger", 1.6, 7.8, 0.5, 0xd9486a],
      ["ring", -2.4, 8.6, 1.4, 0xf2b632],
    ],
    swimmers: [
      [-4.4, 4.6],
      [4.6, 5.8],
      [0.2, 10.6],
    ],
    leaps: [
      {
        from: [1.1, -2.45],
        edge: [1.1, -3.44],
        high: 0.63,
        ladder: [-0.35, -3.2],
        people: 2,
      },
    ],
  },
  west: {
    floats: [["ring", 2.6, 7, 0.2, 0x3b9c8f]],
    swimmers: [
      [-3.6, 5],
      [0.4, 8.2],
      [4.9, 4.4],
    ],
    leaps: [],
  },
  lone: {
    floats: [
      ["lounger", -2.8, 6.4, -0.5, 0x2f8fd0],
      ["flamingo", 2.6, 7.2, 0.8],
    ],
    swimmers: [
      [0.2, 7.4],
      [3.6, 2.2],
    ],
    leaps: [
      {
        from: [0.3, -2.75],
        edge: [0.3, -3.74],
        high: 0.63,
        ladder: [-1.6, -3.3],
        people: 2,
      },
    ],
  },
  north: {
    floats: [
      ["mat", 0.4, 9.4, -0.2],
      ["ring", -4.2, 6.8, 1.1, 0xf2b632],
      ["ring", 5.4, 7.6, 0.3, 0xd9486a],
    ],
    swimmers: [
      [-2.2, 6.4],
      [3.2, 11.6],
      [5.6, 4.2],
      [-5.4, 2.4],
    ],
    leaps: [
      {
        from: [0.3, -2.75],
        edge: [0.3, -3.74],
        high: 0.63,
        ladder: [-1.5, -3.5],
        people: 2,
      },
    ],
  },
  corner: {
    floats: [
      ["lounger", -1.4, 7.6, 0.3, 0x2f8fd0],
      ["ring", 5.8, 6.8, 1.9, 0xe4573d],
    ],
    swimmers: [
      [1.8, 6.6],
      [-4.8, 4.4],
      [6.4, 2],
    ],
    leaps: [
      {
        from: [0, 3.95],
        edge: [0, 4.4],
        high: 0.3,
        ladder: [-1, 4.95],
        people: 1,
      },
    ],
  },
  south: {
    floats: [
      ["mat", -1.2, 10.2, 0.3],
      ["ring", -6.6, 7.2, 0.4, 0x2f8fd0],
      ["ring", 6.9, 6.6, 1.4, 0xf2b632],
      ["flamingo", 3.2, 12.4, 0.5],
    ],
    swimmers: [
      [-3.4, 6.6],
      [1.6, 7],
      [4.4, 8.2],
      [-7, -0.8],
      [0.4, 14],
    ],
    leaps: [
      {
        from: [-4.1, -2.75],
        edge: [-4.1, -3.74],
        high: 0.63,
        ladder: [-5.9, -3.3],
        people: 2,
      },
      {
        from: [4.75, -2.65],
        edge: [4.75, -3.64],
        high: 0.63,
        ladder: [6.4, -3.2],
        people: 1,
      },
    ],
  },
  point: {
    floats: [
      ["lounger", 2.8, 7.4, 0.9, 0x3b9c8f],
      ["ring", -2.8, 6.8, 0.2, 0xe4573d],
    ],
    swimmers: [
      [0.2, 6.4],
      [4.6, 3.6],
      [-4.2, 3.2],
    ],
    leaps: [],
  },
};

export class Anchored {
  /** Moves with each group as it swings on its anchor. */
  readonly nodes = new Map<string, Carrier>();
  private readonly groups: { swing: Swing; node: Carrier }[];
  private readonly floats: {
    slot: number;
    on: Carrier;
    node: Carrier;
    x: number;
    z: number;
    yaw: number;
    seed: number;
  }[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  constructor(
    fleet: Fleet,
    private readonly copies: Copies,
    crowd: Crowd,
    spray: Spray,
  ) {
    const random = mulberry(67);
    this.groups = fleet.parties.map((swing) => {
      const node = { matrixWorld: new Matrix4() };
      this.nodes.set(swing.party.id, node);
      return { swing, node };
    });
    for (const { swing, node } of this.groups) {
      const camp = CAMPS[swing.party.id];
      if (!camp) continue;
      for (const [kind, x, z, yaw, color] of camp.floats) {
        const float = { matrixWorld: new Matrix4() };
        this.floats.push({
          slot: copies.add(kind, undefined, color),
          on: node,
          node: float,
          x,
          z,
          yaw,
          seed: random() * 30,
        });
        if (kind === "ring" || kind === "flamingo")
          crowd.add(inRing(random, float));
        else if (kind === "lounger")
          crowd.add(lying(random, 0, 0.16, 0.05, Math.PI, true, float));
        else
          crowd.add(
            lying(random, -0.4, 0.06, -1.5, 0.1, true, float),
            lying(random, 0.35, 0.06, 0.2, Math.PI - 0.15, false, float),
            sitting(random, -0.55, 0.06, 1.5, -2.2, {
              knees: 0.5,
              back: 0.35,
              on: float,
              wet: true,
            }),
            sitting(random, 0.5, 0.06, 2.45, Math.PI, {
              knees: 1.1,
              on: float,
              wet: true,
              swing: 0.2,
            }),
          );
      }
      for (const [x, z] of camp.swimmers)
        crowd.add(swimmer(random, x, z, node));
      for (const { people, ...leap } of camp.leaps)
        for (let i = 0; i < people; i++)
          crowd.add(jumper(random, { ...leap, on: node }, i, people, spray));
    }
  }

  update(t: number) {
    const { m, q, e, v, one } = this;
    for (const { swing, node } of this.groups)
      node.matrixWorld.compose(
        v.set(swing.x, 0, swing.z),
        q.setFromEuler(e.set(0, swing.yaw, 0)),
        one,
      );
    for (const f of this.floats) {
      const s = f.seed;
      m.compose(
        v.set(
          f.x + 0.3 * Math.sin(t * 0.17 + s),
          0.02 * Math.sin(t * 1.7 + s),
          f.z + 0.25 * Math.sin(t * 0.13 + s * 2),
        ),
        q.setFromEuler(
          e.set(
            0.03 * Math.sin(t * 1.5 + s),
            f.yaw + 0.5 * Math.sin(t * 0.07 + s),
            0.03 * Math.sin(t * 1.9 + s),
          ),
        ),
        one,
      );
      f.node.matrixWorld.multiplyMatrices(f.on.matrixWorld, m);
      this.copies.move(f.slot, f.node.matrixWorld);
    }
  }
}
