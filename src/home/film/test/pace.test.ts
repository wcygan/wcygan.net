/** Checks that detail follows what a device can manage, and nothing else. */
import { expect, test } from "vitest";
import { Beat, Pace, Screen, rungs, turnsFor60 } from "../scene/pace";

const LAST = rungs(2, 0, 4).length - 1;
/** Runs for some seconds on a device where a picture at a given step takes `cost` ms. Returns how often the step changed. */
function run(
  pace: Pace,
  seconds: number,
  cost: (step: number, i: number) => number,
) {
  let changes = 0;
  for (let t = 0, i = 0; t < seconds * 1000; i++) {
    const ms = cost(pace.step, i) + ((i * 7919) % 13) / 13 - 0.5;
    t += ms;
    if (pace.next(ms, LAST)) changes++;
  }
  return changes;
}

test("the ladder only goes down, without repeats", () => {
  for (const most of [0.6, 0.71, 1, 1.5, 2])
    for (const first of [0, 1]) {
      const list = rungs(most, first, 4);
      expect(list[0]).toEqual([most, first, 1]);
      list.slice(1).forEach(([s, row], i) => {
        expect(s < list[i][0] || row > list[i][1]).toBe(true);
        expect(s).toBeLessThanOrEqual(list[i][0]);
        expect(row).toBeGreaterThanOrEqual(list[i][1]);
      });
    }
});

test("a fast computer keeps all the detail", () => {
  const p = new Pace();
  expect(run(p, 600, () => 16.7)).toBe(0);
  expect(p.step).toBe(0);
});

test("a page the browser is resting keeps its detail", () => {
  const p = new Pace();
  expect(run(p, 600, () => 1_005)).toBe(0);
  expect(p.step).toBe(0);
});

test("detail comes back after a busy spell", () => {
  const p = new Pace();
  run(p, 20, () => 45);
  expect(p.step).toBeGreaterThan(3);
  run(p, 60, () => 16.7);
  expect(p.step).toBe(0);
});

test("a slow device settles where it runs smoothly, and rarely tries for more", () => {
  const p = new Pace(),
    cost = (step: number) => Math.max(16.7, 40 - step * 6);
  run(p, 30, cost);
  let smooth = 0;
  const changes = run(p, 600, (step) => {
    const ms = cost(step);
    if (ms < 17) smooth += ms;
    return ms;
  });
  expect(changes).toBeLessThan(14);
  expect(smooth / 600_000).toBeGreaterThan(0.97);
});

test("a battery saver, or a screen that is slower than 60 Hz, costs no detail", () => {
  for (const rate of [30, 48, 50]) {
    const p = new Pace();
    expect(
      run(p, 600, (_, i) => (i % 40 === 39 ? 2000 : 1000) / rate),
    ).toBeLessThan(5);
    expect(p.step).toBe(0); // one picture in 40 is missed
    run(p, 60, () => 16.7);
    expect(p.step).toBe(0);
    run(p, 20, (step) => Math.max(16.7, 32 - step * 5));
    expect(p.step).toBeGreaterThan(1); // full speed is the goal again
  }
});

test("an iPhone that saves its battery keeps all the detail", () => {
  const ladder = rungs(2.25, 1, 4),
    /** Pictures come every `each` ms however quickly they are drawn. Returns the lowest step, and how often one was timed. */
    play = (each: number, cost: number) => {
      const p = new Pace();
      let lowest = 0,
        timed = 0;
      for (let t = 0, i = 0; t < 60_000; t += each, i++) {
        p.next(each + ((i % 3) - 1) * 0.4, ladder.length - 1, (budget) => {
          timed++;
          return cost <= budget;
        });
        lowest = Math.max(lowest, p.step);
      }
      return [lowest, timed];
    };
  for (const each of [33.3, 42, 50]) expect(play(each, 12)).toEqual([0, 1]);
  expect(play(42, 20)).toEqual([0, 1]);
});

test("a drawing that is just too slow for the screen still loses detail", () => {
  // It needs 19 ms, so the screen shows it only every second turn. A little less detail brings all turns back.
  const p = new Pace(),
    ms = () => 19 * 0.8 ** p.step;
  for (let t = 0; t < 3_000; t += 16.7)
    p.next(Math.ceil(ms() / 16.7) * 16.7, LAST, (budget) => ms() <= budget);
  expect(p.step).toBe(1);
});

test("even the least detail is not a blur on a phone", () => {
  expect(rungs(2.25, 1, 4).at(-1)![0]).toBeGreaterThan(0.95);
});

test("a fast screen gets every one of its turns, if none are missed", () => {
  expect(
    [60, 75, 90, 100, 120, 144, 165, 240].map((rate) =>
      turnsFor60(1000 / rate),
    ),
  ).toEqual([1, 1, 1, 1, 2, 2, 2, 4]);
  const ladder = rungs(2.25, 1, 4, 2),
    play = (cost: (step: number, i: number) => number) => {
      const p = new Pace(),
        aim = () => p.aim(ladder[p.step][2] * 8.33, ladder[p.step][2] < 2);
      aim();
      let fast = 0;
      for (let t = 0, i = 0; t < 600_000; i++) {
        const ms = cost(p.step, i);
        t += ms;
        if (ladder[p.step][2] === 1) fast += ms;
        if (p.next(ms, ladder.length - 1)) aim();
      }
      return [p.step, fast / 600_000];
    };
  expect(ladder[0]).toEqual([2.25, 1, 1]);
  expect(ladder[1]).toEqual([2.25 * 0.85, 1, 1]);
  expect(ladder[2]).toEqual([2.25, 1, 2]);
  expect(play(() => 8.33)[0]).toBe(0);
  expect(play(() => 8.33)[1]).toBeGreaterThan(0.99);
  expect(play((s) => (s === 0 ? 16.67 : 8.33))[0]).toBe(1);
  // Missing one turn in eight looks worse than an even 60 pictures a second.
  const [step, fast] = play((s, i) => (s >= 2 ? 16.66 : i % 8 ? 8.33 : 16.66));
  expect(step).toBe(2);
  expect(fast).toBeLessThan(0.05);
});

test("occasional misses are tolerated but persistent stutter at 60 Hz loses detail", () => {
  const p = new Pace();
  expect(run(p, 60, (_, i) => (i % 40 ? 16.67 : 33.33))).toBe(0);
  run(p, 10, (step, i) => (step || i % 8 ? 16.67 : 33.33));
  expect(p.step).toBe(1);
});

test("a slow browser leaves time to check the GPU on a later frame", () => {
  const p = new Pace();
  let calls = 0;
  for (let i = 0; i < 200; i++)
    p.next(1000 / 24, LAST, () => (++calls === 1 ? undefined : true));
  expect(p.step).toBe(0);
  expect(calls).toBe(2);
  expect(p.goal).toBeCloseTo(1000 / 24);
});

test("a computer too slow for full detail is not mistaken for a slow screen", () => {
  // Pictures wait for a 60 Hz screen, so each takes one, two or three of its turns.
  const p = new Pace();
  let due = 0;
  run(p, 60, (step) => {
    due += Math.max(9, 27 - step * 4);
    const turns = Math.max(1, Math.round(due / 16.7));
    due -= turns * 16.7;
    return turns * 16.7;
  });
  expect(p.step).toBeGreaterThan(1);
});

test("the speed of the screen is found, even when a busy start hides it", () => {
  const learn = (gap: (i: number) => number, n: number) => {
    const s = new Screen();
    let changes = 0;
    for (let i = 0, t = 1000; i < n; i++) {
      t += gap(i);
      if (s.offer(t)) changes++;
    }
    return [Math.round(1000 / s.turn), changes];
  };
  expect(learn(() => 1000 / 60, 500)).toEqual([60, 0]);
  expect(learn(() => 1000 / 50, 500)).toEqual([60, 0]);
  expect(learn(() => 1000 / 120, 500)).toEqual([120, 1]);
  expect(learn(() => 1000 / 144, 500)).toEqual([144, 1]);
  expect(learn((i) => (i < 200 ? 25 : 1000 / 120), 500)).toEqual([120, 1]);
  expect(learn((i) => (i % 5 ? 1000 / 120 : 33), 500)).toEqual([120, 1]);
  expect(learn(() => 1000 / 60, 10)).toEqual([60, 0]);
});

test("motion is even although the clock wobbles, and keeps the right time", () => {
  /** Plays a screen for ten minutes. The clock is up to 2 ms off, and `turns` says how many turns each picture took. */
  const play = (rate: number, turn: number, turns: (i: number) => number) => {
    const beat = new Beat();
    let real = 0,
      seen = 0,
      moved = 0,
      uneven = 0;
    for (let i = 0; real < 600_000; i++) {
      const n = turns(i);
      real += (n * 1000) / rate;
      const clock = real + (((i * 7919) % 41) / 41 - 0.5) * 4,
        step = beat.step(clock - seen, turn);
      seen = clock;
      moved += step;
      if (i > 200)
        uneven = Math.max(uneven, Math.abs(step / ((n * 1000) / rate) - 1));
    }
    return [uneven, Math.abs(moved - real)];
  };
  for (const [rate, turn, turns] of [
    [120, 8.3, () => 1],
    [120, 8.3, (i) => (i % 9 ? 1 : 2)],
    [120, 8.3, () => 2],
    [60, 16.67, () => 1],
    [60, 16.67, (i) => (i % 40 ? 1 : 3)],
    [50, 16.67, () => 1],
    [48, 16.67, () => 1],
    [40, 16.67, () => 1],
    [30, 16.67, () => 1],
  ] as [number, number, (i: number) => number][]) {
    const [uneven, off] = play(rate, turn, turns);
    expect(uneven).toBeLessThan(0.02);
    expect(off).toBeLessThan(40);
  }
});

test("coming out of Low Power Mode neither speeds up the camera nor lowers detail", () => {
  const p = new Pace(),
    beat = new Beat();
  for (let i = 0; i < 120; i++) {
    p.next(1000 / 24, LAST, () => true);
    beat.step(1000 / 24, 1000 / 60);
  }
  expect(p.goal).toBeCloseTo(1000 / 24);
  for (let i = 0; i < 240; i++) {
    expect(p.next(1000 / 60, LAST, () => true)).toBe(false);
    expect(beat.step(1000 / 60, 1000 / 60)).toBeCloseTo(1000 / 60);
  }
  expect(p.goal).toBeCloseTo(1000 / 60);
});

test("a rounded 120 Hz clock still gives an even 120 frames per second", () => {
  const screen = new Screen();
  for (let i = 0; i < 80; i++) screen.offer(Math.round((i * 1000) / 120));
  expect(screen.turn).toBeCloseTo(1000 / 120);
});

test("a GPU consistently missing the deadline is not mistaken for a 30 Hz cap", () => {
  const p = new Pace();
  for (let i = 0; i < 120; i++) p.next(1000 / 30, LAST, () => false);
  expect(p.goal).toBeCloseTo(1000 / 60);
  expect(p.step).toBeGreaterThan(3);
});

test("a phone that switches from 120 to 60 Hz and back keeps the first fast refresh", () => {
  const p = new Pace();
  p.aim(1000 / 120, true);
  for (const rate of [120, 60, 120]) {
    for (let i = 0; i < 120; i++) {
      const ms =
        Math.round(((i + 1) * 1000) / rate) - Math.round((i * 1000) / rate);
      expect(p.next(ms, LAST, (budget) => 5 <= budget)).toBe(false);
    }
    expect(Math.round(1000 / p.goal)).toBe(rate);
    expect(p.step).toBe(0);
  }
});

test("motion starts evenly on a rounded 24 Hz clock", () => {
  const b = new Beat();
  for (let i = 0; i < 180; i++) {
    const ms = Math.round(((i + 1) * 1000) / 24) - Math.round((i * 1000) / 24);
    expect(Math.abs(b.step(ms, 1000 / 60) - 1000 / 24)).toBeLessThan(1);
  }
});

test("a change to rounded 120 Hz timestamps partway through a sample still measures 120 Hz", () => {
  for (let split = 1; split < 24; split++) {
    const screen = new Screen();
    let clock = 1000;
    for (let i = 0; i < 90; i++) {
      clock += 1000 / (i < split ? 60 : 120);
      screen.offer(Math.round(clock));
    }
    expect(screen.turn).toBeCloseTo(1000 / 120);
  }
});

test("a busy WebKit startup does not invent a faster refresh rate", () => {
  // Intervals recorded while three WebKit windows started drawing at 60 Hz.
  const gaps = [
    8, 9, 18, 21, 12, 20, 14, 17, 16, 48, 5, 13, 25, 8, 16, 23, 10, 18, 15, 85,
    11, 27, 13, 15,
  ];
  const screen = new Screen();
  let now = 1000;
  screen.offer(now);
  for (const gap of gaps) screen.offer((now += gap));
  expect(screen.turn).toBeCloseTo(1000 / 60);
  for (let i = 0; i < 48; i++) screen.offer((now += 1000 / 120));
  expect(screen.turn).toBeCloseTo(1000 / 120);
});
