/** Everyone in the picture: one jointed figure, drawn many times in one batch with its own pose and clothes. */
import { MADE, ON } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { PLACED } from "../draw/uses";
import type { View } from "../draw/view";
import { Shape, clamp, join, type Mesh } from "./kit";
import * as THREE from "./math";

/** Joint slots, in radians. Arms and legs swing forward for positive angles; `out` lifts an arm sideways. */
export const J = {
  armL: 0,
  outL: 1,
  elbowL: 2,
  lean: 3,
  armR: 4,
  outR: 5,
  elbowR: 6,
  turn: 7,
  hipL: 8,
  kneeL: 9,
  hipR: 10,
  kneeR: 11,
} as const;

export interface Person {
  /** What the person rides on, if anything. */
  on?: THREE.Carrier;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  size: number;
  joints: Float32Array;
  look: Uint32Array;
  hidden: boolean;
  /** Moves in every picture, even where nobody sees it. */
  always?: boolean;
  /** Seconds left of waving at the pointer, and whether it is still close. */
  hello?: number;
  met?: boolean;
  act?: (p: Person, t: number, dt: number) => void;
}

const SKIN = [
  0xf0c8a4, 0xe3b088, 0xf6d3b3, 0xc98f62, 0x8d5a3a, 0xdda57a, 0x6b4530,
];
const TOPS = [
  0xffffff, 0xe4573d, 0x2f6fb3, 0xf2b632, 0x3b9c8f, 0xf08a7b, 0x20364f,
  0x8fc1e3, 0xd9486a, 0xf7efe0, 0x6aa84f, 0xef7d32,
];
const BOTTOMS = [
  0xc9b48c, 0x23395b, 0x4a6b8a, 0xf2f2ee, 0xd8604a, 0x5d6b57, 0x2c2f36,
  0x3f8f9b,
];
const HAIR = [
  0x3a2618, 0x191412, 0xb98a4b, 0x7a4a26, 0xd9b877, 0x8c8a86, 0x91431f,
];
export const VEST = { none: 0, red: 1, blue: 2, lime: 3, orange: 4 } as const;
export const HAT = { none: 0, white: 1, navy: 2, straw: 3, red: 4 } as const;

export interface Look {
  skin?: number;
  top?: number;
  bottom?: number;
  hair?: number;
  vest?: number;
  hat?: number;
  dress?: boolean;
  bare?: boolean;
  barefoot?: boolean;
}

/** Colors packed as bytes: red, green, blue, and a small flag. */
const pack = (hex: number, flag: number) =>
  ((hex >> 16) & 255) |
  (((hex >> 8) & 255) << 8) |
  ((hex & 255) << 16) |
  (flag << 24);

export function dress(random: () => number, look: Look = {}): Uint32Array {
  const pick = (list: number[]) => list[Math.floor(random() * list.length)];
  const skin = look.skin ?? pick(SKIN),
    top = look.bare ? skin : (look.top ?? pick(TOPS));
  return new Uint32Array([
    pack(skin, look.barefoot ? 1 : 0),
    pack(top, look.vest ?? VEST.none),
    pack(look.dress ? top : (look.bottom ?? pick(BOTTOMS)), look.dress ? 1 : 0),
    pack(
      look.hair ?? pick(HAIR),
      look.hat ?? (random() < 0.28 ? 1 + Math.floor(random() * 4) : HAT.none),
    ),
  ]);
}

export function person(
  random: () => number,
  more: Partial<Person> & { wear?: Look } = {},
): Person {
  const { wear, ...rest } = more;
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    size: 0.94 + random() * 0.12,
    joints: new Float32Array(12),
    look: dress(random, wear),
    hidden: false,
    ...rest,
  };
}

// ---- Poses

/** All joints at once, in the order of J. A list of numbers would leave behind something to clean up for every person in every picture. */
export function pose(
  { joints: j }: Person,
  armL: number,
  outL: number,
  elbowL: number,
  lean: number,
  armR: number,
  outR: number,
  elbowR: number,
  turn: number,
  hipL: number,
  kneeL: number,
  hipR: number,
  kneeR: number,
) {
  j[0] = armL;
  j[1] = outL;
  j[2] = elbowL;
  j[3] = lean;
  j[4] = armR;
  j[5] = outR;
  j[6] = elbowR;
  j[7] = turn;
  j[8] = hipL;
  j[9] = kneeL;
  j[10] = hipR;
  j[11] = kneeR;
}

export function stand(p: Person, t = 0, seed = 0) {
  const s = Math.sin(t * 0.9 + seed) * 0.03,
    turn = Math.sin(t * 0.31 + seed * 3) * 0.5;
  pose(
    p,
    0.06 + s,
    0.1,
    0.18,
    0,
    0.06 - s,
    0.1,
    0.18,
    turn,
    0.02,
    0.04,
    -0.02,
    0.04,
  );
}
/** `phase` advances by one full turn every two steps. `run` goes from a stroll (0) to a sprint (1). */
export function stride(p: Person, phase: number, run = 0) {
  const s = Math.sin(phase),
    c = Math.cos(phase),
    hip = 0.42 + run * 0.5,
    knee = 0.6 + run * 0.95,
    arm = s * (0.38 + run * 0.75),
    elbow = 0.22 + run * 1.2,
    bend = 0.1 + run * 0.25;
  pose(
    p,
    -arm,
    0.08,
    elbow,
    0.03 + run * 0.2,
    arm,
    0.08,
    elbow,
    0,
    s * hip + run * 0.22,
    bend + Math.max(0, c) * knee,
    -s * hip + run * 0.22,
    bend + Math.max(0, -c) * knee,
  );
}
export function sit(p: Person, knees = 1.45, back = 0.12) {
  pose(p, 0.5, 0.12, 0.75, -back, 0.45, 0.12, 0.8, 0, 1.5, knees, 1.46, knees);
}
export function wave({ joints: j }: Person, t: number, both = false) {
  j[J.armR] = 0.1;
  j[J.outR] = 2.5 + Math.sin(t * 9) * 0.28;
  j[J.elbowR] = 0.25;
  if (!both) return;
  j[J.armL] = 0.1;
  j[J.outL] = 2.5 + Math.sin(t * 9 + 1) * 0.28;
  j[J.elbowL] = 0.25;
}
/** Raise an arm to the pointer and lower it again, on top of whatever the person is doing. */
function greet(p: Person, t: number) {
  const k = Math.min(1, (HELLO - p.hello!) * 5, p.hello! * 3),
    at = p.joints,
    to = [0.1, 2.5 + Math.sin(t * 10) * 0.3, 0.25];
  for (let i = 0; i < 3; i++) at[J.armR + i] += (to[i] - at[J.armR + i]) * k;
}
const HELLO = 2.2;
/** Hands on a wheel. */
export function steer({ joints: j }: Person) {
  j[J.armL] = 0.95;
  j[J.outL] = j[J.outR] = 0.1;
  j[J.elbowL] = 0.55;
  j[J.armR] = 1;
  j[J.elbowR] = 0.5;
}

const UPPER = 0.282,
  FORE = 0.33,
  held = new THREE.Vector3(),
  way = new THREE.Quaternion(),
  turned = new THREE.Euler();

/** Put a hand (left -1, right 1) on a point given in the same frame as the person's own place. Call after the pose is set. */
export function hold(p: Person, side: -1 | 1, x: number, y: number, z: number) {
  held
    .set(x - p.x, y - p.y, z - p.z)
    .applyQuaternion(
      way.setFromEuler(turned.set(p.pitch, p.yaw, p.roll, "YXZ")).invert(),
    )
    .divideScalar(p.size);
  // Undo the lean at the hips, then measure from the shoulder.
  const lean = p.joints[J.lean],
    c = Math.cos(lean),
    s = Math.sin(lean),
    hy = held.y - 0.95,
    dx = held.x - side * 0.19,
    dy = hy * c - held.z * s + 0.95 - 1.42,
    dz = hy * s + held.z * c;
  const far = Math.min(
      UPPER + FORE - 1e-3,
      Math.max(0.12, Math.hypot(dx, dy, dz)),
    ),
    k = far / (Math.hypot(dx, dy, dz) || 1);
  const elbow = Math.acos(
      clamp(
        (far * far - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE),
        -1,
        1,
      ),
    ),
    bend = Math.atan2(FORE * Math.sin(elbow), UPPER + FORE * Math.cos(elbow)),
    down = far * Math.cos(bend);
  const out = Math.asin(clamp((dx * k) / down, -1, 1)),
    at = side < 0 ? J.armL : J.armR;
  p.joints[at] =
    Math.atan2(dz, dy) -
    Math.atan2(-far * Math.sin(bend), -down * Math.cos(out));
  p.joints[at + 1] = out * side;
  p.joints[at + 2] = elbow;
}

// ---- Drawing

const SLOT = {
  skin: 0,
  top: 1,
  bottom: 2,
  hair: 3,
  shoe: 4,
  vest: 5,
  hat: 6,
} as const;
const PART = {
  torso: 0,
  head: 1,
  armL: 2,
  foreL: 3,
  armR: 4,
  foreR: 5,
  thighL: 6,
  shinL: 7,
  thighR: 8,
  shinR: 9,
  vest: 10,
  hat: 11,
  skirt: 12,
} as const;

/** One person, standing up. The paint's red byte holds the slot of clothes that colors a triangle, and its green byte the part of the body that carries it along. */
export function figure(fine: boolean): Mesh {
  const parts: Mesh[] = [],
    n = fine ? 8 : 5,
    limb = fine ? 6 : 3;
  let now = 0;
  const part = (id: number, draw: (s: Shape) => void) => {
    const s = new Shape(0.2);
    now = id;
    draw(s);
    parts.push(s.mesh(MADE.person));
  };
  const slot = (id: number) => (id << 16) | (now << 8);
  const rings = (s: Shape, list: number[][], id: number) => {
    s.skin(
      list.map(([y, w, d]) =>
        Array.from({ length: n }, (_, k) => {
          const a = (-k / n) * Math.PI * 2;
          return [Math.cos(a) * w, y, Math.sin(a) * d] as const;
        }),
      ),
      slot(id),
      true,
    );
  };
  part(PART.torso, (s) => {
    rings(
      s,
      fine
        ? [
            [0.84, 0.13, 0.09],
            [0.9, 0.165, 0.115],
            [1.02, 0.15, 0.1],
          ]
        : [
            [0.84, 0.14, 0.1],
            [1.02, 0.15, 0.1],
          ],
      SLOT.bottom,
    );
    rings(
      s,
      fine
        ? [
            [1.0, 0.15, 0.1],
            [1.14, 0.152, 0.105],
            [1.31, 0.185, 0.12],
            [1.42, 0.18, 0.1],
            [1.49, 0.06, 0.055],
          ]
        : [
            [1.0, 0.15, 0.1],
            [1.34, 0.185, 0.12],
            [1.48, 0.07, 0.06],
          ],
      SLOT.top,
    );
    s.tube(
      [
        [0, 1.44, 0],
        [0, 1.58, -0.01],
      ],
      0.045,
      slot(SLOT.skin),
      limb,
      false,
    );
  });
  part(PART.head, (s) => {
    s.ball(
      [0, 1.645, -0.012],
      [0.082, 0.112, 0.098],
      slot(SLOT.skin),
      n,
      fine ? 6 : 3,
    );
    s.ball(
      [0, 1.668, 0.012],
      [0.094, 0.108, 0.104],
      slot(SLOT.hair),
      n,
      fine ? 4 : 2,
      0,
      1.72,
    );
  });
  for (const [side, upper, lower] of [
    [-1, PART.armL, PART.foreL],
    [1, PART.armR, PART.foreR],
  ] as const) {
    part(upper, (s) => {
      if (fine)
        s.ball(
          [side * 0.178, 1.415, 0],
          [0.066, 0.062, 0.062],
          slot(SLOT.top),
          7,
          5,
        );
      s.tube(
        [
          [side * 0.186, 1.42, 0],
          [side * 0.212, 1.28, 0],
        ],
        (t) => 0.056 - t * 0.004,
        slot(SLOT.top),
        limb,
        fine,
      );
      s.tube(
        [
          [side * 0.213, 1.29, 0],
          [side * 0.225, 1.12, 0],
        ],
        0.037,
        slot(SLOT.skin),
        limb,
        false,
      );
    });
    part(lower, (s) => {
      s.tube(
        [
          [side * 0.225, 1.15, 0],
          [side * 0.23, 0.87, -0.01],
        ],
        (t) => 0.037 - t * 0.011,
        slot(SLOT.skin),
        limb,
        false,
      );
      if (fine)
        s.ball(
          [side * 0.23, 0.83, -0.015],
          [0.026, 0.05, 0.038],
          slot(SLOT.skin),
          5,
          3,
        );
    });
  }
  for (const [side, upper, lower] of [
    [-1, PART.thighL, PART.shinL],
    [1, PART.thighR, PART.shinR],
  ] as const) {
    part(upper, (s) => {
      s.tube(
        [
          [side * 0.085, 0.93, 0],
          [side * 0.09, 0.64, 0],
        ],
        (t) => 0.098 - t * 0.008,
        slot(SLOT.bottom),
        limb,
        fine,
      );
      s.tube(
        [
          [side * 0.09, 0.68, 0],
          [side * 0.09, 0.45, 0],
        ],
        (t) => 0.068 - t * 0.014,
        slot(SLOT.skin),
        limb,
        false,
      );
    });
    part(lower, (s) => {
      s.tube(
        [
          [side * 0.09, 0.5, 0],
          [side * 0.09, 0.3, 0.008],
          [side * 0.09, 0.06, 0],
        ],
        (t) => 0.054 - t * 0.02,
        slot(SLOT.skin),
        limb,
        false,
      );
      s.box([side * 0.09, 0.035, -0.045], [0.078, 0.07, 0.23], slot(SLOT.shoe));
    });
  }
  part(PART.vest, (s) =>
    rings(
      s,
      [
        [1.0, 0.18, 0.13],
        [1.06, 0.19, 0.145],
        [1.34, 0.205, 0.15],
        [1.45, 0.15, 0.115],
      ],
      SLOT.vest,
    ),
  );
  part(PART.hat, (s) => {
    s.ball(
      [0, 1.69, 0.004],
      [0.1, 0.095, 0.11],
      slot(SLOT.hat),
      n,
      fine ? 3 : 2,
      0,
      1.6,
    );
    if (fine)
      s.ball([0, 1.69, -0.045], [0.125, 0.012, 0.165], slot(SLOT.hat), n, 2);
  });
  part(PART.skirt, (s) =>
    rings(
      s,
      [
        [0.5, 0.25, 0.22],
        [0.98, 0.155, 0.11],
      ],
      SLOT.bottom,
    ),
  );
  return join(...parts);
}

/** Numbers that place, pose and dress one person: three rows, the joints from JOINTS on, and the colors from LOOK on. */
const SPAN = PLACED / 4,
  JOINTS = 12,
  LOOK = 24,
  NEAR = 0,
  FAR = 1;

/** Most people are out of sight, and move only in one of this many pictures. By the time they come into view they are where they should be. */
const REST = 8;

export class Crowd {
  readonly people: Person[] = [];
  /** Which of those who rest move now, or everyone. */
  private turn = -1;
  private readonly batches: { solid: Solid; places: Live; n: number }[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  /** `figures` are the same person twice: for close up, and with fewer triangles. */
  constructor(
    painter: Painter,
    figures: readonly [near: Mesh, far: Mesh],
    private readonly capacity: number,
  ) {
    this.batches = figures.map((figure, i) => {
      const places = painter.live(capacity * PLACED);
      return {
        solid: painter.add(
          figure,
          i === NEAR ? ON.screen | ON.shadow : ON.screen,
          { places },
        ),
        places,
        n: 0,
      };
    });
  }

  add(...people: Person[]) {
    this.people.push(...people);
    return people[0];
  }

  /** Move everyone, then draw only those in view and large enough to see. People close to the pointer (a place on screen from -1 to 1) wave at it. */
  update(
    t: number,
    dt: number,
    camera: THREE.Camera,
    view: View,
    pixelsPerMetreAtOne: number,
    pointer: { x: number; y: number } | null = null,
    height = 800,
  ) {
    for (const b of this.batches) b.n = 0;
    const { m, q, e, v, s, at, people, turn } = this,
      eye = camera.position;
    this.turn = (turn + 1) % REST;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      v.set(p.x, p.y, p.z);
      if (p.on) v.applyMatrix4(p.on.matrixWorld);
      const near =
        pixelsPerMetreAtOne / v.distanceTo(eye) > 1.2 &&
        view.sees(v.x, v.y + 0.8, v.z, 4);
      if (near || p.always || turn < 0 || i % REST === turn) p.act?.(p, t, dt);
      if (p.hidden || !near) continue;
      if (p.hello) {
        p.hello = Math.max(0, p.hello - dt);
        if (p.act) greet(p, t);
      }
      m.compose(
        v.set(p.x, p.y, p.z),
        q.setFromEuler(e.set(p.pitch, p.yaw, p.roll, "YXZ")),
        s.setScalar(p.size),
      );
      if (p.on) m.premultiply(p.on.matrixWorld);
      const a = m.elements;
      at.set(a[12], a[13] + 0.8, a[14]);
      const distance = at.distanceTo(eye),
        tall = pixelsPerMetreAtOne / distance;
      if (tall < 1.3 || !view.sees(at.x, at.y, at.z, 1.3)) continue;
      if (pointer && tall > 5) {
        camera.see(v.copy(at));
        const reach = (2 * Math.max(24, tall)) / height,
          close =
            Math.hypot((v.x - pointer.x) * camera.aspect, v.y - pointer.y) <
            reach;
        if (close && !p.met && !p.hello) p.hello = HELLO;
        p.met = close;
      } else p.met = false;
      const b = this.batches[tall > 26 ? NEAR : FAR],
        o = b.n * SPAN,
        d = b.places.floats;
      if (b.n >= this.capacity) continue;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) d[o + 4 * r + c] = a[4 * c + r];
      d.set(p.joints, o + JOINTS);
      b.places.words.set(p.look, o + LOOK);
      b.n++;
    }
    for (const b of this.batches) {
      b.solid.copies = b.n;
      b.places.send(0, b.n * PLACED);
    }
  }

  get shown() {
    return this.batches.reduce((n, b) => n + b.n, 0);
  }
}
