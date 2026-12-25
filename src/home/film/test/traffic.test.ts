/** Runs hours of lake traffic without drawing it, and checks that boats keep clear of each other and of everything fixed, and that the Baja moves smoothly. */
import { expect, test } from "vitest";
import { BUOYS, RAFTS, SWIM_BUOYS } from "../scene/places";
import type { Craft } from "../scene/traffic";
import { land, visit, waters, visits } from "./world";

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
  const calls = new Calls(),
    { fleet } = visit(4),
    still = new Set<Craft>([...fleet.moored, ...fleet.rafted]);
  for (let i = 0; i < 1800 * 30; i++) {
    const t = i * STEP;
    fleet.step(t, STEP, () => 0);
    if (i % 6) continue;
    for (let a = 0; a < fleet.all.length; a++)
      for (let b = a + 1; b < fleet.all.length; b++) {
        const p = fleet.all[a],
          q = fleet.all[b];
        if (still.has(p) && still.has(q) && i) continue;
        const g = gap(p, q);
        if (g < 4) calls.note(`${p.id} ${q.id}`, g, t);
      }
  }
  expect(calls.under(0.35)).toEqual([]);
}, 60_000);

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
}, 60_000);

/** Everything fixed, as rectangles: middle, half length, half width, and the way the length runs. */
type Block = [
  name: string,
  x: number,
  z: number,
  long: number,
  wide: number,
  ux: number,
  uz: number,
];
const every = (list: number[], n: number) =>
  Array.from({ length: list.length / n }, (_, i) =>
    list.slice(i * n, i * n + n),
  );
const blocks: Block[] = [
  ...every(land.piers, 5).map(([a, b, c, d, w], i): Block => {
    const l = Math.hypot(c - a, d - b);
    return [
      `pier ${i}`,
      (a + c) / 2,
      (b + d) / 2,
      l / 2,
      w / 2,
      (c - a) / l,
      (d - b) / l,
    ];
  }),
  ...every(land.slips, 7).map(
    ([x, z, yaw, l], i): Block => [
      `slip ${i}`,
      x,
      z,
      l / 2,
      l * 0.17,
      Math.sin(yaw),
      Math.cos(yaw),
    ],
  ),
  ...every(land.covers, 7).map(
    ([x, z, l, w], i): Block => [`lift ${i}`, x, z, l / 2, w / 2, 1, 0],
  ),
  ...[...BUOYS, ...SWIM_BUOYS].map(
    ([x, z]): Block => [`buoy ${x}`, x, z, 0.3, 0.3, 1, 0],
  ),
  ...RAFTS.map(([x, z]): Block => [`raft ${x}`, x, z, 1.7, 1.7, 1, 0]),
];

test("half an hour of traffic without touching anything fixed", () => {
  const calls = new Calls(),
    { fleet } = visit(7);
  for (let i = 0; i < 1800 * 30; i++) {
    const t = i * STEP;
    fleet.step(t, STEP, () => 0);
    if (i % 6) continue;
    for (const c of fleet.all) {
      if (c.speed === 0 && i) continue;
      for (const [name, x, z, long, wide, ux, uz] of blocks) {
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
  expect(calls.under(0.3)).toEqual([]);
}, 60_000);

test("the Baja keeps its distance, never repeats itself and never jerks", () => {
  const calls = new Calls(),
    ways: [number, number][][] = [];
  for (let seed = 1; seed <= visits(48, 5); seed++) {
    const { fleet } = visit(seed),
      { baja } = fleet,
      way: [number, number][] = [],
      turning = { last: baja.turn, most: 0, change: 0 };
    for (let i = 0; i < 480 * 30; i++) {
      const t = i * STEP;
      fleet.step(t, STEP, () => 0);
      turning.most = Math.max(turning.most, Math.abs(baja.turn));
      turning.change = Math.max(
        turning.change,
        Math.abs(baja.turn - turning.last) / STEP,
      );
      turning.last = baja.turn;
      if (i % 15) continue;
      if (i % 150 === 0) way.push([baja.x, baja.z]);
      calls.note(`visit ${seed}, room`, waters.room(baja.x, baja.z) + 30, t); // 30 metres of the usual distance may be used up
      for (const c of fleet.all)
        if (c !== baja) {
          const d = Math.hypot(c.x - baja.x, c.z - baja.z);
          if (d < 40)
            calls.note(`visit ${seed}, ${c.id}`, gap(baja, c) - 14, t);
        }
      expect(baja.speed).toBeGreaterThan(8);
      expect(baja.speed).toBeLessThan(14);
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
}, 60_000);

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
}, 30_000);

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
  const far = (list: "laps" | "tubes" | "racers" | "rafted" | "moored") =>
    Math.max(
      ...few[list].map((c, i) =>
        Math.hypot(c.x - all[list][i].x, c.z - all[list][i].z),
      ),
    );
  // At most the steps that they still have to take, and what those behind a rope or in a race make of the difference.
  expect(far("moored")).toBeLessThan(0.05);
  expect(far("rafted")).toBeLessThan(0.05);
  expect(far("laps")).toBeLessThan(1);
  expect(far("tubes")).toBeLessThan(2);
  expect(far("racers")).toBeLessThan(12);
}, 30_000);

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
    expect(Math.abs(rough[k].along - s.along)).toBeLessThan(1);
    expect(Math.abs(rough[k].speed - s.speed)).toBeLessThan(0.15);
    expect(s.along).toBeLessThan(-2);
  });
}, 30_000);
