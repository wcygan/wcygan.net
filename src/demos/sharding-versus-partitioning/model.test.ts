import { describe, expect, it } from "vitest";
import { PARTITIONS, SHARDS, SPLIT_LAST_STEP, splitSnapshot } from "./model";

const visited = (step: number) => {
  const { partitions, shards } = splitSnapshot(step);
  const names = (pieces: readonly { name: string; visited: boolean }[]) =>
    pieces.filter((piece) => piece.visited).map(({ name }) => name);
  return { partitions: names(partitions), shards: names(shards) };
};

describe("splitSnapshot", () => {
  it("prunes partitions but reaches every shard when filtering by date", () => {
    expect(visited(0)).toEqual({
      partitions: ["MARCH"],
      shards: SHARDS.map(({ name }) => name),
    });
  });

  it("reaches one shard but scans every partition when filtering by tenant", () => {
    expect(visited(1)).toEqual({
      partitions: PARTITIONS.map(({ name }) => name),
      shards: ["SHARD B"],
    });
  });

  it("gives every tenant exactly one shard", () => {
    for (let tenant = 1; tenant <= 999; tenant++)
      expect(
        SHARDS.filter(
          ({ tenants }) => tenant >= tenants[0] && tenant <= tenants[1],
        ),
      ).toHaveLength(1);
  });

  it("clamps steps outside the lesson", () => {
    expect(splitSnapshot(-1)).toEqual(splitSnapshot(0));
    expect(splitSnapshot(99)).toEqual(splitSnapshot(SPLIT_LAST_STEP));
  });
});
