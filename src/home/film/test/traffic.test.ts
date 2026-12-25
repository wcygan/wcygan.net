/** Runs hours of lake traffic without drawing it, and checks that boats keep clear of each other and of everything fixed, and that the Baja moves smoothly. */
import { expect, test } from "vitest";
import { blockAt } from "../pack/lake";
import { FLOATS, each } from "../scene/cast";
import type { Craft } from "../scene/traffic";
import { block, land, shore, visit, visits } from "./world";

const STEP = 1 / 30;

/** Gap between two boats, treating each as a line along its length with half its beam around it. */
function gap(a: Craft, b: Craft) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.length + b.length + 6)
    return Infinity;
  let best = Infinity;
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const u = (i / 4) * (a.length - a.beam),
        v = (j / 4) * (b.length - b.beam);
      best = Math.min(
        best,
        Math.hypot(
          a.x + a.fx * u - b.x - b.fx * v,
          a.z + a.fz * u - b.z - b.fz * v,
        ),
      );
    }
  return best - (a.beam + b.beam) / 2;
}

/** Closest calls, nearest first. SHOW=1 prints them. */
class Calls {
  private readonly close = new Map<string, { gap: number; t: number }>();
  note(name: string, gap: number, t: number) {
    const old = this.close.get(name);
    if (!old || gap < old.gap) this.close.set(name, { gap, t });
  }
  under(limit: number) {
    const list = [...this.close].sort((p, q) => p[1].gap - q[1].gap);
    if (process.env.SHOW)
      for (const [k, v] of list.slice(0, 20))
        console.log(k, v.gap.toFixed(2), "m at", v.t.toFixed(0), "s");
    return list
      .filter(([, v]) => v.gap < limit)
      .map(([k, v]) => `${k} ${v.gap.toFixed(2)} m at ${v.t.toFixed(0)} s`);
  }
}

test("half an hour of traffic without a collision", () => {
  const calls = new Calls();
  for (let n = 0; n < visits(8, 1); n++) {
    const { fleet, tend } = visit(4 + n * 5),
      still = new Set<Craft>([...fleet.moored, ...fleet.rafted]);
    for (let i = 0; i < 1800 * 30; i++) {
      const t = i * STEP;
      fleet.step(t, STEP, () => 0);
      tend(t);
      if (i % 6) continue;
      for (let a = 0; a < fleet.all.length; a++)
        for (let b = a + 1; b < fleet.all.length; b++) {
          const p = fleet.all[a],
            q = fleet.all[b];
          if (still.has(p) && still.has(q) && i % 1800) continue;
          const g = gap(p, q);
          if (g < 4) calls.note(`visit ${n}, ${p.id} ${q.id}`, g, t);
        }
    }
  }
  expect(calls.under(0.35)).toEqual([]);
}, 180_000);

test("sailboats that race keep clear of each other in every visit", () => {
  const calls = new Calls();
  for (let seed = 0; seed < visits(32, 5); seed++) {
    const { fleet } = visit(seed),
      { racers } = fleet;
    for (let i = 0; i < 600 * 30; i++) {
      fleet.step(i * STEP, STEP, () => 0);
      if (i % 6) continue;
      for (let a = 0; a < racers.length; a++)
        for (let b = a + 1; b < racers.length; b++) {
          const g = gap(racers[a], racers[b]);
          if (g < 4)
            calls.note(
              `visit ${seed}, ${racers[a].id} ${racers[b].id}`,
              g,
              i * STEP,
            );
        }
    }
  }
  expect(calls.under(0.25)).toEqual([]);
}, 180_000);

/** Something fixed, as a rectangle: middle, half length, half width, and the way the length runs. */
type Thing = [
  name: string,
  x: number,
  z: number,
  long: number,
  wide: number,
  ux: number,
  uz: number,
];
/** Everything fixed in a block of the shore. */
async function things(n: number): Promise<Thing[]> {
  if (!land.near.includes(n)) return [];
  const { fine, floats, boats, moorings } = await block(n),
    list: Thing[] = [],
    line = (name: string, [a, b]: number[], [c, d]: number[], wide: number) => {
      const l = Math.hypot(c - a, d - b) || 1;
      list.push([
        name,
        (a + c) / 2,
        (b + d) / 2,
        l / 2,
        wide / 2,
        (c - a) / l,
        (d - b) / l,
      ]);
    };
  each(fine.piers, 5, ([a, b, c, d, w], i) =>
    line(`pier ${n}-${i}`, [a, b], [c, d], w),
  );
  each(boats, 7, ([, x, , z, yaw, l], i) =>
    list.push([
      `boat ${n}-${i}`,
      x,
      z,
      l / 2,
      l * 0.17,
      Math.sin(yaw),
      Math.cos(yaw),
    ]),
  );
  each(fine.covers, 8, ([x, z, yaw, l, w], i) =>
    list.push([
      `lift ${n}-${i}`,
      x,
      z,
      l / 2,
      w / 2,
      Math.cos(yaw),
      -Math.sin(yaw),
    ]),
  );
  // Boats swing around their moorings.
  each(moorings, 2, ([x, z], i) =>
    list.push([`mooring ${n}-${i}`, x, z, 7, 7, 1, 0]),
  );
  let last: number[] = [];
  each(floats, 3, ([which, x, z], i) => {
    const half = FLOATS[which] === "raft" ? 1.7 : 0.3;
    list.push([`${FLOATS[which]} ${n}-${i}`, x, z, half, half, 1, 0]);
    // The rope around a beach.
    if (FLOATS[which] !== "mooring") return;
    if (last.length && Math.hypot(last[0] - x, last[1] - z) < 26)
      line(`rope ${n}-${i}`, last, [x, z], 0.2);
    last = [x, z];
  });
  return list;
}

test("half an hour of traffic without touching anything fixed", async () => {
  const calls = new Calls(),
    fixed = new Map<number, Thing[]>();
  for (let v = 0; v < visits(16, 2); v++) {
    const { fleet, tend } = visit(7 + v * 2);
    for (let i = 0; i < 1800 * 30; i++) {
      const t = i * STEP;
      fleet.step(t, STEP, () => 0);
      tend(t);
      if (i % 6) continue;
      for (const c of fleet.all) {
        if (c.speed === 0 && i % 300) continue;
        for (const [u, w] of [
          [-48, -48],
          [48, -48],
          [-48, 48],
          [48, 48],
        ]) {
          const n = blockAt(c.x + u, c.z + w);
          let here = fixed.get(n);
          if (!here) fixed.set(n, (here = await things(n)));
          for (const [name, x, z, long, wide, ux, uz] of here) {
            if (Math.abs(c.x - x) > 48 || Math.abs(c.z - z) > 48) continue;
            for (let j = -4; j <= 4; j++)
              for (const side of [-1, 1]) {
                const u = (j / 8) * c.length,
                  v = (side * c.beam) / 2,
                  dx = c.x + c.fx * u - c.fz * v - x,
                  dz = c.z + c.fz * u + c.fx * v - z;
                const g = Math.hypot(
                  Math.max(0, Math.abs(dx * ux + dz * uz) - long),
                  Math.max(0, Math.abs(dx * uz - dz * ux) - wide),
                );
                if (g < 3) calls.note(`${c.id} ${name}`, g, t);
              }
          }
        }
      }
    }
  }
  // The mail boat comes this close to a pier, or nobody could jump over to it.
  expect(calls.under(0.2)).toEqual([]);
}, 180_000);

test("every boat stays on the lake, and something is always near", () => {
  const far: string[] = [];
  let least = Infinity;
  for (let seed = 0; seed < visits(32, 4); seed++) {
    const { fleet, tend } = visit(seed * 5 + 2);
    let alone = 0;
    for (let i = 0; i < 1200 * 10; i++) {
      const t = i / 10;
      fleet.step(t, 0.1, () => 0);
      tend(t);
      if (i % 20) continue;
      for (const c of fleet.all) {
        const water = shore(c.x, c.z);
        if (water < 1.5) far.push(`${c.id} at ${c.x | 0}, ${c.z | 0}`);
        least = Math.min(least, water);
      }
      const near = fleet.all.filter(
        (c) =>
          c !== fleet.baja &&
          Math.hypot(c.x - fleet.baja.x, c.z - fleet.baja.z) < 700,
      ).length;
      alone = near < 3 ? alone + 2 : 0;
      if (alone > 90) far.push(`visit ${seed} alone at ${t | 0} s`);
    }
  }
  if (process.env.SHOW) console.log("closest to the shore", least.toFixed(1));
  expect(far.slice(0, 8)).toEqual([]);
}, 180_000);

test("the Baja keeps its distance, never repeats itself and never jerks", () => {
  const calls = new Calls(),
    ways: [number, number][][] = [];
  for (let seed = 1; seed <= visits(48, 5); seed++) {
    const { fleet, waters, tend } = visit(seed),
      { baja } = fleet,
      way: [number, number][] = [],
      turning = { last: baja.turn, most: 0, change: 0 };
    for (let i = 0; i < 480 * 30; i++) {
      const t = i * STEP;
      fleet.step(t, STEP, () => 0);
      tend(t);
      turning.most = Math.max(turning.most, Math.abs(baja.turn));
      turning.change = Math.max(
        turning.change,
        Math.abs(baja.turn - turning.last) / STEP,
      );
      turning.last = baja.turn;
      if (i % 15) continue;
      if (i % 150 === 0) way.push([baja.x, baja.z]);
      calls.note(`visit ${seed}, room`, waters.room(baja.x, baja.z) + 14, t); // 14 metres of the usual distance may be used up
      for (const c of fleet.all)
        if (c !== baja) {
          const d = Math.hypot(c.x - baja.x, c.z - baja.z);
          if (d < 40)
            calls.note(`visit ${seed}, ${c.id}`, gap(baja, c) - 14, t);
        }
      expect(baja.speed).toBeGreaterThan(8);
      expect(baja.speed).toBeLessThan(14.5);
    }
    expect(turning.most).toBeLessThan(0.3); // radians per second: a full circle takes 20 seconds or more
    expect(turning.change).toBeLessThan(0.16); // the turn itself builds up over seconds
    ways.push(way);
  }
  expect(calls.under(0)).toEqual([]);
  for (let a = 0; a < ways.length; a++)
    for (let b = a + 1; b < ways.length; b++) {
      let apart = 0;
      ways[a].forEach(([x, z], i) => {
        apart +=
          Math.hypot(x - ways[b][i][0], z - ways[b][i][1]) / ways[a].length;
      });
      expect(apart).toBeGreaterThan(60);
    }
}, 180_000);

test("every boat glides: no stutter in how fast it goes", () => {
  const { fleet } = visit(3),
    moving = [fleet.baja, ...fleet.laps, ...fleet.tubes, ...fleet.racers],
    was = moving.map((c) => ({ x: c.x, z: c.z, u: 0, v: 0, most: 0 }));
  for (let i = 0; i < 300 * 60; i++) {
    fleet.step(i / 60, 1 / 60, () => 0);
    moving.forEach((c, k) => {
      const w = was[k],
        u = (c.x - w.x) * 60,
        v = (c.z - w.z) * 60;
      if (i > 300) w.most = Math.max(w.most, Math.hypot(u - w.u, v - w.v) * 60);
      Object.assign(w, { x: c.x, z: c.z, u, v });
    });
  }
  const list = moving
    .map((c, k) => [c.id, was[k].most] as const)
    .sort((a, b) => b[1] - a[1]);
  if (process.env.SHOW)
    console.log(list.map(([id, m]) => `${id} ${m.toFixed(1)}`).join("  "));
  expect(list.filter(([, m]) => m > 12)).toEqual([]); // metres per second squared: racers and tubes turn hard, the others hardly at all
  expect(
    list.filter(
      ([id, m]) =>
        m > 4 &&
        /ski$|family$|mail|pontoon|woodie|kayak|canoe|paddle/.test(id) &&
        !id.startsWith("tube"),
    ),
  ).toEqual([]);
}, 180_000);

test("boats that nobody watches closely go the same way in fewer steps", () => {
  const { fleet: all } = visit(2),
    { fleet: few } = visit(2);
  let steps = 0;
  for (let i = 1; i <= 90 * 60; i++) {
    all.step(i / 60, 1 / 60, () => 0);
    few.step(
      i / 60,
      1 / 60,
      () => 0,
      () => false,
    );
    for (const c of few.moored) {
      steps += +c.moved;
      c.moved = false;
    }
  }
  expect(steps / few.moored.length).toBeLessThan(90 * 21);
  const apart = (list: "laps" | "tubes" | "racers" | "rafted" | "moored") =>
      few[list].map((c, i) =>
        Math.hypot(c.x - all[list][i].x, c.z - all[list][i].z),
      ),
    far = (list: Parameters<typeof apart>[0]) => Math.max(...apart(list));
  // At most the steps that they still have to take, and what those behind a rope make of the difference.
  expect(far("moored")).toBeLessThan(0.05);
  expect(far("rafted")).toBeLessThan(0.05);
  expect(far("laps")).toBeLessThan(1);
  expect(far("tubes")).toBeLessThan(2);
  // Where the ways of two sailboats cross, one lets the other go first, and the smallest difference can decide which one.
  const race = apart("racers");
  expect(race.filter((d) => d > 1).length).toBeLessThan(race.length / 4);
}, 180_000);

test("uneven frames do not fling the tubes", () => {
  /** Farthest forward each tube swings beside its boat, in metres, and its top speed as a share of the boat's. */
  const swing = (frame: (i: number) => number) => {
    const { fleet } = visit(1),
      most = fleet.tubes.map(() => ({ along: -Infinity, speed: 0 }));
    let t = 0;
    for (let i = 0; t < 400; i++) {
      const dt = frame(i);
      t += dt;
      fleet.step(t, dt, () => 0);
      if (t < 60) continue;
      fleet.tubes.forEach(({ x, z, speed, boat }, k) => {
        const m = most[k];
        m.along = Math.max(
          m.along,
          (x - boat.x) * boat.fx + (z - boat.z) * boat.fz,
        );
        m.speed = Math.max(m.speed, speed / boat.speed);
      });
    }
    return most;
  };
  const smooth = swing(() => 1 / 60),
    rough = swing((i) => (i % 97 < 4 || i % 5 === 0 ? 1 / 20 : 1 / 60));
  smooth.forEach((s, k) => {
    expect(Math.abs(rough[k].along - s.along)).toBeLessThan(1.25);
    expect(Math.abs(rough[k].speed - s.speed)).toBeLessThan(0.15);
    expect(s.along).toBeLessThan(-2);
  });
}, 180_000);
