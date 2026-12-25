/**
 * Partition P0 has replicas on three brokers. The producer writes with
 * acks=all and the topic sets min.insync.replicas=2. Every value is a pure
 * function of seconds on one clock, so the scene, the table, and the tests
 * sample the same story. This is a teaching model, not a broker
 * implementation: it omits Kafka's broader eligible-leader-replica rules.
 */

export type BrokerId = 0 | 1 | 2;
export const BROKERS = [0, 1, 2] as const satisfies readonly BrokerId[];
export const MIN_IN_SYNC = 2;

export type RecordId = "A" | "B" | "C";
export const RECORDS = ["A", "B", "C"] as const satisfies readonly RecordId[];
/** Each record's slot in every replica log. */
export const SLOT_OF: Record<RecordId, number> = { A: 0, B: 1, C: 2 };

export type Endpoint =
  | { at: "producer" }
  | { at: "controller" }
  | { at: "broker"; broker: BrokerId }
  | { at: "slot"; broker: BrokerId; record: RecordId };

export type FlightKind =
  | "record"
  | "copy"
  | "fetch"
  | "ack"
  | "elect"
  | "metadata"
  | "reject";

/**
 * The path a flight rides. Producer tracks run between the producer and a
 * broker; replication tracks run between a leader and a follower; controller
 * tracks carry heartbeats and the election.
 */
export type TrackId =
  | "producer-0"
  | "producer-1"
  | "replica-0-1"
  | "replica-0-2"
  | "replica-1-2"
  | "controller-1";

export type Flight = {
  id: string;
  kind: FlightKind;
  /** What the moving thing says about itself; empty for an unnamed pulse. */
  label: string;
  from: Endpoint;
  to: Endpoint;
  track: TrackId;
  /** A fetch asks for this offset: the follower already stores every record before it. */
  fetchOffset?: number;
  start: number;
  end: number;
};

const slot = (broker: BrokerId, record: RecordId): Endpoint => ({
  at: "slot",
  broker,
  record,
});
const broker = (id: BrokerId): Endpoint => ({ at: "broker", broker: id });
const PRODUCER: Endpoint = { at: "producer" };
const CONTROLLER: Endpoint = { at: "controller" };

/**
 * The script. Concurrent followers fetch and copy in parallel; every other
 * flight starts as soon as the one it depends on lands.
 */
export const FLIGHTS: readonly Flight[] = [
  {
    id: "send-A",
    kind: "record",
    label: "A",
    track: "producer-0",
    from: PRODUCER,
    to: slot(0, "A"),
    start: 0.3,
    end: 1.4,
  },
  {
    id: "fetch-A-1",
    kind: "fetch",
    label: "",
    track: "replica-0-1",
    fetchOffset: 0,
    from: broker(1),
    to: broker(0),
    start: 1.4,
    end: 2.0,
  },
  {
    id: "fetch-A-2",
    kind: "fetch",
    label: "",
    track: "replica-0-2",
    fetchOffset: 0,
    from: broker(2),
    to: broker(0),
    start: 1.65,
    end: 2.35,
  },
  {
    id: "copy-A-1",
    kind: "copy",
    label: "A",
    track: "replica-0-1",
    from: slot(0, "A"),
    to: slot(1, "A"),
    start: 2.0,
    end: 2.8,
  },
  {
    id: "copy-A-2",
    kind: "copy",
    label: "A",
    track: "replica-0-2",
    from: slot(0, "A"),
    to: slot(2, "A"),
    start: 2.35,
    end: 3.35,
  },
  {
    id: "confirm-A-1",
    kind: "fetch",
    label: "B1 has A",
    track: "replica-0-1",
    fetchOffset: 1,
    from: broker(1),
    to: broker(0),
    start: 2.8,
    end: 3.4,
  },
  {
    id: "confirm-A-2",
    kind: "fetch",
    label: "B2 has A",
    track: "replica-0-2",
    fetchOffset: 1,
    from: broker(2),
    to: broker(0),
    start: 3.35,
    end: 4.0,
  },
  {
    id: "ack-A",
    kind: "ack",
    label: "ack A",
    track: "producer-0",
    from: broker(0),
    to: PRODUCER,
    start: 4.0,
    end: 4.85,
  },
  {
    id: "elect",
    kind: "elect",
    label: "leader → B1",
    track: "controller-1",
    from: CONTROLLER,
    to: broker(1),
    start: 6.2,
    end: 7.2,
  },
  {
    id: "metadata",
    kind: "metadata",
    label: "P0 leader: B1",
    track: "producer-1",
    from: broker(1),
    to: PRODUCER,
    start: 7.25,
    end: 8.1,
  },
  {
    id: "send-B",
    kind: "record",
    label: "B",
    track: "producer-1",
    from: PRODUCER,
    to: slot(1, "B"),
    start: 8.5,
    end: 9.6,
  },
  {
    id: "fetch-B-2",
    kind: "fetch",
    label: "",
    track: "replica-1-2",
    fetchOffset: 1,
    from: broker(2),
    to: broker(1),
    start: 9.6,
    end: 10.15,
  },
  {
    id: "copy-B-2",
    kind: "copy",
    label: "B",
    track: "replica-1-2",
    from: slot(1, "B"),
    to: slot(2, "B"),
    start: 10.15,
    end: 10.95,
  },
  {
    id: "confirm-B-2",
    kind: "fetch",
    label: "B2 has B",
    track: "replica-1-2",
    fetchOffset: 2,
    from: broker(2),
    to: broker(1),
    start: 10.95,
    end: 11.5,
  },
  {
    id: "ack-B",
    kind: "ack",
    label: "ack B",
    track: "producer-1",
    from: broker(1),
    to: PRODUCER,
    start: 11.5,
    end: 12.5,
  },
  {
    id: "send-C",
    kind: "record",
    label: "C",
    track: "producer-1",
    from: PRODUCER,
    to: broker(1),
    start: 14.1,
    end: 15.2,
  },
  {
    id: "reject-C",
    kind: "reject",
    label: "rejected: 1 in sync",
    track: "producer-1",
    from: broker(1),
    to: PRODUCER,
    start: 15.2,
    end: 16.2,
  },
];

export const flightById = (id: string) => {
  const flight = FLIGHTS.find((f) => f.id === id);
  if (!flight) throw new Error(`Unknown flight ${id}`);
  return flight;
};

/** A broker stops answering at its crash time. */
export const CRASH: Record<BrokerId, number> = {
  0: 5.05,
  1: Infinity,
  2: 12.7,
};
/**
 * A crashed broker stays listed as in sync until someone notices its
 * silence: the controller for the leader, the leader for a follower.
 */
export const DROP: Record<BrokerId, number> = {
  0: 6.05,
  1: Infinity,
  2: 13.65,
};

export const END = 16.7;

const landed = (id: string, seconds: number) =>
  seconds >= flightById(id).end - 1e-9;

export const isOffline = (id: BrokerId, seconds: number) =>
  seconds >= CRASH[id] - 1e-9;

export const inSync = (id: BrokerId, seconds: number) =>
  seconds < DROP[id] - 1e-9;

export const isr = (seconds: number) =>
  BROKERS.filter((id) => inSync(id, seconds));

/** P0's leader: none between Broker 0's crash and the election landing. */
export function leaderAt(seconds: number): BrokerId | null {
  if (!isOffline(0, seconds)) return 0;
  return landed("elect", seconds) ? 1 : null;
}

/** Where the producer's cached metadata says P0's leader is. */
export const targetAt = (seconds: number): BrokerId =>
  landed("metadata", seconds) ? 1 : 0;

/** Records stored in a broker's replica log at `seconds`. */
export function logOf(id: BrokerId, seconds: number): RecordId[] {
  const stored: RecordId[] = [];
  for (const flight of FLIGHTS) {
    if (flight.kind !== "record" && flight.kind !== "copy") continue;
    if (flight.to.at !== "slot" || flight.to.broker !== id) continue;
    if (landed(flight.id, seconds)) stored.push(flight.to.record);
  }
  return stored;
}

export type Result = { record: RecordId; ok: boolean };

/** Outcomes the producer has received, in order. */
export function resultsAt(seconds: number): Result[] {
  const results: Result[] = [];
  if (landed("ack-A", seconds)) results.push({ record: "A", ok: true });
  if (landed("ack-B", seconds)) results.push({ record: "B", ok: true });
  if (landed("reject-C", seconds)) results.push({ record: "C", ok: false });
  return results;
}

/**
 * What the leader knows: a follower that fetches offset N has stored every
 * record before N. The leader counts only what fetches have told it.
 */
export function leaderKnows(
  follower: BrokerId,
  record: RecordId,
  seconds: number,
) {
  return FLIGHTS.some(
    (flight) =>
      flight.kind === "fetch" &&
      flight.from.at === "broker" &&
      flight.from.broker === follower &&
      seconds >= flight.end - 1e-9 &&
      (flight.fetchOffset ?? 0) > SLOT_OF[record],
  );
}

/**
 * The rule the leader applies to an acks=all write: enough in-sync replicas,
 * and the leader knows every one of them holds the record.
 */
export function canAcknowledge(record: RecordId, seconds: number) {
  const leader = leaderAt(seconds);
  const members = isr(seconds);
  return (
    leader !== null &&
    members.length >= MIN_IN_SYNC &&
    logOf(leader, seconds).includes(record) &&
    members.every((id) => id === leader || leaderKnows(id, record, seconds))
  );
}

export type PhaseId =
  | "send-a"
  | "replicate-a"
  | "ack-a"
  | "crash-leader"
  | "elect"
  | "refresh"
  | "replicate-b"
  | "crash-follower"
  | "reject-c"
  | "summary";

export type Phase = { id: PhaseId; start: number; caption: string };

export const PHASES: readonly Phase[] = [
  {
    id: "send-a",
    start: 0,
    caption:
      "The producer sends A to Broker 0, P0's leader. With acks=all, the leader waits for every in-sync replica.",
  },
  {
    id: "replicate-a",
    start: flightById("fetch-A-1").start,
    caption:
      "Both followers fetch from the leader and store A. Their next fetch, for offset 1, tells the leader they have it.",
  },
  {
    id: "ack-a",
    start: flightById("ack-A").start,
    caption: "All 3 in-sync replicas have A, so the leader acknowledges it.",
  },
  {
    id: "crash-leader",
    start: CRASH[0],
    caption:
      "Broker 0 crashes. P0 has no leader, so writes pause, and the controller stops hearing Broker 0's heartbeats.",
  },
  {
    id: "elect",
    start: DROP[0],
    caption:
      "The controller marks Broker 0 out of sync and promotes Broker 1, an in-sync replica with every acknowledged record.",
  },
  {
    id: "refresh",
    start: flightById("metadata").start,
    caption:
      "The producer refreshes its metadata, learns that Broker 1 leads P0, and sends B there.",
  },
  {
    id: "replicate-b",
    start: flightById("fetch-B-2").start,
    caption:
      "Broker 2 fetches B. Two in-sync replicas hold it, meeting the minimum of 2, so B is acknowledged.",
  },
  {
    id: "crash-follower",
    start: CRASH[2],
    caption:
      "Broker 2 crashes and stops fetching. After replica.lag.time.max.ms, the leader marks it out of sync.",
  },
  {
    id: "reject-c",
    start: flightById("send-C").start,
    caption:
      "The producer sends C. Only 1 replica is in sync, below the minimum of 2, so the leader rejects it.",
  },
  {
    id: "summary",
    start: flightById("reject-C").end,
    caption:
      "A and B acknowledged. C rejected with 1 in-sync replica, below min.insync.replicas=2.",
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

export type Role = "leader" | "follower" | "replica" | "crashed";

export function roleAt(id: BrokerId, seconds: number): Role {
  if (isOffline(id, seconds)) return "crashed";
  const leader = leaderAt(seconds);
  if (leader === id) return "leader";
  return leader === null ? "replica" : "follower";
}

export type BrokerRow = {
  broker: BrokerId;
  role: Role;
  /** Listed in the ISR; "suspect" while crashed but not yet removed. */
  sync: "in sync" | "suspect" | "out of sync";
  records: RecordId[];
};

export function snapshot(seconds: number) {
  return {
    phase: phaseAt(seconds),
    leader: leaderAt(seconds),
    isr: isr(seconds).length,
    results: resultsAt(seconds),
    brokers: BROKERS.map(
      (id): BrokerRow => ({
        broker: id,
        role: roleAt(id, seconds),
        sync: !inSync(id, seconds)
          ? "out of sync"
          : isOffline(id, seconds)
            ? "suspect"
            : "in sync",
        records: logOf(id, seconds),
      }),
    ),
  };
}

export type Snapshot = ReturnType<typeof snapshot>;
