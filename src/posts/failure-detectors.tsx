import { Button, Slider } from "~/pieces";
import { Skull } from "~/pieces/nodes";
import { Bar, Levels, Playhead, Screen } from "~/pieces/screen";
import {
  middle,
  pathOf,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import { ending, eventAt, Flows, System } from "~/pieces/systems";

/** Arrival times in one example, in milliseconds. */
const beats = [0, 100, 200, 420, 520];
const [slowFrom, slowTo, crash, end] = [210, 360, 545, 940];
const late = 420 - 200;
const timeouts = { least: 150, most: 400, step: 50, usual: 300 };
const waits = (limit: number) => limit > late;
const givesUp = (limit: number) => (waits(limit) ? 520 : 200) + limit;
const ms = (n: number) => `${n} ms`;
const says = (limit: number) =>
  !waits(limit)
    ? `B starts an election after ${ms(limit)}. The heartbeat arrives ${ms(late - limit)} later.`
    : `B waits through the delay, then starts an election ${ms(limit)} after A’s last heartbeat.`;
type Place = "a" | "b" | "timeout";
interface State extends Live<Place> {
  now: number;
  limit: number;
  pulse: number;
}
const done = (limit: number): State => ({
  now: waits(limit) ? givesUp(limit) : 420,
  limit,
  pulse: 0,
  lines: [],
  flights: [],
  busy: false,
  focus: "timeout",
  says: says(limit),
});
const fresh: State = {
  ...done(timeouts.usual),
  now: 0,
  focus: "b",
  says: "Every heartbeat from A resets B’s timer.",
};

/** A single playback clock advances the pulse, timer and status strip.
 * One network hop lasts 60 simulated milliseconds in this example.
 * After an early election, keep the clock running through the late arrival. */
const hop = 60;
const pace = 18;
const stopAt = (limit: number) => (waits(limit) ? givesUp(limit) : 420);

function tick(limit: number, now: number) {
  const arrival = beats.find((t) => t > 0 && now < t + ending / pace);
  const pulse =
    arrival === undefined
      ? 0
      : eventAt((now - arrival + hop) * pace, hop * pace);
  const last = beats.findLast((t) => t <= now)!;
  function step(focus: Place | null, says: string) {
    return { limit, now, pulse, focus, says };
  }
  if (now >= stopAt(limit)) return done(limit);
  if (now >= givesUp(limit))
    return step("timeout", "B starts an election while A is still running.");
  if (now >= crash)
    return step(
      now < crash + 62 ? "a" : null,
      "A has crashed. B’s timer keeps climbing.",
    );
  if (now >= 420)
    return step("b", `The late heartbeat resets the timer after ${ms(late)}.`);
  if (now >= slowFrom)
    return step(
      now < slowTo ? "a" : null,
      "A slows down. B keeps waiting for a heartbeat.",
    );
  return step(now - last < 31 ? "b" : null, fresh.says);
}

function useTimer() {
  const { state, set, run, stop } = useServer<Place, State>(
    done(timeouts.usual),
  );
  const play = (limit: number) =>
    run(async ({ over }) => {
      const end = stopAt(limit);
      set({ ...fresh, limit, busy: true });
      await over(end * pace, (t) => set(tick(limit, end * t)));
    });
  return {
    state,
    play: () => void play(state.limit),
    stop,
    choose: (limit: number) => void play(limit),
    again: () => {
      stop();
      set(fresh);
    },
  };
}

interface Layout {
  width: number;
  height: number;
  side: number;
  chart: Box;
}
const wide = {
  width: 644,
  height: 447,
  side: 171,
  chart: { x: 56, y: 164, w: 566, h: 161 },
};
const narrow = {
  width: 342,
  height: 447,
  side: 122,
  chart: { x: 49, y: 164, w: 270, h: 161 },
};
function Timer({ l, state }: { l: Layout; state: State }) {
  const { now, limit, focus, pulse } = state;
  const { width, side, chart } = l;
  const x = (t: number) => chart.x + (t / end) * chart.w;
  const y = (t: number) => chart.y + (1 - t / timeouts.most) * chart.h;
  const last = givesUp(limit);
  const at = Math.min(now, last);
  const heard = beats.filter((t) => t <= at);
  const since = at - heard.at(-1)!;
  const points = heard.flatMap((time, i): Point[] => {
    const to = heard[i + 1] ?? at;
    return [
      [x(time), y(0)],
      [x(to), y(to - time)],
    ];
  });
  const elect = now >= last;
  const down = now >= crash;
  const slow = now >= slowFrom && now < slowTo;
  const a = { x: 6, y: 6, w: side, h: 59 },
    b = { ...a, x: width - side - 6 };
  const activity = down ? "crashed" : slow ? "slow" : "running";
  const limitBox = (n: number) => ({
    x: x(givesUp(n)) - 9,
    y: y(n) - 9,
    w: 18,
    h: 18,
  });
  const lineY = 357;
  const periods = [
    { start: 0, stop: slowFrom },
    { start: slowFrom, stop: slowTo, name: "slow" },
    { start: slowTo, stop: crash },
  ];
  return (
    <g data-busy={state.busy || undefined}>
      <Flows
        lines={[
          {
            points: [
              [a.x + a.w, 41],
              [b.x - 2.5, 41],
            ],
            trace: true,
            lit: down ? 0 : 1,
            bare: true,
            off: down,
            events: pulse ? [pulse] : [],
          },
        ]}
      />
      <System kind="service" name="Leader A" box={a} down={down} />
      <System
        kind="service"
        name={elect ? "Candidate B" : "Follower B"}
        box={b}
      />
      {down && <Skull x={middle(a) - 28} y={a.y + 40} />}
      <text
        className="role"
        textAnchor="middle"
        x={middle(a) + (down ? 12 : 0)}
        y={a.y + 45}
      >
        {activity}
      </text>
      <text className="role" textAnchor="middle" x={middle(b)} y={b.y + 45}>
        {elect ? "election" : `${Math.ceil(limit - since)} ms left`}
      </text>
      <text className="role" textAnchor="middle" x={width / 2} y={27}>
        heartbeat
      </text>

      <Screen box={{ x: 0, y: 85, w: width, h: l.height - 85 }} />
      <text className="tally" x={51} y={117} textAnchor="end">
        {since.toFixed(0)}
      </text>
      <text className="aside" x={59} y={117}>
        ms since the last heartbeat
      </text>
      <text className="tick" data-hot textAnchor="end" x={width - 15} y={117}>
        at {now.toFixed(0)} ms
      </text>
      <Levels
        box={chart}
        marks={[0, 100, 200, 300, 400].map((n) => [
          n / timeouts.most,
          String(n),
        ])}
      />
      <Playhead x={x(now)} y={chart.y} h={chart.h} />
      <path className="limit" d={`M${chart.x} ${y(limit)}h${chart.w}`} />
      <text
        className="tick"
        data-second
        data-clear
        x={waits(limit) ? chart.x + 4 : chart.x + chart.w - 4}
        y={y(limit) - 8}
        textAnchor={waits(limit) ? "start" : "end"}
      >
        timeout {limit} ms
      </text>
      <path className="curve" d={pathOf(points)} />
      <circle className="grain" cx={x(at)} cy={y(since)} r={5} />
      {heard.map((t) => (
        <circle key={t} className="grain" cx={x(t)} cy={y(0)} r={3.5} />
      ))}
      {!waits(limit) && now >= 420 && (
        <g>
          <circle className="grain" cx={x(420)} cy={y(0)} r={3.5} />
          <text className="tick" data-clear x={x(420) + 10} y={y(0) + 4}>
            too late
          </text>
        </g>
      )}

      {[0, 200, 400, 600, 800].map((n) => (
        <text
          key={n}
          className="tick"
          x={x(n)}
          y={lineY - 8}
          textAnchor="middle"
        >
          {n === 800 ? "800 ms" : n}
        </text>
      ))}
      <text className="aside" x={chart.x - 14} y={lineY + 15} textAnchor="end">
        A
      </text>
      {periods
        .filter((p) => p.start < now)
        .map(({ start, stop, name }) => {
          const box = {
            x: x(start),
            y: lineY,
            w: x(Math.min(now, stop)) - x(start),
            h: 21,
          };
          return (
            <Bar key={start} box={box} dim={!!name}>
              {name && box.w > 39 && (
                <text x={middle(box)} textAnchor="middle" y={lineY + 14}>
                  {name}
                </text>
              )}
            </Bar>
          );
        })}
      {down && (
        <g>
          <rect
            x={x(crash) + 2}
            y={lineY + 0.5}
            width={x(end) - x(crash) - 2}
            height={20}
            fill="none"
            rx={3}
            stroke="var(--pieces-missing-edge)"
            strokeDasharray="4 4"
          />
          <text className="tick" x={x(crash) + 10} y={lineY + 14}>
            crashed
          </text>
        </g>
      )}
      <text
        className="typed"
        data-small
        data-answer={elect || undefined}
        x={15}
        y={407}
      >
        entering follower state
      </text>
      {elect && (
        <text className="typed" data-small x={15} y={426}>
          heartbeat timeout reached, starting election
        </text>
      )}
      <Spots
        focus={focus === "timeout" ? "limit" + limit : focus}
        boxes={{
          a,
          b,
          ...Object.fromEntries(
            [150, 200, 250, 300, 350, 400].map((n) => [
              "limit" + n,
              limitBox(n),
            ]),
          ),
        }}
      />
    </g>
  );
}

export function Timeout() {
  const { choose, ...live } = useTimer();
  return (
    <Stage<Place, State, Layout>
      label="A heartbeat resets B’s timer. A gap of 220 ms can trigger an election while A is still running. With a longer timeout B waits until after A crashes."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Timer l={l} state={live.state} />}
    >
      <Button replays working={live.state.busy} onClick={live.play}>
        Run timer
      </Button>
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
