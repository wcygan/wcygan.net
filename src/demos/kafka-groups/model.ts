/**
 * One topic with three partitions: a producer appends to them while two
 * static consumer groups read them at the same time. Within a group each
 * partition has exactly one owner; each group reads every partition. Every
 * value is a pure function of seconds on one clock, so the scene, the table,
 * and the tests sample the same curves. This is a teaching model, not a group
 * coordinator, assignor, or client.
 */
export const PARTITIONS = [0, 1, 2] as const;
export type PartitionId = (typeof PARTITIONS)[number];

/** Records per partition at the end; offsets 0–7 in each log. */
export const RECORDS = 8;
export const TOTAL_RECORDS = RECORDS * PARTITIONS.length;

export const GROUPS = ["shipping", "analytics"] as const;
export type GroupId = (typeof GROUPS)[number];

export type Member = {
  name: string;
  color: string;
  /** Adjacent partitions, so one docked box can cover them. */
  partitions: readonly PartitionId[];
};

export const GROUP_LABEL: Record<GroupId, string> = {
  shipping: "Shipping",
  analytics: "Analytics",
};

export const MEMBERS: Record<GroupId, readonly Member[]> = {
  shipping: [
    { name: "1", color: "#d87842", partitions: [0, 1] },
    { name: "2", color: "#527cad", partitions: [2] },
  ],
  analytics: [
    { name: "A", color: "#9561c9", partitions: [0] },
    { name: "B", color: "#cda52e", partitions: [1] },
    { name: "C", color: "#2b9991", partitions: [2] },
  ],
};

/** The one member of `group` that owns partition `p`. */
export function ownerOf(group: GroupId, p: PartitionId): Member {
  const owners = MEMBERS[group].filter((m) => m.partitions.includes(p));
  if (owners.length !== 1) throw new Error(`${group} P${p} needs one owner`);
  return owners[0];
}

/** The producer writes this many records per second to each partition. */
export const WRITE_RATE = 1;
/** Every member processes at most this many records per second in total. */
export const MEMBER_CAPACITY = 1.2;
/** Seconds from leaving the producer to resting in the log. */
export const FLIGHT = 0.9;

/**
 * A member splits its capacity evenly across the partitions it owns; a
 * teaching simplification, not a claim about real consumer scheduling.
 */
export const readRate = (group: GroupId, p: PartitionId) =>
  MEMBER_CAPACITY / ownerOf(group, p).partitions.length;

/** Round robin across partitions, so every log fills together. */
export const writeOrder = (p: PartitionId, offset: number) =>
  offset * PARTITIONS.length + p;

const TOTAL_RATE = WRITE_RATE * PARTITIONS.length;

/** When record `offset` of partition `p` comes to rest in its slot. */
export const landingTime = (p: PartitionId, offset: number) =>
  FLIGHT + writeOrder(p, offset) / TOTAL_RATE;

/** The producer's last record lands here; then it stops writing. */
export const WRITES_END = landingTime(
  PARTITIONS[PARTITIONS.length - 1],
  RECORDS - 1,
);

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);

/** 0 before launch, 1 at rest. */
export function flight(p: PartitionId, offset: number, seconds: number) {
  const land = landingTime(p, offset);
  if (seconds >= land - 1e-9) return 1;
  return clamp01((seconds - (land - FLIGHT)) / FLIGHT);
}

// The log end slides one slot while each record descends into place.
const settle = (s: number) => smooth(clamp01((s - 0.6) / 0.4));

/** Continuous log end of partition `p`, in offsets. */
export function logEnd(p: PartitionId, seconds: number) {
  let end = 0;
  for (let offset = 0; offset < RECORDS; offset++) {
    end += settle(flight(p, offset, seconds));
  }
  return end;
}

/** Records at rest in partition `p`; the integer log end the table reports. */
export function landed(p: PartitionId, seconds: number) {
  let count = 0;
  while (count < RECORDS && flight(p, count, seconds) >= 1) count++;
  return count;
}

// Each group reads each partition as fast as its owner's share allows, but
// never past the log end. Integrate once at a fine step; positions between
// samples interpolate, so every curve is continuous and identical for every
// caller.
const STEP = 1 / 1000;
const HORIZON = 20;
const key = (group: GroupId, p: PartitionId) => `${group}-${p}`;
const POSITIONS = new Map<string, Float64Array>();
{
  const length = Math.ceil(HORIZON / STEP) + 1;
  const series = GROUPS.flatMap((group) =>
    PARTITIONS.map((p) => ({ group, p, samples: new Float64Array(length) })),
  );
  const at = series.map(() => 0);
  for (let i = 1; i < length; i++) {
    const ends = PARTITIONS.map((p) => logEnd(p, i * STEP));
    series.forEach(({ group, p, samples }, s) => {
      at[s] = Math.min(ends[p], at[s] + readRate(group, p) * STEP);
      samples[i] = at[s];
    });
  }
  for (const { group, p, samples } of series) {
    POSITIONS.set(key(group, p), samples);
  }
}

/** A group's continuous position in partition `p`: the next offset it reads. */
export function position(group: GroupId, p: PartitionId, seconds: number) {
  const samples = POSITIONS.get(key(group, p))!;
  const x = Math.min(Math.max(seconds, 0), HORIZON) / STEP;
  const i = Math.min(Math.floor(x), samples.length - 2);
  const f = x - i;
  // Interpolating between samples can overshoot an easing log end by a hair;
  // clamping keeps the cursor behind it, and both curves are continuous.
  return Math.min(
    logEnd(p, seconds),
    samples[i] + (samples[i + 1] - samples[i]) * f,
  );
}

/** Records written to `p` but not yet read by `group`. */
export const lag = (group: GroupId, p: PartitionId, seconds: number) =>
  Math.max(0, logEnd(p, seconds) - position(group, p, seconds));

/** A group's largest lag across the partitions it reads. */
export const groupLag = (group: GroupId, seconds: number) =>
  Math.max(...PARTITIONS.map((p) => lag(group, p, seconds)));

/** First time after the producer stops at which every cursor is at the end. */
export const CAUGHT_UP = (() => {
  for (let t = WRITES_END; t <= HORIZON; t += STEP) {
    if (GROUPS.every((g) => groupLag(g, t) < 1e-6)) return t;
  }
  return HORIZON;
})();

/** The story ends a moment after the last record is read. */
export const END = Math.ceil((CAUGHT_UP + 0.2) * 10) / 10;

/** Each group's largest backlog at any moment, in whole records. */
export const PEAK: Record<GroupId, number> = Object.fromEntries(
  GROUPS.map((group) => {
    let peak = 0;
    for (let t = 0; t <= END; t += 0.01)
      peak = Math.max(peak, groupLag(group, t));
    return [group, Math.round(peak)];
  }),
) as Record<GroupId, number>;

/** When Shipping's member 1, the slowest reader, finishes. */
export const LAST_READ = CAUGHT_UP;

export type PhaseId = "producing" | "draining" | "caught-up";

export type Phase = {
  id: PhaseId;
  start: number;
  end: number;
  caption: string;
};

export const PHASES: readonly Phase[] = [
  {
    id: "producing",
    start: 0,
    end: WRITES_END,
    caption: `The producer writes ${WRITE_RATE} record/s to each partition while both groups read at the same time. Every member reads ${MEMBER_CAPACITY} records/s, so Shipping's member 1, which splits that across P0 and P1, falls behind.`,
  },
  {
    id: "draining",
    start: WRITES_END,
    end: CAUGHT_UP,
    caption:
      "The producer stops. Every cursor reads on to the end of its partition; Shipping's member 1, with two partitions to read, finishes last.",
  },
  {
    id: "caught-up",
    start: CAUGHT_UP,
    end: END,
    caption: `Each group read all ${TOTAL_RECORDS} records on its own. Shipping fell up to ${PEAK.shipping} records behind on P0 and P1; Analytics stayed within ${PEAK.analytics}.`,
  },
];

export const phaseAt = (seconds: number) => {
  for (let i = PHASES.length - 1; i >= 0; i--) {
    if (seconds >= PHASES[i].start - 1e-9) return i;
  }
  return 0;
};

/** Step stops: each phase boundary, then the end. */
export const STOPS = [...PHASES.slice(1).map((phase) => phase.start), END];

/** What the table shows: whole records landed and read. */
export type GroupsState = {
  phase: number;
  produced: readonly number[];
  read: Record<GroupId, readonly number[]>;
};

// A record counts as read once the group's cursor has passed it.
const readCounts = (group: GroupId, seconds: number) =>
  PARTITIONS.map((p) => Math.floor(position(group, p, seconds) + 1e-6));

export function stateAt(seconds: number): GroupsState {
  return {
    phase: phaseAt(seconds),
    produced: PARTITIONS.map((p) => landed(p, seconds)),
    read: {
      shipping: readCounts("shipping", seconds),
      analytics: readCounts("analytics", seconds),
    },
  };
}

export const FINAL = stateAt(END);

export function summary(state: GroupsState) {
  return PARTITIONS.map((partition) => ({
    partition,
    logEnd: state.produced[partition],
    shipping: {
      owner: ownerOf("shipping", partition),
      read: state.read.shipping[partition],
    },
    analytics: {
      owner: ownerOf("analytics", partition),
      read: state.read.analytics[partition],
    },
  }));
}
