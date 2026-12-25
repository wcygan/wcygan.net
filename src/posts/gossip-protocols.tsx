import { Button, Switch } from "~/pieces";
import { Bar, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  Arrow,
  Packet,
  Spot,
  Stage,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/** The new node comes first, and then the seven that it joins. */
const nodes = [8, 1, 2, 3, 4, 5, 6, 7] as const;
type Node = (typeof nodes)[number];
const nameOf = (node: Node) => `10.0.0.${node}`;

/**
 * When each node gossips in every second, and whom it picks each time. These
 * are one run of a simulation of Cassandra's rule, which picks at random. In the
 * middle one of 6,000 runs, all eight know after 1.5 seconds, or after 2.1 when
 * the seed crashes.
 */
const gossip: Record<Node, { at: number; picks: readonly Node[] }> = {
  1: { at: 0.53, picks: [4, 3, 3] },
  2: { at: 0.77, picks: [5, 1, 8] },
  3: { at: 0.12, picks: [4, 6, 4] },
  4: { at: 0.84, picks: [7, 2, 8] },
  5: { at: 0.62, picks: [6, 4, 6] },
  6: { at: 0.76, picks: [3, 7, 2] },
  7: { at: 0.38, picks: [2, 5, 3] },
  8: { at: 0, picks: [1, 7, 1] },
};
const end = 3;
/** When 10.0.0.1 crashes. It has told one other node by then. */
const crash = 0.68;

interface Talk {
  at: number;
  from: Node;
  to: Node;
  /** Only one of the two knew about the new node, and now both do. */
  news: boolean;
}
/** Everything that they tell each other, with or without the crash. */
function talksOf(crashes: boolean): Talk[] {
  const knows = new Set<Node>([8]);
  return nodes
    .flatMap((by) =>
      gossip[by].picks.map((to, i) => ({ at: gossip[by].at + i, by, to })),
    )
    .sort((a, b) => a.at - b.at)
    .filter(
      ({ at, by, to }) => !(crashes && at > crash && (by === 1 || to === 1)),
    )
    .map(({ at, by, to }) => {
      const news = knows.has(by) !== knows.has(to);
      const [from, other] = knows.has(by) ? [by, to] : [to, by];
      if (news) knows.add(other);
      return { at, from, to: other, news };
    });
}
const talks = { runs: talksOf(false), crashes: talksOf(true) };
/** When each node heard of the new one. It has always known itself. */
const heardIn = (all: readonly Talk[]) =>
  new Map<Node, number>([
    [8, 0],
    ...all.filter(({ news }) => news).map(({ at, to }) => [to, at] as const),
  ]);

type Place = `${Node}` | "crash" | "count" | "end";
interface State extends Live<Place> {
  /** The seconds since the new node started. */
  now: number;
  crashes: boolean;
}
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  now: end,
  crashes: false,
  focus: "count",
  says: "All eight know about 10.0.0.8 after two seconds. No node was in charge.",
};
const finished = (crashes: boolean): Partial<State> =>
  crashes
    ? { focus: "end", says: "The other seven all know, even without 10.0.0.1." }
    : { focus: "count", says: done.says };
const fresh: State = {
  ...done,
  now: 0,
  focus: null,
  says: "Seven nodes are running. An eighth is about to start.",
};

function useGossip() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const join = (crashes: boolean) =>
    run(async ({ look, over, send }) => {
      const news = talks[crashes ? "crashes" : "runs"].filter((t) => t.news);
      const until = (to: number, pace = 2400) => {
        const from = now.current.now;
        return over((to - from) * pace, (at) =>
          set({ now: from + (to - from) * at }),
        );
      };
      /** The next one that tells another, or the next two at once. */
      const tell = async (says: string | null, ms = 1500) => {
        const from = now.current.now;
        const next = news.find(({ at }) => at >= from)!;
        const both = news.filter(({ at }) => at >= from && at < next.at + 0.02);
        await until(next.at);
        if (says) set({ says });
        await Promise.all(
          both.map(({ from, to }) =>
            send(`${from}`, `${to}`, nameOf(8), {
              ms,
              focus: says ? `${to}` : null,
            }),
          ),
        );
        set({ now: both.at(-1)!.at + 0.001 });
      };
      set({ now: 0, crashes, focus: null });
      await look("8", "10.0.0.8 starts. It knows one address, 10.0.0.1.", 2000);
      await tell("It tells 10.0.0.1 about itself.");
      set({
        focus: null,
        says: "Once a second, every node talks to another one at random.",
      });
      await until(0.5, 4200);
      await tell("10.0.0.1 picks 10.0.0.4, and passes the news on.", 2000);
      if (crashes) {
        await until(crash + 0.001);
        await look("crash", "Then 10.0.0.1 crashes.", 1800);
        await tell("But 10.0.0.4 knows, so it tells 10.0.0.7.", 1800);
      } else await tell("Now 10.0.0.4 passes it on too.", 1800);
      set({ focus: null, says: "Everyone who has heard it tells others." });
      while (news.some(({ at }) => at >= now.current.now))
        await tell(null, 1000);
      await until(end, 900);
      set(finished(crashes));
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, join, again, play: () => void join(false), stop };
}

interface Layout {
  width: number;
  height: number;
  /** Where the names begin. */
  names: number;
  /** Where time runs, from 0 to 3 seconds. */
  chart: Box;
  small: boolean;
}
/** How high the bar of a node is, and how far a message is beside its arrow. */
const [bar, aside] = [18, 42];
/** For how many seconds one sees them talk when it brings nothing new. */
const fade = 0.35;
const wide: Layout = {
  width: 644,
  height: 338,
  names: 16,
  chart: { x: 100, y: 64, w: 528, h: 240 },
  small: false,
};
const narrow: Layout = {
  width: 342,
  height: 362,
  names: 16,
  chart: { x: 86, y: 64, w: 240, h: 264 },
  small: true,
};

function Lines({ l, state }: { l: Layout; state: State }) {
  const { now, crashes, focus, flights } = state;
  const { chart } = l;
  const all = talks[crashes ? "crashes" : "runs"];
  const heard = heardIn(all);
  const down = crashes && now > crash;
  const step = chart.h / nodes.length;
  const x = (at: number) => chart.x + (at / end) * chart.w;
  /** The middle of the line of a node. */
  const y = (node: Node) => chart.y + (nodes.indexOf(node) + 0.5) * step;
  /** From the edge of one line to the edge of the other. */
  const way = (from: Node, to: Node, at: number): [Point, Point] => {
    const side = Math.sign(y(to) - y(from));
    return [
      [x(at), y(from) + side * (bar / 2)],
      [x(at), y(to) - side * (bar / 2 + 1)],
    ];
  };
  const past = all.filter(({ at }) => at < now);
  /** Those that run and have heard of it. */
  const countAt = (at: number) =>
    nodes.filter((n) => {
      const since = heard.get(n)!;
      if (n === 1 && crashes && at > crash) return false;
      return n === 8 || since < at;
    }).length;
  const spotOf = (place: Place): Box => {
    const under = { y: chart.y + chart.h + 6, w: 16, h: 18 };
    if (place === "count") return { ...under, x: x(2) - 8 };
    if (place === "end") return { ...under, x: x(end) - 14 };
    if (place === "crash")
      return { x: x(crash) + 6, y: y(1) - 9, w: 53, h: 18 };
    // Around the place where the news arrives, or around the name of a node.
    const node = Number(place) as Node;
    return flights.length && now > 0
      ? { x: x(now) - 4, y: y(node) - 9, w: aside + 42, h: 18 }
      : { x: l.names - 1, y: y(node) - 8, w: chart.x - l.names - 11, h: 16 };
  };
  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
        title="nodetool gossipinfo | grep 10.0.0.8"
        code
        note={l.small ? undefined : "on each node"}
      />
      <Ruler box={chart} marks={[0, 1, 2, 3].map((s) => [s / end, `${s} s`])} />
      {/* The rest of their talk brings nothing new, so it fades. */}
      {past
        .filter(({ at, news }) => !news && now < end && now - at < fade)
        .map(({ at, from, to }) => (
          <path
            key={at}
            className="wire"
            opacity={1 - (now - at) / fade}
            d={`M${x(at)} ${y(from)}V${y(to)}`}
          />
        ))}
      {nodes.map((node) => {
        const last = node === 1 && down ? crash : now;
        const since = Math.min(heard.get(node)!, now);
        const knows = node === 8 || heard.get(node)! < now;
        const from = x(since) - 6;
        const w = x(last) - from;
        return (
          <g key={node}>
            <text
              className="typed"
              data-small={l.small || undefined}
              data-answer={(node === 1 && down) || undefined}
              x={l.names}
              y={y(node) + 4}
            >
              {nameOf(node)}
            </text>
            <path className="rule" d={`M${x(0)} ${y(node)}H${x(end)}`} />
            {since > 0 && (
              <path className="branch" d={`M${x(0)} ${y(node)}H${x(since)}`} />
            )}
            {knows && w > 6 && (
              <Bar box={{ x: from, y: y(node) - bar / 2, w, h: bar }} hot>
                {node === 8 && w > 44 && (
                  <text data-name="" x={from + 6} y={y(node) + 4.5}>
                    joins
                  </text>
                )}
                {node !== 8 && w > 72 && (
                  <text x={from + 5} y={y(node) + 4}>
                    /10.0.0.8
                  </text>
                )}
              </Bar>
            )}
            {node === 1 && down && (
              <text
                className="aside"
                data-clear=""
                x={x(crash) + 8}
                y={y(node) + 4}
              >
                crashed
              </text>
            )}
          </g>
        );
      })}
      {past
        .filter(({ news }) => news)
        .map(({ at, from, to }) => (
          <Arrow key={at} points={way(from, to, at)} />
        ))}
      <text className="aside" x={l.names} y={chart.y + chart.h + 20}>
        know it
      </text>
      {[0, 1, 2, 3]
        .filter((s) => now >= s && !(s === end && countAt(2) === countAt(s)))
        .map((s) => (
          <text
            key={s}
            className="tally"
            x={x(s)}
            y={chart.y + chart.h + 21}
            textAnchor={s === 0 ? "start" : s === end ? "end" : "middle"}
          >
            {countAt(s)}
          </text>
        ))}
      {now < end && <Playhead x={x(now)} y={chart.y} h={chart.h} />}
      <Spot box={focus && spotOf(focus)} />
      {flights.map(({ from, to, at, text }) => {
        const [a, b] = [Number(from) as Node, Number(to) as Node];
        const beside = x(now) + aside;
        return (
          <g key={`${from}${to}`}>
            <Trail points={way(a, b, now)} at={at} />
            <Packet
              points={[
                [beside, y(a)],
                [beside, y(b)],
              ]}
              {...{ at, text }}
            />
          </g>
        );
      })}
    </>
  );
}

/** Eight Cassandra nodes, and how each of them hears about a new one. */
export function Gossip() {
  const { join, ...live } = useGossip();
  const { busy, crashes } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Eight Cassandra nodes during three seconds, a line for each. Arrows show who told whom about the new node, 10.0.0.8."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Lines l={l} state={live.state} />}
    >
      <Button replays working={busy} onClick={() => void join(crashes)}>
        Add 10.0.0.8
      </Button>
      <Switch
        label="10.0.0.1 crashes"
        on={crashes}
        onChange={(on) => void join(on)}
      />
    </Stage>
  );
}
