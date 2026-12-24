import { describe, expect, it } from "vitest";
import { ANALYTICS_X, BREAK_X, RECORD_Y, slotX } from "./layout";
import {
  directFails,
  END,
  logEnd,
  offline,
  ORDERS,
  PHASES,
  position,
  readAt,
  sendAt,
} from "./model";
import { copyPose, directPose, recordPose, tileOpacity } from "./motion";

const FRAME = 1 / 120;

function sample(seconds: number) {
  const values = [offline(seconds), logEnd(seconds), position(seconds)];
  for (let i = 0; i < ORDERS; i++) {
    const send = sendAt(i, seconds);
    const record = recordPose(i, send);
    const call = directPose(send, directFails(i));
    const copy = copyPose(i, readAt(i, seconds));
    values.push(
      record.x,
      record.y,
      record.label,
      call.x,
      call.y,
      call.opacity,
      call.red,
      tileOpacity(send),
      copy.x,
      copy.y,
      copy.scale,
    );
  }
  return values;
}

describe("Independent processing motion", () => {
  it("never jumps between frames, including across phase boundaries", () => {
    let previous = sample(0);
    for (let t = FRAME; t <= END + FRAME; t += FRAME) {
      const next = sample(Math.min(t, END));
      next.forEach((value, i) => {
        expect(Math.abs(value - previous[i])).toBeLessThan(0.12);
      });
      previous = next;
    }
    for (const phase of PHASES) {
      const a = sample(phase.start - 1e-6);
      const b = sample(phase.start + 1e-6);
      a.forEach((value, i) =>
        expect(Math.abs(value - b[i])).toBeLessThan(1e-3),
      );
    }
  });

  it("lands every record exactly in its slot", () => {
    for (let i = 0; i < ORDERS; i++) {
      const rest = recordPose(i, sendAt(i, END));
      expect(rest.x).toBeCloseTo(slotX(i), 10);
      expect(rest.y).toBeCloseTo(RECORD_Y, 10);
    }
  });

  it("delivers online calls into Analytics and drops failed ones at the break", () => {
    for (let i = 0; i < ORDERS; i++) {
      const near = directPose(1 - 1e-4, directFails(i));
      if (directFails(i)) {
        expect(near.x).toBeGreaterThan(BREAK_X - 0.4);
        expect(near.opacity).toBeLessThan(0.01);
      } else {
        expect(near.x).toBeCloseTo(ANALYTICS_X, 2);
      }
      expect(directPose(1, directFails(i)).visible).toBe(false);
    }
  });

  it("ends each read copy inside Analytics while the record stays", () => {
    for (let i = 0; i < ORDERS; i++) {
      expect(readAt(i, END)).toBe(1);
      expect(copyPose(i, 1).visible).toBe(false);
      expect(copyPose(i, 1 - 1e-4).x).toBeCloseTo(ANALYTICS_X, 2);
      expect(recordPose(i, sendAt(i, END)).visible).toBe(true);
    }
  });

  it("keeps several things moving at once: no dead time before the end", () => {
    const lastPhase = PHASES.at(-1)!.start;
    let idle = 0;
    let longest = 0;
    for (let t = 0.3; t <= lastPhase; t += FRAME) {
      const moving = Array.from({ length: ORDERS }, (_, i) => {
        const s = sendAt(i, t);
        const r = readAt(i, t);
        return (s > 0 && s < 1) || (r > 0 && r < 1);
      }).some(Boolean);
      idle = moving ? 0 : idle + FRAME;
      longest = Math.max(longest, idle);
    }
    expect(longest).toBeLessThanOrEqual(0.6);
  });
});
