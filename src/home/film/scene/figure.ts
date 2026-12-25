/**
 * The body that everyone in the film shares: one skin from the soles to the crown, standing up straight, with everything on that anybody wears. The shader bends it at
 * its joints, leaves out what a person doesn't have on, and colors the rest. The same tables give all four amounts of DETAIL.
 */
import { MADE, PART, ZONE } from "../draw/codes";
import { DETAIL, clamp, lerp, order, smooth, type Mesh } from "./kit";

/** A place on the skin: how much of its joint's turn it follows, how far it lies further out on a woman, in metres, and how much of the sky it sees when the body stands. */
interface Spot {
  x: number;
  y: number;
  z: number;
  /** Where two parts meet, light should run on from one to the other. This share of what faces to the side is taken away: for 1 all of it, and for -1 only what faces the middle of the body. */
  blend?: number;
  turn?: number;
  her?: number;
  open?: number;
}
/** What lies between two rows of spots: what it belongs to, what may cover it, and how far loose cloth stands off at the first of the rows and at the second. */
interface Band {
  part: number;
  zone: number;
  loose?: readonly [number, number];
}

class Skin {
  private readonly corners: number[] = [];
  private readonly index: number[] = [];

  /** Lays a smooth skin over rows of spots. `closed` rows go all the way around. The outside is where it faces away from the middle, or from `inner`. */
  cover(
    rows: readonly Spot[][],
    band: Band | ((row: number, column: number) => Band | null),
    { closed = true, inner }: { closed?: boolean; inner?: Spot } = {},
  ) {
    const many = rows[0].length,
      cells = closed ? many : many - 1,
      facing = rows.map(() => new Float64Array(3 * many)),
      middle = rows.map((row) => {
        if (inner) return [inner.x, inner.y, inner.z];
        const sum = [0, 0, 0];
        for (const { x, y, z } of row) {
          sum[0] += x / many;
          sum[1] += y / many;
          sum[2] += z / many;
        }
        return sum;
      });
    let outward = 0;
    for (let r = 0; r + 1 < rows.length; r++)
      for (let c = 0; c < cells; c++) {
        const d = (c + 1) % many,
          a = rows[r][c],
          b = rows[r][d],
          e = rows[r + 1][d],
          f = rows[r + 1][c],
          ux = e.x - a.x,
          uy = e.y - a.y,
          uz = e.z - a.z,
          vx = f.x - b.x,
          vy = f.y - b.y,
          vz = f.z - b.z,
          x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx;
        for (const [row, at] of [
          [r, c],
          [r, d],
          [r + 1, d],
          [r + 1, c],
        ]) {
          facing[row][3 * at] += x;
          facing[row][3 * at + 1] += y;
          facing[row][3 * at + 2] += z;
        }
        const m = middle[r],
          n = middle[r + 1];
        outward +=
          x * ((a.x + b.x + e.x + f.x) / 2 - m[0] - n[0]) +
          y * ((a.y + b.y + e.y + f.y) / 2 - m[1] - n[1]) +
          z * ((a.z + b.z + e.z + f.z) / 2 - m[2] - n[2]);
      }
    const side = outward < 0 ? -1 : 1;
    // Where a row shrinks to a point, all of it faces the same way.
    rows.forEach((row, r) => {
      if (row.some((s) => apart(s, row[0]) > 1e-9)) return;
      const sum = [0, 0, 0],
        all = facing[r];
      for (let i = 0; i < all.length; i++) sum[i % 3] += all[i];
      for (let i = 0; i < all.length; i++) all[i] = sum[i % 3];
    });
    const known = new Map<string, number>(),
      corner = (r: number, c: number, b: Band, loose: number) => {
        const key = `${r} ${c} ${b.part} ${b.zone} ${loose}`;
        let i = known.get(key);
        if (i === undefined) {
          i = this.corners.length / 13;
          known.set(key, i);
          const s = rows[r][c],
            f = facing[r],
            { blend = 0 } = s;
          let x = f[3 * c];
          const y = f[3 * c + 1],
            z = f[3 * c + 2];
          if (blend > 0 || x * side * s.x < 0) x *= 1 - Math.abs(blend);
          const long = side * (Math.hypot(x, y, z) || 1);
          this.corners.push(
            s.x,
            s.y,
            s.z,
            x / long,
            y / long,
            z / long,
            b.zone,
            b.part,
            s.open ?? 1,
            s.turn ?? 0,
            s.her ?? 0,
            loose,
            0,
          );
        }
        return i;
      };
    for (let r = 0; r + 1 < rows.length; r++)
      for (let c = 0; c < cells; c++) {
        const b = typeof band === "function" ? band(r, c) : band;
        if (!b) continue;
        const d = (c + 1) % many,
          [low, high] = b.loose ?? [0, 0],
          at = [
            corner(r, c, b, low),
            corner(r, d, b, low),
            corner(r + 1, d, b, high),
            corner(r + 1, c, b, high),
          ],
          p = [rows[r][c], rows[r][d], rows[r + 1][d], rows[r + 1][c]];
        for (const [i, j, k] of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          if (
            apart(p[i], p[j]) < 1e-9 ||
            apart(p[j], p[k]) < 1e-9 ||
            apart(p[k], p[i]) < 1e-9
          )
            continue;
          if (side > 0) this.index.push(at[i], at[j], at[k]);
          else this.index.push(at[i], at[k], at[j]);
        }
      }
    return this;
  }

  /** An egg around a place, for what is too small to need more. */
  egg(
    { x, y, z, ...more }: Spot,
    [wide, high, deep]: readonly [number, number, number],
    band: Band,
    around: number,
    rows: number,
  ) {
    return this.cover(
      Array.from({ length: rows + 1 }, (_, r) => {
        const up = (r / rows) * Math.PI,
          out = r % rows ? Math.sin(up) : 0;
        return Array.from({ length: around }, (_, c) => {
          const a = (c / around) * 2 * Math.PI;
          return {
            ...more,
            x: x + Math.sin(a) * out * wide,
            y: y - Math.cos(up) * high,
            z: z - Math.cos(a) * out * deep,
          };
        });
      }),
      band,
    );
  }

  mesh(): Mesh {
    const { corners: c, index } = this,
      many = c.length / 13,
      bytes = new ArrayBuffer(32 * many),
      F = new Float32Array(bytes),
      S = new Int16Array(bytes),
      B = new Uint8Array(bytes);
    let reach = 0;
    for (let i = 0; i < many; i++) {
      const o = 13 * i;
      for (let k = 0; k < 3; k++) {
        F[8 * i + k] = c[o + k];
        S[16 * i + 6 + k] = Math.round(c[o + 3 + k] * 32767);
      }
      S[16 * i + 9] = MADE.person * 258;
      B[32 * i + 20] = c[o + 6];
      B[32 * i + 21] = c[o + 7];
      B[32 * i + 22] = Math.round(255 * clamp(c[o + 8]));
      B[32 * i + 23] = Math.round(255 * clamp(c[o + 9]));
      F[8 * i + 6] = c[o + 10];
      F[8 * i + 7] = c[o + 11];
      reach = Math.max(reach, Math.hypot(c[o], c[o + 1], c[o + 2]));
    }
    return { corners: bytes, index: order(index, many), reach };
  }
}
const apart = (a: Spot, b: Spot) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z);

/** Reads a table whose first column goes up or down, between its rows too. */
function read(table: readonly (readonly number[])[], at: number) {
  const up = table[1][0] > table[0][0];
  let i = 1;
  while (i < table.length - 1 && (up ? table[i][0] < at : table[i][0] > at))
    i++;
  const [a, b] = [table[i - 1], table[i]],
    k = clamp((at - a[0]) / (b[0] - a[0]));
  return a.map((v, n) => lerp(v, b[n], k));
}

/** Directions around a body, in radians from straight ahead, the same to both sides. */
const around = (many: number) =>
  Array.from({ length: many }, (_, i) => (i / many) * 2 * Math.PI);
const both = (half: number[]) => [
  0,
  ...half,
  Math.PI,
  ...half.map((a) => 2 * Math.PI - a).reverse(),
];
/** A flattened circle, longer or shorter in front than at the back. */
const oval = (
  angle: number,
  wide: number,
  front: number,
  back: number,
  round = 0.92,
) => {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  return [
    Math.sign(s) * Math.abs(s) ** round * wide,
    -Math.sign(c) * Math.abs(c) ** round * (c > 0 ? front : back),
  ] as const;
};

// ---- Measurements of someone 1.79 m tall, in metres

/** Height, half the width, depth in front and at the back; then how much further out a woman's body is in front, at the sides and at the back, and her bust. */
const TORSO = [
  [0.8, 0.05, 0.045, 0.05, 0, 0, 0, 0],
  [0.83, 0.122, 0.083, 0.1, 0, 0.003, 0.004, 0],
  [0.875, 0.163, 0.099, 0.126, 0, 0.012, 0.01, 0],
  [0.93, 0.174, 0.104, 0.127, 0, 0.014, 0.008, 0],
  [0.985, 0.167, 0.102, 0.108, -0.002, 0.006, 0.002, 0],
  [1.03, 0.157, 0.1, 0.095, -0.006, -0.008, -0.004, 0],
  [1.09, 0.15, 0.098, 0.088, -0.012, -0.021, -0.008, 0],
  [1.15, 0.154, 0.102, 0.092, -0.012, -0.022, -0.009, 0],
  [1.2, 0.163, 0.107, 0.1, -0.008, -0.017, -0.008, 0.01],
  [1.26, 0.173, 0.113, 0.107, -0.006, -0.012, -0.007, 0.032],
  [1.31, 0.182, 0.117, 0.111, -0.008, -0.01, -0.007, 0.03],
  [1.36, 0.19, 0.112, 0.112, -0.01, -0.01, -0.007, 0.012],
  [1.41, 0.194, 0.097, 0.106, -0.01, -0.008, -0.008, 0],
  [1.44, 0.188, 0.083, 0.095, -0.008, -0.007, -0.008, 0],
  [1.46, 0.17, 0.073, 0.086, -0.008, -0.006, -0.008, 0],
  [1.475, 0.143, 0.066, 0.079, -0.008, -0.006, -0.008, 0],
  [1.492, 0.104, 0.06, 0.071, -0.008, -0.007, -0.008, 0],
  [1.51, 0.075, 0.055, 0.062, -0.008, -0.009, -0.008, 0],
  [1.535, 0.06, 0.052, 0.055, -0.007, -0.009, -0.007, 0],
  [1.57, 0.055, 0.049, 0.052, -0.006, -0.008, -0.006, 0],
  [1.61, 0.052, 0.046, 0.051, -0.004, -0.006, -0.004, 0],
] as const;
/** How far a tucked shirt and what is below it stand off the trunk, by height. */
const SLACK = [
  [0.8, 0.004],
  [0.93, 0.006],
  [1.03, 0.007],
  [1.09, 0.014],
  [1.2, 0.012],
  [1.36, 0.007],
  [1.47, 0.003],
] as const;
/** The same for sleeves, short or long, and for shorts and trousers. */
const SLEEVE = [
    [1.47, 0.002],
    [1.41, 0.005],
    [1.271, 0.014],
    [1.1, 0.011],
    [0.88, 0.009],
  ] as const,
  TROUSERS = [
    [0.98, 0.003],
    [0.93, 0.011],
    [0.87, 0.02],
    [0.79, 0.02],
    [0.6, 0.026],
    [0.36, 0.021],
    [0.1, 0.023],
  ] as const;
/** Where the back begins to follow when someone leans, and where it leans with all the rest. */
const leans = (y: number) => smooth(0.93, 1.22, y);

/** Height, middle to the side and to the back, half the width, depth in front and at the back, a woman's difference, and how much of the elbow's turn it follows. */
const ARM = [
  [1.466, 0.166, 0, 0, 0, 0, -0.003, 0],
  [1.458, 0.171, 0, 0.034, 0.036, 0.038, -0.004, 0],
  [1.436, 0.18, 0, 0.052, 0.055, 0.057, -0.006, 0],
  [1.4, 0.189, 0, 0.058, 0.061, 0.062, -0.009, 0],
  [1.36, 0.197, 0, 0.056, 0.06, 0.06, -0.011, 0],
  [1.3, 0.206, 0, 0.049, 0.055, 0.055, -0.01, 0],
  [1.24, 0.214, 0, 0.043, 0.049, 0.05, -0.009, 0],
  [1.19, 0.218, 0.001, 0.039, 0.043, 0.045, -0.007, 0.12],
  [1.15, 0.222, 0.002, 0.037, 0.04, 0.044, -0.006, 0.42],
  [1.11, 0.224, 0, 0.038, 0.042, 0.043, -0.006, 0.8],
  [1.065, 0.226, 0, 0.04, 0.045, 0.043, -0.007, 1],
  [1.0, 0.228, 0, 0.036, 0.04, 0.039, -0.007, 1],
  [0.94, 0.229, 0, 0.029, 0.034, 0.033, -0.005, 1],
  [0.885, 0.23, 0, 0.022, 0.028, 0.028, -0.003, 1],
  [0.86, 0.23, -0.003, 0.02, 0.034, 0.03, -0.003, 1],
  [0.82, 0.229, -0.005, 0.018, 0.042, 0.036, -0.003, 1],
  [0.78, 0.227, -0.005, 0.015, 0.041, 0.037, -0.002, 1],
  [0.745, 0.225, -0.004, 0.012, 0.035, 0.032, -0.002, 1],
  [0.715, 0.222, -0.002, 0.008, 0.022, 0.022, 0, 1],
  [0.706, 0.22, -0.001, 0, 0, 0, 0, 1],
] as const;
/** The same for a leg, with its knee. */
const LEG = [
  [0.99, 0.08, 0.005, 0, 0, 0, 0, 0],
  [0.975, 0.081, 0.006, 0.04, 0.044, 0.046, 0, 0],
  [0.94, 0.083, 0.007, 0.065, 0.074, 0.08, 0.002, 0],
  [0.89, 0.087, 0.007, 0.075, 0.086, 0.091, 0.004, 0],
  [0.84, 0.091, 0.006, 0.081, 0.089, 0.091, 0.006, 0],
  [0.79, 0.093, 0.004, 0.082, 0.087, 0.086, 0.005, 0],
  [0.72, 0.094, 0.002, 0.076, 0.082, 0.078, 0.002, 0],
  [0.64, 0.093, 0, 0.067, 0.073, 0.067, -0.002, 0],
  [0.59, 0.092, -0.001, 0.06, 0.066, 0.059, -0.003, 0.03],
  [0.545, 0.092, -0.002, 0.055, 0.061, 0.054, -0.004, 0.14],
  [0.505, 0.092, -0.003, 0.052, 0.06, 0.05, -0.004, 0.38],
  [0.465, 0.092, -0.002, 0.05, 0.055, 0.051, -0.004, 0.74],
  [0.425, 0.092, 0.002, 0.05, 0.049, 0.056, -0.004, 0.96],
  [0.36, 0.092, 0.006, 0.053, 0.046, 0.062, -0.006, 1],
  [0.29, 0.092, 0.008, 0.048, 0.042, 0.057, -0.006, 1],
  [0.21, 0.091, 0.007, 0.038, 0.036, 0.044, -0.005, 1],
  [0.13, 0.09, 0.006, 0.031, 0.032, 0.035, -0.003, 1],
  [0.07, 0.09, 0.006, 0.031, 0.034, 0.036, -0.003, 1],
] as const;
/** From the heel to the toes: how far back, half the width, and from which height up to which. */
const FOOT = [
  [0.064, 0, 0.03, 0.03],
  [0.056, 0.024, 0.006, 0.062],
  [0.026, 0.033, 0, 0.094],
  [-0.02, 0.034, 0, 0.09],
  [-0.07, 0.041, 0, 0.064],
  [-0.12, 0.045, 0, 0.045],
  [-0.16, 0.04, 0.001, 0.034],
  [-0.188, 0.024, 0.005, 0.026],
  [-0.197, 0, 0.014, 0.014],
] as const;
/** The head, from the throat to the crown: a number for each row, its height in front and at the back, half the width, and the depth in front and at the back. */
const HEAD = [
  [0, 1.588, 1.598, 0.045, 0.046, 0.05],
  [1, 1.564, 1.604, 0.047, 0.074, 0.06],
  [2, 1.569, 1.611, 0.051, 0.087, 0.069],
  [3, 1.584, 1.622, 0.057, 0.093, 0.077],
  [4, 1.602, 1.636, 0.063, 0.091, 0.085],
  [5, 1.62, 1.65, 0.067, 0.095, 0.091],
  [6, 1.64, 1.664, 0.07, 0.093, 0.096],
  [7, 1.66, 1.678, 0.0725, 0.0915, 0.099],
  [8, 1.682, 1.692, 0.074, 0.0885, 0.101],
  [9, 1.702, 1.707, 0.075, 0.095, 0.102],
  [10, 1.724, 1.724, 0.075, 0.094, 0.102],
  [11, 1.746, 1.744, 0.072, 0.087, 0.097],
  [12, 1.766, 1.764, 0.062, 0.073, 0.084],
  [13, 1.781, 1.78, 0.044, 0.051, 0.059],
  [14, 1.7885, 1.7885, 0.02, 0.023, 0.027],
  [15, 1.79, 1.79, 0, 0, 0],
] as const;

/** Bumps of a face: the row, the direction, how far around, how many rows, and how high. */
const FACE = [
  [6, 0, 0.13, 0.7, 0.024], // the tip of the nose, and its bridge
  [7, 0, 0.12, 0.8, 0.013],
  [8.2, 0, 0.11, 0.8, 0.006],
  [8.1, 0.44, 0.2, 0.7, -0.006], // eyes lie deeper
  [7, 0.72, 0.3, 0.9, 0.003], // cheeks
  [4.6, 0, 0.3, 0.6, 0.004], // lips
  [2.8, 0, 0.35, 0.9, 0.004], // chin
] as const;
/** A place on the head, `out` metres above its skin. */
function onHead(row: number, angle: number, out = 0): Spot {
  const [, front, back, wide, ahead, behind] = read(HEAD, row),
    toward = (1 + Math.cos(angle)) / 2,
    turn = Math.abs(((angle + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  let bump = 0;
  for (const [r, a, broad, tall, high] of FACE)
    bump +=
      high *
      Math.exp(-(((turn - a) / broad) ** 2)) *
      Math.exp(-(((row - r) / tall) ** 2));
  const [x, z] = oval(angle, wide, ahead, behind, 0.95),
    y = lerp(back, front, toward),
    // Straight up at the crown, and to the side everywhere else.
    [dx, dy, dz] = [x / 0.074, (y - 1.69) / 0.1, z / 0.1],
    off = out / (Math.hypot(dx, dy, dz) || 1);
  return {
    x: x + off * dx,
    y: y + off * dy,
    z: z + off * dz - bump * Math.max(0, Math.cos(angle)),
    turn: 1,
    // Shade below the chin and under the brow.
    open: row < 2.5 ? 0.55 : 1 - 0.18 * Math.exp(-((row - 8) ** 2)),
  };
}

// ---- Putting it together

/** Rows of each part, by DETAIL. */
const TORSO_ROWS = [
  [0.835, 1.03, 1.45, 1.6],
  [0.82, 0.92, 1.03, 1.2, 1.36, 1.45, 1.51, 1.59],
  [0.8, 0.85, 0.93, 1.03, 1.1, 1.2, 1.28, 1.36, 1.42, 1.455, 1.48, 1.52, 1.61],
  TORSO.map((r) => r[0]),
];
const ARM_ROWS = [
  [1.45, 1.14, 0.78],
  [1.46, 1.41, 1.27, 1.14, 0.885, 0.74],
  [
    1.466, 1.436, 1.38, 1.27, 1.19, 1.13, 1.065, 0.94, 0.885, 0.82, 0.745,
    0.706,
  ],
  [...ARM.map((r) => r[0]), 1.27].sort((a, b) => b - a),
];
const LEG_ROWS = [
  [0.93, 0.48, 0.05],
  [0.96, 0.93, 0.6, 0.48, 0.3, 0.05],
  [0.99, 0.95, 0.93, 0.81, 0.69, 0.6, 0.53, 0.47, 0.42, 0.34, 0.2, 0.1, 0.07],
  [...LEG.map((r) => r[0]), 0.93, 0.6, 0.1].sort((a, b) => b - a),
];
const HEAD_ROWS = [
  [1.5, 5.5, 9.6, 14],
  [1, 3.5, 6.5, 9.6, 12.4, 15],
  [0, 2, 4, 6, 8, 9.5, 11, 13, 15],
  HEAD.map((r) => r[0]),
];
const HEAD_COLUMNS = [
  around(4),
  around(6),
  both([0.3, 0.8, 1.5, 2.3]),
  both([0.15, 0.32, 0.5, 0.76, 1.1, 1.5, 1.95, 2.5]),
];

/** One person with everything on. From afar, hair and hats are only colors: `ZONE.crown` is a hat for whoever wears one. */
export function figure(detail: number): Mesh {
  const skin = new Skin(),
    pick = <T>(...choices: [far: T, small: T, usual: T, near: T]) =>
      choices[detail],
    fine = detail >= DETAIL.usual,
    near = detail === DETAIL.near;

  /** The trunk at some height, `out` metres above its skin. */
  const trunk = (y: number, out = 0, many = pick(4, 6, 10, 16)): Spot[] => {
    const [, wide, front, back, ahead, side, behind, bust] = read(TORSO, y);
    // With so few sides, their middles would lie too far inside.
    const full = pick(1.16, 1.06, 1.01, 1);
    return around(many).map((a) => {
      const [x, z] = oval(
          a + pick(Math.PI / 4, 0, 0, 0),
          wide * full + out,
          front * full + out,
          back * full + out,
        ),
        c = Math.cos(a) ** 2,
        turn = Math.min(a, 2 * Math.PI - a);
      return {
        x,
        y,
        z,
        turn: leans(y),
        her:
          (Math.cos(a) > 0 ? ahead : behind) * c +
          side * (1 - c) +
          bust * Math.exp(-(((turn - 0.55) / 0.36) ** 2)),
        blend: out ? 0 : 0.7 * smooth(1.26, 1.36, y) * smooth(1.48, 1.45, y),
        // Less light under the arms and between the legs.
        open:
          1 -
          0.3 * (1 - c) * smooth(1.0, 1.25, y) * smooth(1.46, 1.38, y) -
          0.35 * smooth(0.9, 0.82, y),
      };
    });
  };
  const heights = TORSO_ROWS[detail],
    /** How far cloth stands off at two rows. */
    slack = (
      table: readonly (readonly number[])[],
      a: number,
      b: number,
    ): [number, number] => [read(table, a)[1], read(table, b)[1]];
  skin.cover(
    heights.map((y) => trunk(y)),
    (r) => {
      const y = (heights[r] + heights[r + 1]) / 2;
      return {
        part: y > 1.5 ? PART.head : PART.body,
        zone:
          y < 1.03
            ? ZONE.hip
            : y < 1.2
              ? ZONE.belly
              : y < 1.36 || (!detail && y < 1.45)
                ? ZONE.chest
                : y < 1.5
                  ? ZONE.shoulder
                  : ZONE.skin,
        loose: slack(SLACK, heights[r], heights[r + 1]),
      };
    },
  );
  if (fine) {
    // The end of a loose shirt, over whatever is worn below it.
    const tail = [
      [1.09, 0.014],
      [1.03, 0.019],
      [0.97, 0.022],
      [0.925, 0.024],
    ];
    skin.cover(
      tail.map(([y]) => trunk(y)),
      (r) => ({
        part: PART.tail,
        zone: ZONE.belly,
        loose: [tail[r][1], tail[r + 1][1]],
      }),
    );
  }
  // A life vest: thick, open at the arms, with two belts.
  const vest = [
      [1.02, 0.006],
      [1.024, 0.026],
      [1.1, 0.032],
      [1.125, 0.032],
      [1.21, 0.032],
      [1.235, 0.032],
      [1.33, 0.03],
      [1.41, 0.022],
      [1.45, 0.019],
      [1.485, 0.017],
      [1.49, 0.002],
    ].filter((_, i) =>
      pick([1, 9], [1, 6, 9], [0, 1, 2, 3, 6, 8, 9, 10], [i]).includes(i),
    ),
    belts = pick([], [], [2], [2, 4]);
  skin.cover(
    vest.map(([y, out]) => trunk(y, out)),
    (r) => ({
      part: PART.vest,
      zone: belts.includes(r) ? ZONE.dark : ZONE.vest,
    }),
  );
  const skirt = [
      [1.045, 0.157, 0.104, 0.098],
      [0.985, 0.186, 0.113, 0.123],
      [0.93, 0.205, 0.121, 0.15],
      [0.78, 0.222, 0.152, 0.172],
      [0.56, 0.246, 0.188, 0.202],
    ].filter((_, i) => fine || i % 2 === 0),
    turns = around(pick(4, 6, 10, 18));
  skin.cover(
    skirt.map(([y, wide, front, back]) =>
      turns.map((a, i) => {
        const fold = 1 + (near && i % 2 ? 0.05 : 0) * smooth(0.95, 0.6, y),
          [x, z] = oval(
            a + pick(Math.PI / 4, 0, 0, 0),
            wide * fold,
            front * fold,
            back * fold,
          );
        return { x, y, z, turn: smooth(0.99, 0.84, y) };
      }),
    ),
    { part: PART.skirt, zone: ZONE.hip },
  );

  /** Hands turn their backs to the front, so that raised ones have their palms down. */
  const palm = (y: number, u: number, v: number) => {
    const a = 1.15 * smooth(0.93, 0.83, y);
    return [
      u * Math.cos(a) + v * Math.sin(a),
      v * Math.cos(a) - u * Math.sin(a),
    ] as const;
  };
  for (const side of [-1, 1]) {
    /** A row of spots around an arm or a leg. */
    const limb = (
      table: readonly (readonly number[])[],
      y: number,
      many: number,
      shade: number,
    ): Spot[] => {
      const [, x, z, wide, front, back, her, turn] = read(table, y),
        full = pick(1.3, 1.1, 1.02, 1);
      return around(many).map((a) => {
        const at = oval(a, wide * full, front * full, back * full, 1),
          [u, v] = table === ARM ? palm(y, ...at) : at;
        return {
          x: side * (x + u),
          y,
          z: z + v,
          her,
          blend: table === ARM ? -smooth(1.24, 1.36, y) : 0,
          turn: detail ? turn : +(turn > 0.4),
          // The side toward the body gets less light.
          open: 1 - shade * Math.max(0, -Math.sin(a)),
        };
      });
    };
    const arm = side < 0 ? PART.armL : PART.armR,
      sleeves = ARM_ROWS[detail];
    skin.cover(
      sleeves.map((y) => limb(ARM, y, pick(3, 4, 7, 10), 0.35)),
      (r) => {
        const [high, low] = [sleeves[r], sleeves[r + 1]],
          y = (high + low) / 2;
        return {
          part: arm,
          zone:
            y > 1.27
              ? ZONE.sleeve
              : y > 0.885 && detail
                ? ZONE.forearm
                : ZONE.skin,
          loose: slack(SLEEVE, high, low),
        };
      },
    );
    if (fine) {
      const thumb = [
        [0.228, 0.862, -0.026, 0.013],
        [0.222, 0.836, -0.046, 0.0125],
        [0.215, 0.806, -0.058, 0.011],
        [0.211, 0.788, -0.061, 0],
      ].filter((_, i) => near || i !== 1);
      skin.cover(
        thumb.map(([x, y, z, r]) =>
          around(near ? 6 : 4).map((a) => {
            const [u, v] = palm(
              y,
              x + Math.sin(a) * r - 0.229,
              z - Math.cos(a) * r + 0.004,
            );
            return {
              x: side * (0.229 + u),
              y: y + Math.cos(a) * r * 0.5,
              z: v - 0.004,
              turn: 1,
            };
          }),
        ),
        { part: arm, zone: ZONE.skin },
      );
    }

    const leg = side < 0 ? PART.legL : PART.legR,
      trousers = LEG_ROWS[detail];
    skin.cover(
      trousers.map((y) => limb(LEG, y, pick(3, 4, 8, 12), 0.45)),
      (r) => {
        const [high, low] = [trousers[r], trousers[r + 1]],
          y = (high + low) / 2;
        return {
          part: leg,
          zone:
            y > 0.93
              ? ZONE.hip
              : y > 0.6 || (!detail && !r)
                ? ZONE.thigh
                : y > 0.1 || !detail
                  ? ZONE.shin
                  : ZONE.skin,
          loose: slack(TROUSERS, high, low),
        };
      },
    );
    const foot = pick(
      [],
      [FOOT[1], FOOT[4], FOOT[7]],
      FOOT.filter((_, i) => i !== 3 && i !== 5),
      [...FOOT],
    ) as (readonly number[])[];
    if (foot.length)
      skin.cover(
        foot.map(([z, wide, low, high]) =>
          around(pick(3, 4, 6, 10)).map((a) => {
            const s = Math.sin(a),
              c = Math.cos(a);
            return {
              x: side * (0.09 + 0.012 * smooth(0, -0.12, z) + s * wide),
              // Flat below, round above.
              y: lerp(low, high, c > 0 ? 0.5 + 0.5 * c : 0.5 - 0.5 * -c),
              z,
              turn: 1,
            };
          }),
        ),
        { part: leg, zone: ZONE.foot, loose: [0.007, 0.007] },
      );
  }

  const rows = HEAD_ROWS[detail],
    columns = HEAD_COLUMNS[detail],
    full = pick(0.012, 0.004, 0.001, 0);
  skin.cover(
    rows.map((r) => columns.map((a) => onHead(r, a, full))),
    (r, c) => {
      // Without a hairdo of its own, the upper and the back part of the head have the color of hair.
      const back =
        Math.cos(columns[c]) + Math.cos(columns[(c + 1) % columns.length]);
      return {
        part: PART.head,
        zone:
          !fine && (rows[r] > 9 || (rows[r] > 3 && back < -0.2))
            ? ZONE.crown
            : ZONE.skin,
      };
    },
  );
  if (fine) dressHead(skin, near, columns);
  return skin.mesh();
}

/** Ears and a face, hairdos, hats and sunglasses. */
function dressHead(skin: Skin, near: boolean, columns: number[]) {
  const head = (part: number, zone: number, loose = 0): Band => ({
    part,
    zone,
    loose: [loose, loose],
  });
  for (const side of [-1, 1]) {
    skin.egg(
      { x: side * 0.077, y: 1.678, z: 0.008, turn: 1, open: 0.85 },
      [0.009, 0.031, 0.018],
      head(PART.head, ZONE.skin),
      near ? 7 : 4,
      near ? 5 : 3,
    );
    if (!near) continue;
    skin.egg(
      { x: side * 0.0315, y: 1.6835, z: -0.0815, turn: 1 },
      [0.0125, 0.0062, 0.006],
      head(PART.head, ZONE.dark),
      6,
      4,
    );
    skin.egg(
      { x: side * 0.033, y: 1.7035, z: -0.0865, turn: 1 },
      [0.019, 0.0036, 0.007],
      head(PART.head, ZONE.hair),
      6,
      3,
    );
  }
  if (near)
    skin.egg(
      { x: 0, y: 1.6115, z: -0.0915, turn: 1 },
      [0.021, 0.0045, 0.0062],
      head(PART.head, ZONE.lips),
      8,
      3,
    );

  /** The row of the head where hair begins: high over the forehead, down in front of the ears and around them, and low at the neck. */
  const LINE = [
    [0, 10.7],
    [0.5, 10.6],
    [0.85, 10.1],
    [1.1, 8.8],
    [1.3, 7],
    [1.5, 8],
    [1.75, 7.6],
    [2, 5.4],
    [2.5, 4],
    [Math.PI, 3.6],
  ] as const;
  const steps = near ? [0, 0.08, 0.3, 0.55, 0.78, 0.92, 1] : [0, 0.3, 0.7, 1],
    around = near
      ? both([0.3, 0.6, 0.9, 1.15, 1.35, 1.55, 1.8, 2.1, 2.6])
      : columns,
    turned = (a: number) => Math.min(a, 2 * Math.PI - a);
  skin.cover(
    steps.map((k) =>
      around.map((a) => {
        const first = read(LINE, turned(a))[1],
          thick =
            0.003 +
            0.015 * smooth(0, 0.35, k) +
            0.009 * Math.max(0, Math.cos(a)) * smooth(0.1, 0.4, k);
        return onHead(lerp(first, 15, k ** 0.9), a, thick);
      }),
    ),
    (r) => ({
      part: PART.hair,
      zone: ZONE.hair,
      loose: [
        0.034 * smooth(0, 0.3, steps[r]),
        0.034 * smooth(0, 0.3, steps[r + 1]),
      ],
    }),
  );
  // Long hair falls over the back of the neck, open in front.
  const falls = [
      [1.735, 0.084, 0.114],
      [1.67, 0.09, 0.12],
      [1.6, 0.086, 0.112],
      [1.53, 0.09, 0.108],
      [1.47, 0.1, 0.12],
      [1.41, 0.094, 0.134],
    ].filter((_, i) => near || i % 2 === 1 || i === 0),
    arc = near
      ? [1.25, 1.55, 1.95, 2.4, 2.8, 3.14, 3.48, 3.88, 4.33, 4.73, 5.03]
      : [1.3, 2.1, 3.14, 4.18, 4.98];
  skin.cover(
    falls.map(([y, wide, back], r) =>
      arc.map((a) => {
        const [x, z] = oval(a, wide, 0.06, back, 0.95),
          ends = r === falls.length - 1;
        return {
          x,
          y: y + (ends ? 0.03 * Math.cos(a) ** 2 - 0.02 : 0),
          z,
          turn: smooth(1.4, 1.62, y),
          open: 0.9,
        };
      }),
    ),
    head(PART.long, ZONE.hair),
    { closed: false, inner: { x: 0, y: 1.58, z: 0 } },
  );
  const tail = [
    [1.738, 0.1, 0.014],
    [1.732, 0.126, 0.024],
    [1.695, 0.15, 0.032],
    [1.625, 0.156, 0.034],
    [1.545, 0.15, 0.029],
    [1.49, 0.143, 0.018],
    [1.468, 0.14, 0],
  ];
  skin.cover(
    tail.map(([y, z, r]) =>
      Array.from({ length: near ? 7 : 4 }, (_, i) => {
        const a = (i / (near ? 7 : 4)) * 2 * Math.PI;
        return {
          x: Math.sin(a) * r,
          y: y + Math.cos(a) * r * 0.35,
          z: z - Math.cos(a) * r,
          turn: 1,
        };
      }),
    ),
    head(PART.pony, ZONE.hair),
  );
  skin.egg(
    { x: 0, y: 1.772, z: 0.082, turn: 1 },
    [0.04, 0.036, 0.036],
    head(PART.bun, ZONE.hair),
    near ? 9 : 5,
    near ? 6 : 3,
  );

  // A cap or a straw hat: the same crown, and either a visor or a brim.
  const crown = near ? [9.9, 10.1, 11.2, 12.6, 13.8, 15] : [10, 12, 15];
  skin.cover(
    crown.map((r, i) => columns.map((a) => onHead(r, a, i ? 0.03 : 0.022))),
    head(PART.hat, ZONE.hat, 0),
  );
  const visor = near ? [-1, -0.66, -0.33, 0, 0.33, 0.66, 1] : [-0.95, 0, 0.95];
  skin.cover(
    [0, 1].map((out) =>
      visor.map((a) => ({
        x: Math.sin(a) * lerp(0.094, 0.1, out),
        y: 1.726 - 0.012 * out - 0.022 * Math.abs(Math.sin(a)) ** 2 * out,
        z:
          -Math.cos(a) * lerp(0.114, 0.13, out) -
          out * 0.058 * Math.cos(a * 1.4),
        turn: 1,
      })),
    ),
    head(PART.visor, ZONE.hat),
    { closed: false, inner: { x: 0, y: 1.6, z: -0.13 } },
  );
  skin.cover(
    (near ? [0, 0.5, 1] : [0, 1]).map((out) =>
      columns.map((a) => {
        const [x, z] = oval(
          a,
          lerp(0.094, 0.19, out),
          lerp(0.112, 0.205, out),
          lerp(0.122, 0.205, out),
          1,
        );
        return {
          x,
          y: 1.728 - 0.012 * Math.sin(out * 2.6) + 0.01 * Math.cos(2 * a) * out,
          z,
          turn: 1,
        };
      }),
    ),
    head(PART.brim, ZONE.hat),
    { inner: { x: 0, y: 1.6, z: 0 } },
  );

  const lens = near
    ? [-1.35, -1.1, -0.75, -0.42, -0.14, 0, 0.14, 0.42, 0.75, 1.1, 1.35]
    : [-1.3, -0.6, 0, 0.6, 1.3];
  skin.cover(
    [0, 1].map((up) =>
      lens.map((a) => {
        const s = onHead(8.05, a, 0.006),
          slim = smooth(0.75, 1.25, Math.abs(a)),
          nose = near ? Math.exp(-((a / 0.16) ** 2)) : 0;
        return {
          ...s,
          y: up
            ? lerp(1.699, 1.692, slim)
            : lerp(lerp(1.667, 1.69, nose), 1.685, slim),
          z: s.z - 0.006 * (1 - slim),
        };
      }),
    ),
    head(PART.glasses, ZONE.dark),
    { closed: false, inner: { x: 0, y: 1.68, z: 0 } },
  );
}
