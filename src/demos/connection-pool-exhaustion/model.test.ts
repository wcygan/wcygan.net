import { describe, expect, it } from "vitest";
import { POOL_LAST_STEP, POOL_SIZE, poolSnapshot } from "./model";

const steps = Array.from({ length: POOL_LAST_STEP + 1 }, (_, step) =>
  poolSnapshot(step),
);

describe("poolSnapshot", () => {
  it("never opens more connections than the pool holds", () => {
    for (const { connections } of steps)
      expect(connections).toHaveLength(POOL_SIZE);
  });

  it("hands every waiting request an idle connection when one exists", () => {
    for (const { step, waiting, connections, borrows } of steps) {
      const idle = connections.flatMap((connection, index) =>
        connection === "idle" ? [index] : [],
      );
      expect(borrows).toEqual(idle.slice(0, waiting.length));
      borrows.forEach((connection, request) =>
        expect(poolSnapshot(step + 1).connections[connection]).toBe(
          waiting[request],
        ),
      );
    }
  });

  it("returns the lookup's connection before any scan starts", () => {
    expect(steps[1].connections[0]).toBe("lookup");
    expect(steps[2].busy).toBe(0);
    expect(steps[3].connections[0]).toBe("scan");
  });

  it("strands lookups only while scans hold every connection", () => {
    const stranded = steps.filter(
      ({ waiting, borrows }) => waiting.length > borrows.length,
    );
    expect(stranded.map(({ step }) => step)).toEqual([5, 6]);
    for (const { connections, waiting } of stranded) {
      expect(new Set(connections)).toEqual(new Set(["scan"]));
      expect(new Set(waiting)).toEqual(new Set(["lookup"]));
    }
  });

  it("times out only after waiting, and counts how long scans are held", () => {
    expect(steps.findIndex(({ timedOut }) => timedOut)).toBe(POOL_LAST_STEP);
    expect(steps[POOL_LAST_STEP - 1].waiting).toEqual(
      steps[POOL_LAST_STEP].waiting,
    );
    expect(steps[POOL_LAST_STEP].heldFor).toEqual([3, 2, 2, 2]);
    expect(steps[0].heldFor).toEqual([0, 0, 0, 0]);
  });

  it("clamps steps outside the lesson", () => {
    expect(poolSnapshot(-1)).toEqual(steps[0]);
    expect(poolSnapshot(99)).toEqual(steps[POOL_LAST_STEP]);
  });
});
