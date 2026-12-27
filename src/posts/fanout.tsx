import { Flows, roundTrip, System } from "~/pieces/systems";
import { Button, Switch } from "~/pieces";
import { Bar, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  middle,
  fallOf,
  bendOf,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Tools,
} from "~/pieces/server";

/** One piece of the work, from when to when, in milliseconds. */
interface Span {
  from: number;
  to: number;
  name: string;
}
const [each, apart, first] = [9.2, 9.8, 0.6];
/** What the calls ask for, and the reads that each of them needs. */
const calls = [0, 1, 2].map((i): Span => {
  const from = first + i * apart;
  return { from, to: from + each, name: "/users/42" };
});
const reads = calls.flatMap(({ from }): Span[] => [
  { from: from + 0.4, to: from + 4.5, name: "users" },
  { from: from + 4.8, to: from + 8.9, name: "plans" },
]);
const end = 30;
/** When the answer goes back, if the first call was enough. */
const early = first + each + 0.6;

type Place = "request" | "first" | "again" | "all";
interface State extends Live<Place> {
  /** How far the request is, in milliseconds. */
  now: number;
  /** Whether checkout keeps the first answer, instead of asking again. */
  reuse: boolean;
}
const wasted = "Checkout asked for user 42 three times. Once was enough.";
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  now: end,
  reuse: false,
  focus: "again",
  says: wasted,
};
const fresh: State = {
  ...done,
  now: 0,
  focus: null,
  says: "A request to place an order reaches checkout.",
};

function useTrace() {
  const { state, set, run, stop } = useServer<Place, State>(done);

  // The trace spans are in milliseconds. Stretch the short network hops
  // at the edges of a profile call so the reader can see both directions.
  const until = async ({ over }: Tools<Place>, from: number, to: number) => {
    let start = from;
    const edges = calls.flatMap((call) => [
      call.from,
      call.from + 0.4,
      call.to - 0.3,
      call.to,
    ]);
    for (const finish of [...edges.filter((t) => t > from && t < to), to]) {
      const hop = calls.some((c) => start === c.from || finish === c.to);
      await over(hop ? 690 : (finish - start) * 330, (at) =>
        set({ now: start + (finish - start) * at }),
      );
      start = finish;
    }
  };

  const send = (reuse: boolean) =>
    run(async (tools) => {
      const { look } = tools;
      set({ now: 0, reuse });
      await look("request", fresh.says, 1050);
      await until(tools, 0, first);
      set({
        focus: "first",
        says: "Checkout asks the profile service for user 42.",
      });
      await until(tools, first, first + 4.6);
      set({ says: "The profile service reads users and plans." });
      await until(tools, first + 4.6, first + each);
      if (reuse) {
        await look("first", "Checkout reuses the first answer.");
        await until(tools, first + each, early);
        await look("all", "One call and two reads are left.", 0);
        return;
      }
      await until(tools, first + each, calls[1]!.from);
      set({ focus: "again", says: "Checkout asks for the same user again." });
      await until(tools, calls[1]!.from, calls[2]!.from);
      set({ says: "A third call reads the same two rows again." });
      await until(tools, calls[2]!.from, end);
      await look("again", wasted, 0);
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, send, again, play: () => void send(false), stop };
}

type Kind = "request" | "calls" | "reads";
interface Layout {
  width: number;
  height: number;
  /** Where time runs, from 0 to 30 ms. */
  chart: Box;
  /** The top and the height of each kind of work. */
  rows: Record<Kind, { y: number; h: number }>;
  /** Where the number of each kind stands, with its name below or beside it. */
  tallies: Record<Kind, readonly [x: number, y: number]>;
  below: boolean;
}
const topologyHeight = 228;
function Topology({
  width,
  state,
  activeCalls,
  activeReads,
}: {
  width: number;
  state: State;
  activeCalls: readonly Span[];
  activeReads: readonly Span[];
}) {
  const { now, reuse } = state;
  const narrow = width < 500;
  const side = narrow ? 108 : 175;
  const checkout = { x: 1, y: 2, w: side, h: 58 };
  const profile = { ...checkout, x: width - 1 - side };
  const from = checkout.x + side;
  const to = profile.x;
  const requests = calls
    .slice(0, reuse ? 1 : 3)
    .map((c) => ({ ...c, arrives: c.from + 0.4, leaves: c.to - 0.3 }));
  const db = { x: 1, y: 125, w: width - 2, h: 87 };
  const tables = ["users", "plans"].map((name, i) => {
    const w = (width - 36) / 2;
    const table = { x: 12 + i * (w + 12), y: 169, w, h: 30 };
    const readsHere = reads
      .slice(0, reuse ? 2 : 6)
      .filter((r) => r.name === name);
    const count = activeReads.filter((r) => r.name === name).length;
    const reading = readsHere.find((r) => now > r.from && now < r.to);
    const lit = reading
      ? Math.sin(
          (Math.PI * (now - reading.from)) / (reading.to - reading.from),
        ) ** 2
      : 0;
    const origin = middle(profile) + (i === 0 ? -side / 4 : side / 4);
    const target = i === 0 ? middle(table) : origin;
    const edge = (x: number) =>
      db.y + 10 * (1 - Math.sqrt(1 - (((x - width / 2) * 2) / db.w) ** 2));
    // Separate the two directions even on long, shallow bends.
    const path = (
      x: number,
      y: number,
      tx: number,
      ty: number,
      turn: number,
    ) =>
      Math.abs(tx - x) < 38
        ? fallOf([x, y], [tx, ty], 9)
        : bendOf(
            [
              [x, y],
              [x, turn],
              [tx, turn],
              [tx, ty],
            ],
            14,
          );
    const request = path(origin - 9, 60, target - 9, edge(target - 9) - 2, 82);
    const reply = path(
      origin + 9,
      62,
      target + 9,
      edge(target + 9),
      102,
    ).reverse();
    return {
      table,
      name,
      count,
      active: !!reading,
      lit,
      lines: roundTrip(now, readsHere, request, reply),
    };
  });
  const replies = activeCalls.filter((c) => c.to <= now).length;
  return (
    <g data-topology="">
      <g data-profile="">
        <Flows
          lines={roundTrip(
            now,
            requests,
            [
              [from, 23],
              [to - 2, 23],
            ],
            [
              [to, 41],
              [from + 2, 41],
            ],
          )}
        />
        <text x={width / 2} y={14} className="etched">
          GET /users/42
        </text>
        <text x={width / 2} y={59} className="etched">
          {replies ? "User 42" : "Reply"}
        </text>
      </g>
      <System kind="service" box={checkout} name="Checkout" />
      <text x={middle(checkout)} y={45} className="role" textAnchor="middle">
        {reuse && replies ? "Reused" : "1 request"}
      </text>
      <System kind="service" box={profile} name="Profile" />
      <text
        x={middle(profile)}
        y={45}
        className="role"
        textAnchor="middle"
        data-count="calls"
      >
        {activeCalls.length} {plural(activeCalls.length, "call")}
      </text>
      <System
        kind="database"
        box={db}
        name="Database"
        lit={Math.max(...tables.map((t) => t.lit))}
      />
      {tables.map(({ name, table, count, active, lines }) => (
        <g key={name} data-table={name} data-active={active || undefined}>
          <Flows lines={lines} />
          <rect
            className="glass"
            x={table.x}
            y={table.y}
            width={table.w}
            height={table.h}
            rx={5}
          />
          <text
            className="title"
            data-code
            data-hot={active || undefined}
            x={table.x + 10}
            y={table.y + 20}
          >
            {name}
          </text>
          <text
            className="tick"
            data-count={name}
            data-hot={active || undefined}
            x={table.x + table.w - 10}
            y={table.y + 20}
            textAnchor="end"
          >
            {count} {plural(count, "read")}
          </text>
        </g>
      ))}
    </g>
  );
}

const wide: Layout = {
  width: 644,
  height: topologyHeight + 268,
  chart: { x: 122, y: 66, w: 504, h: 186 },
  rows: {
    request: { y: 78, h: 44 },
    calls: { y: 134, h: 48 },
    reads: { y: 194, h: 48 },
  },
  tallies: { request: [16, 100], calls: [16, 158], reads: [16, 218] },
  below: true,
};
const narrow: Layout = {
  width: 342,
  height: topologyHeight + 290,
  chart: { x: 12, y: 104, w: 318, h: 172 },
  rows: {
    request: { y: 116, h: 38 },
    calls: { y: 166, h: 46 },
    reads: { y: 224, h: 42 },
  },
  tallies: { request: [16, 62], calls: [134, 62], reads: [238, 62] },
  below: false,
};

const plural = (n: number, thing: string) => (n === 1 ? thing : `${thing}s`);

function Trace({ l, state }: { l: Layout; state: State }) {
  const { now, reuse, focus } = state;
  const { chart, rows, tallies, below } = l;
  const at = (ms: number) => chart.x + (ms / end) * chart.w;
  const stop = reuse ? early : end;
  /** What has begun, and how long it is by now. */
  const seen = (spans: readonly Span[]) =>
    spans.filter(({ from }) => from < Math.min(now, stop));
  const boxOf = (
    { from, to }: Pick<Span, "from" | "to">,
    { y, h }: { y: number; h: number },
  ): Box => ({
    x: at(from),
    y,
    w: at(Math.max(from, Math.min(now, to))) - at(from),
    h,
  });
  const activeCalls = seen(calls),
    activeReads = seen(reads);
  const levels = {
    request: 1,
    calls: activeCalls.length,
    reads: activeReads.length,
  };
  // A trace can grow only to the current instant. A call encloses its reads
  // once they start, and the next group begins at its own left edge.
  const around = (from: number, to: number, top: number): Box => {
    const bottom = now > from + 0.4 ? rows.reads : rows.calls;
    return {
      x: at(from),
      y: top,
      w: at(Math.max(from, Math.min(now, to))) - at(from),
      h: bottom.y + bottom.h - top,
    };
  };
  const [x, y] = tallies.request;
  const spots: Record<Place, Box> = {
    request: { x, y: y - 14, w: below ? 65 : 76, h: below ? 35 : 18 },
    first: around(first, first + each, rows.calls.y),
    again: around(calls[1]!.from, calls[2]!.to, rows.calls.y),
    all: around(0, early, rows.request.y),
  };
  return (
    <>
      <Topology width={l.width} {...{ activeCalls, activeReads, state }} />
      <g transform={`translate(0 ${topologyHeight})`}>
        <Screen
          box={{ x: 0, y: 0, w: l.width, h: l.height - topologyHeight }}
          title="POST /orders"
          code
          note={`${Math.min(now, stop).toFixed(0)} ms`}
        />
        <Ruler
          box={chart}
          marks={[0, 10, 20, 30].map((ms) => [
            ms / end,
            `${ms}${ms === end ? " ms" : ""}`,
          ])}
        />
        {(["request", "calls", "reads"] as const).map((kind) => {
          const n = levels[kind];
          const [x, y] = tallies[kind];
          return (
            <g key={kind}>
              <text className="tally" {...{ x, y }}>
                {n}
              </text>
              <text
                className="aside"
                x={below ? x : x + 18}
                y={below ? y + 17 : y}
              >
                {plural(n, kind.replace(/s$/, ""))}
              </text>
            </g>
          );
        })}
        {seen([{ from: 0, to: stop, name: "checkout" }]).map((request) => {
          const box = boxOf(request, rows.request);
          // A name waits until there is room for it.
          return (
            <Bar key={request.name} box={box}>
              {box.w > 78 && (
                <text data-name="" x={box.x + 10} y={box.y + box.h / 2 + 5}>
                  {request.name}
                </text>
              )}
            </Bar>
          );
        })}
        {activeCalls.map((call) => {
          const box = boxOf(call, rows.calls);
          const y = box.y + box.h / 2;
          return (
            <Bar key={call.from} box={box}>
              {box.w > 78 && (
                <>
                  <text data-name="" x={box.x + 8} y={y - 4}>
                    profile
                  </text>
                  <text x={box.x + 8} y={y + 14}>
                    {call.name}
                  </text>
                </>
              )}
            </Bar>
          );
        })}
        {activeReads.map((read) => {
          const box = boxOf(read, rows.reads);
          return (
            <Bar key={read.from} box={box} hot>
              {box.w > 40 && (
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2 + 4}
                  textAnchor="middle"
                >
                  {read.name}
                </text>
              )}
            </Bar>
          );
        })}
        {now > 0 && now < stop && (
          <Playhead x={at(now)} y={chart.y} h={chart.h} />
        )}
        <Spots
          boxes={now > 0 ? spots : { request: spots.request }}
          focus={focus && spots[focus].w >= 6 ? focus : null}
        />
      </g>
    </>
  );
}

/** The trace of one request, and of all the work that it causes. */
export function Multiply() {
  const { send, ...live } = useTrace();
  const { busy, reuse } = live.state;
  return (
    <Stage<Place, State, Layout>
      label={
        reuse
          ? "Checkout asks for user 42 once and reuses the answer. The profile service reads the users and plans tables once each."
          : "One checkout request causes three calls to the profile service. Each reads the users and plans tables, for six reads in all."
      }
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Trace l={l} state={live.state} />}
    >
      <Button replays working={busy} onClick={() => void send(reuse)}>
        Send a request
      </Button>
      <Switch
        label="Keep the first answer"
        on={reuse}
        onChange={(on) => void send(on)}
      />
    </Stage>
  );
}
