/**
 * Checkout sends the same orders to Analytics two ways at once: a direct
 * synchronous call without retries, and an append to Kafka that Analytics
 * reads at its own pace. Analytics goes offline for a while. Every value is
 * a pure function of seconds on one clock, so the scene, the table, and the
 * tests sample the same curves. This is a teaching model, not a client or
 * broker implementation.
 */

export const ORDERS = 10;
/** Checkout sends a new order every INTERVAL seconds, on both paths. */
export const INTERVAL = 1.05;
const FIRST_LAUNCH = 0.3;
/**
 * Seconds from leaving Checkout to arriving. Longer than INTERVAL, so the
 * next order leaves before the previous one lands.
 */
export const SEND = 1.5;
/**
 * Fraction of a direct call's flight at which it reaches Analytics' side of
 * the beam. Whether Analytics is online at that moment decides the call.
 */
export const REACH = 0.6;
/** Analytics reads at most this many records per second while online. */
export const CAPACITY = 1.8;
/** Seconds for a read copy to travel from the log into Analytics. */
export const READ = 0.8;

/** Analytics is offline between these times; it fades over FADE seconds. */
export const OUTAGE = { start: 3.8, end: 6.9 };
const FADE = 0.5;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);

export const launchTime = (index: number) => FIRST_LAUNCH + index * INTERVAL;
export const landTime = (index: number) => launchTime(index) + SEND;
/** When a direct call reaches Analytics' end of the beam. */
export const arrivalTime = (index: number) => launchTime(index) + REACH * SEND;

/** 0 online, 1 offline; continuous so Analytics fades between the two. */
export function offline(seconds: number) {
  const fadeIn = smooth(clamp01((seconds - OUTAGE.start + FADE / 2) / FADE));
  const fadeOut = smooth(clamp01((seconds - OUTAGE.end + FADE / 2) / FADE));
  return fadeIn * (1 - fadeOut);
}

/** A direct call fails if Analytics is offline when the call arrives. */
export const directFails = (index: number) =>
  offline(arrivalTime(index)) >= 0.5;

/** Snap at the scheduled end so float error never leaves an object short. */
function progress(seconds: number, start: number, duration: number) {
  if (seconds >= start + duration - 1e-9) return 1;
  return clamp01((seconds - start) / duration);
}

/** Order `index` on both paths: 0 not yet sent, 1 settled. */
export const sendAt = (index: number, seconds: number) =>
  progress(seconds, launchTime(index), SEND);

// The log end slides one slot as each appended record settles, so Analytics
// only reads records that have essentially landed.
const settle = (s: number) => smooth(clamp01((s - 0.8) / 0.2));

/** Continuous log end, in offsets: what Analytics can read up to. */
export function logEnd(seconds: number) {
  let end = 0;
  for (let i = 0; i < ORDERS; i++) end += settle(sendAt(i, seconds));
  return end;
}

/** Records at rest in the log. Appends never fail. */
export function appended(seconds: number) {
  let count = 0;
  for (let i = 0; i < ORDERS; i++) if (sendAt(i, seconds) >= 1) count++;
  return count;
}

const LAST_LAND = landTime(ORDERS - 1);
const STEP = 1 / 1000;
const HORIZON = LAST_LAND + 8;

// Analytics reads as fast as its capacity allows while online, never past
// the log end. Integrate once at a fine step; positions between samples
// interpolate, so the curve is continuous and identical for every caller.
const POSITIONS: Float64Array = (() => {
  const samples = new Float64Array(Math.ceil(HORIZON / STEP) + 1);
  let position = 0;
  for (let i = 1; i < samples.length; i++) {
    const t = i * STEP;
    const rate = CAPACITY * (1 - offline(t));
    position = Math.min(logEnd(t), position + rate * STEP);
    samples[i] = position;
  }
  return samples;
})();

/** Analytics' continuous read position: the next offset it will read. */
export function position(seconds: number) {
  const x = Math.min(Math.max(seconds, 0), HORIZON) / STEP;
  const i = Math.min(Math.floor(x), POSITIONS.length - 2);
  const f = x - i;
  return POSITIONS[i] + (POSITIONS[i + 1] - POSITIONS[i]) * f;
}

/** Continuous lag: log end minus Analytics' position. */
export const lagCurve = (seconds: number) =>
  Math.max(0, logEnd(seconds) - position(seconds));

/**
 * Whole-record lag. A caught-up Analytics trails each landing by under half
 * a record; the bias keeps that from reading as "lag 1".
 */
export const lag = (seconds: number) =>
  Math.max(0, Math.round(lagCurve(seconds) - 0.15));

/** When Analytics' position passes the middle of record `offset`. */
export const readStart = (() => {
  const starts = Array.from({ length: ORDERS }, () => HORIZON);
  let next = 0;
  for (let i = 0; i < POSITIONS.length && next < ORDERS; i++) {
    while (next < ORDERS && POSITIONS[i] >= next + 0.5) {
      starts[next] = i * STEP;
      next++;
    }
  }
  return (offset: number) => starts[offset];
})();

/** A read copy's progress from its record into Analytics: 0 to 1. */
export const readAt = (offset: number, seconds: number) =>
  progress(seconds, readStart(offset), READ);

/** The story ends once the last order is stored, read, and delivered. */
export const END = (() => {
  const lastRead = readStart(ORDERS - 1) + READ;
  return Math.ceil(Math.max(lastRead, LAST_LAND) * 10) / 10 + 0.2;
})();

/** Whole counts for labels and the table: only settled outcomes count. */
export function countsAt(seconds: number) {
  let ok = 0;
  let failed = 0;
  for (let i = 0; i < ORDERS; i++) {
    if (sendAt(i, seconds) < 1) continue;
    if (directFails(i)) failed++;
    else ok++;
  }
  const stored = appended(seconds);
  const behind = Math.min(stored, lag(seconds));
  return { ok, failed, appended: stored, read: stored - behind, lag: behind };
}

export type Counts = ReturnType<typeof countsAt>;

export const PEAK_LAG = (() => {
  let peak = 0;
  for (let t = 0; t <= END; t += 0.01) peak = Math.max(peak, countsAt(t).lag);
  return peak;
})();

/** First time after the outage at which Analytics has read every stored order. */
const CAUGHT_UP = (() => {
  for (let t = OUTAGE.end; t <= END; t += 0.01) {
    if (countsAt(t).lag === 0 && t > OUTAGE.end + FADE) return t;
  }
  return END;
})();

export function summary(seconds: number) {
  const counts = countsAt(seconds);
  return {
    sent: counts.ok + counts.failed,
    directOk: counts.ok,
    directFailed: counts.failed,
    kafkaOk: counts.appended,
    // Appends in this model never fail; an unsettled order is in flight.
    kafkaFailed: 0,
    peakLag: PEAK_LAG,
    lag: counts.lag,
  };
}

export function summaryCaption() {
  const s = summary(END);
  return `Direct: ${s.directFailed} of ${s.sent} orders failed. Kafka: ${s.kafkaFailed} failed; lag peaked at ${s.peakLag}, now ${s.lag}.`;
}

export type Phase = { id: string; start: number; caption: string };

export const PHASES: readonly Phase[] = [
  {
    id: "online",
    start: 0,
    caption:
      "Checkout sends each order down both paths. Analytics is online, so both deliver.",
  },
  {
    id: "outage",
    start: OUTAGE.start,
    caption:
      "Analytics goes offline. Direct calls fail at the break; Kafka keeps storing orders, and lag grows.",
  },
  {
    id: "recovery",
    start: OUTAGE.end,
    caption:
      "Analytics returns and reads from its saved offset faster than Checkout writes, catching up while new orders arrive.",
  },
  {
    id: "summary",
    start: Math.max(CAUGHT_UP, LAST_LAND),
    caption: summaryCaption(),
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
