/**
 * Scene poses as pure functions of seconds. Each record is one object from
 * launch to rest: it starts hidden inside the producer and ends exactly in
 * its slot. Markers and the chart follow the model's continuous curves.
 */
import {
  END,
  FLIGHT,
  flight,
  lag,
  logEnd,
  position,
  smooth,
  written,
} from "./model";
import {
  chartX,
  chartY,
  CONSUMER,
  edgeX,
  PRODUCER,
  RECORD_Y,
  slotX,
} from "./layout";

/**
 * The producer sits over the slot of the next record it will send, so every
 * drop is short and lands just behind it.
 */
export const producerX = (seconds: number) =>
  edgeX(written(seconds + FLIGHT)) + PRODUCER.lead;

/** The consumer trails its read position: everything left of it is read. */
export const consumerX = (seconds: number) =>
  edgeX(position(seconds)) - CONSUMER.trail;

export function recordPose(offset: number, seconds: number) {
  const s = flight(offset, seconds);
  // Start where the producer was at launch; one eased parameter drives both
  // axes, so the record slows to rest instead of stopping abruptly.
  const from = producerX(seconds - s * FLIGHT);
  const e = smooth(s);
  return {
    x: from + (slotX(offset) - from) * e,
    y: PRODUCER.y + (RECORD_Y - PRODUCER.y) * e,
    visible: s > 0,
    // The offset appears as the record settles, never mid-drop.
    label: smooth(Math.min(1, Math.max(0, (s - 0.7) / 0.3))),
  };
}

/** Read and backlog bars on the consumer's lane, as x ranges. */
export function bars(seconds: number) {
  const read = edgeX(position(seconds));
  return {
    read: [edgeX(0), read] as const,
    backlog: [read, edgeX(logEnd(seconds))] as const,
  };
}

/** Chart samples: the line is drawn from these, revealed up to the cursor. */
export const CHART_STEP = 0.02;
export const CHART_SAMPLES = Array.from(
  { length: Math.floor(END / CHART_STEP) + 1 },
  (_, i) => {
    const t = Math.min(END, i * CHART_STEP);
    return [chartX(t), chartY(lag(t))] as const;
  },
);

/** Segments of the chart line fully drawn by `seconds`. */
export const chartSegments = (seconds: number) =>
  Math.max(
    0,
    Math.min(CHART_SAMPLES.length - 1, Math.floor(seconds / CHART_STEP)),
  );

/** The line's moving end, exactly at `seconds`. */
export const chartHead = (seconds: number) =>
  [chartX(seconds), chartY(lag(seconds))] as const;
