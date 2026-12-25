import { describe, expect, it } from "vitest";
import {
  BROKERS,
  CACHE_FILLED,
  END,
  FINAL_COUNTS,
  INTERVAL,
  FLIGHT,
  landedOn,
  LEADER_OF_PARTITION,
  partitionOf,
  PHASES,
  RECORDS,
  RESPONSE,
  SEND_START,
  STOPS,
} from "./model";

describe("Partition Leaders model", () => {
  it("sends every record to its partition's leader", () => {
    for (const record of RECORDS) {
      expect(record.partition).toBe(partitionOf(record.key));
      expect(record.broker).toBe(LEADER_OF_PARTITION[record.partition]);
    }
  });

  it("fills the leader cache before the first send", () => {
    expect(CACHE_FILLED).toBeGreaterThan(RESPONSE.end);
    expect(SEND_START).toBeGreaterThanOrEqual(CACHE_FILLED);
    expect(Math.min(...RECORDS.map((r) => r.launch))).toBe(SEND_START);
  });

  it("gives each leader's records consecutive slots", () => {
    for (const broker of BROKERS) {
      const slots = RECORDS.filter((r) => r.broker === broker).map(
        (r) => r.slot,
      );
      expect(slots).toEqual(slots.map((_, i) => i));
    }
  });

  it("overlaps flights so the producer streams", () => {
    expect(INTERVAL).toBeLessThan(FLIGHT);
  });

  it("spreads writes across all three leaders", () => {
    expect(FINAL_COUNTS).toEqual([4, 5, 3]);
    expect(FINAL_COUNTS.reduce((a, b) => a + b, 0)).toBe(RECORDS.length);
    for (const broker of BROKERS) {
      expect(landedOn(broker, 0)).toBe(0);
      expect(landedOn(broker, END)).toBe(FINAL_COUNTS[broker]);
    }
  });

  it("orders phases and ends with the summary", () => {
    const starts = PHASES.map((p) => p.start);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(STOPS.at(-1)).toBe(END);
    expect(PHASES.at(-1)?.caption).toContain("Broker 1: 5");
  });
});
