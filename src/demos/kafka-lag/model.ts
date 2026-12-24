/**
 * One partition, one producer, one consumer. Lag is the log end minus the
 * consumer's position: it grows only while records arrive faster than the
 * consumer can read them. Every value is a pure function of seconds, so the
 * scene, the chart, and the tests sample the same curves. This is a teaching
 * model, not a broker or client implementation.
 */

/** Records already written and read before the story starts. */
export const INITIAL = 2;
/** The consumer can process at most this many records per second. */
export const CAPACITY = 2;
/** Seconds from leaving the producer to resting in the log. */
export const FLIGHT = 0.7;

export type PhaseId = "steady" | "burst" | "drain" | "caught-up";

type PhaseSpec = { id: PhaseId; start: number; writes: number };

// The producer's rate changes by phase; the consumer's capacity never does.
const WRITE_PHASES: readonly PhaseSpec[] = [
  { id: "steady", start: 0, writes: 1 },
  { id: "burst", start: 3, writes: 4 },
  { id: "drain", start: 6, writes: 1 },
];
const WRITES_END = 13;

/** Records written by `seconds`, as a continuous count (piecewise linear). */
export function written(seconds: number) {
  const t = Math.min(Math.max(seconds, 0), WRITES_END);
  let total = INITIAL;
  WRITE_PHASES.forEach((phase, i) => {
    const end = WRITE_PHASES[i + 1]?.start ?? WRITES_END;
    total += phase.writes * Math.max(0, Math.min(t, end) - phase.start);
  });
  return total;
}

/** Offsets 0 … TOTAL − 1 exist once the producer finishes. */
export const TOTAL = Math.round(written(WRITES_END));

/** When record `offset` comes to rest: the written count reaches offset + 1. */
export function landingTime(offset: number) {
  if (offset < INITIAL) return 0;
  const target = offset + 1;
  let total = INITIAL;
  for (let i = 0; i < WRITE_PHASES.length; i++) {
    const phase = WRITE_PHASES[i];
    const end = WRITE_PHASES[i + 1]?.start ?? WRITES_END;
    const next = total + phase.writes * (end - phase.start);
    if (target <= next + 1e-9) {
      return phase.start + (target - total) / phase.writes;
    }
    total = next;
  }
  return WRITES_END;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);

/** 0 before launch, 1 at rest. */
export function flight(offset: number, seconds: number) {
  if (offset < INITIAL) return 1;
  const land = landingTime(offset);
  if (seconds >= land - 1e-9) return 1;
  return clamp01((seconds - (land - FLIGHT)) / FLIGHT);
}

// The log end slides one slot while each record descends into place.
const settle = (s: number) => smooth(clamp01((s - 0.6) / 0.4));

/** Continuous log end, in offsets: what the consumer can read up to. */
export function logEnd(seconds: number) {
  let end = INITIAL;
  for (let offset = INITIAL; offset < TOTAL; offset++) {
    end += settle(flight(offset, seconds));
  }
  return end;
}

/** Records at rest; the integer log end the table reports. */
export function landed(seconds: number) {
  let count = INITIAL;
  for (let offset = INITIAL; offset < TOTAL; offset++) {
    if (flight(offset, seconds) >= 1) count++;
  }
  return count;
}

// The consumer reads as fast as its capacity allows but never past the log
// end. Integrate once at a fine step; positions between samples interpolate,
// so the curve is continuous and identical for every caller.
const STEP = 1 / 1000;
const HORIZON = WRITES_END + 2;
const POSITIONS: Float64Array = (() => {
  const samples = new Float64Array(Math.ceil(HORIZON / STEP) + 1);
  let position = INITIAL;
  samples[0] = position;
  for (let i = 1; i < samples.length; i++) {
    const end = logEnd(i * STEP);
    position = Math.min(end, position + CAPACITY * STEP);
    samples[i] = position;
  }
  return samples;
})();

/** The consumer's continuous position: the next offset it will read. */
export function position(seconds: number) {
  const x = Math.min(Math.max(seconds, 0), HORIZON) / STEP;
  const i = Math.min(Math.floor(x), POSITIONS.length - 2);
  const f = x - i;
  return POSITIONS[i] + (POSITIONS[i + 1] - POSITIONS[i]) * f;
}

/** Lag in records: log end minus the consumer's position. */
export const lag = (seconds: number) =>
  Math.max(0, logEnd(seconds) - position(seconds));

/** First time after the burst at which the consumer has caught up. */
export const CAUGHT_UP = (() => {
  for (let t = 6; t <= HORIZON; t += STEP) {
    if (t > WRITES_END - 1e-9 && lag(t) < 1e-6) return t;
  }
  return HORIZON;
})();

/** The story ends once the last record is written and read. */
export const END = Math.ceil(CAUGHT_UP * 10) / 10;

export const PEAK = (() => {
  let peak = { lag: 0, at: 0 };
  for (let t = 0; t <= END; t += 0.01) {
    const value = lag(t);
    if (value > peak.lag) peak = { lag: value, at: t };
  }
  return peak;
})();

/** When the backlog first returns to zero after the peak. */
export const DRAINED = (() => {
  for (let t = PEAK.at; t <= END; t += 0.01) {
    if (lag(t) < 0.5) return t;
  }
  return END;
})();

export type Phase = {
  id: PhaseId;
  label: string;
  start: number;
  end: number;
  writes: number;
  reads: number;
  caption: string;
};

const WRITES_AFTER_BURST = WRITE_PHASES[2].writes;

export const PHASES: readonly Phase[] = [
  {
    id: "steady",
    label: "steady",
    start: 0,
    end: 3,
    writes: 1,
    reads: 1,
    caption: `The producer writes 1 record/s. The consumer could read ${CAPACITY}/s but is caught up, so lag stays at 0.`,
  },
  {
    id: "burst",
    label: "burst",
    start: 3,
    end: 6,
    writes: 4,
    reads: CAPACITY,
    caption: `A burst: the producer writes 4/s and the consumer reads at its limit of ${CAPACITY}/s. The log holds the growing backlog.`,
  },
  {
    id: "drain",
    label: "drain",
    start: 6,
    end: Math.round(DRAINED * 10) / 10,
    writes: WRITES_AFTER_BURST,
    reads: CAPACITY,
    caption: `The burst ends. Writes drop to ${WRITES_AFTER_BURST}/s while the consumer still reads ${CAPACITY}/s, so lag shrinks by 1 each second.`,
  },
  {
    id: "caught-up",
    label: "caught up",
    start: Math.round(DRAINED * 10) / 10,
    end: END,
    writes: WRITES_AFTER_BURST,
    reads: WRITES_AFTER_BURST,
    caption: `Lag peaked at ${Math.round(PEAK.lag)} records during the burst and drained to 0 in ${Math.round(DRAINED - 6)} s, once the consumer read faster than the producer wrote.`,
  },
];

export const phaseAt = (seconds: number) => {
  for (let i = PHASES.length - 1; i >= 0; i--) {
    if (seconds >= PHASES[i].start - 1e-9) return i;
  }
  return 0;
};

/** Step stops: each phase's start after the first, then the end. */
export const STOPS = [...PHASES.slice(1).map((phase) => phase.start), END];
