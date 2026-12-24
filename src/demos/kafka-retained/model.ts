/**
 * One partition log read by three consumer groups on one continuous clock.
 * Kafka stores each record once; a group stores only the next offset it will
 * read. The producer appends while every group reads, so the story moves as
 * concurrent rates rather than turns. Every value is a pure function of
 * seconds, shared by the scene, the table, and the tests. This is a teaching
 * model, not a broker or consumer implementation.
 */
export const GROUPS = ["shipping", "fraud", "analytics"] as const;
export type GroupId = (typeof GROUPS)[number];
export type Positions = Record<GroupId, number>;

export const GROUP_LABEL: Record<GroupId, string> = {
  shipping: "Shipping",
  fraud: "Fraud",
  analytics: "Analytics",
};

// Shared with the Kafka Partitioning key palette so the article keeps one
// set of identity colors.
export const GROUP_COLOR: Record<GroupId, string> = {
  shipping: "#d87842",
  fraud: "#527cad",
  analytics: "#66886b",
};

export const CAPACITY = 10;

/**
 * Each record keeps one light tint, stepping around the hue wheel, so a copy
 * fetched into a group is recognizably the same record. Records stay lighter
 * than the saturated group colors.
 */
export const recordColor = (offset: number) =>
  `hsl(${(offset * 36 + 12) % 360}, 66%, 74%)`;

export type RetainedState = {
  logEnd: number;
  positions: Positions;
};

/** Offsets 0–3 are stored before the story starts. */
export const INITIAL_LOG = 4;
/** Seconds from leaving the producer to resting in the log. */
export const FLIGHT = 1;
/** The producer lands one record every 0.9 s while the groups read. */
export const LANDINGS = Array.from(
  { length: CAPACITY - INITIAL_LOG },
  (_, i) => 1 + i * 0.9,
);

/** When record `offset` comes to rest; stored records rest from the start. */
export const landingTime = (offset: number) =>
  offset < INITIAL_LOG ? 0 : LANDINGS[offset - INITIAL_LOG];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Smoothstep: zero velocity at both ends, so arrivals settle rather than stop. */
export const smooth = (s: number) => s * s * (3 - 2 * s);

/** 0 before launch, 1 at rest. Flights overlap, so the producer streams. */
export function flight(offset: number, seconds: number) {
  if (offset < INITIAL_LOG) return 1;
  const land = landingTime(offset);
  // Snap at the scheduled landing so float error never leaves a record short.
  if (seconds >= land - 1e-9) return 1;
  return clamp01((seconds - (land - FLIGHT)) / FLIGHT);
}

// The log end slides one slot while each record descends into place.
const settle = (s: number) => smooth(clamp01((s - 0.6) / 0.4));

/** Continuous log end, in offsets: no group can read past it. */
export function logEnd(seconds: number) {
  let end = INITIAL_LOG;
  for (let offset = INITIAL_LOG; offset < CAPACITY; offset++) {
    end += settle(flight(offset, seconds));
  }
  return end;
}

/** Records at rest; the integer LOG-END-OFFSET the table reports. */
export function landed(seconds: number) {
  let count = INITIAL_LOG;
  for (let offset = INITIAL_LOG; offset < CAPACITY; offset++) {
    if (flight(offset, seconds) >= 1) count++;
  }
  return count;
}

// Analytics' script: read slowly, stop at offset 2, restart from that saved
// offset, then reset to the earliest offset and read 0–3 again.
const ANALYTICS_RATE = 0.7;
export const SAVED = 2;
export const STOPPED_AT = SAVED / ANALYTICS_RATE;
export const RESTART = 6.2;
const RESTART_RATE = 1.4;
const RESET_FROM = 5;
const RESTARTED_TO = RESTART + (RESET_FROM - SAVED) / RESTART_RATE;
export const RESET_START = RESTARTED_TO + 0.3;
export const RESET_GLIDE = 0.8;
const REREAD = RESET_START + RESET_GLIDE + 0.25;
const REREAD_RATE = 1.6;
export const REREAD_TO = 4;
/** The story settles once Analytics has read offsets 0–3 again. */
export const END = REREAD + REREAD_TO / REREAD_RATE;

function analytics(t: number) {
  if (t <= STOPPED_AT) return ANALYTICS_RATE * Math.max(0, t);
  if (t <= RESTART) return SAVED;
  if (t <= RESTARTED_TO) return SAVED + RESTART_RATE * (t - RESTART);
  if (t <= RESET_START) return RESET_FROM;
  if (t <= RESET_START + RESET_GLIDE) {
    // A reset moves the saved offset; it reads nothing, so it glides back.
    return RESET_FROM * (1 - smooth((t - RESET_START) / RESET_GLIDE));
  }
  if (t <= REREAD) return 0;
  return Math.min(REREAD_TO, REREAD_RATE * (t - REREAD));
}

// Shipping and Fraud read at fixed rates but never past the log end. Fraud
// finishes its current record and holds, so the story ends settled.
const RATES = { shipping: 1.5, fraud: 0.8 } as const;
const FRAUD_FINAL = 9;
const STEP = 1 / 1000;
const HORIZON = END + 1;

function integrate(rate: number, cap: number) {
  const samples = new Float64Array(Math.ceil(HORIZON / STEP) + 1);
  let position = 0;
  for (let i = 1; i < samples.length; i++) {
    position = Math.min(logEnd(i * STEP), cap, position + rate * STEP);
    samples[i] = position;
  }
  return samples;
}

const SAMPLES = {
  shipping: integrate(RATES.shipping, CAPACITY),
  fraud: integrate(RATES.fraud, FRAUD_FINAL),
};

function sample(samples: Float64Array, seconds: number) {
  const x = Math.min(Math.max(seconds, 0), HORIZON) / STEP;
  const i = Math.min(Math.floor(x), samples.length - 2);
  return samples[i] + (samples[i + 1] - samples[i]) * (x - i);
}

/** A group's continuous position: the next offset it will read. */
export function position(group: GroupId, seconds: number) {
  if (group === "analytics") return analytics(Math.min(seconds, HORIZON));
  return sample(SAMPLES[group], seconds);
}

export const positions = (seconds: number): Positions => ({
  shipping: position("shipping", seconds),
  fraud: position("fraud", seconds),
  analytics: position("analytics", seconds),
});

/** True while the group fetches records; a reset moves without reading. */
export const reading = (group: GroupId, seconds: number) =>
  position(group, seconds + 1e-3) > position(group, seconds) + 1e-9;

const falling = (group: GroupId, seconds: number) =>
  position(group, seconds + 1e-3) < position(group, seconds) - 1e-9;

/**
 * Whole-record state for the table: a group's offset counts a record once
 * its copy arrives, and during a reset the offset drops as the marker passes.
 */
export function stateAt(seconds: number): RetainedState {
  const whole = (group: GroupId) => {
    const p = position(group, seconds);
    return falling(group, seconds) ? Math.ceil(p - 1e-6) : Math.floor(p + 1e-6);
  };
  return {
    logEnd: landed(seconds),
    positions: {
      shipping: whole("shipping"),
      fraud: whole("fraud"),
      analytics: whole("analytics"),
    },
  };
}

export const lag = (state: RetainedState, group: GroupId) =>
  state.logEnd - state.positions[group];

export function summary(state: RetainedState) {
  return GROUPS.map((group) => ({
    group,
    current: state.positions[group],
    logEnd: state.logEnd,
    lag: lag(state, group),
  }));
}

export const FINAL = stateAt(END);

export type Phase = { start: number; caption: string };

export const PHASES: readonly Phase[] = [
  {
    start: 0,
    caption:
      "The producer appends while each group reads at its own pace. Reading copies a record; the log keeps it.",
  },
  {
    start: STOPPED_AT,
    caption: `Analytics stops at offset ${SAVED}. Its saved offset holds while the log grows and the other groups keep reading.`,
  },
  {
    start: RESTART,
    caption: `Analytics restarts from its saved offset, ${SAVED}, and reads on.`,
  },
  {
    start: RESET_START,
    caption: `Analytics is reset to the earliest offset and reads 0–${REREAD_TO - 1} again. The log and the other groups are unaffected.`,
  },
  {
    start: END,
    caption: `One stored log, three positions: ${GROUPS.map(
      (g) =>
        `${GROUP_LABEL[g]} at ${FINAL.positions[g]} (lag ${lag(FINAL, g)})`,
    ).join(", ")}.`,
  },
];

export function phaseAt(seconds: number) {
  for (let i = PHASES.length - 1; i >= 0; i--) {
    if (seconds >= PHASES[i].start - 1e-9) return i;
  }
  return 0;
}

/** Step stops: each phase's start after the first; the last is the end. */
export const STOPS = PHASES.slice(1).map((phase) => phase.start);
