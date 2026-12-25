import type { BufferGeometry } from "three";
import {
  arc,
  BOTH_SIDES,
  circle,
  flattenPath,
  offsetOutline,
  roundCorners,
  roundedWall,
  Surface,
  type Placement,
  type Point,
} from "./geometry";

export const MODEL_IDS = ["github", "linkedin", "projects"] as const;
export type IdentityModelId = (typeof MODEL_IDS)[number];

/**
 * Half of each model's width, where 1 fills its media box. The square tile and
 * the die are smaller than the round coin so that all three look equally large.
 */
const HALF_WIDTH: Record<IdentityModelId, number> = {
  github: 1,
  linkedin: 0.78,
  projects: 0.67,
};

export type Finish = "ink" | "blue" | "porcelain" | "enamel";
export type ModelPart = {
  color: string;
  finish: Finish;
  geometry: BufferGeometry;
};

/** Both logos are drawn on a 24-unit grid. */
const GITHUB_MARK =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12z";
const LINKEDIN_LETTERS =
  "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM7.119 20.452H3.555V9h3.564v11.452z";
const LINKEDIN_DOT = { center: [5.337, 5.368] as Point, radius: 2.064 };

const fromGrid =
  (centerY: number) =>
  ([x, y]: Point): Point => [(x - 12) / 12, (centerY - y) / 12];

/**
 * Fills a flat face. Its marks take their own surface at the same height, with
 * the face cut to fit around them, so the colors always meet on one plane.
 */
function fillFace(
  face: Surface,
  outline: readonly Point[],
  marks: Surface,
  shapes: readonly (readonly Point[])[],
  height: number,
  place: Placement,
) {
  face.cap(outline, height, shapes, place);
  for (const shape of shapes) marks.cap(shape, height, [], place);
}

/** A coin in two colors that both run right through it, rim included. */
function buildGitHub(): ModelPart[] {
  const height = 0.21;
  const edge = 0.035;
  // The mark is a disc less the cat, whose neck runs off the lower edge.
  const cat = flattenPath(GITHUB_MARK)[0]!
    .map(fromGrid(12.297))
    .filter(([x, y]) => Math.hypot(x, y) < 1 - edge);
  const fromBottom = ([x, y]: Point) => Math.atan2(Math.abs(x), -y);
  const neck = (fromBottom(cat[0]!) + fromBottom(cat.at(-1)!)) / 2;
  const bottom = -Math.PI / 2;
  const neckSteps = 8;
  const rim = [
    ...arc(bottom - neck, bottom + neck, neckSteps),
    ...arc(bottom + neck, bottom - neck + Math.PI * 2, 96),
  ];
  const wall = roundedWall(0, height, edge);
  const top = offsetOutline(rim, -edge);

  const ink = new Surface();
  const porcelain = new Surface();
  for (const place of BOTH_SIDES) {
    porcelain.sweep(rim, wall, place, 0, neckSteps);
    porcelain.cap(
      [...top.slice(0, neckSteps + 1), ...[...cat].reverse()],
      height,
      [],
      place,
    );
    ink.sweep(rim, wall, place, neckSteps);
    ink.cap([...top.slice(neckSteps), top[0]!, ...cat], height, [], place);
  }
  return [
    { color: "#0b111b", finish: "ink", geometry: ink.toGeometry() },
    {
      color: "#fdfcf9",
      finish: "porcelain",
      geometry: porcelain.toGeometry(),
    },
  ];
}

/** A pillowed blue tile with porcelain letters level with both faces. */
function buildLinkedIn(): ModelPart[] {
  const height = 0.22;
  const edge = 0.093;
  const tile = roundCorners(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    0.22,
    16,
  );
  const letters = [
    ...flattenPath(LINKEDIN_LETTERS),
    circle(LINKEDIN_DOT.center, LINKEDIN_DOT.radius),
  ].map((outline) => outline.map(fromGrid(12)));
  const blue = new Surface();
  const porcelain = new Surface();
  for (const place of BOTH_SIDES) {
    blue.sweep(tile, roundedWall(0, height, edge), place);
    fillFace(
      blue,
      offsetOutline(tile, -edge),
      porcelain,
      letters,
      height,
      place,
    );
  }
  return [
    { color: "#0a66c2", finish: "blue", geometry: blue.toGeometry() },
    {
      color: "#fdfcf9",
      finish: "porcelain",
      geometry: porcelain.toGeometry(),
    },
  ];
}

type DieFace = {
  color: string;
  place: Placement;
  marks: readonly (readonly Point[])[];
};

const pip = (x: number, y: number) => circle([x, y], 0.175);

const bar = (width: number, height: number, y = 0): Point[] =>
  roundCorners(
    [
      [-width / 2, y - height / 2],
      [width / 2, y - height / 2],
      [width / 2, y + height / 2],
      [-width / 2, y + height / 2],
    ],
    Math.min(width, height) * 0.42,
  );

const PLUS: Point[] = roundCorners(
  (
    [
      [1, -1],
      [3.4, -1],
      [3.4, 1],
      [1, 1],
      [1, 3.4],
      [-1, 3.4],
      [-1, 1],
      [-3.4, 1],
      [-3.4, -1],
      [-1, -1],
      [-1, -3.4],
      [1, -3.4],
    ] as Point[]
  ).map(([x, y]) => [x * 0.145, y * 0.145]),
  0.05,
);

const STAR: Point[] = roundCorners(
  Array.from({ length: 8 }, (_, index): Point => {
    const angle = Math.PI / 2 + (index * Math.PI) / 4;
    const radius = index % 2 === 0 ? 0.68 : 0.25;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }),
  0.045,
);

const DIAMOND: Point[] = roundCorners(
  [
    [0, 0.58],
    [-0.47, 0],
    [0, -0.58],
    [0.47, 0],
  ],
  0.07,
);

/** Six distinct faces: the Projects die's established colors and symbols. */
export const DIE_FACES: readonly DieFace[] = [
  {
    color: "#ff7a45",
    place: ([x, y, z]) => [x, y, z],
    marks: [
      pip(-0.38, 0.38),
      pip(0.38, 0.38),
      pip(-0.38, -0.38),
      pip(0.38, -0.38),
    ],
  },
  {
    color: "#5aa9ff",
    place: ([x, y, z]) => [-z, y, x],
    marks: [bar(1, 0.21, 0.42), bar(1, 0.21), bar(1, 0.21, -0.42)],
  },
  {
    color: "#ffc93c",
    place: ([x, y, z]) => [-x, y, -z],
    marks: [PLUS],
  },
  {
    color: "#3ecf8e",
    place: ([x, y, z]) => [z, y, -x],
    marks: [DIAMOND],
  },
  {
    color: "#ff8cc6",
    place: ([x, y, z]) => [x, z, -y],
    marks: [STAR],
  },
  {
    color: "#a673ff",
    place: ([x, y, z]) => [x, -z, y],
    marks: [
      pip(-0.36, 0.46),
      pip(-0.36, 0),
      pip(-0.36, -0.46),
      pip(0.36, 0.46),
      pip(0.36, 0),
      pip(0.36, -0.46),
    ],
  },
];

/** Rounds the twelve edges and eight corners between the die's flat faces. */
function addRoundedEdges(surface: Surface, flat: number, radius: number) {
  const steps = 10;
  const angles = Array.from(
    { length: steps + 1 },
    (_, step) => (step / steps) * (Math.PI / 2),
  );
  const signs = [-1, 1] as const;
  type Vec3 = [number, number, number];

  for (const along of [0, 1, 2]) {
    const a = (along + 1) % 3;
    const b = (along + 2) % 3;
    for (const signA of signs) {
      for (const signB of signs) {
        const normalAt = (angle: number) => {
          const normal: Vec3 = [0, 0, 0];
          normal[a] = signA * Math.cos(angle);
          normal[b] = signB * Math.sin(angle);
          return normal;
        };
        const pointAt = (normal: Vec3, end: number) => {
          const point = normal.map((n) => n * radius) as Vec3;
          point[along] = end * flat;
          point[a]! += signA * flat;
          point[b]! += signB * flat;
          return point;
        };
        for (let step = 0; step < steps; step += 1) {
          const low = normalAt(angles[step]!);
          const high = normalAt(angles[step + 1]!);
          surface.quad(
            [
              pointAt(low, -1),
              pointAt(low, 1),
              pointAt(high, 1),
              pointAt(high, -1),
            ],
            [low, low, high, high],
          );
        }
      }
    }
  }

  for (const signX of signs)
    for (const signY of signs)
      for (const signZ of signs) {
        const normalAt = (around: number, up: number): Vec3 => [
          signX * Math.cos(up) * Math.cos(around),
          signY * Math.sin(up),
          signZ * Math.cos(up) * Math.sin(around),
        ];
        const pointAt = (normal: Vec3): Vec3 => [
          signX * flat + normal[0] * radius,
          signY * flat + normal[1] * radius,
          signZ * flat + normal[2] * radius,
        ];
        for (let i = 0; i < steps; i += 1)
          for (let j = 0; j < steps; j += 1) {
            const normals = [
              normalAt(angles[i]!, angles[j]!),
              normalAt(angles[i + 1]!, angles[j]!),
              normalAt(angles[i + 1]!, angles[j + 1]!),
              normalAt(angles[i]!, angles[j + 1]!),
            ];
            surface.quad(normals.map(pointAt), normals);
          }
      }
}

/** A rounded ink cube with a different colored symbol level with each face. */
function buildProjects(): ModelPart[] {
  const edge = 0.19;
  const flat = 1 - edge;
  const square: Point[] = [
    [-flat, -flat],
    [flat, -flat],
    [flat, flat],
    [-flat, flat],
  ];
  const body = new Surface();
  addRoundedEdges(body, flat, edge);
  const symbols = DIE_FACES.map(({ color, marks, place }): ModelPart => {
    const enamel = new Surface();
    fillFace(body, square, enamel, marks, 1, place);
    return { color, finish: "enamel", geometry: enamel.toGeometry() };
  });
  return [
    { color: "#0b111b", finish: "ink", geometry: body.toGeometry() },
    ...symbols,
  ];
}

const BUILDERS: Record<IdentityModelId, () => ModelPart[]> = {
  github: buildGitHub,
  linkedin: buildLinkedIn,
  projects: buildProjects,
};

export function buildModel(id: IdentityModelId): ModelPart[] {
  const parts = BUILDERS[id]();
  const size = HALF_WIDTH[id];
  for (const { geometry } of parts) geometry.scale(size, size, size);
  return parts;
}
