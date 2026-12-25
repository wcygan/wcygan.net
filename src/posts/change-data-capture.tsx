import { Button, Switch } from "~/pieces";
import {
  close,
  entryOf,
  Ground,
  Log,
  middle,
  Packet,
  pathOf,
  Row,
  Spot,
  Stage,
  Table,
  Trail,
  useServer,
  useSlide,
  Wire,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

const users = [7, 9, 42];
/** Every change moves one user to the other plan, and each has their turn. */
const change = (n: number) => ({
  id: users[(n + 1) % users.length]!,
  plan: Math.floor(n / users.length) % 2 ? "free" : "pro",
});
const textOf = (n: number) => `${change(n).id} '${change(n).plan}'`;
const eventOf = (n: number) => JSON.stringify(change(n));
/** Where an entry starts in the log. Number 7 is the example in Debezium’s manual. */
const position = (n: number) =>
  `0/${(0x16e9058 + (n - 7) * 232).toString(16).toUpperCase()}`;
/** The last change of each user, after so many changes. */
const tableAt = (count: number) =>
  users.map((id) => {
    let n = count;
    while (change(n).id !== id) n -= 1;
    return n;
  });

type Reader = "cache" | "search";
type Place = "sql" | "users" | "log" | "debezium" | "topic" | "kept" | Reader;
/** The number of the last change that has come this far. */
interface Far extends Record<Reader, number> {
  changed: number;
  logged: number;
  sent: number;
}
interface State extends Live<Place>, Far {
  typing: boolean;
  /** Whether search is running. */
  running: boolean;
}

const start = "app=# ";
const more = "app-# ";
const update = (n: number) =>
  [
    `UPDATE users SET plan = '${change(n).plan}'`,
    `WHERE id = ${change(n).id};`,
  ] as const;
const all = (n: number): Far => ({
  changed: n,
  logged: n,
  sent: n,
  cache: n,
  search: n,
});
/** What everyone has before the first change that a reader sees. */
const known = 6;
const fresh: State = {
  ...all(known),
  lines: [start],
  flights: [],
  busy: false,
  typing: false,
  running: true,
  focus: null,
  says: "The cache and search have the same plans as Postgres.",
};
/** What there is to see before anything moves. */
const half: State = {
  ...fresh,
  ...all(known + 1),
  search: known,
  lines: [start + update(7)[0], more + update(7)[1], "UPDATE 1", start],
  focus: "log",
  says: "The change is in Postgres’s own log. The cache got it from there, and search will too.",
};

function usePipeline() {
  const { state, now, set, run, stop } = useServer<Place, State>(half);

  /** Brings every change on, from wherever it is. */
  const flow = async ({ send, look }: Tools<Place>) => {
    const late = now.current.search < now.current.logged - 1;
    while (now.current.sent < now.current.logged) {
      const n = now.current.sent + 1;
      await send("log", "debezium", textOf(n), { ms: 1500 });
      await look("debezium", "Debezium reads the log all the time.", 1500);
      await send("debezium", "topic", textOf(n), { ms: 1500 });
      set({ sent: n });
      await look("topic", `Kafka adds the change to a list, as number ${n}.`);
    }
    while (now.current.cache < now.current.sent) {
      const n = now.current.cache + 1;
      await send("topic", "cache", textOf(n), { ms: 1700 });
      set({ cache: n });
      await look("cache", "The cache reads it, and has the new plan.");
    }
    while (now.current.running && now.current.search < now.current.sent) {
      const n = now.current.search + 1;
      await send("topic", "search", textOf(n), { ms: late ? 1100 : 1700 });
      set({ search: n });
      await look("search", `Search has read number ${n}.`, late ? 500 : 1300);
    }
    const { running, cache, search } = now.current;
    if (!running && search < cache) {
      const kept = [search + 1, cache].join(
        search + 2 < cache ? " to " : " and ",
      );
      await look(
        "kept",
        `The cache goes on alone. Kafka keeps ${search + 1 === cache ? `number ${cache}` : kept} for search.`,
        0,
      );
    } else if (running)
      await look("log", "One log told them both, and the app told neither.", 0);
  };

  const write = () =>
    run(async (tools) => {
      const { type, print, send, look } = tools;
      const n = now.current.changed + 1;
      const [plan, where] = update(n);
      set({ typing: true, lines: [start], flights: [] });
      await look("sql", `The app changes the plan of user ${change(n).id}.`);
      await type(plan, start);
      print(more);
      await type(where, more);
      await send("sql", "users", textOf(n), { ms: 1300 });
      set({ changed: n });
      await send("users", "log", textOf(n), { ms: 1300 });
      set({ logged: n, typing: false });
      print("UPDATE 1", start);
      await look("log", "Postgres writes every change to this log anyway.");
      await look("sql", "The app is done. It told nobody else.");
      await flow(tools);
    });

  const turn = (running: boolean) => {
    const { typing, changed } = now.current;
    set({
      running,
      flights: [],
      // A statement that was cut off has changed nothing, unless it had.
      logged: changed,
      ...(typing ? { typing: false, lines: [start] } : {}),
    });
    return run(async (tools) => {
      const { search } = now.current;
      await tools.look(
        "search",
        running
          ? `Search is back. It remembers that it has read up to ${search}.`
          : `Search is down. It has read up to number ${search}.`,
        now.current.sent === now.current.logged && !running ? 0 : 2200,
      );
      if (running || now.current.sent < now.current.logged) await flow(tools);
    });
  };

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, write, turn, again, play: () => void write(), stop };
}

/** How many changes each list has room for. */
const rows = { log: 3, topic: 5 };
interface Layout {
  width: number;
  height: number;
  postgres: Box;
  users: Box;
  log: Box;
  debezium: Box;
  kafka: Box;
  topic: Box;
  readers: Record<Reader, { ground: Box; table: Box; lane: number }>;
  /**
   * To each place, from the one before it. The wire is what is between the
   * first and the last point, which are on the two sheets.
   */
  ways: Record<"users" | "log" | "debezium" | "topic", readonly Point[]>;
}
const wide: Layout = {
  width: 644,
  height: 240,
  postgres: { x: 0, y: 0, w: 174, h: 240 },
  users: { x: 8, y: 30, w: 158, h: 84 },
  log: { x: 8, y: 138, w: 158, h: 94 },
  debezium: { x: 188, y: 199, w: 84, h: 30 },
  kafka: { x: 286, y: 64, w: 218, h: 176 },
  topic: { x: 294, y: 94, w: 202, h: 138 },
  readers: {
    cache: {
      ground: { x: 534, y: 0, w: 110, h: 100 },
      table: { x: 542, y: 30, w: 94, h: 62 },
      lane: 515,
    },
    search: {
      ground: { x: 534, y: 140, w: 110, h: 100 },
      table: { x: 542, y: 170, w: 94, h: 62 },
      lane: 522,
    },
  },
  ways: {
    users: [
      [87, 0],
      [87, 72],
    ],
    log: [
      [87, 72],
      [87, 114],
      [87, 138],
      [87, 214],
    ],
    debezium: [
      [112, 214],
      [166, 214],
      [188, 214],
      [230, 214],
    ],
    topic: [
      [230, 214],
      [272, 214],
      [294, 214],
      [342, 214],
    ],
  },
};
const narrow: Layout = {
  width: 342,
  height: 398,
  postgres: { x: 0, y: 0, w: 342, h: 132 },
  users: { x: 8, y: 30, w: 96, h: 94 },
  log: { x: 132, y: 30, w: 202, h: 94 },
  debezium: { x: 108, y: 156, w: 84, h: 30 },
  kafka: { x: 0, y: 222, w: 214, h: 176 },
  topic: { x: 6, y: 252, w: 202, h: 138 },
  readers: {
    cache: {
      ground: { x: 236, y: 178, w: 106, h: 100 },
      table: { x: 244, y: 208, w: 90, h: 62 },
      lane: 220,
    },
    search: {
      ground: { x: 236, y: 298, w: 106, h: 100 },
      table: { x: 244, y: 328, w: 90, h: 62 },
      lane: 226,
    },
  },
  ways: {
    users: [
      [56, 0],
      [56, 77],
    ],
    log: [
      [56, 77],
      [56, 106],
      [104, 106],
      [132, 106],
      [180, 106],
    ],
    debezium: [
      [150, 106],
      [150, 124],
      [150, 156],
      [150, 171],
    ],
    topic: [
      [150, 171],
      [150, 186],
      [150, 252],
      [150, 374],
    ],
  },
};

const middleOf = ({ y, h }: Box) => y + h / 2;
/** Where change number `n` is in the topic, which has them up to `sent`. */
const inTopic = (l: Layout, sent: number, n: number) =>
  entryOf(l.topic, rows.topic, sent, n);
/**
 * What the red box goes around: the whole sheet while something is on its way
 * there, and then the line that matters.
 */
function spotOf(l: Layout, state: State, place: Place): Box | null {
  const { flights, cache, search, logged, sent } = state;
  const coming = flights.some(({ to }) => to === place);
  if (place === "sql") return null;
  if (place === "cache" || place === "search") return l.readers[place].table;
  if (place === "kept") {
    const from = Math.max(search + 1, sent - rows.topic + 1);
    const [first, last] = [from, cache].map((n) => inTopic(l, sent, n)) as [
      Box,
      Box,
    ];
    return close({ ...first, h: last.y + last.h - first.y });
  }
  if (place === "log" && !coming)
    return close(entryOf(l.log, rows.log, logged, logged));
  if (place === "topic" && !coming) return close(inTopic(l, sent, sent));
  return l[place];
}
/** From the topic, at change number `n`, to one of its readers. */
function reading(l: Layout, sent: number, reader: Reader, n: number): Point[] {
  const { ground, lane } = l.readers[reader];
  // Whoever is far behind is above what there is room for.
  const y = Math.max(middleOf(inTopic(l, sent, n)), l.topic.y + 12);
  return [
    [l.topic.x + l.topic.w, y],
    [lane, y],
    [lane, middleOf(ground)],
    [ground.x, middleOf(ground)],
  ];
}
function wayOf(l: Layout, state: State, to: Place): readonly Point[] {
  if (to !== "cache" && to !== "search")
    return l.ways[to as keyof Layout["ways"]];
  const way = reading(l, state.sent, to, state[to] + 1);
  const { table } = l.readers[to];
  return [
    [l.topic.x + l.topic.w - 60, way[0]![1]],
    ...way,
    [middle(table), middleOf(table)],
  ];
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { changed, logged, running, flights, focus } = state;
  const { users: table, log, topic, readers, ways } = l;
  const sent = useSlide(state.sent);
  const read = {
    cache: useSlide(state.cache),
    search: useSlide(state.search),
  };
  const trips = flights.map(({ from, to, text, at }) => ({
    key: `${from} ${to}`,
    points: wayOf(l, state, to),
    text,
    at,
  }));
  const newest = (n: number) => n === changed && n > known;
  const plans = (box: Box, count: number) =>
    tableAt(count).map((n, line) => (
      <Row
        key={change(n).id}
        {...{ box, line }}
        text={textOf(n)}
        hot={newest(n)}
        small
      />
    ));
  return (
    <>
      <Ground box={l.postgres} name="Postgres" />
      <Ground box={l.kafka} name="Kafka" />
      <Ground box={l.debezium} name="Debezium" />
      {(["cache", "search"] as const).map((reader) => {
        const { ground, table } = readers[reader];
        const off = reader === "search" && !running;
        return (
          <g key={reader} data-down={off || undefined}>
            <Ground
              box={ground}
              name={reader === "cache" ? "Cache" : "Search"}
              note={off ? "down" : undefined}
            />
            <path
              className="wire"
              d={pathOf(reading(l, sent, reader, read[reader]))}
            />
            <Table box={table} />
            {plans({ ...table, y: table.y - 20 }, state[reader])}
          </g>
        );
      })}
      {[ways.log, ways.debezium, ways.topic].map((way) => (
        <Wire key={pathOf(way)} points={way.slice(1, -1)} />
      ))}

      <Table box={table} name="users" />
      {plans(table, changed)}
      <Log
        box={log}
        name="Write-ahead log"
        rows={rows.log}
        last={logged}
        textOf={(n) => `${position(n)} ${textOf(n)}`}
        hot={newest}
      />
      <Log
        box={topic}
        name="Topic app.public.users"
        rows={rows.topic}
        last={state.sent}
        textOf={(n) => `${n} ${eventOf(n)}`}
        hot={newest}
      />
      {(["cache", "search"] as const).map((reader) => {
        const [[cx, cy]] = reading(l, sent, reader, read[reader]) as [Point];
        return <circle key={reader} className="mark" {...{ cx, cy }} r={5} />;
      })}

      {trips.map(({ key, points, at }) => (
        <Trail key={key} {...{ points, at }} />
      ))}
      <Spot box={focus && spotOf(l, state, focus)} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} w={80} />
      ))}
    </>
  );
}

/** One change, from the log of Postgres to everyone who needs it. */
export function Pipeline() {
  const { write, turn, ...live } = usePipeline();
  const { busy, running } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Postgres and its write-ahead log, Debezium, a Kafka topic, and the cache and search that read it"
      live={live}
      layouts={{ wide, narrow }}
      rows={4}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => void write()}>
        Change a plan
      </Button>
      <Switch
        label="Search is running"
        on={running}
        onChange={(on) => void turn(on)}
      />
    </Stage>
  );
}
