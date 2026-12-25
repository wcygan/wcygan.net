import { Choice } from "~/pieces";
import { Bar, Levels, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  pathOf,
  Spot,
  Stage,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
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
const all = 278;
const day = 24;
/** When some machines are free, and when most of them are. */
const night = [12, 20.5] as const;
const quiet = [15.5, 18.5] as const;

type Place = "now" | "later" | "day" | "night" | "quiet" | "morning";
interface State extends Live<Place> {
  /** Hours since noon. */
  now: number;
  /** Whether the answers may come later, in a batch. */
  later: boolean;
  /** For how many hours the tickets can wait, as far as the bar shows it. */
  wait: number;
}
const over = (later: boolean): State => ({
  lines: [],
  flights: [],
  busy: false,
  now: day,
  later,
  wait: later ? day : 0,
  focus: later ? "night" : "now",
  says: later
    ? "A batch can wait for free machines, so it costs half: $20."
    : "Answered right away, the tickets can’t wait for free machines: $40.",
});
const fresh: State = {
  ...over(false),
  now: 0,
  focus: null,
  says: "10,000 tickets are ready at 12:00.",
};

function useDay() {
  const { state, now, set, run, stop } = useServer<Place, State>(over(true));
  const until = (tools: Tools<Place>, from: number, to: number, ms: number) =>
    tools.over(ms, (at) => set({ now: from + (to - from) * at }));

  const play = () =>
    run(async (tools) => {
      const { look, pause } = tools;
      set({ now: 0, later: false, wait: 0 });
      await look(
        "now",
        "10,000 tickets are ready at 12:00. Answered right away, they cost $40.",
        2600,
      );
      set({
        focus: "day",
        says: "Until midnight, all 278 machines of this provider are in use.",
      });
      await until(tools, 0, night[0], 2600);
      set({
        focus: "night",
        says: "At night, fewer requests come, and machines become free.",
      });
      await until(tools, night[0], quiet[0], 2400);
      set({
        focus: "quiet",
        says: "From 3:30 to 6:30, only 68 are in use. The other 210 are free.",
      });
      await until(tools, quiet[0], quiet[1], 1000);
      await pause(1800);
      set({
        focus: "morning",
        says: "In the morning, all of them are needed again.",
      });
      await until(tools, quiet[1], day, 2000);
      set({
        later: true,
        focus: "later",
        says: "In a batch, they may be answered at any time in these 24 hours.",
      });
      await tools.over(1200, (at) => set({ wait: at * day }));
      await pause(1400);
      await look("night", over(true).says, 0);
    });

  /** The bar becomes longer, or shorter. */
  const choose = (later: boolean) =>
    run(async (tools) => {
      const [from, to] = [now.current.wait, later ? day : 0];
      set({ ...over(later), wait: from, busy: true });
      await tools.over(700, (at) => set({ wait: from + (to - from) * at }));
    });
  const again = () => {
    stop();
    set(fresh);
  };
  return { state, choose, again, play: () => void play(), stop };
}

interface Layout {
  width: number;
  height: number;
  /** Time runs to the right, and the number of machines goes up. */
  chart: Box;
}
const wide: Layout = {
  width: 644,
  height: 384,
  chart: { x: 56, y: 64, w: 572, h: 200 },
};
const narrow: Layout = {
  width: 342,
  height: 384,
  chart: { x: 46, y: 64, w: 282, h: 200 },
};
/** The provider, and below it, on the same clock, the tickets. */
const [provider, tickets] = [
  { y: 0, h: 278 },
  { y: 288, h: 96 },
];
/** The bar that shows for how long the tickets can wait. */
const strip = { y: tickets.y + 12, h: 24 };

function Day({ l, state }: { l: Layout; state: State }) {
  const { now, later, wait, focus } = state;
  const { chart } = l;
  const x = (hour: number) => chart.x + (hour / day) * chart.w;
  const y = (n: number) => chart.y + (1 - n / all) * chart.h;

  /** The top of what is in use, as far as the day has come. */
  const top = steps.flatMap(([from, n], i): Point[] => {
    const to = Math.min(steps[i + 1]?.[0] ?? day, now);
    return from < now
      ? [
          [x(from), y(n)],
          [x(to), y(n)],
        ]
      : [];
  });
  const free = top.filter(([, at]) => at > y(all));
  /** It stays clear of the times above the chart, and the numbers beside it. */
  const box = (from: number, to: number, low = 0): Box => {
    const left = from ? x(from) - 2 : x(0) + 5;
    return {
      x: left,
      y: y(all) + 5,
      w: x(to) + 2 - left,
      h: y(low) - y(all) - 3,
    };
  };
  const allowed: Box = {
    x: x(0),
    ...strip,
    w: Math.max((wait / day) * chart.w, 8),
  };
  const spots: Record<Place, Box> = {
    now: { x: x(0) - 2, y: strip.y - 2, w: 88, h: strip.h + 4 },
    later: { x: x(0) - 2, y: strip.y - 2, w: chart.w + 4, h: strip.h + 22 },
    day: box(0, night[0]),
    night: box(...night, 68),
    quiet: box(quiet[0] - 0.3, quiet[1] + 0.3),
    morning: box(night[1], day),
  };
  /** How many there are, in the middle of what they are. */
  const counts = [
    { n: 278, what: "in use", hour: 6, top: y(all) + 52, from: 9 },
    { n: 210, what: "free", hour: 17, top: y(all) + 52, from: quiet[1] },
    { n: 68, what: "in use", hour: 17, top: y(0) - 21, from: quiet[1] },
  ].filter(({ from }) => now >= from);

  return (
    <>
      <Screen
        box={{ x: 0, w: l.width, ...provider }}
        title="Machines in use"
        note="DeepSeek, 27–28 Feb 2025"
      />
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
      {top.length > 0 && (
        <path
          data-kind="used"
          d={`${pathOf([[x(0), y(0)], ...top, [x(now), y(0)]])}Z`}
          fill="#57554d"
        />
      )}
      {free.length > 0 && (
        <path
          data-kind="free"
          d={`${pathOf([
            [free[0]![0], y(all)],
            ...free,
            [free.at(-1)![0], y(all)],
          ])}Z`}
          fill="var(--pieces-follow)"
        />
      )}
      {top.length > 0 && (
        <path d={pathOf(top)} fill="none" stroke="#d8d3c5" strokeWidth={2} />
      )}
      {counts.map(({ n, what, hour, top }) => (
        <g
          key={n}
          textAnchor="middle"
          style={{ fill: what === "free" ? "var(--pieces-ink)" : "#fdfdfc" }}
        >
          <text
            className="tally"
            x={x(hour)}
            y={top}
            style={{ fill: "inherit" }}
          >
            {n}
          </text>
          <text
            className="aside"
            x={x(hour)}
            y={top + 16}
            style={{ fill: "inherit" }}
          >
            {what}
          </text>
        </g>
      ))}
      {now > 0 && now < day && <Playhead x={x(now)} y={chart.y} h={chart.h} />}

      <Screen box={{ x: 0, w: l.width, ...tickets }} />
      <Bar box={allowed} second>
        {allowed.w > 220 && (
          <text x={allowed.x + 10} y={allowed.y + 16}>
            any time in these 24 hours
          </text>
        )}
      </Bar>
      {later ? (
        <>
          <text className="tick" x={x(0)} y={tickets.y + 52}>
            created_at
          </text>
          {wait === day && (
            <text
              className="tick"
              x={x(day)}
              y={tickets.y + 52}
              textAnchor="end"
            >
              expires_at
            </text>
          )}
        </>
      ) : (
        wait === 0 && (
          <text className="aside" x={allowed.x + 18} y={allowed.y + 17}>
            right away
          </text>
        )
      )}
      <text className="tally" x={16} y={tickets.y + 82}>
        {later ? "$20" : "$40"}
      </text>
      <text className="aside" x={54} y={tickets.y + 82}>
        for 10,000 tickets
      </text>
      <Spot box={focus && spots[focus]} />
    </>
  );
}

/** A day at a provider: when its machines are free, and what waiting saves. */
export function Idle() {
  const { choose, ...live } = useDay();
  return (
    <Stage<Place, State, Layout>
      label="How many of DeepSeek's 278 machines answered requests, from noon to noon. All of them until midnight, and only 68 from 3:30 to 6:30. Below, on the same clock, is the time that the tickets can wait, and what they cost"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Day l={l} state={live.state} />}
    >
      <Choice
        label="You need the answers"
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
