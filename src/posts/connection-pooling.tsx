import { useEffect, useRef, useState } from "react";
import { Button } from "~/pieces";
import {
  close,
  isCalm,
  motionPreference,
  useSlide,
  Spots,
  Stage,
  Table,
  Tile,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import { System } from "~/pieces/systems";
import {
  add,
  advance,
  empty,
  length,
  limit,
  type Query,
  longest,
  open,
  type Connection,
  type Kind,
  type Pool as State,
} from "./connection-pooling.pool";

/** Simulated seconds per real second. The clock and MySQL use the same units. */
const speed = 2.5;
type Arrival = readonly [second: number, kind: Kind];
const story: readonly Arrival[] = [
  [0.8, "lookup"],
  [5, "lookup"],
  [9, "lookup"],
  [14, "scan"],
  [16, "lookup"],
  [21, "scan"],
  [24, "lookup"],
  [27, "scan"],
  [33, "scan"],
  // Two lookups expire at 49 and 51.5. The next two make it at 54 and 59.
  [34, "lookup"],
  [36.5, "lookup"],
  [42, "lookup"],
  [46, "lookup"],
];
function arrivals(pool: State, incoming: readonly Arrival[], until: number) {
  let next = pool;
  for (const [at, kind] of incoming) {
    if (at > until) break;
    next = add(advance(next, at - next.elapsed), kind);
  }
  return advance(next, until - next.elapsed);
}
/** The still view catches one timeout with three lookups still waiting. */
const full = arrivals(
  empty,
  [
    [0, "scan"],
    [2, "scan"],
    [4, "scan"],
    [6, "scan"],
    [8, "lookup"],
    [18, "lookup"],
    [20, "lookup"],
    [22, "lookup"],
  ],
  24,
);

const nameOf = (q: Query) => `${q.kind} ${q.n}`;
type Place = "waiting" | "pool" | "list" | "failed" | `row ${number}`;
/** What matters most right now, and where to see it. */
function tell(pool: State): { says: string; focus: Place | null } {
  const { connections, waiting } = pool;
  const holds = connections.map(({ work }) => work?.kind);
  const scans = holds.filter((kind) => kind === "scan").length;
  const wait = Math.floor(longest(pool) + 1e-9);
  const latest = pool.missed.at(-1);
  if (latest && pool.elapsed - latest.at < 5 && open(pool) === 0)
    return {
      says: `${latest.query.kind === "lookup" ? "Lookup" : "Scan"} ${latest.query.n} timed out after ${limit} seconds. It never reached MySQL.`,
      focus: "failed",
    };
  if (!waiting.length && !holds.some(Boolean) && pool.timedOut)
    return {
      says: `All four connections are free. ${pool.timedOut} ${pool.timedOut === 1 ? "request" : "requests"} timed out in the queue.`,
      focus: null,
    };
  if (waiting.length && scans < length)
    return {
      says: "The next free connection goes to the first request still waiting.",
      focus: "pool",
    };
  if (waiting.length)
    return wait < 8
      ? {
          says: `Slow queries hold all ${length} connections, so everyone else has to wait.`,
          focus: "waiting",
        }
      : {
          says: `MySQL lists the scans. A lookup can wait up to ${limit} seconds for a connection.`,
          focus: "list",
        };
  if (scans === length)
    return {
      says: `Now ${length} slow queries hold all ${length} connections.`,
      focus: "pool",
    };
  if (wait > 1)
    return {
      says: `The queue is empty. One lookup waited ${wait} seconds for a connection.`,
      focus: null,
    };
  if (scans === 1)
    return {
      says: "This query reads the whole table, and keeps its connection until it’s done.",
      focus: `row ${holds.indexOf("scan")}`,
    };
  if (scans)
    return {
      says: `${scans} slow queries hold ${scans} connections. Lookups share the rest.`,
      focus: "pool",
    };
  return holds.some(Boolean)
    ? {
        says: "A quick lookup borrows a connection, and gives it right back.",
        focus: "pool",
      }
    : { says: `All ${length} connections are free.`, focus: null };
}

function useTraffic() {
  const [pool, show] = useState<State>(full);
  const now = useRef(pool);
  const coming = useRef<Arrival[]>([]);
  const frame = useRef(0);
  const set = (next: State) => {
    now.current = next;
    show(next);
  };
  const stop = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  };
  /** Time passes until nobody has anything left to do. */
  const go = () => {
    if (frame.current) return;
    const motion = motionPreference();
    let last: number | undefined;
    const tick = (time: number) => {
      if (motion?.matches) {
        // Include requests already sent. As with a press in the still view,
        // advance four seconds past the last arrival and stop the clock.
        const lastArrival = coming.current.at(-1)?.[0] ?? now.current.elapsed;
        set(arrivals(now.current, coming.current, lastArrival + 4));
        coming.current = [];
        frame.current = 0;
        return;
      }
      const passed = Math.min(time - (last ?? time), 100) / 1000;
      last = time;
      const until = now.current.elapsed + passed * speed;
      const next = arrivals(now.current, coming.current, until);
      coming.current = coming.current.filter(([at]) => at > until);
      set(next);
      const over =
        !coming.current.length &&
        !next.waiting.length &&
        next.connections.every((c) => !c.work);
      frame.current = over ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };
  useEffect(() => stop, []);

  const send = (kind: Kind, count: number) => {
    // Without movement, some time passes each time something is sent.
    if (isCalm()) {
      let next = now.current;
      for (let i = 0; i < count; i += 1) next = add(next, kind);
      return set(advance(next, 4));
    }
    // From here on, the reader decides what comes.
    const start = now.current.elapsed;
    coming.current = [
      ...coming.current.filter(([at]) => at < start + 0.8 * speed),
      ...Array.from(
        { length: count },
        (_, i) => [start + i * 0.35 * speed, kind] as const,
      ),
    ].sort(([a], [b]) => a - b);
    go();
  };
  const again = () => {
    stop();
    coming.current = [];
    set(empty);
  };
  const play = () => {
    coming.current = [...story];
    go();
  };
  return { pool, send, again, play, stop };
}

/** What MySQL says about one of its connections. */
const processOf = ({ id, work, idle }: Connection) => {
  const slow = work?.kind === "scan";
  return {
    id,
    command: work ? "Query" : "Sleep",
    time: Math.floor(!work ? idle : work.spent),
    info: !work
      ? "NULL"
      : slow
        ? "SELECT * FROM orders"
        : `SELECT … WHERE id = ${work.n}`,
  };
};
type Process = ReturnType<typeof processOf>;
interface Cell {
  at: Point;
  text: string;
  end?: boolean;
}

interface Layout {
  width: number;
  height: number;
  service: Box;
  waiting: Box;
  pool: Box;
  mysql: Box;
  list: Box;
  /** How large one request is, in the queue and in the pool. */
  size: Pick<Box, "w" | "h">;
  /** Where each active query holds a connection. */
  slot: (n: number) => Point;
  /** A connection, from the pool to MySQL. */
  wire: (n: number) => string;
  /** The names of the columns, if there is room for them. */
  columns: readonly Cell[];
  cells: (n: number, process: Process) => readonly Cell[];
  /** One connection in the list. */
  row: (n: number) => Box;
}
/** How many who wait there is room for. */
const room = 4;
const header = 76;
/** On a wide page, a connection is a row, all the way to MySQL. */
const rowAt = (n: number) => 71 + n * 26;
const columns = [
  { x: 345, name: "Id" },
  { x: 366, name: "Command" },
  { x: 459, name: "Time", end: true },
  { x: 470, name: "Info" },
];
const wide: Layout = {
  width: 644,
  height: 192 + header,
  service: { x: 1, y: 17, w: 279, h: 170 },
  waiting: { x: 10, y: 47, w: 141, h: 130 },
  pool: { x: 161, y: 47, w: 110, h: 130 },
  mysql: { x: 329, y: 1, w: 314, h: 190 },
  list: { x: 338, y: 47, w: 296, h: 130 },
  size: { w: 88, h: 20 },
  slot: (n) => [172, rowAt(n)],
  wire: (n) => `M260 ${rowAt(n) + 10}H335`,
  columns: columns.map(({ x, name, end }) => ({
    at: [x, 61],
    text: name,
    end,
  })),
  cells: (n, { id, command, time, info }) =>
    [id, command, time, info].map((text, i) => ({
      at: [columns[i]!.x, rowAt(n) + 14],
      text: String(text),
      end: columns[i]!.end,
    })),
  row: (n) => close({ x: 342, y: rowAt(n), w: 288, h: 20 }),
};
/** On a phone, it is a column. */
const columnAt = (n: number) => 16 + n * 78.5;
const narrow: Layout = {
  width: 342,
  height: 427 + header,
  service: { x: 1, y: 1, w: 340, h: 236 },
  waiting: { x: 10, y: 31, w: 322, h: 134 },
  pool: { x: 10, y: 173, w: 322, h: 54 },
  mysql: { x: 1, y: 278, w: 340, h: 148 },
  list: { x: 10, y: 324, w: 322, h: 88 },
  size: { w: 75, h: 20 },
  slot: (n) => [columnAt(n), 199],
  wire: (n) => `M${columnAt(n) + 37.5} 219V290`,
  columns: [],
  cells: (n, { id, command, time, info }) =>
    [
      `Id ${id}`,
      command,
      `${time} s`,
      info.replace(" FROM orders", "").replace("SELECT … WHERE ", ""),
    ].map((text, line) => ({ at: [columnAt(n) + 4, 344 + line * 19], text })),
  row: (n) => ({ x: columnAt(n) + 1, y: 329, w: 67, h: 78 }),
};

function Clock({ width, pool }: { width: number; pool: State }) {
  const elapsed = pool.elapsed;
  const time = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${(Math.floor((elapsed % 60) * 10) / 10).toFixed(1).padStart(4, "0")}`;
  return (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
      >
        <circle cx={14} cy={16} r={9} />
        <path d="M14 16v-6" transform={`rotate(${elapsed * 6} 14 16)`} />
        <path d="M14 16l4 2" />
      </g>
      <text className="title" data-ink x={31} y={21}>
        Elapsed <tspan data-elapsed>{time}</tspan>
      </text>
      <text className="title" data-ink x={width - 6} textAnchor="end" y={21}>
        Wait limit {limit} s
      </text>
      <rect className="glass" width={width} height={30} rx={6} y={33} />
      <text
        className="title"
        data-hot={pool.timedOut > 0 || undefined}
        data-failures
        x={12}
        y={53}
      >
        Timed out · {pool.timedOut}
      </text>
      {pool.missed.map(({ query }, i) => (
        <text
          className="tick"
          data-hot
          data-missed
          key={query.n}
          x={width - 12 - (pool.missed.length - i - 1) * 105}
          y={53}
          textAnchor="end"
        >
          × {nameOf(query)}
        </text>
      ))}
      <Spots
        focus={tell(pool).focus}
        boxes={{ failed: { x: 7, y: 39, w: width - 14, h: 18 } }}
      />
    </>
  );
}

/** The queue slides as a unit, even when several requests expire together.
 * A new row enters from the bottom only after the one above has made room. */
function Waiting({ l, requests }: { l: Layout; requests: readonly Query[] }) {
  const first = requests[0]!.n;
  const head = useSlide(first, 300);
  const offset = Math.min(1, Math.max(0, first - head));
  return (
    <>
      {requests.slice(0, room).map((query, i) => {
        const line = i + offset;
        if (line > room - 1) return null;
        return (
          <Request
            key={query.n}
            l={l}
            query={query}
            waiting
            at={[l.waiting.x + 6, l.waiting.y + 24 + line * 26]}
          />
        );
      })}
    </>
  );
}

/** The wait bar fills at the same rate as the clock. On the narrow
 * waiting list, draw it along the base of the request itself. */
function Request({
  l,
  query,
  at: [x, y],
  waiting,
}: {
  l: Layout;
  query: Query;
  at: Point;
  waiting?: boolean;
}) {
  const { w, h } = l.size;
  const end = l.waiting.w - 12;
  const bar = end - w - 56;
  const fraction = query.waited / limit;
  return (
    <g
      className="request"
      data-second={query.kind === "lookup" || undefined}
      transform={`translate(${x} ${y})`}
    >
      <rect width={w} height={h} rx={3} />
      <text x={w / 2} y={14}>
        {nameOf(query)}
      </text>
      {waiting && (
        <>
          {bar > 0 ? (
            <>
              <path
                stroke="var(--pieces-missing-edge)"
                strokeWidth={2}
                d={`M${w + 12} 10h${bar}`}
              />
              <rect x={w + 12} y={7} width={bar * fraction} height={6} rx={3} />
            </>
          ) : (
            <path
              stroke="currentColor"
              strokeWidth={2}
              opacity={0.7}
              d={`M2 18h${(w - 4) * fraction}`}
            />
          )}
          <text x={end} y={14} data-note>
            {Math.floor(query.waited)} s
          </text>
        </>
      )}
    </g>
  );
}

function Servers({ l, pool }: { l: Layout; pool: State }) {
  const { connections, waiting } = pool;
  const all = connections.map((_, n) => n);
  const boxAt = ([x, y]: Point): Box => ({ x, y, ...l.size });
  return (
    <>
      <Clock pool={pool} width={l.width} />
      <g transform={`translate(0 ${header})`}>
        <System kind="service" name="Service" box={l.service} />
        <Table
          box={l.waiting}
          name="Waiting"
          note={
            waiting.length > room
              ? `first ${room} of ${waiting.length}`
              : undefined
          }
        />
        <Table
          box={l.pool}
          name="Pool"
          note={`${open(pool)} of ${length} free`}
        />
        {waiting.length ? (
          <Waiting l={l} requests={waiting} />
        ) : (
          <g className="row" data-small data-dim>
            <text x={l.waiting.x + 6} y={l.waiting.y + 38}>
              nobody
            </text>
          </g>
        )}
        {connections.map(({ id, work }, n) => (
          <path
            key={id}
            className="wire"
            data-kind={work?.kind}
            d={l.wire(n)}
          />
        ))}
        {connections.map(({ id, work }, n) => (
          <Tile key={id} box={boxAt(l.slot(n))}>
            {work ? "" : "free"}
          </Tile>
        ))}
        {connections.map(
          ({ work }, i) =>
            work && <Request key={work.n} l={l} query={work} at={l.slot(i)} />,
        )}
        <System
          kind="database"
          name="MySQL"
          note="process list"
          box={l.mysql}
        />
        <Table box={l.list} />
        {l.columns.map(({ at: [x, y], text, end }) => (
          <text
            key={text}
            className="name"
            {...{ x, y }}
            textAnchor={end ? "end" : undefined}
          >
            {text}
          </text>
        ))}
        {connections.map((connection, n) => (
          <g
            key={connection.id}
            className="row"
            data-small
            data-dim={!connection.work || undefined}
          >
            {l
              .cells(n, processOf(connection))
              .map(({ at: [x, y], text, end }, i) => (
                <text
                  key={i}
                  {...{ x, y }}
                  textAnchor={end ? "end" : undefined}
                >
                  {text}
                </text>
              ))}
          </g>
        ))}
        <Spots
          focus={tell(pool).focus}
          boxes={{
            waiting: close(l.waiting),
            pool: close(l.pool),
            list: close(l.list),
            ...Object.fromEntries(all.map((n) => [`row ${n}`, l.row(n)])),
          }}
        />
      </g>
    </>
  );
}

/** Four connections, for quick lookups and for a query that reads everything. */
export function Pool() {
  const { pool, send, ...playing } = useTraffic();
  const state: Live<Place> = {
    lines: [],
    flights: [],
    busy: false,
    ...tell(pool),
  };
  return (
    <Stage<Place, Live<Place>, Layout>
      label={`The service lends four connections to MySQL. Requests time out after ${limit} seconds in the queue. ${pool.timedOut} timed out.`}
      live={{ ...playing, state }}
      layouts={{ wide, narrow }}
      draw={(l) => <Servers l={l} pool={pool} />}
    >
      <Button onClick={() => send("scan", 1)}>Send a slow query</Button>
      <Button kind="other" onClick={() => send("lookup", 3)}>
        Send 3 lookups
      </Button>
    </Stage>
  );
}
