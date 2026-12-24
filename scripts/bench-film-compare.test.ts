import { expect, test } from "vitest";
import { compare as compareWith, type Pair } from "./bench-film-compare";

const compare = (rounds: Pair[][]) => compareWith(rounds, 3);
/** Stretches of film that cost very different amounts, for a version that takes `times` as long. */
const round = (times: number): Pair[] =>
  [1, 5, 2, 9, 3].map((before) => ({ before, after: before * times }));

test("a version that is slower in every round is slower", () => {
  const result = compare([round(1.08), round(1.1), round(1.12)]);
  expect(result.verdict).toBe("slower");
  expect(result.change).toBeCloseTo(10);
  expect(result.least).toBeCloseTo(8);
  expect(result.most).toBeCloseTo(12);
});

test("a version that is faster in every round is faster", () => {
  expect(compare([round(0.9), round(0.88)]).verdict).toBe("faster");
});

test("rounds that disagree, or a tiny change, decide nothing", () => {
  expect(compare([round(1.1), round(1.1), round(1)]).verdict).toBe(
    "no clear difference",
  );
  expect(compare([round(1.01), round(1.02)]).verdict).toBe(
    "no clear difference",
  );
});

test("one stretch that was interrupted changes nothing", () => {
  const pairs = round(1);
  pairs[2].after *= 20;
  expect(compare([pairs]).change).toBeCloseTo(0);
});
