/** Finds good places for the boats when a visit begins: the Baja about to cross in front of the camera, and around it as much of an evening on the lake as fits into the picture. */
import { join } from "node:path";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { ReadBook } from "../../src/home/film/pack/book";
import { land, type Land, type Lineup } from "../../src/home/film/pack/lake";
import {
  OPENINGS,
  SHAPES,
  SKY,
  type Opening,
} from "../../src/home/film/openings";
import { GROUPS, fits, type GroupId } from "../../src/home/film/scene/groups";
import { clamp, mulberry } from "../../src/home/film/scene/kit";
import { SUN } from "../../src/home/film/draw/sun";
import { Camera, Vector3 } from "../../src/home/film/scene/math";
import { Director } from "../../src/home/film/scene/director";
import { Waters } from "../../src/home/film/scene/places";
import { sights } from "../../src/home/film/scene/subjects";
import {
  HEAD_START,
  MailRoute,
  makeFleet,
} from "../../src/home/film/scene/traffic";
import { FILES } from "./files";

/** How far from the camera each group looks best, in metres. Those that matter most come first. */
const BEST: [id: GroupId, from: number, to: number][] = [
  ["ski", 330, 620],
  ["cove", 280, 520],
  ["inner", 480, 900],
  ["sails", 380, 850],
  ["skier", 330, 700],
  ["outer", 850, 1700],
  ["paddlers", 140, 380],
  ["family", 420, 850],
  ["little", 420, 950],
  ["east", 330, 700],
  ["jets", 400, 900],
  ["launch", 280, 750],
  ["south", 280, 700],
  ["second", 800, 1700],
  ["woodie", 450, 1100],
  ["cousins", 450, 1000],
  ["kayaks", 150, 480],
  ["lone", 400, 900],
  ["pontoon", 330, 900],
  ["sails-2", 400, 1100],
  ["north", 330, 800],
  ["cruise", 330, 900],
  ["anglers", 160, 500],
  ["boards", 160, 500],
  ["runabout", 500, 1200],
  ["west", 350, 1000],
  ["jets-2", 450, 1100],
  ["drift-1", 200, 650],
  ["corner", 350, 1000],
  ["drift-2", 250, 800],
  ["alone-1", 160, 600],
  ["point", 400, 1100],
  ["anglers-2", 200, 700],
  ["drift-3", 300, 1000],
  ["alone-2", 200, 800],
  ["drift-4", 350, 1200],
  ["alone-3", 250, 1000],
];
/** The window that a set of boats is made for: most phones are narrower than the tall still, and most computers show less than the wide one. */
const WINDOW = { tall: 0.5, wide: 1.65 };
/** The boats have been under way for this many seconds when the still picture shows them. */
const BEFORE = Math.round(HEAD_START.reduce((sum, dt) => sum + dt)),
  /** Seconds until the Baja has left the picture, or the camera follows it. */
  WAIT = 6,
  /** How far the Baja comes in a second, and the mail boat. */
  FAST = 11.8,
  SLOW = 6.5;

/** The camera that hangs over the lake at first, in a picture `aspect` times as wide as high. `up` is half the height of its view, as a tangent. */
export function overlook({ eye, toward }: Opening, up: number, aspect: number) {
  const camera = new Camera();
  camera.position.set(...eye);
  camera.yaw = Math.atan2(eye[0] - toward[0], eye[2] - toward[1]);
  camera.pitch = -Math.atan(SKY * up);
  camera.fov = (Math.atan(up) * 360) / Math.PI;
  camera.aspect = aspect;
  camera.update(20000);
  return camera;
}

/** The best set of boats, out of many, for an opening in one shape of the picture. `side` is where the Baja comes from: -1 is left. */
function lineup(
  opening: Opening,
  shape: keyof typeof SHAPES,
  { room, round }: Pick<Land, "room" | "round">,
  seed: number,
  side: 1 | -1,
): Lineup {
  const { eye, toward } = opening,
    random = mulberry(seed * 7919 + 13),
    waters = new Waters(room),
    way = new MailRoute(round),
    [ex, , ez] = eye,
    reach = Math.hypot(ex - toward[0], ez - toward[1]),
    { up } = SHAPES[shape],
    half = Math.atan(up * WINDOW[shape]),
    camera = overlook(opening, up, WINDOW[shape]),
    { yaw: middle } = camera,
    v = new Vector3();
  way.learn(round);
  /** Where something on the water is in the picture: from -1 on the left and at the bottom to 1. */
  const seen = (x: number, z: number) => {
      camera.see(v.set(x, 1, z));
      return v.z > 1 ? null : ([v.x, v.y] as const);
    },
    /** A place in the picture's direction `turn`, from -1 to 1, and so many metres away. */
    spot = (turn: number, away: number) =>
      [
        ex - Math.sin(middle - turn * half) * away,
        ez - Math.cos(middle - turn * half) * away,
      ] as const,
    between = (a: number, b: number) => a + random() * (b - a);

  let best: Lineup | null = null,
    most = -Infinity;
  for (let tries = 0; tries < 14 || (!best && tries < 200); tries++) {
    // ---- The Baja
    let baja: Lineup["baja"] | null = null,
      score = -Infinity;
    const track: [x: number, z: number][] = [];
    for (let i = 0; i < 1500; i++) {
      // Where the still picture shows it, and where it is going.
      const [x, z] = spot(
          side * between(-0.1, 0.7),
          between(0.55, 1.25) * reach,
        ),
        [hx, hz] = spot(-side * between(0.1, 1.2), between(0.5, 1.3) * reach),
        yaw = Math.atan2(x - hx, z - hz),
        way: [number, number][] = [];
      let good = 0;
      for (let t = -BEFORE; t < WAIT + 7; t++) {
        const u = x - Math.sin(yaw) * t * FAST,
          w = z - Math.cos(yaw) * t * FAST;
        way.push([u, w]);
        if (waters.open(u, w) < 6) good -= 5;
        if (t < 0 || t > WAIT) continue;
        const at = seen(u, w);
        if (!at || Math.abs(at[0]) > 0.85 || at[1] < -0.86) good -= 2;
        // Nobody would find it where the lake glitters.
        const glitter =
          Math.atan2(ex - u, ez - w) - Math.atan2(-SUN[0], -SUN[2]);
        if (Math.abs(Math.sin(glitter / 2)) < 0.05) good -= 0.6;
      }
      const a = seen(...way[BEFORE]),
        b = seen(...way[BEFORE + WAIT]);
      if (!a || !b) continue;
      // Across the middle of the picture rather than away from it, and near enough to be seen well.
      good +=
        1.6 *
          Math.min(1, Math.abs(b[0] - a[0]) / (shape === "tall" ? 0.7 : 0.26)) -
        1.3 * Math.abs(a[0] + b[0]) -
        5 * Math.max(0, -0.28 - b[1]) -
        1.8 * Math.max(0, Math.hypot(x - ex, z - ez) / 330 - 1) -
        0.9 * Math.abs(a[1] + 0.3) +
        random() * 0.5;
      if (good > score) {
        score = good;
        baja = [...way[0], yaw];
        track.splice(0, Infinity, ...way);
      }
    }
    if (!baja || score < -4) continue;

    // ---- The mail boat, in the picture if that is possible, and never close to the Baja or in front of it
    const at = { x: 0, z: 0 };
    let mail = 0,
      value = -Infinity;
    for (let i = 0; i < 500; i++) {
      const s = random() * way.length;
      way.at(s + BEFORE * SLOW, at);
      const d = Math.hypot(at.x - ex, at.z - ez);
      if (d < 60 || d > 1500) continue;
      const p = seen(at.x, at.z);
      let good = random() * 0.4 - d / 900;
      if (p && Math.abs(p[0]) < 0.92 && p[1] > -0.8) good += 1.6;
      for (let j = 0; j < track.length; j += 2) {
        way.at(s + j * SLOW, at);
        const [x, z]: readonly [number, number] = track[j],
          b = seen(x, z),
          m = seen(at.x, at.z);
        if (Math.hypot(x - at.x, z - at.z) < 75) good -= 3;
        if (
          b &&
          m &&
          Math.hypot(at.x - ex, at.z - ez) < Math.hypot(x - ex, z - ez) + 12 &&
          Math.abs(b[0] - m[0]) * half * d < 40
        )
          good -= 1;
      }
      if (good > value) {
        value = good;
        mail = s;
      }
    }
    score += clamp(value, -2, 2);

    // ---- All the others, one after the other
    const homes = new Array<number>(GROUPS.length * 2).fill(0),
      taken: [x: number, z: number, away: number][] = [],
      marks = [track[BEFORE], track[BEFORE + 3]].flatMap((p) => {
        const at = seen(...p);
        return at ? [at] : [];
      });
    for (const [id, from, to] of BEST) {
      const n = GROUPS.findIndex((g) => g.id === id),
        kind = GROUPS[n],
        // In a narrow bay the Baja may need more room to turn around.
        clear = kind.wide + 42 + 2 * Math.max(0, tries - 14);
      let place: readonly [number, number] | null = null,
        worth = -Infinity,
        mark: readonly [number, number] | null = null;
      /** First where it looks best, then anywhere near, and in the end anywhere on the lake. */
      const guess = (i: number, found: boolean) =>
        i < 500
          ? spot(between(-0.92, 0.92), between(from * 0.8, to * 1.25))
          : i < 640 || found
            ? spot(between(-6, 6), between(200, 1300))
            : ([between(-3300, 8600), between(-2300, 3300)] as const);
      for (let i = 0; i < 700 || (!place && i < 9000); i++) {
        const [x, z] = guess(i, place !== null);
        if (!fits(kind, x, z, waters, way, taken)) continue;
        if (track.some(([u, w]) => Math.hypot(u - x, w - z) < clear)) continue;
        const d = Math.hypot(x - ex, z - ez),
          p = seen(x, z),
          inside =
            p &&
            Math.abs(p[0]) < 0.95 &&
            p[1] > -0.85 &&
            p[1] < 0.95 &&
            d < 2600;
        let good =
          random() * 0.15 -
          Math.max(0, from - d, d - to) / 500 +
          (inside ? 1.2 : 0);
        // Well apart from each other in the picture.
        if (inside)
          for (const [u, w] of marks)
            good -=
              0.9 *
              Math.exp(
                -(((u - p[0]) / (shape === "tall" ? 0.4 : 0.2)) ** 2) -
                  ((w - p[1]) / 0.13) ** 2,
              );
        if (good > worth) {
          worth = good;
          place = [x, z];
          mark = inside ? p : null;
        }
      }
      if (!place) throw new Error(`No place for ${id}`);
      homes[2 * n] = place[0];
      homes[2 * n + 1] = place[1];
      taken.push([...place, kind.wide]);
      if (mark) marks.push(mark);
      // Out of sight, it doesn't matter where they are.
      score += Math.max(-1, worth) * 0.4;
    }
    if (score <= most) continue;
    const made: Lineup = { seed: seed * 32 + tries, baja, mail, homes },
      alike = sameness(made, { room, round }, opening, shape);
    if (alike === null) continue;
    score -= 6 * alike;
    if (score <= most) continue;
    most = score;
    best = made;
  }
  if (!best) throw new Error("No place for the boats");
  return best;
}

/**
 * The Baja has to get away without coming too close to anyone or leaving the picture, whichever way it goes, or this returns null. Otherwise it tells how much
 * visits with these boats have in common: the share of them, two by two, in which the Baja is about in the same place after 25 seconds. The boats set out as they do
 * in the film.
 */
function sameness(
  made: Lineup,
  { room, round }: Pick<Land, "room" | "round">,
  opening: Opening,
  shape: keyof typeof SHAPES,
) {
  const at = new Vector3(),
    after: [x: number, z: number, yaw: number][] = [];
  for (let seed = 1; seed <= 16; seed++) {
    const waters = new Waters(room),
      fleet = makeFleet(waters, round, made),
      { baja } = fleet,
      director = new Director(
        baja,
        sights(fleet),
        (x, z, soon) => fleet.over(x, z, soon),
        (x, z) => waters.room(x, z),
        (x, z, turn) => waters.reach(x, z, turn),
        opening,
        seed,
      );
    director.resize(1000 * WINDOW[shape], 1000);
    let t = -BEFORE;
    for (const dt of HEAD_START) fleet.step((t += dt), dt, () => 0.3);
    fleet.depart(seed);
    for (let i = 0; i < 40 * 20; i++) {
      fleet.step(i / 20, 1 / 20, () => 0.3);
      if (i < 15 * 20) {
        director.update(i / 20, 1 / 20);
        director.camera.see(at.set(baja.x, 0.9, baja.z));
        if (Math.max(Math.abs(at.x), Math.abs(at.y)) > 0.8) return null;
      }
      if (i === 25 * 20) after.push([baja.x, baja.z, baja.yaw]);
      if (i % 5) continue;
      if (waters.room(baja.x, baja.z) < -2) return null;
      for (const c of fleet.all)
        if (
          c !== baja &&
          Math.hypot(c.x - baja.x, c.z - baja.z) <
            (c.kind === "mail" ? 40 : 24) + c.length / 2
        )
          return null;
    }
  }
  const pairs = after.flatMap(([x, z, yaw], i) =>
    after
      .slice(0, i)
      .map(
        ([u, w, turn]) =>
          Math.hypot(u - x, w - z) < 15 && Math.cos(turn - yaw) > 0.94,
      ),
  );
  return pairs.filter(Boolean).length / pairs.length;
}

type Job = [opening: number, shape: keyof typeof SHAPES];
/** Both sets of boats for every opening in both shapes. Each takes seconds, so all processors help. */
export async function lineups(): Promise<
  Record<keyof typeof SHAPES, [Lineup, Lineup][]>
> {
  const made = { tall: [], wide: [] } as Record<
      keyof typeof SHAPES,
      [Lineup, Lineup][]
    >,
    jobs = OPENINGS.flatMap((_, n): Job[] => [
      [n, "tall"],
      [n, "wide"],
    ]);
  await Promise.all(
    Array.from(
      { length: Math.min(jobs.length, navigator.hardwareConcurrency) },
      async () => {
        const worker = new Worker(import.meta.path);
        for (let job; (job = jobs.shift()); ) {
          const [n, shape] = job;
          worker.postMessage(job);
          made[shape][n] = await new Promise((done, fail) => {
            worker.once("message", done);
            worker.once("error", fail);
          });
        }
        await worker.terminate();
      },
    ),
  );
  return made;
}

if (!isMainThread && parentPort) {
  const port = parentPort,
    all = land(new ReadBook(await Bun.file(join(FILES, "land.bin")).bytes()));
  port.on("message", ([n, shape]: Job) =>
    port.postMessage(
      ([1, -1] as const).map((side, set) =>
        lineup(
          OPENINGS[n],
          shape,
          all,
          4 * n + 2 * set + (shape === "tall" ? 1 : 0) + 1,
          n % 2 ? side : (-side as 1 | -1),
        ),
      ),
    ),
  );
}
