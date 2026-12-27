import { roundTrip, System, Flows } from "~/pieces/systems";
import { Choice } from "~/pieces";
import { Bar, Check, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  middle,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Tools,
} from "~/pieces/server";

/** Milliseconds: one small trip, and the trip for all ten orders. */
const [trip, large] = [25, 35];
const most = 10;
const end = most * trip;
const words = ["", "one", "two", "three", "four", "five"];
const word = (n: number) => words[n] ?? (n === most ? "ten" : String(n));

/** How long the one query takes. For one order, it is the same as in the loop. */
const allAtOnce = (n: number) => trip + ((n - 1) * (large - trip)) / (most - 1);
const idsOf = (n: number) => Array.from({ length: n }, (_, i) => 101 + i);

type Place = "first" | "next" | "batch" | "loop" | "both";
interface State extends Live<Place> {
  /** The time since both functions began, in milliseconds. */
  now: number;
  /** How many orders they ask for. */
  n: number;
}
const same = (n: number) =>
  n === 2
    ? "For two orders, the loop takes 50\u00a0ms instead of 26."
    : `The same query ran ${word(n)} times, and brought one order each time.`;
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  now: end,
  n: most,
  focus: "loop",
  says: same(most),
};
const fresh: State = {
  ...done,
  now: 0,
  focus: null,
  says: "Two functions will ask for the same ten orders.",
};

function useRace() {
  const { state, set, run, stop } = useServer<Place, State>(done);

  const until = (
    { over }: Tools<Place>,
    from: number,
    to: number,
    pace: number,
  ) => over((to - from) * pace, (at) => set({ now: from + (to - from) * at }));

  const race = (n: number) =>
    run(async (tools) => {
      const { look } = tools;
      const batch = allAtOnce(n);
      set({ now: 0.1, n });
      if (n === 1) {
        await look("both", "Both functions ask for order 101.", 650);
        await until(tools, 0.1, trip, 90);
        await look(
          "both",
          "With one order, both make one trip. Each further order adds one to the loop.",
          0,
        );
        return;
      }
      await look(
        "first",
        "The loop starts with order 101. The batch asks for all the orders.",
        690,
      );
      await until(tools, 0.1, trip, 90);
      set({ now: trip + 0.1 });
      await look(
        "next",
        "The loop asks for order 102. The batch is still on its first trip.",
        410,
      );
      await until(tools, trip + 0.1, batch, 90);
      await look(
        "batch",
        `After ${Math.round(batch)}\u00a0ms, the one query has brought ${n === 2 ? "both" : `all ${word(n)}`} orders.`,
        980,
      );
      set({
        focus: "loop",
        says:
          n === 2
            ? "The loop has one, and waits for the other."
            : "The loop has one, and goes on, one order at a time.",
      });
      await until(tools, batch, n * trip, 57);
      await look("loop", same(n), 0);
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, race, again, play: () => void race(most), stop };
}

interface Layout {
  width: number;
  height: number;
  /** Where time runs, from 0 to 250 ms. */
  chart: Box;
  /** Where the number of queries stands. The check mark is before it. */
  queries: number;
  /** How many orders there is room for on one line of the large query. */
  fit: number;
}
/** The trace and both sides of the connection use these same intervals. */
function request(
  ids: readonly number[],
  from: number,
  to: number,
  batch = false,
) {
  const predicate = batch ? `IN (${ids.join(", ")})` : `= ${ids[0]}`;
  const sql = `SELECT id, total FROM orders WHERE id ${predicate}`;
  // The example uses ASCII text and two non-null values shorter than 251 bytes.
  // MySQL's text protocol sends one length byte before each of those values.
  const rows = ids.reduce(
    (sum, id) => sum + 1 + String(id).length + 1 + "10.00".length,
    0,
  );
  return {
    ids,
    sql: sql.length,
    rows,
    from,
    to,
    arrives: from + (to - from) * 0.4,
    leaves: from + (to - from) * 0.6,
  };
}
const topologyHeight = 136;
function Topology({
  width,
  n,
  now,
}: {
  width: number;
  n: number;
  now: number;
}) {
  const ids = idsOf(n);
  const loop = ids.map((id, i) => request([id], i * trip, (i + 1) * trip));
  const all = [request(ids, 0, allAtOnce(n), true)];
  const side = width < 500 ? 88 : 146;
  const app = { x: 1, y: 1, w: side, h: 122 };
  const db = { ...app, x: width - 1 - side };
  const [a, b] = [app.x + app.w, db.x];
  return (
    <g data-topology="">
      <System kind="service" box={app} name="App" />
      <System kind="database" box={db} name="MySQL" small />
      {[loop, all].map((trips, i) => {
        const y = 40 + i * 54;
        const returned = trips.filter((t) => now >= t.leaves).at(-1);
        const latest = trips.filter((t) => now > t.from).at(-1);
        const count = trips
          .filter((t) => t.to <= now)
          .reduce((sum, t) => sum + t.ids.length, 0);
        const sent = trips
          .filter((t) => now >= t.arrives)
          .reduce((sum, t) => sum + t.sql, 0);
        const label = i === 0 ? "Loop" : "Batch";
        const id = latest?.ids[0];
        const target = i === 0 || n === 1 ? `id ${id}` : `${n} IDs`;
        return (
          <g key={label} data-method={label}>
            <Flows
              lines={roundTrip(
                now,
                trips,
                [
                  [a, y],
                  [b - 2, y],
                ],
                [
                  [b, y + 13],
                  [a + 2, y + 13],
                ],
              )}
            />
            <text
              x={middle(app)}
              y={y + 3}
              className="role"
              data-leads
              textAnchor="middle"
            >
              {label}
            </text>
            <text x={middle(app)} y={y + 20} className="etched" data-received>
              {count} {count === 1 ? "row" : "rows"}
            </text>
            <text className="etched" x={width / 2} y={y - 8} data-sql>
              {latest ? `${target} · ${latest.sql} B` : "SQL"}
            </text>
            <text className="etched" x={width / 2} y={y + 29} data-rows>
              {returned
                ? `${returned.ids.length} ${returned.ids.length === 1 ? "row" : "rows"} · ${returned.rows} B`
                : "…"}
            </text>
            <text className="role" x={middle(db)} y={y + 3} textAnchor="middle">
              SQL total
            </text>
            <text className="etched" x={middle(db)} y={y + 20} data-total>
              {sent} B
            </text>
          </g>
        );
      })}
    </g>
  );
}

const wide: Layout = {
  width: 644,
  height: topologyHeight + 372,
  chart: { x: 16, y: 66, w: 612, h: 292 },
  queries: 142,
  fit: most,
};
const narrow: Layout = {
  width: 342,
  height: topologyHeight + 412,
  chart: { x: 16, y: 66, w: 310, h: 332 },
  queries: 134,
  fit: 5,
};
/** The first trip, the space from one to the next, and how high its bar is. */
const row = { y: 102, step: 20, h: 14 };
/** How wide one letter of a query is, and the space from one order to the next. */
const [letter, apart] = [7.2, 38];

/** The orders that a query asks for. One that has arrived is orange. */
function Orders({
  ids,
  x,
  y,
  back,
  after,
}: {
  ids: readonly number[];
  x: number;
  y: number;
  back: boolean;
  /** What stands after the last one. */
  after?: string;
}) {
  return ids.map((id, i) => {
    const left = x + i * apart;
    const sign = i < ids.length - 1 ? "," : after;
    return (
      <g key={id}>
        {back ? (
          <Bar hot box={{ x: left - 3, y: y - 12, w: 3 * letter + 6, h: 16 }}>
            <text {...{ x: left, y }}>{id}</text>
          </Bar>
        ) : (
          <text className="tick" data-clear="" {...{ x: left, y }}>
            {id}
          </text>
        )}
        {sign && (
          <text className="tick" x={left + 3 * letter + 2.5} y={y}>
            {sign}
          </text>
        )}
      </g>
    );
  });
}

function Trace({ l, state }: { l: Layout; state: State }) {
  const { now, n, focus } = state;
  const { chart, fit } = l;
  const [left, right] = [chart.x, chart.x + chart.w];
  const at = (ms: number) => left + (ms / end) * chart.w;
  const total = n * trip;
  const batch = allAtOnce(n);
  const ids = idsOf(n);
  const bar = (from: number, to: number, y: number) => (
    <Bar
      box={{ x: at(from), y, w: at(Math.min(now, to)) - at(from), h: row.h }}
    />
  );

  const trips = ids.map((id, i) => {
    const [from, to] = [i * trip, (i + 1) * trip];
    const w = 14 * letter + 3;
    // What it asks for is after the bar, or before it where there is no room.
    const x = at(to) + 8 + w <= right ? at(to) + 8 : at(from) - 8 - w;
    const y = row.y + i * row.step;
    const box: Box = {
      x: Math.min(at(from), x),
      y: y + 1,
      w: at(to) - at(from) + 8 + w,
      h: row.h - 2,
    };
    return { id, from, to, x, y, box };
  });
  const last = trips.at(-1)!;
  const asked = trips.filter(({ from }) => from < now);

  // The other function follows, however many trips there are.
  const head = last.y + row.h + 32;
  const lines = Array.from({ length: Math.ceil(n / fit) }, (_, i) =>
    ids.slice(i * fit, (i + 1) * fit),
  );
  const what = at(batch) + 8;
  const beside = lines.length === 1;
  const list = {
    y: head + 11,
    /** Its orders are beside its first words, or below them. */
    x: what + (beside ? 13 * letter + 3 : 3),
    down: beside ? 0 : 20,
  };
  const loop: Box = {
    x: left,
    y: row.y + 1,
    w: Math.max(...trips.map(({ box }) => box.x + box.w)) - left,
    h: last.y + row.h - row.y - 2,
  };
  const all: Box = {
    x: left,
    y: list.y + 1,
    w: list.x + Math.min(n, fit) * apart - 4 - left,
    h: row.h - 2 + list.down * lines.length,
  };
  const spots: Record<Place, Box> = {
    first: trips[0]!.box,
    next: (trips[1] ?? last).box,
    batch: all,
    loop,
    both: { ...all, y: loop.y, h: all.y + all.h - loop.y },
  };
  const functions = [
    { name: "n_plus_one", y: row.y - 13, count: asked.length, time: total },
    { name: "batch_query", y: head, count: now > 0 ? 1 : 0, time: batch },
  ];
  return (
    <>
      <Topology width={l.width} n={n} now={now} />
      <g transform={`translate(0 ${topologyHeight})`}>
        <Screen
          box={{ x: 0, y: 0, w: l.width, h: l.height - topologyHeight }}
          title="SELECT id, total FROM orders"
          code
          note="arrived"
        />
        <Bar hot box={{ x: right - 65, y: 16, w: 12, h: 12 }} />
        <Ruler
          box={chart}
          marks={[0, 50, 100, 150, 200, 250].map((ms) => [
            ms / end,
            ms ? String(ms) : "0 ms",
          ])}
        />
        {now > 0 && now < total && (
          <Playhead x={at(now)} y={chart.y} h={chart.h} />
        )}
        {functions.map(({ name, y, count, time }) => (
          <g key={name}>
            <text className="title" data-code="" data-clear="" x={left} y={y}>
              {name}
            </text>
            {now >= time && <Check x={l.queries - 14} y={y - 5} />}
            <text className="aside" data-clear="" x={l.queries} y={y}>
              <tspan className="tally">{count}</tspan>
              {count === 1 ? " query" : " queries"}
            </text>
            <text
              className="aside"
              data-clear=""
              x={right}
              y={y}
              textAnchor="end"
            >
              <tspan className="tally">{Math.min(now, time).toFixed(0)}</tspan>
              {" ms"}
            </text>
          </g>
        ))}
        {asked.map(({ id, from, to, x, y }) => (
          <g key={id}>
            {bar(from, to, y)}
            <text className="tick" data-clear="" x={x} y={y + 11}>
              WHERE id =
            </text>
            <Orders
              ids={[id]}
              x={x + 11 * letter + 1}
              y={y + 11}
              back={now >= to}
            />
          </g>
        ))}
        {now > 0 && (
          <>
            {bar(0, batch, list.y)}
            <text className="tick" data-clear="" x={what} y={list.y + 11}>
              WHERE id IN (
            </text>
            {lines.map((some, i) => (
              <Orders
                key={i}
                ids={some}
                x={list.x}
                y={list.y + 11 + list.down * (i + 1)}
                back={now >= batch}
                after={i === lines.length - 1 ? ")" : ","}
              />
            ))}
          </>
        )}
        <Spots focus={focus} boxes={spots} />
      </g>
    </>
  );
}

/** The traces of a loop with a query in it, and of one query for everything. */
export function Trips() {
  const { race, ...live } = useRace();
  const { n } = live.state;
  return (
    <Stage<Place, State, Layout>
      label={`Time to fetch ${word(n)} ${n === 1 ? "order" : "orders"}. The loop takes ${n * trip} milliseconds, one query per order. The batch takes ${Math.round(allAtOnce(n))} milliseconds in one query. Both return ${n * 10} bytes of row data.`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Trace l={l} state={live.state} />}
    >
      <Choice
        label="Orders to get"
        value={n}
        options={[1, 2, 5, 10]}
        onChange={(n) => void race(n)}
      />
    </Stage>
  );
}
