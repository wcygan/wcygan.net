import { Button } from "~/pieces";
import { Check } from "~/pieces/screen";
import {
  close,
  middle,
  Spots,
  Stage,
  Table,
  Tile,
  useServer,
  type Live,
  type Tools,
} from "~/pieces/server";
import {
  Connector,
  ending,
  eventAt,
  effectsOf,
  Flows,
  mover,
  System,
  type Going,
  type Line,
} from "~/pieces/systems";
import {
  count,
  exchange,
  merge,
  total,
  type Server,
  type Counts,
  type Copies,
} from "./g-counter";

const servers = ["A", "B"] as const;
const other = { A: "B", B: "A" } as const;
const start = { A: 2, B: 1 };
/** Extra views at each server while they are apart. */
const rounds: readonly Counts[] = [
  { A: 1, B: 3 },
  { A: 4, B: 1 },
  { A: 2, B: 2 },
  { A: 3, B: 5 },
];

type Place = Server | "atB" | "pairs" | "messages" | "received" | "totals";
interface State extends Live<Place> {
  round: number;
  copies: Copies;
  /** Keep the original messages so the reader can deliver them twice. */
  messages?: Copies;
  before?: Copies;
  synced: boolean;
  events: readonly Going<Server>[];
  added: Counts;
  views: readonly Going<Server>[];
}

function fresh(round: number, first: Counts): State {
  return {
    focus: "totals",
    busy: false,
    lines: [],
    flights: [],
    events: [],
    round,
    added: { A: 0, B: 0 },
    views: [],
    copies: { A: first, B: first },
    messages: undefined,
    before: undefined,
    synced: false,
    says: `Both servers start with ${total(first)} views.`,
  };
}
const agree = ({ A, B }: Counts) =>
  `Both servers count ${A} + ${B} = ${A + B} views.`;
const first = fresh(0, start);
const messages = {
  A: { ...start, A: start.A + rounds[0]!.A },
  B: { ...start, B: start.B + rounds[0]!.B },
};
const copies = exchange(messages, messages);
const done: State = {
  ...first,
  added: rounds[0]!,
  copies,
  messages,
  before: messages,
  synced: true,
  says: agree(copies.A),
};

function useCounter() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  const move = mover<Place, Server, State>(set, { A: 1150, B: 1150 });

  async function share(tools: Tools<Place>, duplicate = false) {
    const before = now.current.copies;
    const messages = now.current.messages ?? before;
    const copies = exchange(before, messages);
    set({ messages, events: [], views: [], before, synced: false });
    await move(
      tools,
      duplicate
        ? "The same two messages arrive again."
        : "Each server sends both counts to the other.",
      [duplicate ? "messages" : "pairs", "received"],
      {
        to: "B",
        there: { copies: { A: before.A, B: copies.B }, focus: "atB" },
      },
      { to: "A", wait: 520, there: { copies, synced: true } },
    );
    if (!duplicate) {
      await tools.look(
        "received",
        "Keep the larger count in each column.",
        1100,
      );
    }
    await tools.look(
      "totals",
      duplicate
        ? `Neither count is larger. The total stays at ${total(copies.A)}.`
        : agree(copies.A),
      0,
    );
  }
  const play = (round: number, first: Counts) =>
    run(async (tools) => {
      const extra = rounds[round % rounds.length]!;
      set({ ...fresh(round, first), busy: true });
      await tools.pause(700);
      set({
        focus: null,
        says: "While the servers are apart, each adds its own page views.",
      });
      const visits = servers.flatMap((to) =>
        Array.from({ length: extra[to] }, (_, i) => ({
          to,
          start: (to === "A" ? 0 : 485) + i * 620,
        })),
      );
      const pending = new Set(visits);
      const duration = Math.max(...visits.map((v) => v.start)) + 980 + ending;
      await tools.over(duration, (t) => {
        const views = visits.flatMap((visit) => {
          const at = eventAt(t * duration - visit.start, 980);
          if (at >= 1 && pending.delete(visit)) {
            const { to } = visit;
            set({
              copies: count(now.current.copies, to),
              focus: to,
              added: { ...now.current.added, [to]: now.current.added[to] + 1 },
            });
          }
          return at > 0 && at < 2 ? [{ to: visit.to, at }] : [];
        });
        set({ views });
      });
      const { A, B } = now.current.copies;
      await tools.look(
        "totals",
        `A has seen ${total(A)} views. B has seen ${total(B)}. Some are the same views.`,
        1400,
      );
      await share(tools);
    });
  return {
    state,
    stop,
    again: () => {
      stop();
      set(first);
    },
    play: () => void play(0, start),
    more: () => {
      const { copies, round } = now.current;
      void play(round + 1, merge(copies.A, copies.B));
    },
    resend: () => void run((tools) => share(tools, now.current.synced)),
  };
}

const wide = { width: 644, height: 315, side: 219 };
const narrow = { width: 342, height: 315, side: 134 };
type Layout = typeof wide;

function Replica({
  l: { width, side },
  state,
  name,
}: {
  l: Layout;
  state: State;
  name: Server;
}) {
  const box = { x: name === "A" ? 1 : width - side - 1, y: 2, w: side, h: 151 };
  const x = middle(box);
  const table = { x: box.x + 8, y: 33, w: side - 16, h: 69 };
  const w = (table.w - 24) / 2;
  const cell = (letter: Server) => ({
    x: letter === "A" ? table.x + 8 : x + 4,
    y: 60,
    w,
    h: 33,
  });
  const { copies, focus, before, messages, synced } = state;
  const here = copies[name],
    peer = other[name];
  const sum = total(here);
  const formula =
    synced && before && messages
      ? `${peer} = max(${before[name][peer]}, ${messages[peer][peer]}) = ${here[peer]}`
      : null;
  return (
    <>
      <System kind="service" name={`Server ${name}`} box={box} />
      <Table box={table} />
      {servers.map((letter) => (
        <g key={letter}>
          <text
            className="name"
            x={middle(cell(letter))}
            y={table.y + 18}
            textAnchor="middle"
          >
            {letter}
          </text>
          <Tile
            box={cell(letter)}
            read={letter === "A"}
            second={letter === "B"}
            large
          >
            {String(here[letter])}
          </Tile>
        </g>
      ))}
      <text
        className="role"
        textAnchor="middle"
        x={x - (synced ? 10 : 0)}
        y={132}
        data-leads
        data-total={sum}
      >
        {sum} views
      </text>
      {synced && <Check x={x + 25 + 3.8 * String(sum).length} y={127} />}
      {formula && (
        <text
          className="etched"
          x={x}
          y={179}
          textLength={formula.length * 7.2 > side - 1 ? side - 1 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {formula}
        </text>
      )}
      <Spots
        focus={focus}
        boxes={{
          [name]: close(cell(name)),
          pairs: close(table),
          received: close(cell(peer)),
          ...(name === "B" ? { atB: close(cell(peer)) } : {}),
          totals: { x: x - 47, y: 116, w: 94, h: 21 },
        }}
      />
    </>
  );
}

function PageViews({ l: { width, side }, state }: { l: Layout; state: State }) {
  const { on } = effectsOf(state.views);
  return servers.map((name) => {
    const x = name === "A" ? 1 + side / 2 : width - 1 - side / 2;
    const n = state.added[name];
    return (
      <g key={name} data-views={name}>
        <Connector
          name={`${n} new ${n === 1 ? "view" : "views"}`}
          work="app"
          toward="down"
          box={{ x: x - 29, y: 27, w: 58, h: 32 }}
        />
        <Flows
          lines={[
            {
              points: [
                [x, 59],
                [x, 125],
              ],
              events: on(name),
              lit: n > 0 ? 1 : 0,
              trace: true,
              second: name === "B",
              bare: true,
            },
          ]}
        />
      </g>
    );
  });
}

function Replicas({ l, state }: { l: Layout; state: State }) {
  const { width, side } = l;
  const { on } = effectsOf(state.events);
  const left = side + 1,
    right = width - side - 1;
  const lines = servers.map((name): Line => {
    const fromA = name === "A",
      y = fromA ? 62 : 102;
    return {
      points: fromA
        ? [
            [left, y],
            [right - 2.5, y],
          ]
        : [
            [right, y],
            [left + 2.5, y],
          ],
      events: on(other[name]),
      second: !fromA,
      off: !state.messages,
      bare: true,
      lit: state.synced || (fromA && state.focus === "atB") ? 1 : 0,
      trace: true,
    };
  });
  return (
    <g data-busy={state.busy || undefined}>
      <PageViews l={l} state={state} />
      <g transform="translate(0 125)">
        <Flows lines={lines} />
        {servers.map((name) => {
          const pair = state.messages?.[name];
          return (
            <g key={name}>
              {pair && (
                <text
                  className="etched"
                  x={width / 2}
                  y={name === "A" ? 47 : 126}
                  data-message={name}
                >{`[${pair.A},${pair.B}]`}</text>
              )}
              <Spots
                focus={state.focus}
                boxes={{
                  messages: {
                    x: width / 2 - 27,
                    y: name === "A" ? 35 : 114,
                    w: 54,
                    h: 15,
                  },
                }}
              />
              <Replica {...{ l, state, name }} />
            </g>
          );
        })}
      </g>
    </g>
  );
}

export function Counter() {
  const { more, resend, ...live } = useCounter();
  return (
    <Stage<Place, State, Layout>
      label="Two servers count page views. Each updates only its own count. Both use the larger count for A and the larger count for B."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Replicas l={l} state={live.state} />}
    >
      <Button onClick={more}>Count more views</Button>
      <Button kind="other" onClick={resend}>
        Send it again
      </Button>
    </Stage>
  );
}
