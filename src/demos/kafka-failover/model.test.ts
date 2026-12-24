import { describe, expect, it } from "vitest";
import {
  BROKERS,
  canAcknowledge,
  CRASH,
  DROP,
  END,
  flightById,
  FLIGHTS,
  isr,
  leaderAt,
  logOf,
  MIN_IN_SYNC,
  PHASES,
  resultsAt,
  snapshot,
  STOPS,
} from "./model";

const samples = Array.from({ length: Math.ceil(END / 0.01) + 1 }, (_, i) =>
  Math.min(END, i * 0.01),
);

describe("Replication and failover model", () => {
  it("acknowledges a write only when enough in-sync replicas all hold it", () => {
    for (const id of ["ack-A", "ack-B"]) {
      const ack = flightById(id);
      const record = ack.label.slice(-1) as "A" | "B";
      expect(canAcknowledge(record, ack.start)).toBe(true);
      expect(isr(ack.start).length).toBeGreaterThanOrEqual(MIN_IN_SYNC);
      // Not one moment earlier: the last follower's confirming fetch lands first.
      expect(canAcknowledge(record, ack.start - 0.7)).toBe(false);
    }
  });

  it("rejects C because fewer than min.insync.replicas remain in sync", () => {
    const reject = flightById("reject-C");
    expect(isr(reject.start)).toEqual([1]);
    expect(isr(reject.start).length).toBeLessThan(MIN_IN_SYNC);
    expect(resultsAt(END)).toEqual([
      { record: "A", ok: true },
      { record: "B", ok: true },
      { record: "C", ok: false },
    ]);
    for (const id of BROKERS) expect(logOf(id, END)).not.toContain("C");
  });

  it("always takes the leader from the in-sync replicas, and only running brokers lead", () => {
    for (const t of samples) {
      const leader = leaderAt(t);
      if (leader === null) continue;
      expect(isr(t)).toContain(leader);
      expect(t).toBeLessThan(leader === 0 ? CRASH[0] : CRASH[1]);
    }
  });

  it("pauses writes between the leader's crash and the election", () => {
    expect(leaderAt(CRASH[0] - 0.01)).toBe(0);
    expect(leaderAt(CRASH[0])).toBe(null);
    expect(leaderAt(flightById("elect").end - 0.01)).toBe(null);
    expect(leaderAt(flightById("elect").end)).toBe(1);
    // No write is sent while there is no leader.
    for (const flight of FLIGHTS.filter((f) => f.kind === "record")) {
      expect(leaderAt(flight.start)).not.toBe(null);
    }
  });

  it("keeps a crashed broker listed until its silence is noticed", () => {
    for (const id of [0, 2] as const) {
      expect(DROP[id]).toBeGreaterThan(CRASH[id]);
      expect(isr((CRASH[id] + DROP[id]) / 2)).toContain(id);
      expect(isr(DROP[id])).not.toContain(id);
    }
  });

  it("elects only a replica that holds every acknowledged record", () => {
    const elect = flightById("elect");
    const acknowledged = resultsAt(elect.start)
      .filter((r) => r.ok)
      .map((r) => r.record);
    expect(acknowledged).toEqual(["A"]);
    for (const record of acknowledged) {
      expect(logOf(1, elect.start)).toContain(record);
    }
  });

  it("orders phases, stops, and flights inside the story", () => {
    PHASES.slice(1).forEach((phase, i) => {
      expect(phase.start).toBeGreaterThan(PHASES[i].start);
    });
    expect(STOPS.at(-1)).toBe(END);
    for (const flight of FLIGHTS) {
      expect(flight.end).toBeGreaterThan(flight.start);
      expect(flight.end).toBeLessThanOrEqual(END);
    }
    const final = snapshot(END);
    expect(final.isr).toBe(1);
    expect(final.brokers.map((b) => b.role)).toEqual([
      "crashed",
      "leader",
      "crashed",
    ]);
  });
});
