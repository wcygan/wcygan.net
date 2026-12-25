import { Slider } from "~/pieces";
import { Bar, Levels, Screen } from "~/pieces/screen";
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
 * When the heartbeats of leader A arrive, in milliseconds. One is late, and
 * after the last one, A crashes.
 */
const beats = [0, 100, 200, 420, 520];
const [slowFrom, slowTo, crash, end] = [210, 412, 545, 940];
const late = slowTo + 8 - 200;
const timeouts = { least: 150, most: 400, step: 50, usual: 300 };

/** Whether the late heartbeat comes in time. */
const waits = (limit: number) => limit > late;
/** When follower B stops waiting. */
const givesUp = (limit: number) => (waits(limit) ? 520 : 200) + limit;

type Place = "beats" | "slow" | "crash" | "limit";
interface State extends Live<Place> {
  now: number;
  /** How long B waits for a heartbeat. */
  limit: number;
}
/** Milliseconds, on one line with their number. */
const ms = (n: number) => `${n}\u00a0ms`;
const says = (limit: number) =>
  !waits(limit)
    ? `With ${ms(limit)}, B starts an election although A is only slow.`
    : limit < timeouts.usual
      ? `With ${ms(limit)}, B waits just long enough for the late heartbeat.`
      : limit > timeouts.usual
        ? `With ${ms(limit)}, B takes longer to notice the crash.`
        : `B can’t tell slow from crashed, so after ${ms(limit)} it starts an election.`;
const over = (limit: number): State => ({
  lines: [],
  flights: [],
  busy: false,
  now: end,
  limit,
  focus: "limit",
  says: says(limit),
});
const fresh: State = {
  ...over(timeouts.usual),
  now: 0,
  focus: null,
  says: "B counts the time since the last heartbeat of its leader, A.",
};

function useTimer() {
  const { state, set, run, stop } = useServer<Place, State>(
    over(timeouts.usual),
  );
  const until = (tools: Tools<Place>, from: number, to: number, pace: number) =>
    tools.over((to - from) * pace, (at) =>
      set({ now: from + (to - from) * at }),
    );

  const play = () =>
    run(async (tools) => {
      const { look } = tools;
      set({ now: 0, limit: timeouts.usual });
      await look(
        "beats",
        "Every heartbeat from A sets B’s timer back to zero.",
        1200,
      );
      await until(tools, 0, 203, 16);
      set({
        focus: "slow",
        says: "A is slow, so no heartbeat comes, and the timer climbs.",
      });
      await until(tools, 203, 421, 15);
      await look(
        "slow",
        `It comes after ${ms(late)}. That’s late, but before the timeout.`,
        2400,
      );
      await until(tools, 421, 522, 14);
      set({
        focus: "crash",
        says: "Then A crashes. For B, nothing is different: the timer climbs.",
      });
      await until(tools, 522, givesUp(timeouts.usual), 14);
      await look("limit", says(timeouts.usual), 0);
      set({ now: end });
    });

  const choose = (limit: number) => {
    stop();
    set(over(limit));
  };
  const again = () => {
    stop();
    set(fresh);
  };
  return { state, choose, again, play: () => void play(), stop };
}

interface Layout {
  width: number;
  height: number;
  /** The timer of B: time runs to the right, and what it has counted goes up. */
  chart: Box;
  /** The size of the lines in the log. */
  log: number;
}
const wide: Layout = {
  width: 644,
  height: 410,
  chart: { x: 56, y: 124, w: 572, h: 176 },
  log: 13,
};
const narrow: Layout = {
  width: 342,
  height: 410,
  chart: { x: 50, y: 124, w: 276, h: 176 },
  log: 12,
};
/** The two machines, with the network between them. */
const [follower, leader] = [
  { y: 0, h: 314 },
  { y: 342, h: 68 },
];
/** The bar that shows how A is doing. */
const run = { y: leader.y + 12, h: 20 };
/** The most that the timer can show. */
const most = timeouts.most;
/** How long a heartbeat takes to arrive. */
const travel = 22;

function Timer({ l, state }: { l: Layout; state: State }) {
  const { now, limit, focus } = state;
  const { chart } = l;
  const x = (time: number) => chart.x + (time / end) * chart.w;
  const y = (time: number) => chart.y + (1 - time / most) * chart.h;
  const zero = y(0);

  const last = givesUp(limit);
  const at = Math.min(now, last);
  const heard = beats.filter((beat) => beat <= at);
  const since = at - heard.at(-1)!;
  const line = heard.flatMap((beat, i): Point[] => {
    const to = heard[i + 1] ?? at;
    return [
      [x(beat), zero],
      [x(to), y(to - beat)],
    ];
  });
  // After an election that nobody needed, A only sends the late heartbeat.
  const sent = waits(limit) ? beats : beats.filter((beat) => beat < 500);
  const crashed = waits(limit) && now > crash;

  /** The box is clear of the line, which goes up and down inside it. */
  const around = (from: number, to: number, high: number): Box => {
    const left = from ? x(from) - 3 : x(0) + 4;
    return {
      x: left,
      y: y(high) - 4,
      w: x(to) + 3 - left,
      h: zero - y(high) + 6,
    };
  };
  const spots: Record<Place, Box> = {
    beats: around(0, 200, 100),
    slow: around(200, 420, late),
    crash: around(520, 520 + limit, limit),
    limit: { x: x(last) - 9, y: y(limit) - 9, w: 18, h: 18 },
  };
  const states = [
    { from: 0, to: slowFrom, text: "" },
    { from: slowFrom, to: slowTo, text: "slow" },
    { from: slowTo, to: waits(limit) ? crash : end, text: "" },
  ].filter(({ from }) => from < now);

  return (
    <>
      <Screen box={{ x: 0, w: l.width, ...follower }} title="Follower B" />
      <text
        className="title"
        data-code=""
        x={16}
        y={48}
        style={{ fontSize: l.log, fill: now < last ? undefined : "#b9b7ae" }}
      >
        entering follower state
      </text>
      {now >= last && (
        <text
          className="title"
          data-code=""
          x={16}
          y={66}
          style={{ fontSize: l.log }}
        >
          heartbeat timeout reached, starting election
        </text>
      )}
      <text className="tally" x={49} y={98} textAnchor="end">
        {since.toFixed(0)}
      </text>
      <text className="aside" x={54} y={98}>
        ms since the last heartbeat
      </text>
      <Levels
        box={chart}
        marks={[0, 100, 200, 300, 400].map((n) => [n / most, String(n)])}
      />
      <path className="limit" d={`M${chart.x} ${y(limit)}h${chart.w}`} />
      <text
        className="tick"
        data-second=""
        data-clear=""
        // It keeps away from where the timer reaches the line.
        x={waits(limit) ? chart.x + 4 : chart.x + chart.w - 4}
        y={y(limit) - 7}
        textAnchor={waits(limit) ? "start" : "end"}
      >
        timeout {limit} ms
      </text>

      <Screen box={{ x: 0, w: l.width, ...leader }} />
      <text className="title" x={16} y={leader.y + 54}>
        Leader A
      </text>
      {states.map(({ from, to, text }) => {
        const box = { x: x(from), w: x(Math.min(now, to)) - x(from), ...run };
        return (
          <Bar key={from} box={box} dim={!!text}>
            {text && box.w > 40 && (
              <text x={box.x + 8} y={run.y + 14}>
                {text}
              </text>
            )}
          </Bar>
        );
      })}
      {crashed && (
        <>
          <rect
            x={x(crash) + 2}
            y={run.y + 0.5}
            width={x(end) - x(crash) - 2}
            height={run.h - 1}
            rx={3}
            fill="none"
            stroke="#8b8982"
            strokeDasharray="4 4"
          />
          <text className="tick" x={x(crash) + 12} y={run.y + 14}>
            crashed
          </text>
        </>
      )}
      {sent.map((beat) => {
        const part = Math.min((now - beat + travel) / travel, 1);
        if (part <= 0) return null;
        const top = run.y - part * (run.y - zero - 5);
        return (
          <g key={beat} fill="none" stroke="#8b8982" strokeWidth={2}>
            <path d={`M${x(beat)} ${run.y}V${top}`} />
            <path d={`M${x(beat) - 4.5} ${top + 6}l4.5 -6l4.5 6`} />
          </g>
        );
      })}
      <text className="place" x={x(520) + 12} y={leader.y - 9}>
        heartbeats
      </text>

      {!waits(limit) && now >= last && (
        <text className="tick" x={x(420) + 9} y={zero - 8}>
          too late
        </text>
      )}
      {line.length > 0 && <path className="curve" d={pathOf(line)} />}
      <circle className="grain" cx={x(at)} cy={y(since)} r={5} />
      <Spot box={focus && spots[focus]} />
    </>
  );
}

/** A follower that waits for its leader, and gives up after a while. */
export function Timeout() {
  const { choose, ...live } = useTimer();
  return (
    <Stage<Place, State, Layout>
      label="The election timer of follower B over time. Each heartbeat of leader A sets it back to zero, until A crashes and the timer reaches the timeout"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Timer l={l} state={live.state} />}
    >
      <Slider
        label="Timeout"
        value={live.state.limit}
        min={timeouts.least}
        max={timeouts.most}
        step={timeouts.step}
        write={(n) => `${n} ms`}
        onChange={choose}
      />
    </Stage>
  );
}
