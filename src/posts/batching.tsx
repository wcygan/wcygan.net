import { Choice } from "~/pieces";
import {
  clock,
  submitted,
  syncEnd,
  overnight,
  complete,
  ticketAt,
} from "./batching.time";
import { Check, Bar, Levels, Ruler, Screen } from "~/pieces/screen";
import {
  pathOf,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/**
 * The machines that DeepSeek used to answer requests, from noon on 27 February
 * 2025 to noon on the next day: this many from this hour on. It is the chart in
 * https://github.com/deepseek-ai/open-infra-index, day 6.
 */
const steps = [
  [0, 278],
  [12, 218],
  [13.25, 188],
  [14, 158],
  [14.75, 128],
  [15, 98],
  [15.5, 68],
  [18.5, 98],
  [19, 128],
  [19.5, 188],
  [20, 218],
  [20.5, 278],
] as const;
const all = Math.max(...steps.map(([, count]) => count));
const low = Math.min(...steps.map(([, count]) => count));
const day = 24;

type Place = "other" | "sync" | "batch";
interface State extends Live<Place> {
  later: boolean;
  seconds: number;
}
const ready = (later: boolean): State => ({
  lines: [],
  flights: [],
  busy: false,
  later,
  seconds: later ? complete : syncEnd,
  focus: later ? "batch" : "sync",
  says: later
    ? "The batch can wait until 3:30 a.m. All three answers arrive together."
    : "For an immediate answer, the calls run at noon during peak demand.",
});
function useDay() {
  const { state, set, run, stop } = useServer<Place, State>(ready(true));
  const initial = {
    ...ready(true),
    seconds: 0,
    focus: null,
    says: "At noon, one client sends a ticket. The other submits all three in a batch.",
  };
  const choose = (later: boolean) =>
    run(async ({ over, pause }) => {
      set({ ...initial, later, busy: true });
      const tick = (start: number, end: number, ms: number) =>
        over(ms, (t) => set({ seconds: start + (end - start) * t }));
      await tick(0, submitted, 1100);
      set({
        says: "The batch API returns an ID. The answers will come later.",
      });
      await tick(submitted, 3, 2350);
      set({
        says: "The synchronous client sends the next ticket each time an answer arrives.",
      });
      await tick(3, syncEnd, 3150);
      if (!later) return set(ready(false));
      set({
        focus: "sync",
        says: "All three synchronous calls have finished. The batch is still queued.",
      });
      await pause(1350);
      set({
        focus: null,
        says: "The clock speeds up. The provider can wait for demand to fall.",
      });
      await tick(syncEnd, overnight, 5600);
      set({
        focus: "other",
        says: "At 3:30 a.m. DeepSeek needed 68 machines for live traffic. A batch could use some of the rest.",
      });
      await tick(overnight, complete, 3800);
      set(ready(true));
    });
  return {
    state,
    choose,
    play: () => void choose(true),
    stop,
    again: () => {
      stop();
      set(initial);
    },
  };
}
const extra = 210;
function Tickets({ width, state }: { width: number; state: State }) {
  const { seconds, focus } = state;
  const gap = 8;
  const cell = (width - 32 - 2 * gap) / 3;
  const wide = width > 500;
  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: width, h: extra - 14 }}
        title="Three tickets · example"
        note={clock(seconds)}
      />
      {[false, true].map((batch) => {
        const y = batch ? 132 : 54;
        const tickets = [0, 1, 2].map((i) => ticketAt(seconds, batch, i));
        const done = tickets.filter((t) => t.done).length;
        const status =
          batch && seconds < complete
            ? seconds < submitted
              ? "Submitting"
              : "ID after 1 s"
            : `${done} of 3 answers`;
        return (
          <g key={y} data-mode={batch ? "batch" : "sync"}>
            <text
              className="title"
              data-second={batch || undefined}
              data-hot={!batch || undefined}
              x={16}
              y={y - 5}
            >
              {batch ? "Async · one batch" : "Sync · one at a time"}
            </text>
            <text className="aside" x={width - 16} y={y - 5} textAnchor="end">
              {status}
            </text>
            {tickets.map(({ label, progress, done }, i) => {
              const x = 16 + i * (cell + gap);
              return (
                <g key={i} data-ticket={i + 1}>
                  <rect
                    className="switch"
                    x={x}
                    y={y + 10}
                    width={cell}
                    height={36}
                    rx={4}
                  />
                  <text
                    className="typed"
                    data-small
                    x={x + (wide ? 15 : 7)}
                    y={y + 31}
                  >
                    #{i + 1}
                  </text>
                  <text
                    className="typed"
                    data-small
                    data-when=""
                    x={x + cell - (wide ? 15 : 7)}
                    y={y + 31}
                    textAnchor="end"
                  >
                    {label}
                  </text>
                  <path
                    d={`M${x + 2} ${y + 45}h${(cell - 4) * progress}`}
                    strokeWidth={3}
                    strokeLinecap="round"
                    stroke={
                      progress === 0
                        ? "none"
                        : batch
                          ? "var(--pieces-second)"
                          : "var(--pieces-follow)"
                    }
                  />
                  {done && <Check x={x + cell - 8} y={y + 14} small />}
                </g>
              );
            })}
          </g>
        );
      })}
      <Spots
        focus={focus}
        boxes={{
          sync: { x: 15, y: 63, w: width - 30, h: 39 },
          batch: { x: 15, y: 141, w: width - 30, h: 39 },
        }}
      />
    </>
  );
}
interface Layout {
  width: number;
  height: number;
  chart: Box;
}
const wide = {
  width: 644,
  height: 323 + extra,
  chart: { x: 56, y: 106, w: 572, h: 200 },
};
const narrow = {
  width: 342,
  height: 323 + extra,
  chart: { x: 46, y: 106, w: 282, h: 200 },
};

/** A measured workload and a hypothetical deadline share one clock. */
function Day({ l, state }: { l: Layout; state: State }) {
  const { focus, seconds, later } = state;
  const wait = later ? day : 0;
  const { chart, width, height } = l;
  const x = (hour: number) => chart.x + (hour / day) * chart.w;
  const y = (n: number) => chart.y + (1 - n / all) * chart.h;
  const top = steps.flatMap(([from, n], i): Point[] => [
    [x(from), y(n)],
    [x(steps[i + 1]?.[0] ?? day), y(n)],
  ]);
  const other = top.filter(([, at]) => at > y(all));
  const band: Box = {
    x: x(0),
    y: 43,
    w: Math.max(8, (wait / day) * chart.w),
    h: 25,
  };
  const peakX = x(6);
  const nightX = x(17);
  const labels = [
    { place: "peak", hour: peakX, n: all, what: "serving", top: y(all) + 75 },
    {
      place: "other",
      // Center “other work” between the steps at 01:15 and 07:30.
      hour: x(16.375),
      n: all - low,
      what: "other work",
      top: y(all) + 37,
    },
    { place: "low", hour: nightX, n: low, what: "serving", top: y(0) - 24 },
  ] as const;
  const boxes = Object.fromEntries(
    labels.map(({ place, top, hour }) => {
      const w = place === "other" ? 74 : 54;
      return [place, { x: hour - w / 2, y: top - 14, w, h: 36 }];
    }),
  );
  // Interrupt the playhead at the chart labels, including the time scale.
  const current = x(seconds / 3600);
  let start = chart.y;
  let line = "M0 68V80";
  for (const box of Object.values(boxes).sort((a, b) => a.y - b.y)) {
    if (current < box.x - 6 || current > box.x + box.w + 6) continue;
    if (start < box.y - 8) line += `M0 ${start}V${box.y - 8}`;
    start = box.y + box.h + 8;
  }
  if (start < y(0)) line += `M0 ${start}V${y(0)}`;
  return (
    <>
      <Tickets {...{ width, state }} />
      <g transform={`translate(0 ${extra})`}>
        {" "}
        <Screen
          box={{ x: 0, y: 0, w: width, h: height - extra }}
          title="DeepSeek machines"
          note="27–28 Feb · UTC+8"
        />
        <Bar box={band} second>
          {wait === day && (
            <text x={band.x + 12} y={band.y + 17}>
              24-hour window
            </text>
          )}
        </Bar>
        {wait === 0 && (
          <text className="aside" x={band.x + 18} y={band.y + 17}>
            Due at noon
          </text>
        )}
        <Ruler
          box={chart}
          marks={["12:00", "18:00", "00:00", "06:00", "12:00"].map((t, i) => [
            i / 4,
            t,
          ])}
        />
        <Levels
          box={chart}
          marks={[0, 100, 200, all].map((n) => [n / all, String(n)])}
        />
        <path
          data-kind="used"
          d={`${pathOf([[x(0), y(0)], ...top, [x(day), y(0)]])}Z`}
          fill="#57554d"
        />
        <path
          data-kind="other"
          d={`${pathOf([[other[0]![0], y(all)], ...other, [other.at(-1)![0], y(all)]])}Z`}
          fill="var(--pieces-follow)"
        />
        <path d={pathOf(top)} fill="none" stroke="#d8d3c5" strokeWidth={2} />
        {later && (
          <g transform={`translate(${current} 0)`}>
            <path
              d={line}
              stroke="var(--pieces-second)"
              strokeWidth={2}
              strokeDasharray="4 4"
            />
            <circle
              cy={68}
              r={5}
              fill="var(--pieces-page)"
              stroke="var(--pieces-code)"
              strokeWidth={2}
            />
          </g>
        )}
        {labels.map(({ place, hour, n, what, top }) => (
          <g
            key={place}
            textAnchor="middle"
            fill={
              place === "other" ? "var(--pieces-ink)" : "var(--pieces-page)"
            }
          >
            <text
              className="tally"
              x={hour}
              y={top}
              style={{ fill: "inherit" }}
            >
              {n}
            </text>
            <text
              className="aside"
              x={hour}
              y={top + 16}
              style={{ fill: "inherit" }}
            >
              {what}
            </text>
          </g>
        ))}
        <Spots focus={focus} boxes={boxes} />
      </g>
    </>
  );
}

export function Idle() {
  const { choose, ...live } = useDay();
  return (
    <Stage<Place, State, Layout>
      label={`In this example the synchronous calls finish after two, four and six seconds. The batch returns an ID after one second and can deliver the answers overnight. At noon all 278 DeepSeek machines served requests. At 3:30 a.m. only 68 did. DeepSeek used 210 for other work. ${live.state.later ? "A job with a 24-hour window could wait until then." : "A job due at noon could not wait."}`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Day l={l} state={live.state} />}
    >
      <Choice
        label="A job arrives at noon. You need the answers"
        value={live.state.later ? "later" : "now"}
        options={[
          { value: "now", label: "Right away" },
          { value: "later", label: "Within 24 hours" },
        ]}
        onChange={(when) => void choose(when === "later")}
      />
    </Stage>
  );
}
