/**
 * Two consumers read the same partition with the same batches and the same
 * crash; only the moment each one commits differs. Committing after
 * processing replays records after a crash; committing before processing
 * skips them. Every value is a pure function of seconds, so the scene, the
 * table, and the tests sample the same schedule. This is a teaching model,
 * not a client implementation.
 */

export const RECORDS = 10;
/** Records fetched together by one poll. */
export const BATCH = 4;
/** Both consumers crash after processing this many records. */
export const CRASH_POSITION = 6;
/** Seconds to process one record. */
export const PER_RECORD = 0.75;
/** The first poll. */
export const START = 0.3;
/** Seconds a crashed consumer stays down before it restarts. */
export const DOWN = 0.9;
/** Seconds the restarted consumer takes to move to its committed offset. */
export const RESUME_GLIDE = 0.6;
/** Seconds a commit marker takes to slide to its new offset. */
export const COMMIT_GLIDE = 0.5;

export const ORDERS = [12, 40, 25, 18, 60, 9, 33, 21, 15, 27].map(
  (amount, offset) => ({ order: offset + 1, amount }),
);

export type LaneId = "after" | "before";
export const LANES: readonly LaneId[] = ["after", "before"];
export const LANE_TITLE: Record<LaneId, string> = {
  after: "Commit after processing",
  before: "Commit before processing",
};

/** One record processed once: its copy flies into the lane at `level`. */
export type Processing = {
  offset: number;
  /** 0 the first time, 1 when the record is processed again. */
  level: number;
  start: number;
  end: number;
};
export type Commit = { at: number; value: number };

export type Schedule = {
  processings: Processing[];
  commits: Commit[];
  /** Committed offset at the crash: where the restart resumes. */
  resume: number;
};

function schedule(lane: LaneId): Schedule {
  const processings: Processing[] = [];
  const commits: Commit[] = [];
  const counts = new Array<number>(RECORDS).fill(0);
  let t = START;

  // Polls from `from` until `stop`; returns the time processing stopped.
  const run = (from: number, stop: number) => {
    for (let first = from; first < stop; first += BATCH) {
      const end = Math.min(first + BATCH, RECORDS);
      if (lane === "before") commits.push({ at: t, value: end });
      for (let offset = first; offset < end; offset++) {
        if (offset >= stop) return;
        processings.push({
          offset,
          level: counts[offset]++,
          start: t,
          end: t + PER_RECORD,
        });
        t += PER_RECORD;
      }
      if (lane === "after") commits.push({ at: t, value: end });
    }
  };

  run(0, CRASH_POSITION);
  const resume = commits.filter((c) => c.at <= CRASH + 1e-9).at(-1)?.value ?? 0;
  t = RESUMED;
  run(resume, RECORDS);
  return { processings, commits, resume };
}

/** Both lanes process the same records at the same pace until the crash. */
export const CRASH = START + CRASH_POSITION * PER_RECORD;
export const RESTART = CRASH + DOWN;
export const RESUMED = RESTART + RESUME_GLIDE;

export const SCHEDULES: Record<LaneId, Schedule> = {
  after: schedule("after"),
  before: schedule("before"),
};

/** Offsets one lane processes twice: committed but replayed. */
export const repeated = (lane: LaneId) =>
  SCHEDULES[lane].processings.filter((p) => p.level > 0).map((p) => p.offset);

/** Offsets one lane never processes: committed before they were done. */
export const skipped = (lane: LaneId) =>
  Array.from({ length: RECORDS }, (_, offset) => offset).filter(
    (offset) => !SCHEDULES[lane].processings.some((p) => p.offset === offset),
  );

const lastEnd = (lane: LaneId) =>
  Math.max(...SCHEDULES[lane].processings.map((p) => p.end));
const lastCommit = (lane: LaneId) =>
  Math.max(...SCHEDULES[lane].commits.map((c) => c.at));

/** The story ends once the slower lane has processed and committed. */
export const END =
  Math.max(...LANES.map((lane) => Math.max(lastEnd(lane), lastCommit(lane)))) +
  COMMIT_GLIDE +
  0.2;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (s: number) => s * s * (3 - 2 * s);

/**
 * The consumer's continuous position: the next offset it will process.
 * It advances while processing, holds while down, and glides to the
 * committed offset on restart.
 */
export function position(lane: LaneId, seconds: number) {
  const { processings, resume } = SCHEDULES[lane];
  if (seconds >= RESTART && seconds < RESUMED) {
    const s = smooth(clamp01((seconds - RESTART) / RESUME_GLIDE));
    return CRASH_POSITION + (resume - CRASH_POSITION) * s;
  }
  if (seconds >= CRASH && seconds < RESTART) return CRASH_POSITION;
  const run = processings.filter((p) =>
    seconds < CRASH ? p.start < CRASH : p.start >= RESUMED - 1e-9,
  );
  for (const p of run) {
    if (seconds < p.start) return p.offset;
    if (seconds < p.end) return p.offset + (seconds - p.start) / PER_RECORD;
  }
  const last = run.at(-1);
  return last ? last.offset + 1 : 0;
}

/** The committed offset saved by `seconds`: what a restart would resume. */
export function committed(lane: LaneId, seconds: number) {
  const saved = SCHEDULES[lane].commits.filter((c) => c.at <= seconds + 1e-9);
  return saved.at(-1)?.value ?? 0;
}

/** The commit marker's continuous offset: it slides to each new commit. */
export function committedMarker(lane: LaneId, seconds: number) {
  let value = 0;
  for (const commit of SCHEDULES[lane].commits) {
    if (seconds < commit.at) break;
    const s = smooth(clamp01((seconds - commit.at) / COMMIT_GLIDE));
    value += (commit.value - value) * s;
  }
  return value;
}

/** Seconds a crashed lane takes to visibly go down. */
export const CRASH_FADE = 0.3;

/** 0 while running, 1 while crashed; eases in and out of the outage. */
export function down(seconds: number) {
  const fall = smooth(clamp01((seconds - CRASH) / CRASH_FADE));
  const rise = smooth(clamp01((seconds - RESTART) / RESUME_GLIDE));
  return fall * (1 - rise);
}

export const crashed = (seconds: number) =>
  seconds >= CRASH - 1e-9 && seconds < RESTART;

/** 0 before the record's processing starts, 1 once its copy has landed. */
export function processingProgress(p: Processing, seconds: number) {
  if (seconds >= p.end - 1e-9) return 1;
  return clamp01((seconds - p.start) / PER_RECORD);
}

/** How visible the mark for a skipped record is, as the restart passes it. */
export function skipMark(lane: LaneId, offset: number, seconds: number) {
  if (!skipped(lane).includes(offset) || seconds < RESTART) return 0;
  return smooth(clamp01(position(lane, seconds) - offset));
}

export type LaneReadout = {
  position: number;
  committed: number;
  twice: number;
  skipped: number;
  crashed: boolean;
};

/** Whole-record values for the scene's readouts and the table. */
export function laneReadout(lane: LaneId, seconds: number): LaneReadout {
  const twice = SCHEDULES[lane].processings.filter(
    (p) => p.level > 0 && seconds >= p.end - 1e-9,
  ).length;
  return {
    position: Math.floor(position(lane, seconds) + 1e-6),
    committed: committed(lane, seconds),
    twice,
    skipped: skipped(lane).filter((o) => skipMark(lane, o, seconds) >= 0.5)
      .length,
    crashed: crashed(seconds),
  };
}

/**
 * Records at risk if the consumer crashed now: processed but not committed
 * (they would be replayed), or committed but not processed (they would be
 * skipped).
 */
export function atRisk(lane: LaneId, seconds: number) {
  const { position: at, committed: saved } = laneReadout(lane, seconds);
  return lane === "after" ? Math.max(0, at - saved) : Math.max(0, saved - at);
}

const range = (offsets: number[]) =>
  offsets.length > 1
    ? `${offsets[0]} and ${offsets.at(-1)}`
    : String(offsets[0]);

export type Phase = { id: string; start: number; caption: string };

export const PHASES: readonly Phase[] = [
  {
    id: "first-batch",
    start: 0,
    caption: `Both consumers process the same log in batches of ${BATCH}. One commits after it finishes a batch; the other commits as soon as it fetches one.`,
  },
  {
    id: "second-batch",
    start: START + BATCH * PER_RECORD,
    caption: `Both fetch offsets ${BATCH}–${2 * BATCH - 1}. Commit before saves ${2 * BATCH} at once; commit after still has ${BATCH} saved while it works.`,
  },
  {
    id: "crash",
    // Once both lanes have visibly gone down.
    start: CRASH + CRASH_FADE,
    caption: `Both crash after processing offsets ${range([BATCH, CRASH_POSITION - 1])}.`,
  },
  {
    id: "restart",
    start: RESTART,
    caption: `Each restarts from its committed offset. Commit after resumes at ${SCHEDULES.after.resume} and processes ${range(repeated("after"))} again. Commit before resumes at ${SCHEDULES.before.resume}, so ${range(skipped("before"))} are never processed.`,
  },
  {
    id: "summary",
    start: END,
    caption: `Same crash. Commit after: ${repeated("after").length} records processed twice, harmless if processing is idempotent. Commit before: ${skipped("before").length} records never processed.`,
  },
];

export const phaseAt = (seconds: number) => {
  for (let i = PHASES.length - 1; i >= 0; i--) {
    if (seconds >= PHASES[i].start - 1e-9) return i;
  }
  return 0;
};

/** Step stops: each later phase's start; the last one is the end. */
export const STOPS = PHASES.slice(1).map((phase) => phase.start);
