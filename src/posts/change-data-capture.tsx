import { useEffect, useRef, useState } from "react";
import {
  close,
  curveOf,
  entryOf,
  isCalm,
  Log,
  Spots,
  Stage,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import {
  Connector,
  effectsOf,
  Flows,
  mouthOf,
  eventAt,
  System,
  type Going,
} from "~/pieces/systems";

/** A subscription changes on every write. The tables show the three users
 * most recently updated. When the same user comes around again, the plan
 * flips. Offset 5 is the subscription in the example. */
const change = (n: number) => ({
  id: n === 2 ? 42 : 1 + ((36 + n) % 99),
  plan: n % 2 ? "pro" : "free",
});
const textOf = (n: number) => `${change(n).id} '${change(n).plan}'`;
const eventOf = (n: number) =>
  `${n}  id=${change(n).id}  plan=${change(n).plan}`;
/** Illustrative WAL positions, starting from the example in Debezium's manual. */
const position = (n: number) =>
  `0/${(0x16e9058 + (n - 5) * 232).toString(16).toUpperCase()}`;
const readers = ["cache", "search"] as const;
type Reader = (typeof readers)[number];
type Way = "log" | "users" | "debezium" | "topic" | Reader;
type Place = "sql" | "log" | "debezium" | "topic" | "kept" | "readers" | Reader;
interface State extends Live<Place>, Record<Reader, number> {
  logged: number;
  changed: number;
  sent: number;
  running: boolean;
  events: readonly Going<Way>[];
}

const start = "app=# ",
  more = "app-# ";
function query(n: number, elapsed: number) {
  const one = "UPDATE users SET";
  const two = `plan='${change(n).plan}' WHERE id=${change(n).id};`;
  const typed = Math.floor(elapsed / 27);
  const lines = [start + one.slice(0, typed)];
  if (typed >= one.length) lines.push(more + two.slice(0, typed - one.length));
  if (elapsed >= saved) lines.push("UPDATE 1", start);
  return lines;
}

/** The first change travels the whole way on its own. Then writes overlap.
 * Times are for playback only. Search stops for three events in every ten. */
const gap = 2750,
  first = 5300,
  saved = 2420,
  replay = 3;
const begins = (i: number) => (i === 0 ? 0 : first + (i - 1) * gap);
const ways = {
  log: [1210, 1760],
  users: [1830, saved],
  debezium: [1950, 2680],
  topic: [2780, 3510],
  cache: [3650, 4760],
} as const;
const between = 750;
const caughtUp = ways.cache[1] + (replay - 1) * between;
function atTime(ms: number): State {
  const i = ms < first ? 0 : 1 + Math.floor((ms - first) / gap);
  const base = Math.max(0, i - 5);
  const events: Going<Way>[] = [];
  const far: Record<Way, number> = {
    log: base + 4,
    users: base + 4,
    debezium: base + 4,
    topic: base + 4,
    cache: base + 4,
    search: base + 4,
  };
  // Just the part still in flight, independent of how long the page stays open.
  for (let j = base; j <= i; j++) {
    const from = begins(j);
    const send = (
      to: Way,
      [start, end]: readonly [number, number],
      wait = 0,
    ) => {
      const elapsed = ms - from - start - wait;
      if (elapsed < 0) return;
      const at = eventAt(elapsed, end - start);
      if (at >= 1) far[to] = j + 5;
      if (at < 2) events.push({ to, at });
    };
    for (const way of ["log", "users", "debezium", "topic", "cache"] as const)
      send(way, ways[way]);
    const held = (j % 10) - 3;
    const delay =
      held >= 0 && held < replay
        ? (replay - 1 - held) * gap + held * between
        : 0;
    send("search", ways.cache, delay);
  }
  const { log: logged, users: changed, topic: sent, cache, search } = far;
  const firstMiss = i - (i % 10) + 3;
  const stopped = begins(firstMiss) + 2600;
  const resume = begins(firstMiss + replay - 1) + ways.cache[0];
  const running = ms < stopped || ms >= resume;
  const state = {
    lines: query(i + 5, ms - begins(i)),
    flights: [],
    busy: false,
    logged,
    changed,
    sent,
    cache,
    search,
    running,
    events,
  };
  const say = (says: string, focus: Place | null = null): State => ({
    ...state,
    says,
    focus,
  });
  if (ms < 1610)
    return say(
      "User 42 upgrades to pro. The app writes to Postgres.",
      ms < 1210 ? "sql" : null,
    );
  if (ms < 2700)
    return say(
      "Postgres records the change in its write-ahead log.",
      ms >= 1760 ? "log" : null,
    );
  if (ms < 4350)
    return say(
      "Debezium publishes the change to Kafka at offset 5.",
      ms < 3270 ? "debezium" : ms >= 3510 ? "topic" : null,
    );
  if (ms < 6650)
    return say(
      "The cache and search both read offset 5.",
      ms >= 4760 ? "readers" : null,
    );
  if (!running) {
    if (ms < stopped + 2200)
      return say(
        `Search stops after offset ${search}. The cache keeps reading.`,
        "search",
      );
    return say(
      `Kafka keeps the events search missed, starting at ${search + 1}.`,
      // The list scrolls to make room for the next row. Let it settle
      // before outlining the events search missed.
      events.some(({ to, at }) => to === "topic" && at < 1.65) ? null : "kept",
    );
  }
  if (ms >= resume && ms < resume + caughtUp - ways.cache[0])
    return say(
      `Search resumes at offset ${firstMiss + 5} and reads the events in order.`,
      "search",
    );
  if (ms >= resume && ms < resume + 5300)
    return say(
      "Search has caught up. Both readers have the same plans.",
      "readers",
    );
  if (ms < first + gap * 3)
    return say(
      "The next update arrives while the readers work on the last one.",
    );
  return say("Each reader keeps its own place in the same Kafka partition.");
}
/** Keep the offset when the reader scrolls away. Never advance a hidden tab
 * or play through a backlog of frames when a tab becomes visible again. */
const still = atTime(first - 1);
function usePipeline() {
  const [state, show] = useState(still);
  const [seen, sight] = useState(false);
  const elapsed = useRef(0);
  useEffect(() => {
    if (!seen) return;
    let id = 0;
    let last: number | undefined;
    const frame = (t: number) => {
      if (last !== undefined) elapsed.current += Math.min(100, t - last);
      last = t;
      show(atTime(elapsed.current));
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [seen]);
  return {
    state,
    stream: (visible: boolean) => {
      if (isCalm()) show(still);
      else if (elapsed.current === 0) show(atTime(0));
      sight(visible);
    },
  };
}

/** How many changes each list has room for. */
const rows = { log: 3, topic: 5 };
interface Layout {
  width: number;
  height: number;
  postgres: Box;
  log: Box;
  users: Box;
  debezium: Box;
  /** Debezium with its name, and with the arrow that ends there. */
  named: Box;
  /** The table is beside the log, and everything else is below them. */
  tall?: boolean;
  kafka: Box;
  topic: Box;
  readers: Record<Reader, { ground: Box; table: Box }>;
  ways: Record<Exclude<Way, Reader>, readonly Point[]>;
}
/** The log, Debezium and Kafka are on one line, which parts for the cache and search. */
const line = 140;
const wide: Layout = {
  width: 644,
  height: 277,
  postgres: { x: 1, y: 8, w: 166, h: 264 },
  log: { x: 9, y: line - 76, w: 150, h: 94 },
  users: { x: 9, y: 176, w: 150, h: 90 },
  debezium: { x: 197, y: line - 21, w: 44, h: 42 },
  named: { x: 188, y: line - 41, w: 62, h: 62 },
  kafka: { x: 271, y: line - 91, w: 224, h: 182 },
  topic: { x: 279, y: line - 61, w: 198, h: 138 },
  readers: {
    cache: {
      ground: { x: 549, y: 8, w: 94, h: 124 },
      table: { x: 554, y: 38, w: 84, h: 90 },
    },
    search: {
      ground: { x: 549, y: 152, w: 94, h: 124 },
      table: { x: 554, y: 182, w: 84, h: 90 },
    },
  },
  ways: {
    log: [
      [84, -12],
      [84, 8],
    ],
    users: [
      [84, 158],
      [84, 176],
    ],
    debezium: [
      [159, line],
      [197, line],
    ],
    topic: [
      [241, line],
      [271, line],
    ],
  },
};
/** The same line, but down the page. */
const down = 109;
const narrow: Layout = {
  width: 342,
  height: 474,
  postgres: { x: 1, y: 6, w: 340, h: 150 },
  log: { x: 9, y: 49, w: 200, h: 94 },
  users: { x: 247, y: 49, w: 86, h: 94 },
  debezium: { x: down - 22, y: 184, w: 44, h: 42 },
  named: { x: down - 22, y: 177, w: 116, h: 49 },
  tall: true,
  kafka: { x: 1, y: 254, w: 216, h: 177 },
  topic: { x: 8, y: 284, w: 192, h: 138 },
  readers: {
    cache: {
      ground: { x: 249, y: 218, w: 92, h: 124 },
      table: { x: 253, y: 247, w: 84, h: 90 },
    },
    search: {
      ground: { x: 249, y: 349, w: 92, h: 124 },
      table: { x: 253, y: 378, w: 84, h: 90 },
    },
  },
  ways: {
    log: [
      [171, -12],
      [171, 6],
    ],
    users: [
      [209, 125],
      [247, 125],
    ],
    debezium: [
      [down, 143],
      [down, 184],
    ],
    topic: [
      [down, 226],
      [down, 254],
    ],
  },
};

/** The way from the open end of Kafka to one of its readers. */
function branchOf({ kafka, readers }: Layout, reader: Reader) {
  const { x, y, h } = readers[reader].ground;
  return curveOf(mouthOf(kafka), [x, y + h / 2], 8);
}
/** What a red box goes around: a service, or lines in a list. */
function boxesOf(l: Layout, { search, logged, sent }: State) {
  const [cache, other] = readers.map((reader) => {
    // With the arrow that ends there.
    const { x, w, ...rest } = l.readers[reader].ground;
    return { x: x - 7, w: w + 7, ...rest };
  });
  const inTopic = (n: number) => entryOf(l.topic, rows.topic, sent, n);
  const first = inTopic(Math.max(search + 1, sent - rows.topic + 1));
  const last = inTopic(Math.max(sent, search + 1));
  return {
    services: {
      debezium: l.named,
      cache: cache!,
      search: other!,
      readers: { ...cache!, h: other!.y + other!.h - cache!.y },
    },
    lines: {
      log: close(entryOf(l.log, rows.log, logged, logged)),
      topic: close(inTopic(sent)),
      kept: close({ ...first, h: last.y + last.h - first.y }),
    },
  };
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { logged, changed, sent, running, events, focus } = state;
  const { on, grown, entering, leaving, through } = effectsOf(events);
  const lastIn = (count: number) => (n: number) => n === count && n >= 5;
  // Display the last three affected rows without implying that the table
  // or index contains only three accounts.
  const recent = (box: Box, name: string, count: number, way: Way) => (
    <Log
      box={box}
      name={name}
      rows={3}
      first={0}
      {...grown(count, way)}
      textOf={textOf}
      hot={lastIn(count)}
    />
  );
  const { services, lines } = boxesOf(l, state);
  return (
    <>
      {/* These are behind the lines, so that they hide no arrow. */}
      <Spots focus={focus} boxes={services} />
      <Flows lines={[{ points: l.ways.log, events: on("log") }]} />
      <System
        kind="database"
        name="Postgres"
        box={l.postgres}
        lit={entering("log")}
      />
      <Flows
        lines={(["users", "debezium", "topic"] as const).map((way) => ({
          points: l.ways[way],
          events: on(way),
        }))}
      />
      <Connector
        name="Debezium"
        box={l.debezium}
        label={l.tall ? "right" : "above"}
        toward={l.tall ? "down" : "right"}
        full={
          on("debezium").some((at) => at >= 1) || on("topic").length
            ? through("debezium", "topic")
            : undefined
        }
      />
      <System
        kind="queue"
        name="Kafka"
        box={l.kafka}
        lit={leaving("cache", "search")}
      />
      <Flows
        lines={readers.map((reader) => ({
          points: branchOf(l, reader),
          events: on(reader),
          off: reader === "search" && !running,
        }))}
      />

      <Log
        box={l.log}
        name="Write-ahead log"
        rows={rows.log}
        first={0}
        {...grown(logged, "log")}
        textOf={(n) => `${position(n)} ${textOf(n)}`}
        hot={lastIn(logged)}
      />
      {recent(l.users, "users", changed, "users")}
      <Log
        box={l.topic}
        name="Topic app.public.users"
        rows={rows.topic}
        first={0}
        {...grown(sent, "topic")}
        textOf={eventOf}
        hot={lastIn(sent)}
      />
      {readers.map((reader) => {
        const { ground, table } = l.readers[reader];
        const down = reader === "search" && !running;
        return (
          <g
            key={reader}
            data-reader={reader}
            data-offset={state[reader]}
            data-down={down || undefined}
          >
            <System
              kind={reader}
              name={reader === "cache" ? "Cache" : "Search"}
              box={ground}
              down={down}
            />
            {recent(
              table,
              `${down ? "paused" : "offset"} ${state[reader]}`,
              state[reader],
              reader,
            )}
          </g>
        );
      })}
      <Spots focus={focus} boxes={lines} />
    </>
  );
}

/** Every write enters the log once. The two readers advance independently. */
export function Pipeline() {
  const live = usePipeline();
  return (
    <Stage<Place, State, Layout>
      label="Postgres records each update in its write-ahead log. Debezium publishes the changes to a Kafka partition. The cache keeps reading while search pauses and catches up from its last offset."
      live={live}
      layouts={{ wide, narrow }}
      rows={4}
      draw={(l) => (
        <Pictured
          key={live.state === still ? "still" : "stream"}
          l={l}
          state={live.state}
        />
      )}
    />
  );
}
