import { describe, expect, it } from "vitest";
import {
  END,
  FLIGHT,
  landingTime,
  lag,
  logEnd,
  position,
  TOTAL,
} from "./model";
import {
  chartX,
  chartY,
  edgeX,
  PRODUCER,
  RECORD,
  RECORD_Y,
  slotX,
} from "./layout";
import {
  bars,
  CHART_SAMPLES,
  CHART_STEP,
  chartHead,
  chartSegments,
  consumerX,
  producerX,
  recordPose,
} from "./motion";

const FRAME = 1 / 120;
const frames = Array.from({ length: Math.ceil(END / FRAME) + 1 }, (_, i) =>
  Math.min(END, i * FRAME),
);

describe("Consumer lag motion", () => {
  it("moves every record, actor, bar, and the chart head without a jump", () => {
    let previous = frames[0];
    for (const t of frames.slice(1)) {
      for (let offset = 0; offset < TOTAL; offset++) {
        const a = recordPose(offset, previous);
        const b = recordPose(offset, t);
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.06);
        expect(Math.abs(b.label - a.label)).toBeLessThan(0.08);
      }
      expect(Math.abs(producerX(t) - producerX(previous))).toBeLessThan(0.06);
      expect(Math.abs(consumerX(t) - consumerX(previous))).toBeLessThan(0.06);
      const [ax, ay] = chartHead(previous);
      const [bx, by] = chartHead(t);
      expect(Math.hypot(bx - ax, by - ay)).toBeLessThan(0.06);
      expect(
        Math.abs(bars(t).backlog[1] - bars(previous).backlog[1]),
      ).toBeLessThan(0.06);
      previous = t;
    }
  });

  it("launches each record from inside the producer and lands it exactly", () => {
    for (let offset = 2; offset < TOTAL; offset++) {
      const launch = landingTime(offset) - FLIGHT;
      const start = recordPose(offset, launch + 1e-6);
      expect(Math.abs(start.x - producerX(launch))).toBeLessThan(0.01);
      expect(start.y + RECORD[1] / 2).toBeLessThan(
        PRODUCER.y + PRODUCER.size[1] / 2,
      );
      const rest = recordPose(offset, landingTime(offset));
      expect(rest.x).toBeCloseTo(slotX(offset), 9);
      expect(rest.y).toBeCloseTo(RECORD_Y, 9);
      expect(rest.label).toBe(1);
      expect(recordPose(offset, launch - 0.01).visible).toBe(false);
    }
  });

  it("draws the backlog bar exactly from the consumer to the log end", () => {
    for (const t of [0, 4, 6, 9, END]) {
      const { read, backlog } = bars(t);
      expect(read[1]).toBeCloseTo(edgeX(position(t)), 9);
      expect(backlog[1] - backlog[0]).toBeCloseTo(
        edgeX(logEnd(t)) - edgeX(position(t)),
        9,
      );
    }
  });

  it("plots the model's lag, revealed up to the time cursor", () => {
    CHART_SAMPLES.forEach(([x, y], i) => {
      const t = Math.min(END, i * CHART_STEP);
      expect(x).toBeCloseTo(chartX(t), 9);
      expect(y).toBeCloseTo(chartY(lag(t)), 9);
    });
    expect(chartSegments(0)).toBe(0);
    expect(chartSegments(END)).toBe(CHART_SAMPLES.length - 1);
    const [hx, hy] = chartHead(5);
    expect(hx).toBeCloseTo(chartX(5), 9);
    expect(hy).toBeCloseTo(chartY(lag(5)), 9);
  });
});
