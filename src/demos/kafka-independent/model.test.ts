import { describe, expect, it } from "vitest";
import {
  appended,
  arrivalTime,
  countsAt,
  directFails,
  END,
  INTERVAL,
  lag,
  landTime,
  launchTime,
  logEnd,
  offline,
  OUTAGE,
  ORDERS,
  PEAK_LAG,
  PHASES,
  position,
  SEND,
  summary,
  summaryCaption,
} from "./model";

const FRAME = 1 / 120;
const times = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);

describe("Independent processing model", () => {
  it("overlaps orders: the next leaves before the previous lands", () => {
    expect(INTERVAL).toBeLessThan(SEND);
    for (let i = 1; i < ORDERS; i++) {
      expect(launchTime(i)).toBeLessThan(landTime(i - 1));
    }
  });

  it("fails a direct call iff Analytics is offline when it arrives", () => {
    for (let i = 0; i < ORDERS; i++) {
      expect(directFails(i)).toBe(offline(arrivalTime(i)) >= 0.5);
    }
    expect(
      Array.from({ length: ORDERS }, (_, i) => directFails(i)).filter(Boolean),
    ).toHaveLength(3);
  });

  it("stores every order in Kafka, online or not", () => {
    for (let i = 0; i < ORDERS; i++) {
      expect(appended(landTime(i))).toBe(i + 1);
    }
    expect(countsAt(END).appended).toBe(ORDERS);
  });

  it("keeps lag = stored − read, never negative", () => {
    for (const t of times) {
      const c = countsAt(t);
      expect(c.lag).toBe(c.appended - c.read);
      expect(c.lag).toBeGreaterThanOrEqual(0);
      expect(position(t)).toBeLessThanOrEqual(logEnd(t) + 1e-4);
    }
  });

  it("builds lag during the outage and drains it to 0 afterwards", () => {
    let peakAt = 0;
    for (const t of times) {
      // Before the outage, Analytics keeps up with every landing.
      if (offline(t) === 0 && t < OUTAGE.start) expect(lag(t)).toBe(0);
      if (lag(t) === PEAK_LAG && peakAt === 0) peakAt = t;
      // After the outage, new orders never push lag past its outage value.
      if (t > OUTAGE.end) expect(lag(t)).toBeLessThanOrEqual(lag(OUTAGE.end));
    }
    expect(peakAt).toBeGreaterThan(OUTAGE.start);
    expect(peakAt).toBeLessThan(OUTAGE.end);
    expect(PEAK_LAG).toBe(3);
    expect(lag(END)).toBe(0);
  });

  it("never reads backwards", () => {
    for (let i = 1; i < times.length; i++) {
      expect(position(times[i])).toBeGreaterThanOrEqual(
        position(times[i - 1]) - 1e-9,
      );
    }
  });

  it("counts only settled outcomes", () => {
    // Order 1 has left Checkout but not yet arrived.
    const t = launchTime(1) + SEND / 2;
    expect(countsAt(t)).toMatchObject({ ok: 1, failed: 0, appended: 1 });
    expect(summary(t)).toMatchObject({ directFailed: 0, kafkaFailed: 0 });
  });

  it("ends with a quantified comparison", () => {
    expect(summary(END)).toEqual({
      sent: 10,
      directOk: 7,
      directFailed: 3,
      kafkaOk: 10,
      kafkaFailed: 0,
      peakLag: 3,
      lag: 0,
    });
    expect(summaryCaption()).toBe(
      "Direct: 3 of 10 orders failed. Kafka: 0 failed; lag peaked at 3, now 0.",
    );
    expect(PHASES.at(-1)?.start).toBeLessThan(END);
  });
});
