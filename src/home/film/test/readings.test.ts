/** Checks the numbers that ?time shows while the film runs. */
import { expect, test } from "vitest";
import { Readings, type Detail } from "../readings";

const detail: Detail = {
  step: 0,
  steps: 9,
  level: 1,
  levels: 4,
  wide: 780,
  high: 1688,
  ratio: 2,
};

test("says how long pictures take and how many are late", () => {
  const readings = new Readings();
  for (let i = 0; i < 99; i++) readings.add(16.7, 16.7);
  readings.add(50, 16.7);
  expect(readings.lines(detail)).toEqual([
    "frame time   16.7 ms, slowest 50.0",
    "late frames  1 of 100, 1 in all",
    "quality      1 of 9, scenery 2 of 4",
    "resolution   780 × 1688, 2.00x",
  ]);
});

test("forgets old pictures, but not how many were late", () => {
  const readings = new Readings();
  readings.add(100, 20);
  for (let i = 0; i < 400; i++) readings.add(20, 20);
  const [time, late] = readings.lines(detail);
  expect(time).toBe("frame time   20.0 ms, slowest 20.0");
  expect(late).toBe("late frames  0 of 250, 1 in all");
});

test("a slower pace that was chosen is not late", () => {
  const readings = new Readings();
  for (let i = 0; i < 30; i++) readings.add(33.3, 33.3);
  expect(readings.lines(detail)[1]).toBe("late frames  0 of 30, 0 in all");
});

test("has something to say before the first picture", () => {
  expect(new Readings().lines(detail)[0]).toBe("frame time   none yet");
});
