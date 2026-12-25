import { useEffect, useRef, useState } from "react";
import { Button } from "~/pieces";
import {
  Ground,
  isCalm,
  middle,
  Packet,
  prompt,
  rect,
  Row,
  Session,
  Spot,
  Stage,
  Table,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import {
  add,
  advance,
  empty,
  length,
  longest,
  open,
  type Kind,
  type Pool as State,
} from "./connection-pooling.pool";

/** Seconds in the picture for each second of the reader. */
const speed = 3;
/** What comes in while the reader watches for the first time. */
const story: readonly (readonly [second: number, kind: Kind])[] = [
  ...[0.4, 2, 3.6, 6.2, 7, 8.4].map((at) => [at, "lookup"] as const),
  ...[5.2, 8, 9.6, 11.2].map((at) => [at, "scan"] as const),
  ...[12.8, 13.4, 14, 14.6].map((at) => [at, "lookup"] as const),
];
/** What there is to see before anything moves. */
const full = (
  ["scan", "scan", "scan", "scan", "lookup", "lookup", "lookup"] as const
).reduce((pool, kind) => advance(add(pool, kind), 2), empty);

type Place = "list" | "waiting" | "pool" | "table";
/** What matters most right now, and where to see it. */
function tell(pool: State): { says: string; focus: Place | null } {
  const { waiting } = pool;
  const scans = pool.connections.filter((c) => c.work?.kind === "scan").length;
  if (waiting.length && scans < length)
    return {
      says: "Whoever has waited longest gets the next free connection.",
      focus: "pool",
    };
  if (waiting.length)
    return longest(pool) < 8
      ? {
          says: `Slow queries hold all ${length} connections, so everyone else has to wait.`,
          focus: "waiting",
        }
      : {
          says: "MySQL doesn’t list those who wait, because they have no connection.",
          focus: "list",
        };
  if (scans === length)
    return {
      says: `Now ${length} slow queries hold all ${length} connections.`,
      focus: "pool",
    };
  if (scans)
    return {
      says:
        scans === 1
          ? "This query reads the whole table, and keeps its connection until it’s done."
          : `${scans} slow queries hold ${scans} connections. Lookups share the rest.`,
      focus: scans === 1 ? "table" : "pool",
    };
  if (pool.connections.some((c) => c.work))
    return {
      says: "A quick lookup borrows a connection, and gives it right back.",
      focus: "pool",
    };
  const wait = Math.round(longest(pool));
  return {
    says:
      wait > 1
        ? `Everyone has an answer, but one lookup had to wait ${wait} seconds.`
        : `All ${length} connections are free.`,
    focus: null,
  };
}

/** The database’s own list of its connections. */
const processes = (pool: State) => [
  `${prompt}SHOW PROCESSLIST;`,
  "Id  Command  Time  Info",
  ...pool.connections.map(({ id, work, idle }) => {
    const time = String(
      Math.floor(work ? (work.kind === "scan" ? work.spent : 0) : idle),
    );
    const info = !work
      ? "NULL"
      : work.kind === "scan"
        ? "SELECT * FROM orders"
        : `SELECT … WHERE id = ${work.n}`;
    return `${id}  ${work ? "Query" : "Sleep"}    ${time.padStart(4)}  ${info}`;
  }),
];

function useTraffic() {
  const [pool, show] = useState<State>(full);
  const now = useRef(pool);
  const coming = useRef<(readonly [second: number, kind: Kind])[]>([]);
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
    let last: number | undefined;
    const tick = (time: number) => {
      const passed = Math.min(time - (last ?? time), 100) / 1000;
      last = time;
      coming.current = coming.current.map(([at, kind]) => [at - passed, kind]);
      const here = coming.current.filter(([at]) => at <= 0);
      coming.current = coming.current.filter(([at]) => at > 0);
      const next = advance(
        here.reduce((pool, [, kind]) => add(pool, kind), now.current),
        passed * speed,
      );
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
    coming.current = [
      ...coming.current.filter(([at]) => at < 0.8),
      ...Array.from({ length: count }, (_, i) => [i * 0.35, kind] as const),
    ];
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

interface Layout {
  width: number;
  height: number;
  service: Box;
  waiting: Box;
  /** The first of those who wait, and the space from one to the next. */
  ticket: Box & { step: number };
  ends: readonly Box[];
  mysql: Box;
  table: Box;
  /** The first part of the table, and the space from one to the next. */
  part: Box & { step: number };
}
const four = (box: Box, step: number) =>
  Array.from({ length }, (_, i) => ({ ...box, x: box.x + i * step }));
const wide: Layout = {
  width: 644,
  height: 284,
  service: { x: 0, y: 0, w: 644, h: 98 },
  waiting: { x: 8, y: 30, w: 216, h: 60 },
  ticket: { x: 16, y: 57, w: 26, h: 24, step: 29 },
  ends: four({ x: 236, y: 30, w: 94, h: 60 }, 102),
  mysql: { x: 0, y: 174, w: 644, h: 110 },
  table: { x: 8, y: 204, w: 628, h: 72 },
  part: { x: 16, y: 232, w: 35, h: 34, step: 38.5 },
};
const narrow: Layout = {
  width: 342,
  height: 322,
  service: { x: 0, y: 0, w: 342, h: 156 },
  waiting: { x: 8, y: 30, w: 326, h: 60 },
  ticket: { x: 16, y: 57, w: 26, h: 24, step: 29 },
  ends: four({ x: 8, y: 100, w: 77, h: 48 }, 83),
  mysql: { x: 0, y: 218, w: 342, h: 104 },
  table: { x: 8, y: 248, w: 326, h: 66 },
  part: { x: 16, y: 274, w: 17, h: 32, step: 19.5 },
};
const shifted = ({ step, ...box }: Box & { step: number }, n: number) => ({
  ...box,
  x: box.x + n * step,
});
/** How many who wait there is room for. After them comes "+2". */
const room = 6;
/** The table, cut into parts. */
const parts = 16;

function Servers({ l, pool }: { l: Layout; pool: State }) {
  const { connections, waiting } = pool;
  const { focus } = tell(pool);
  const wait = Math.round(longest(pool));
  const last = l.ends.at(-1)!;
  const places: Readonly<Record<Place, Box | null>> = {
    list: null,
    waiting: l.waiting,
    table: l.table,
    pool: { ...l.ends[0]!, w: last.x + last.w - l.ends[0]!.x },
  };
  const wires = l.ends.map((end): readonly [Point, Point] => [
    [middle(end), end.y + end.h],
    [middle(end), l.mysql.y],
  ]);
  return (
    <>
      <Ground
        box={l.service}
        name="Service"
        note={`${open(pool)} of ${length} connections free`}
      />
      <Ground box={l.mysql} name="MySQL" />

      <Table
        box={l.waiting}
        name="Waiting"
        note={wait ? `longest ${wait} s` : undefined}
      />
      {waiting.slice(0, room).map(({ n, kind }, i) => {
        const box = shifted(l.ticket, i);
        return (
          <g
            key={n}
            className="tile"
            data-read
            data-second={kind === "lookup" || undefined}
          >
            <rect {...rect(box)} rx={2} />
            <text x={middle(box)} y={box.y + box.h / 2 + 4}>
              {n}
            </text>
          </g>
        );
      })}
      {waiting.length > room && (
        <text
          className="name"
          x={l.ticket.x + room * l.ticket.step + 2}
          y={l.ticket.y + l.ticket.h / 2 + 4}
        >
          +{waiting.length - room}
        </text>
      )}

      <Table box={l.table} name="orders" />
      {Array.from({ length: parts }, (_, n) => {
        const scanned = connections.some(
          ({ work }) =>
            work?.kind === "scan" &&
            Math.floor((work.spent / work.takes) * parts) === n,
        );
        const found = connections.some(
          ({ work }) =>
            work?.kind === "lookup" &&
            work.n % parts === n &&
            Math.abs(work.spent / work.takes - 0.5) < 0.2,
        );
        return (
          <g
            key={n}
            className="tile"
            data-read={scanned || found || undefined}
            data-second={(found && !scanned) || undefined}
          >
            <rect {...rect(shifted(l.part, n))} rx={2} />
          </g>
        );
      })}

      {connections.map(({ id, work }, i) => {
        const [[x, top], [, bottom]] = wires[i]!;
        const quick = work?.kind === "lookup";
        return (
          <g key={id}>
            <path
              className="wire"
              data-kind={work?.kind}
              d={`M${x} ${top}V${bottom}`}
            />
            <Table box={l.ends[i]!} name={`Id ${id}`} />
            <Row
              box={l.ends[i]!}
              line={0}
              text={!work ? "free" : quick ? `lookup ${work.n}` : "SELECT *"}
              hot={!!work}
              second={quick}
              dim={!work}
              small
            />
            {work?.kind === "scan" &&
              // The rows of the whole table, on their way back.
              [0, 1, 2].map((k) => (
                <circle
                  key={k}
                  className="grain"
                  cx={x}
                  cy={
                    bottom - (bottom - top) * ((work.spent * 0.35 + k / 3) % 1)
                  }
                  r={4.5}
                />
              ))}
          </g>
        );
      })}

      <Spot box={focus && places[focus]} />
      {connections.map(({ id, work }, i) => {
        if (work?.kind !== "lookup") return null;
        const at = work.spent / work.takes;
        // Down to the database, a moment there, and back up.
        const down = at < 0.4;
        if (!down && at < 0.6) return null;
        return (
          <Packet
            key={id}
            points={down ? wires[i]! : wires[i]!.toReversed()}
            at={down ? at / 0.4 : (at - 0.6) / 0.4}
            text={`lookup ${work.n}`}
            w={74}
            second
          />
        );
      })}
    </>
  );
}

/** Four connections, for quick lookups and for a query that reads everything. */
export function Pool() {
  const { pool, send, ...playing } = useTraffic();
  const { says, focus } = tell(pool);
  const state: Live<Place> = {
    lines: [],
    flights: [],
    busy: false,
    focus,
    says,
  };
  return (
    <Stage<Place, Live<Place>, Layout>
      label="A service with a pool of four connections, and the MySQL table that they lead to"
      live={{ ...playing, state }}
      layouts={{ wide, narrow }}
      above={
        <Session
          lines={processes(pool)}
          rows={6}
          focus={focus === "list"}
          on={false}
        />
      }
      draw={(l) => <Servers l={l} pool={pool} />}
    >
      <Button onClick={() => send("scan", 1)}>Send a slow query</Button>
      <Button kind="other" onClick={() => send("lookup", 3)}>
        Send 3 lookups
      </Button>
    </Stage>
  );
}
