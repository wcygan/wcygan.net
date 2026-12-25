import { Button, Switch } from "~/pieces";
import { Bar, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  Spot,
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
  says: "This will be the trace of one request.",
};

function useTrace() {
  const { state, set, run, stop } = useServer<Place, State>(done);

  const until = ({ over }: Tools<Place>, from: number, to: number) =>
    over((to - from) * 330, (at) => set({ now: from + (to - from) * at }));

  const send = (reuse: boolean) =>
    run(async (tools) => {
      const { look } = tools;
      set({ now: 0, reuse });
      await look("request", "A request to buy something arrives at checkout.");
      await until(tools, 0, first);
      set({ focus: "first", says: "Checkout asks profile who user 42 is." });
      await until(tools, first, first + 4.6);
      set({ says: "To answer, profile reads the database twice." });
      await until(tools, first + 4.6, first + each);
      if (reuse) {
        await look("first", "Checkout keeps that answer, and uses it again.");
        await until(tools, first + each, early);
        await look(
          "all",
          "One call and two reads are left. A call takes its reads with it.",
          0,
        );
        return;
      }
      await until(tools, first + each, calls[1]!.from);
      set({ focus: "again", says: "Then it asks for user 42 again." });
      await until(tools, calls[1]!.from, calls[2]!.from);
      set({ says: "And again, so the same rows are read a third time." });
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
const wide: Layout = {
  width: 644,
  height: 268,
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
  height: 290,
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
  const around = (from: number, to: number, top: number): Box => ({
    x: at(from) - 1,
    y: top,
    w: at(to) - at(from) + 2,
    h: rows.reads.y + rows.reads.h - top,
  });
  const levels = {
    request: seen([{ from: 0, to: stop, name: "" }]).length,
    calls: seen(calls).length,
    reads: seen(reads).length,
  };
  const spots: Record<Place, Box> = {
    request: { x: at(0), ...rows.request, w: at(stop) - at(0) },
    first: around(first, first + each, rows.calls.y),
    again: around(calls[1]!.from, calls[2]!.to, rows.calls.y),
    all: around(0, early, rows.request.y),
  };
  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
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
      {seen(calls).map((call) => {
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
      {seen(reads).map((read) => {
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
      <Spot box={focus && spots[focus]} />
    </>
  );
}

/** The trace of one request, and of all the work that it causes. */
export function Multiply() {
  const { send, ...live } = useTrace();
  const { busy, reuse } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="The trace of one request: a bar for checkout, below it its calls to profile, and below those their database reads"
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
