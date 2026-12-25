/** Everyone in the picture: one jointed figure, drawn many times in one batch with its own pose and clothes. */
import { ON, PART, WORN, ZONE } from "../draw/codes";
import type { Live, Painter, Solid } from "../draw/painter";
import { PLACED } from "../draw/uses";
import type { View } from "../draw/view";
import { DETAIL, DETAILS, clamp, mulberry, type Mesh } from "./kit";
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
  /** From 0 to 1, chooses how somebody likes to stand and sit. */
  habit: number;
  hidden: boolean;
  /** Where it is on what it rides on, kept from the last time it moved. */
  place?: THREE.Matrix4;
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
  0x3a2618, 0x191412, 0xb98a4b, 0x7a4a26, 0xd9b877, 0xa39a8c, 0x91431f,
];
export const VEST = { none: 0, red: 1, blue: 2, lime: 3, orange: 4 } as const;
export const HAT = { none: 0, white: 1, navy: 2, straw: 3, red: 4 } as const;

/** What somebody looks like. Whatever is left out is chosen by chance. */
export interface Look {
  skin?: number;
  top?: number;
  bottom?: number;
  hair?: number;
  vest?: number;
  hat?: number;
  /** Has a woman's body, which children don't. */
  woman?: boolean;
  dress?: boolean;
  /** Dressed for swimming. */
  bare?: boolean;
  barefoot?: boolean;
  glasses?: boolean;
  stripes?: boolean;
}

/** How far down a top goes: only around the chest, down to the hips, and from there over the shoulders, the upper arms and the forearms. */
const TOP = { bikini: 1, suit: 2, tank: 3, shirt: 4, long: 5 } as const;
/** The same for what is worn on the legs. */
const LEGS = { none: 0, shorts: 1, trousers: 2 } as const;
const bit = (n: number) => 1 << n,
  worn = (part: number) => bit(part + WORN.part);

/** Colors as bytes: red, green and blue of the skin, the top, the bottom and the hair. The fourth byte of each holds a quarter of all that the person has on. */
export function dress(
  random: () => number,
  look: Look = {},
  child = false,
): Uint32Array {
  // The rest is chosen by chances of its own, so more choices here don't move anything else on the shore.
  let seed = 7;
  const draw = () => {
      const r = random();
      seed = (Math.imul(seed, 31) + r * 2 ** 32) >>> 0;
      return r;
    },
    pick = (list: number[]) => list[Math.floor(draw() * list.length)],
    skin = look.skin ?? pick(SKIN),
    top = look.bare ? -1 : (look.top ?? pick(TOPS)),
    bottom = look.dress ? top : (look.bottom ?? pick(BOTTOMS)),
    hair = look.hair ?? pick(HAIR),
    hat = look.hat ?? (draw() < 0.28 ? 1 + Math.floor(draw() * 4) : HAT.none);
  const own = mulberry(seed),
    chance = (share: number) => own() < share,
    {
      woman = chance(0.5) || !!look.dress,
      vest = VEST.none,
      glasses = !look.barefoot && !child && chance(0.35),
    } = look,
    color = top < 0 ? TOPS[1 + Math.floor(own() * (TOPS.length - 1))] : top,
    // Men swim without a top.
    down = look.bare
      ? woman
        ? chance(0.6) && !child
          ? TOP.bikini
          : TOP.suit
        : 0
      : look.dress
        ? TOP.tank
        : chance(0.24)
          ? TOP.tank
          : chance(0.24)
            ? TOP.long
            : TOP.shirt,
    skirt =
      look.dress || (woman && !look.bare && !look.barefoot && chance(0.12)),
    legs =
      skirt || (woman && look.bare)
        ? LEGS.none
        : look.bare || look.barefoot || chance(0.68)
          ? LEGS.shorts
          : LEGS.trousers,
    curls = chance(0.13),
    cut = woman
      ? chance(0.52)
        ? PART.long
        : chance(0.55) || hat
          ? PART.pony
          : chance(0.75)
            ? PART.bun
            : 0
      : 0;
  let on = bit(ZONE.hip);
  for (let zone = ZONE.chest; zone < ZONE.chest + down; zone++) on |= bit(zone);
  for (let zone = ZONE.thigh; zone < ZONE.thigh + legs; zone++) on |= bit(zone);
  if (!look.barefoot) on |= bit(ZONE.foot);
  if (skirt) on |= worn(PART.skirt);
  else if (down >= TOP.shirt && chance(0.6)) on |= worn(PART.tail);
  if (down >= TOP.shirt && (look.stripes ?? chance(0.2)))
    on |= bit(WORN.stripes);
  if (vest) on |= worn(PART.vest) | ((vest - 1) << WORN.vest);
  // Some men have no hair to speak of.
  if (woman || !chance(0.09)) on |= worn(PART.hair);
  if (cut) on |= worn(cut);
  if (hat)
    on |=
      bit(ZONE.crown) |
      worn(PART.hat) |
      worn(hat === HAT.straw ? PART.brim : PART.visor) |
      ((hat - 1) << WORN.hat);
  else if (curls && !cut) on |= bit(ZONE.hair);
  if (glasses) on |= worn(PART.glasses);
  if (woman && !child) on |= bit(WORN.woman);
  const pack = (hex: number, quarter: number) =>
    ((hex >> 16) & 255) |
    (((hex >> 8) & 255) << 8) |
    ((hex & 255) << 16) |
    (((on >> (8 * quarter)) & 255) << 24);
  return new Uint32Array([
    pack(skin, 0),
    pack(color, 1),
    pack(look.bare && woman ? color : bottom, 2),
    pack(hair, 3),
  ]);
}

export function person(
  random: () => number,
  more: Partial<Person> & { wear?: Look } = {},
): Person {
  const { wear, ...rest } = more,
    // One is always thrown, or a given size would change everybody after this one.
    usual = 0.94 + random() * 0.12,
    size = rest.size ?? usual,
    look = dress(random, wear, size < GROWN);
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    size,
    joints: new Float32Array(12),
    look,
    habit: mulberry(look[0] ^ look[1] ^ look[3])(),
    hidden: false,
    ...rest,
  };
}
/** Everyone smaller than this is a child. */
const GROWN = 0.8;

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

/** Where people like to keep their hands: how far forward or back somebody leans with it, the joints of both arms, and how many out of all do so. */
interface Habit {
  lean: number;
  arms: Float32Array;
  share: number;
}
type Spot = readonly [x: number, y: number, z: number];
const habit = (share: number, lean: number, left: Spot, right: Spot): Habit => {
  const p = {
    ...{ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, size: 1 },
    joints: new Float32Array(12),
  };
  p.joints[J.lean] = lean;
  hold(p, -1, ...left);
  hold(p, 1, ...right);
  return { share, lean, arms: p.joints };
};
/** The habits are worked out when the first person needs one. */
let habits: { standing: Habit[]; sitting: Habit[] } | null = null;
const known = () =>
  (habits ??= {
    standing: [
      habit(0.34, 0, [-0.25, 0.83, -0.08], [0.24, 0.83, -0.02]), // hanging
      habit(0.16, 0.02, [-0.19, 0.95, -0.09], [0.19, 0.95, -0.09]), // in the pockets
      habit(0.14, -0.03, [-0.175, 1.02, -0.05], [0.175, 1.02, -0.05]), // on the hips
      habit(0.16, 0, [0.1, 1.17, -0.18], [-0.11, 1.21, -0.21]), // folded
      habit(0.2, 0, [-0.24, 0.83, -0.05], [0.17, 1.13, -0.27]), // around a drink
    ],
    // Measured from the soles of someone standing, so the seat is at 0.82.
    sitting: [
      habit(0.38, -0.1, [-0.11, 1.0, -0.33], [0.11, 1.0, -0.3]), // on the thighs
      habit(0.2, -0.12, [-0.05, 1.01, -0.22], [0.05, 1.03, -0.24]), // in the lap
      habit(0.14, 0.42, [-0.07, 1.01, -0.43], [0.06, 1.03, -0.45]), // elbows on the knees
      habit(0.16, -0.12, [-0.12, 1.0, -0.3], [0.17, 1.14, -0.32]), // around a drink
      habit(0.12, -0.05, [-0.11, 1.0, -0.38], [0.04, 1.01, -0.26]), // one on a knee
    ],
  });
function choose(list: Habit[], at: number) {
  for (const h of list) if ((at -= h.share) < 0) return h;
  return list[0];
}

export function stand(p: Person, t = 0, seed = 0) {
  const s = Math.sin(t * 0.9 + seed) * 0.03,
    turn = Math.sin(t * 0.31 + seed * 3) * 0.5,
    { lean, arms } = choose(known().standing, p.habit),
    // Most people rest on one leg.
    rest = 0.26 * Math.abs(((p.habit * 7) % 1) - 0.5),
    left = (p.habit * 13) % 1 < 0.5;
  pose(
    p,
    arms[0] + s,
    arms[1],
    arms[2],
    lean,
    arms[4] - s,
    arms[5],
    arms[6],
    turn,
    0.02 + (left ? rest : 0),
    0.04 + (left ? 2 * rest : 0),
    -0.02 + (left ? 0 : rest),
    0.04 + (left ? 0 : 2 * rest),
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
  const { lean, arms } = choose(known().sitting, p.habit),
    // Whoever leans on something doesn't bend forward.
    bent = back > 0.2 ? Math.min(lean, 0) + 0.1 - back : lean,
    // The hands stay where they were.
    over = bent - lean,
    out = 0.3 * (((p.habit * 11) % 1) - 0.5) * (1 - Math.abs(knees - 1.35));
  pose(
    p,
    arms[0] - over * 0.8,
    arms[1],
    arms[2],
    bent,
    arms[4] - over * 0.8,
    arms[5],
    arms[6],
    0,
    1.5,
    knees - Math.max(0, out),
    1.46,
    knees + Math.min(0, out),
  );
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
export function hold(
  p: Pick<
    Person,
    "x" | "y" | "z" | "yaw" | "pitch" | "roll" | "size" | "joints"
  >,
  side: -1 | 1,
  x: number,
  y: number,
  z: number,
) {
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

/** Numbers that place, pose and dress one person: three rows, the joints from JOINTS on, and the colors from LOOK on. */
const SPAN = PLACED / 4,
  JOINTS = 12,
  LOOK = 24;
/** From how many pixels for each metre on people are drawn with the next amount of DETAIL, and how many of them at once. Below LEAST nobody could be seen. */
const FROM = [0, 6, 26, 92],
  ROOM = [900, 500, 160, 28],
  LEAST = 1.3,
  /** Whoever is smaller, in pixels for each metre, moves only in every third picture. */
  SHARP = 7;

/** Most people are out of sight, and move only in one of this many pictures. By the time they come into view they are where they should be. */
const REST = 8;

/** Everyone with the same amount of detail. */
interface Batch {
  places: Live;
  solids: Solid[];
  n: number;
}

export class Crowd {
  people: Person[] = [];
  /** Counts the pictures, to tell who moves in this one: far away not everybody has to. Everyone moves in the first. */
  private turn = -1;
  private readonly batches: Batch[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  /** `figures` are the same person with more and more detail. Whatever is missing can come later, with `fill`. */
  constructor(
    private readonly painter: Painter,
    figures: readonly Mesh[],
  ) {
    this.batches = Array.from({ length: DETAILS }, (_, i) => ({
      places: painter.live(ROOM[i] * PLACED),
      solids: [],
      n: 0,
    }));
    figures.forEach((figure, detail) => this.fill(detail, figure));
  }

  /** From now on, people who are close enough are drawn with this figure. */
  fill(detail: number, figure: Mesh) {
    const { painter, batches } = this,
      { places, solids } = batches[detail];
    solids.push(
      painter.add(
        figure,
        detail === DETAIL.usual ? ON.screen | ON.shadow : ON.screen,
        { places },
      ),
    );
    // Shadows need no faces.
    if (detail === DETAIL.usual)
      batches[DETAIL.near].solids.push(
        painter.add(figure, ON.shadow, { places: batches[DETAIL.near].places }),
      );
  }

  add(...people: Person[]) {
    this.people.push(...people);
    return people[0];
  }

  remove(gone: readonly Person[]) {
    const all = new Set(gone);
    this.people = this.people.filter((p) => !all.has(p));
  }

  /** The place for one more person of this size, or null if there is no room for anyone else. */
  private room(tall: number) {
    for (let i = DETAILS - 1; i >= 0; i--) {
      const b = this.batches[i];
      if (tall > FROM[i] && b.solids.length && b.n < ROOM[i]) return b;
    }
    return null;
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
    this.turn = (turn + 1) % (3 * REST);
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      v.set(p.x, p.y, p.z);
      if (p.on) v.applyMatrix4(p.on.matrixWorld);
      const big = pixelsPerMetreAtOne / v.distanceTo(eye),
        near = big > LEAST - 0.1 && view.sees(v.x, v.y + 0.8, v.z, 4),
        due =
          p.always ||
          turn < 0 ||
          (near && (big > SHARP || p.hello)) ||
          (i + turn) % (near ? 3 : REST) === 0;
      if (due) p.act?.(p, t, dt);
      if (p.hidden || !near) continue;
      if (p.hello) {
        p.hello = Math.max(0, p.hello - dt);
        if (p.act) greet(p, t);
      }
      if (due || !p.place)
        (p.place ??= new THREE.Matrix4()).compose(
          v.set(p.x, p.y, p.z),
          q.setFromEuler(e.set(p.pitch, p.yaw, p.roll, "YXZ")),
          s.setScalar(p.size),
        );
      if (p.on) m.multiplyMatrices(p.on.matrixWorld, p.place);
      else m.copy(p.place);
      const a = m.elements;
      at.set(a[12], a[13] + 0.8, a[14]);
      const distance = at.distanceTo(eye),
        tall = pixelsPerMetreAtOne / distance;
      if (tall < LEAST || !view.sees(at.x, at.y, at.z, 1.3)) continue;
      if (pointer && tall > 5) {
        camera.see(v.copy(at));
        const reach = (2 * Math.max(24, tall)) / height,
          close =
            Math.hypot((v.x - pointer.x) * camera.aspect, v.y - pointer.y) <
            reach;
        if (close && !p.met && !p.hello) p.hello = HELLO;
        p.met = close;
      } else p.met = false;
      const b = this.room(tall);
      if (!b) continue;
      const o = b.n++ * SPAN,
        d = b.places.floats;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) d[o + 4 * r + c] = a[4 * c + r];
      d.set(p.joints, o + JOINTS);
      b.places.words.set(p.look, o + LOOK);
    }
    for (const b of this.batches) {
      for (const x of b.solids) x.copies = b.n;
      if (b.n) b.places.send(0, b.n * PLACED);
    }
  }

  get shown() {
    return this.batches.reduce((n, b) => n + b.n, 0);
  }
}
