import { Button, Switch } from "~/pieces";
import { Levels, Playhead, Ruler, Screen } from "~/pieces/screen";
import {
  bendOf,
  fallOf,
  middle,
  Spots,
  Stage,
  Tile,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import { eventAt, Flows, System, type Line } from "~/pieces/systems";
import {
  crash,
  end,
  nodes,
  timeline,
  type Exchange,
  type Peer,
} from "./gossip";

const nameOf = (node: Peer) => `10.0.0.${node}`;
const healthy = timeline(false),
  failed = timeline(true);
const runOf = (crashes: boolean) => (crashes ? failed : healthy);
type Place = "count" | "crash" | "start";
interface State extends Live<Place> {
  crashes: boolean;
  elapsed: number;
}

function moment(crashes: boolean, elapsed: number) {
  const { hops, seconds } = runOf(crashes);
  const time = seconds(elapsed);
  const last = hops.at(-1)!;
  let focus: Place | null = null;
  let says: string;
  if (elapsed >= last.arrive) {
    focus = "count";
    says = crashes
      ? `All seven running nodes know the address after ${last.at.toFixed(2)} seconds.`
      : "All eight nodes know the address in under two seconds.";
  } else if (elapsed < hops[0]!.arrive) {
    focus = elapsed < 510 ? "start" : null;
    says = "10.0.0.8 introduces itself to the seed, 10.0.0.1.";
  } else if (elapsed < hops[1]!.arrive) {
    says = "The seed passes the new address to 10.0.0.4.";
  } else if (crashes && time >= crash && time < 1.13) {
    focus = time < 0.86 ? "crash" : null;
    says = "The seed crashes. 10.0.0.4 can still tell its peers.";
  } else if (time < 1.13) {
    says = "10.0.0.4 passes the address to 10.0.0.7.";
  } else {
    says = crashes
      ? "10.0.0.7 and 10.0.0.4 reach the remaining nodes."
      : "10.0.0.7 and the seed each tell two more nodes.";
  }
  return { crashes, elapsed, focus, says };
}

function useGossip() {
  const { state, set, run, stop } = useServer<Place, State>({
    ...moment(false, healthy.duration),
    busy: false,
    lines: [],
    flights: [],
  });
  const join = (crashes: boolean) =>
    run(async ({ over }) => {
      const { duration } = runOf(crashes);
      set(moment(crashes, 0));
      await over(duration, (t) => set(moment(crashes, t * duration)));
    });
  return {
    state,
    join,
    again: () => {
      stop();
      set(moment(false, 0));
    },
    play: () => void join(false),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  span: number;
  screen: Box;
  chart: Box;
}
const wide: Layout = {
  width: 644,
  height: 368,
  span: 370,
  screen: { x: 382, y: 0, w: 262, h: 368 },
  chart: { x: 416, y: 70, w: 208, h: 266 },
};
const narrow: Layout = {
  width: 342,
  height: 582,
  span: 342,
  screen: { x: 0, y: 384, w: 342, h: 198 },
  chart: { x: 36, y: 450, w: 285, h: 101 },
};

function network(span: number) {
  const cx = span / 2;
  const positions: Record<Peer, Point> = {
    8: [cx, 35],
    1: [span - 76, 86],
    2: [span - 43, 184],
    3: [span - 76, 282],
    4: [cx, 333],
    5: [76, 282],
    6: [43, 184],
    7: [76, 86],
  };
  const box = (n: Peer): Box => ({
    x: positions[n][0] - 35,
    y: positions[n][1] - 28,
    w: 70,
    h: 56,
  });
  const top = (n: Peer): Point => [positions[n][0], positions[n][1] - 28];
  const bottom = (n: Peer): Point => [positions[n][0], positions[n][1] + 28];
  const left = (n: Peer): Point => [positions[n][0] - 35, positions[n][1]];
  const right = (n: Peer): Point => [positions[n][0] + 35, positions[n][1]];
  // The long paths meet opposite sides of the elliptical lid of node 4.
  const rimY = top(4)[1] + 6 * (1 - Math.sqrt(1 - (16 / 35) ** 2));
  const path = ({ from, to }: Exchange): Point[] => {
    if (from === 8)
      return bendOf([right(8), [top(1)[0], right(8)[1]], top(1)], 17);
    if (from === 1 && to === 4)
      return bendOf([left(1), [cx + 16, positions[1][1]], [cx + 16, rimY]], 36);
    if (from === 4 && to === 7)
      return bendOf(
        [[cx - 16, rimY], [cx - 16, positions[7][1]], right(7)],
        36,
      );
    if (from === 4 && to === 3)
      return bendOf([right(4), [bottom(3)[0], right(4)[1]], bottom(3)], 17);
    if (from === 4 && to === 2) {
      // The news from 4 goes around 3 without reaching it yet.
      const lane = left(3)[0] - 13;
      const turn: Point = [lane, top(3)[1]];
      return [
        ...bendOf(
          [right(4), [lane, right(4)[1]], turn],
          Math.min(20, lane - right(4)[0]),
        ),
        ...bendOf([turn, [lane, left(2)[1]], left(2)], 32).slice(1),
      ];
    }
    if ((from === 1 && to === 3) || (from === 7 && to === 5)) {
      const side = positions[from][0] + (from === 1 ? -24 : 24);
      return [
        ...fallOf(bottom(from), [side, 184], 7),
        ...fallOf([side, 184], top(to)),
      ];
    }
    return fallOf(bottom(from), top(to), 7);
  };
  // The arrow's round tip and the cylinder outline each have thickness.
  // Stop short by their two half-widths, including on the curved lid.
  const route = (hop: Exchange) => {
    const points = path(hop);
    const [x, y] = points.at(-1)!;
    const [a, b] = points.at(-2)!;
    const k = 2.5 / Math.hypot(x - a, y - b);
    points[points.length - 1] = [x - (x - a) * k, y - (y - b) * k];
    return points;
  };
  return { box, route };
}
function Ring({ l, state }: { l: Layout; state: State }) {
  const { crashes, elapsed, focus } = state;
  const { screen, chart } = l;
  const { box, route } = network(l.span);
  const { seconds, hops } = runOf(crashes);
  const time = seconds(elapsed);
  const down = crashes && time >= crash;
  const heard = new Map<Peer, number>([[8, 0]]);
  const changes: { at: number; delta: number }[] = [];
  const lines: Line[] = [];
  for (const hop of hops) {
    const { start, arrive, to, at } = hop;
    if (elapsed < start) continue;
    const progress = eventAt(elapsed - start, arrive - start);
    if (elapsed >= arrive) {
      heard.set(to, at);
      changes.push({ at, delta: 1 });
    }
    lines.push({
      points: route(hop),
      events: progress < 2 ? [progress] : [],
      bare: true,
      trace: true,
      lit: elapsed >= arrive ? 1 : 0,
    });
  }
  const x = (t: number) => chart.x + (chart.w * t) / end;
  const y = (n: number) => chart.y + chart.h * (1 - n / nodes.length);
  if (down) changes.push({ at: crash, delta: -1 });
  let current = 1;
  const curve = changes
    .sort((a, b) => a.at - b.at)
    .map(({ at, delta }) => `H${x(at)}V${y((current += delta))}`)
    .join("");
  const active = (n: Peer) =>
    (n === 8 && focus === "start") ||
    (n === 1 && focus === "crash") ||
    hops.some(
      ({ to, arrive }) =>
        n === to &&
        elapsed >= arrive &&
        elapsed < arrive + 510 &&
        focus !== "crash",
    );
  return (
    <>
      <Flows lines={lines} />
      {nodes.map((n) => {
        const b = box(n);
        const off = n === 1 && down;
        const since = heard.get(n);
        const knows = since !== undefined && !off;
        const note = off
          ? "crashed"
          : n === 8
            ? "new"
            : since === undefined
              ? "—"
              : `${since.toFixed(2)} s`;
        return (
          <g key={n} data-peer={nameOf(n)}>
            <System small kind="database" name={nameOf(n)} box={b} down={off} />
            {knows ? (
              <Tile box={{ x: b.x + 7, y: b.y + 31, w: b.w - 14, h: 18 }} read>
                {note}
              </Tile>
            ) : (
              <text x={middle(b)} y={b.y + 44} className="etched">
                {note}
              </text>
            )}
            <Spots boxes={{ node: b }} focus={active(n) ? "node" : null} />
          </g>
        );
      })}
      <Screen
        box={screen}
        title="Nodes that know 10.0.0.8"
        note={`${current} of 8`}
      />
      <Ruler box={chart} marks={[0, 1, 2, 3].map((s) => [s / end, `${s} s`])} />
      <Levels
        box={chart}
        marks={[0, 2, 4, 6, 8].map((n) => [n / nodes.length, String(n)])}
      />
      {down && (
        <>
          <path className="limit" d={`M${x(crash)} ${chart.y}v${chart.h}`} />
          <text
            className="tick"
            data-second
            data-clear
            x={x(crash) + 7}
            y={chart.y + 17}
          >
            Seed crash
          </text>
        </>
      )}
      <path className="curve" d={`M${x(0)} ${y(1)}${curve}H${x(time)}`} />
      {time < end && (
        <Playhead x={x(time)} y={y(current)} h={y(0) - y(current)} />
      )}
      <circle
        cx={x(time)}
        cy={y(current)}
        r={4.5}
        fill="var(--pieces-follow)"
        stroke="var(--pieces-code)"
        strokeWidth={1.5}
      />
      <text
        className="tick"
        data-hot
        x={Math.max(x(0) + 20, Math.min(x(end) - 20, x(time)))}
        textAnchor="middle"
        y={y(0) + 20}
      >
        {time.toFixed(2)} s
      </text>
      <Spots
        focus={focus}
        boxes={{
          count: {
            x: screen.x + screen.w - 58,
            y: screen.y + 12,
            w: 46,
            h: 20,
          },
        }}
      />
    </>
  );
}

/** Eight Cassandra nodes, and how each of them hears about a new one. */
export function Gossip() {
  const { join, ...live } = useGossip();
  const { busy, crashes } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Eight Cassandra nodes in a ring. Arrows show who told whom about the new node, 10.0.0.8, and a chart shows how many know about it during three seconds."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Ring l={l} state={live.state} />}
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
