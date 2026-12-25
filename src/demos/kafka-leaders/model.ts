/**
 * A producer bootstraps from one broker, caches which broker leads each
 * partition, then sends every keyed record straight to its partition's
 * leader. Every value is a pure function of seconds, so the scene, the
 * table, and the tests sample the same schedule. This is a teaching model,
 * not a client implementation.
 */
import { KEY_COLORS, KEYS, murmur2 } from "~/demos/kafka-partitioning/model";

export type BrokerId = 0 | 1 | 2;

export const PARTITIONS = 3;
export const partitionOf = (key: string) =>
  (murmur2(key) & 0x7fffffff) % PARTITIONS;

// Leaders are deliberately not numbered like their brokers: placement is a
// cluster assignment, not a property of the partition number.
export const LEADER_OF_PARTITION: readonly BrokerId[] = [1, 2, 0];

// Any broker can answer a metadata request; the producer starts from one of
// its bootstrap.servers.
export const BOOTSTRAP: BrokerId = 0;
export const BROKERS: readonly BrokerId[] = [0, 1, 2];

/** Keys in send order; each hashes to a fixed partition. */
export const SEQUENCE = [
  "order-101",
  "order-102",
  "order-113",
  "order-103",
  "order-129",
  "order-101",
  "order-109",
  "order-102",
  "order-113",
  "order-101",
  "order-103",
  "order-129",
] as const;
export type LeaderKey = (typeof SEQUENCE)[number];

export const keyColor = (key: LeaderKey) => KEY_COLORS[KEYS.indexOf(key)];
export const shortKey = (key: string) => key.replace("order-", "");

/**
 * Each broker's identity color, carried by its box, platform, route, name and
 * the cache row that points to it. Each hue contrasts with the key colors of
 * the records that broker stores: violet holds teal and gold, rose holds
 * blue, green and purple, cobalt holds orange.
 */
export const BROKER_COLOR: Record<BrokerId, string> = {
  0: "#7a4fc4",
  1: "#d1477a",
  2: "#2f6bc4",
};

/** The metadata request to the bootstrap broker, then its reply. */
export const REQUEST = { start: 0, end: 0.9 };
export const RESPONSE = { start: 0.9, end: 1.8 };
/** Cache rows appear one after another as the reply is read. */
export const CACHE_STAGGER = 0.12;
export const CACHE_FADE = 0.25;
export const cachedAt = (partition: number) =>
  RESPONSE.end + partition * CACHE_STAGGER;
export const CACHE_FILLED = cachedAt(PARTITIONS - 1) + CACHE_FADE;

/** Sends begin once the cache is filled; flights overlap. */
export const SEND_START = CACHE_FILLED + 0.05;
export const INTERVAL = 0.75;
export const FLIGHT = 1.1;

export type LeaderRecord = {
  index: number;
  key: LeaderKey;
  partition: number;
  broker: BrokerId;
  /** Position in the leader's log for this partition. */
  slot: number;
  launch: number;
  land: number;
};

export const RECORDS: readonly LeaderRecord[] = (() => {
  const next = [0, 0, 0];
  return SEQUENCE.map((key, index) => {
    const partition = partitionOf(key);
    const broker = LEADER_OF_PARTITION[partition];
    const launch = SEND_START + index * INTERVAL;
    return {
      index,
      key,
      partition,
      broker,
      slot: next[broker]++,
      launch,
      land: launch + FLIGHT,
    };
  });
})();

export const LAST_LANDING = RECORDS[RECORDS.length - 1].land;
export const END = LAST_LANDING + 0.5;
/** Slots per log: the busiest leader's records plus one empty slot. */
export const CAPACITY =
  Math.max(
    ...BROKERS.map((b) => RECORDS.filter((r) => r.broker === b).length),
  ) + 1;

/** Whole records resting on `broker` by `seconds`. */
export const landedOn = (broker: BrokerId, seconds: number) =>
  RECORDS.filter((r) => r.broker === broker && seconds >= r.land - 1e-9).length;

/** The most recently launched record, if any. */
export const latestLaunch = (seconds: number) =>
  [...RECORDS].reverse().find((r) => seconds >= r.launch - 1e-9);

export const FINAL_COUNTS = BROKERS.map((b) => landedOn(b, END));

export type PhaseId = "bootstrap" | "cache" | "send" | "summary";
export type Phase = { id: PhaseId; start: number; caption: string };

const leaderMap = LEADER_OF_PARTITION.map(
  (broker, partition) => `P${partition} → Broker ${broker}`,
).join(", ");

export const PHASES: readonly Phase[] = [
  {
    id: "bootstrap",
    start: 0,
    caption: `The producer asks bootstrap Broker ${BOOTSTRAP} for cluster metadata. Any broker can answer.`,
  },
  {
    id: "cache",
    start: RESPONSE.start,
    caption: `Broker ${BOOTSTRAP} replies with each partition's leader, and the producer caches the map: ${leaderMap}.`,
  },
  {
    id: "send",
    start: SEND_START,
    caption:
      "The producer hashes each key to a partition, looks up that partition's leader in its cache, and sends the record straight to that broker.",
  },
  {
    id: "summary",
    start: LAST_LANDING,
    caption: `${RECORDS.length} records · each sent straight to its partition's leader · ${BROKERS.map((b) => `Broker ${b}: ${FINAL_COUNTS[b]}`).join(", ")}.`,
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
