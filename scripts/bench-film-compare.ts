/** The sums behind bench-film.ts. */

/** Time spent on the same stretch of film by both versions, in ms per picture. */
export interface Pair {
  before: number;
  after: number;
}

export interface Comparison {
  before: number;
  after: number;
  /** Change in percent. Above 0 is slower. */
  change: number;
  /** The change in the round that was kindest to this version, and in the one that was hardest on it. */
  least: number;
  most: number;
  verdict: "slower" | "faster" | "no clear difference";
}

/**
 * Changes in percent that are smaller than this are not told apart from chance. When nothing had changed, rounds on an
 * M5 Max differed by up to 1% in all and 3% in the script's share, which is short and so less certain.
 */
export const NOTICEABLE = { all: 2, script: 5 };

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b),
    middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Every round loads both versions afresh and has them draw the same stretches in turn. Stretches differ a lot from each
 * other, so each is only compared with itself. It takes all rounds to agree before a version counts as slower or faster.
 */
export function compare(rounds: Pair[][], noticeable: number): Comparison {
  const changes = rounds.map(
      (pairs) => (median(pairs.map((p) => p.after / p.before)) - 1) * 100,
    ),
    pairs = rounds.flat(),
    least = Math.min(...changes),
    most = Math.max(...changes);
  return {
    before: median(pairs.map((p) => p.before)),
    after: median(pairs.map((p) => p.after)),
    change: median(changes),
    least,
    most,
    verdict:
      least > noticeable
        ? "slower"
        : most < -noticeable
          ? "faster"
          : "no clear difference",
  };
}
