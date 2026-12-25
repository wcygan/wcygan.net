import { Button, Switch } from "~/pieces";
import {
  around,
  Bar,
  lengthOf,
  Playhead,
  Screen,
  Typed,
  type Line,
  type Text,
} from "~/pieces/screen";
import {
  middle,
  Packet,
  Spot,
  Stage,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

type Server = "one" | "two";
const clients = { one: "client-42", two: "client-17" };
/** A name in a sentence stays on one line. */
const whole = (name: string) => name.replace("-", "\u2011");

/** One statement on the line of time, which goes from 0 to 1. */
interface Span {
  server: Server;
  kind: "SELECT" | "UPDATE";
  from: number;
  to: number;
  /** Until then it waits, because another statement has the row. */
  waits?: number;
}
interface Story {
  spans: readonly Span[];
  /** Who owns the ticket, and from when on. */
  owners: readonly (readonly [from: number, server: Server])[];
  /** What each client is told. */
  told: Record<Server, boolean>;
}
/** First the look, and then the write. */
const apart: Story = {
  spans: [
    { server: "one", kind: "SELECT", from: 0, to: 0.16 },
    { server: "two", kind: "SELECT", from: 0.17, to: 0.33 },
    { server: "one", kind: "UPDATE", from: 0.34, to: 0.5 },
    { server: "two", kind: "UPDATE", from: 0.59, to: 0.75 },
  ],
  owners: [
    [0.5, "one"],
    [0.75, "two"],
  ],
  told: { one: true, two: true },
};
/** The look is a part of the write. */
const together: Story = {
  spans: [
    { server: "one", kind: "UPDATE", from: 0.04, to: 0.36 },
    { server: "two", kind: "UPDATE", from: 0.21, to: 0.56, waits: 0.36 },
  ],
  owners: [[0.36, "one"]],
  told: { one: true, two: false },
};

type Place = Server | "looks" | "asks" | "answer" | "told" | "owner";
interface Sent {
  kind: Span["kind"];
  /** From 0 to 1. */
  typed: number;
  answer?: string;
}
interface State extends Live<Place>, Record<Server, Sent | null> {
  /** How far the time is, from 0 to 1. */
  now: number;
  /** Whether the look and the write are one statement. */
  single: boolean;
}
const affected = (n: number) =>
  `Query OK, ${n} ${n === 1 ? "row" : "rows"} affected`;
const fresh: State = {
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "Two clients want ticket 7, and each asks another server.",
  one: null,
  two: null,
  now: 0,
  single: false,
};
/** What there is to see before anything moves. */
const both: State = {
  ...fresh,
  one: { kind: "UPDATE", typed: 1, answer: affected(1) },
  two: { kind: "UPDATE", typed: 1, answer: affected(1) },
  now: 1,
  focus: "looks",
  says: "Server 2 looked before server 1 had written, so both clients were told true.",
};

function useClaims() {
  const { state, now, set, run, stop } = useServer<Place, State>(both);

  const claim = (single: boolean) =>
    run(async ({ look, send, over }) => {
      const put = (server: Server, sent: Partial<Sent>) =>
        set({
          [server]: { ...now.current[server], ...sent },
        } as Partial<State>);
      const type = (server: Server, kind: Sent["kind"], ms: number) =>
        over(ms, (typed) =>
          set({ [server]: { kind, typed } } as Partial<State>),
        );
      const pass = (to: number, ms: number) => {
        const from = now.current.now;
        return over(ms, (at) => set({ now: from + (to - from) * at }));
      };
      const sends = (server: Server) =>
        send(server, "owner", clients[server], {
          ms: 1200,
          focus: null,
          second: server === "two",
        });

      set({ ...fresh, single, busy: true });
      if (single) {
        const [first, second] = together.spans as [Span, Span];
        await look("one", "Server 1 looks and writes in one statement.", 400);
        await type("one", "UPDATE", 2400);
        await pass(second.from, 900);
        await look(
          "two",
          "Server 2 does the same, but it has to wait until server 1 is done.",
          400,
        );
        await type("two", "UPDATE", 2400);
        await pass(first.to, 1000);
        await sends("one");
        put("one", { answer: affected(1) });
        await look(
          "asks",
          "When its turn comes, it asks for a ticket without an owner.",
          2300,
        );
        await pass(second.to, 1100);
        put("two", { answer: affected(0) });
        await look(
          "answer",
          `But ${whole(clients.one)} has it by now, so no row changes.`,
          2300,
        );
        await pass(1, 900);
        await look(
          "told",
          "One client is told true, and the other one false.",
          0,
        );
        return;
      }
      const [look1, look2, write1, write2] = apart.spans as [
        Span,
        Span,
        Span,
        Span,
      ];
      const looks = async (server: Server, span: Span) => {
        await type(server, "SELECT", 1300);
        await pass(span.to, 900);
        await send("owner", server, "NULL", {
          ms: 1100,
          focus: null,
          second: server === "two",
        });
        put(server, { answer: "NULL" });
      };
      const writes = async (server: Server, span: Span) => {
        await type(server, "UPDATE", 1700);
        await pass(span.to - 0.002, 900);
        await sends(server);
        await pass(span.to + 0.001, 0);
        put(server, { answer: affected(1) });
      };
      await look("one", "Server 1 looks, and ticket 7 has no owner.", 400);
      await looks("one", look1);
      await look(
        "two",
        "Server 2 looks too, before server 1 has written.",
        1300,
      );
      await looks("two", look2);
      await look("looks", "So it sees no owner either.", 2200);
      await look(
        "one",
        "Server 1 writes down its client, and tells it true.",
        600,
      );
      await writes("one", write1);
      await look(
        "two",
        "Server 2 thinks that the ticket is free, and does the same.",
        1300,
      );
      await writes("two", write2);
      await pass(1, 900);
      await look(
        "owner",
        `Both were told true, but only ${whole(clients.two)} has the ticket.`,
        0,
      );
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, claim, again, play: () => void claim(false), stop };
}

interface Layout {
  width: number;
  height: number;
  small: boolean;
  screens: Record<Server, Box>;
  chart: Box;
  /** Where time runs, and the height of its three rows. */
  time: { x: number; w: number };
  rows: Record<Server | "owner", { y: number; h: number }>;
}
const wide: Layout = {
  width: 644,
  height: 388,
  small: false,
  screens: {
    one: { x: 0, y: 0, w: 644, h: 90 },
    two: { x: 0, y: 298, w: 644, h: 90 },
  },
  chart: { x: 0, y: 98, w: 644, h: 192 },
  time: { x: 16, w: 612 },
  rows: {
    one: { y: 132, h: 28 },
    owner: { y: 186, h: 36 },
    two: { y: 248, h: 28 },
  },
};
const narrow: Layout = {
  width: 342,
  height: 428,
  small: true,
  screens: {
    one: { x: 0, y: 0, w: 342, h: 110 },
    two: { x: 0, y: 318, w: 342, h: 110 },
  },
  chart: { x: 0, y: 118, w: 342, h: 192 },
  time: { x: 12, w: 318 },
  rows: {
    one: { y: 152, h: 28 },
    owner: { y: 206, h: 36 },
    two: { y: 268, h: 28 },
  },
};

const textIn = ({ small }: Layout, { x, y }: Box): Text => ({
  x: x + 16,
  y: y + 50,
  small,
});
function linesOf(
  l: Layout,
  server: Server,
  { kind, answer }: Sent,
  single: boolean,
): Line[] {
  const back: Line[] = answer ? [{ words: [answer], answer: true }] : [];
  if (kind === "SELECT")
    return [{ words: ["SELECT owner FROM tickets WHERE id = 7;"] }, ...back];
  const first = [
    "UPDATE tickets SET owner = ",
    {
      text: `'${clients[server]}'`,
      hot: server === "one",
      second: server === "two",
    },
  ];
  const where = `WHERE id = 7${single ? " AND owner IS NULL" : ""};`;
  return [
    ...(l.small
      ? [{ words: first }, { words: [where] }]
      : [{ words: [...first, ` ${where}`] }]),
    ...back,
  ];
}

const storyOf = ({ single }: State) => (single ? together : apart);
function boxOf(l: Layout, place: Place, state: State): Box {
  const { time, rows, screens } = l;
  const at = (t: number) => time.x + t * time.w;
  const text = textIn(l, screens.two);
  const { spans, owners } = storyOf(state);
  switch (place) {
    case "one":
    case "two":
      return screens[place];
    case "looks": {
      // The second look, with the answer that it got.
      const { from, to } = apart.spans[1]!;
      const top = rows.owner.y + rows.owner.h;
      return {
        x: at(from) + 1,
        y: top + 6,
        w: at(to) - at(from) + 38,
        h: rows.two.y + rows.two.h - top - 6,
      };
    }
    case "asks":
      return around(text, l.small ? 1 : 0, 14, l.small ? 17 : 56);
    case "answer":
      return around(text, l.small ? 2 : 1, affected(0).length);
    case "told":
      return { x: at(spans[1]!.to) + 12, y: rows.two.y + 5, w: 43, h: 18 };
    case "owner": {
      const from = owners.at(-1)![0];
      const { y, h } = rows.owner;
      // It stays inside of the bar, so the one before it can be read.
      return { x: at(from) + 5, y: y + 5, w: at(1) - at(from) - 10, h: h - 10 };
    }
  }
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, now, single } = state;
  const { screens, chart, time, rows } = l;
  const { spans, owners, told } = storyOf(state);
  const at = (t: number) => time.x + t * time.w;
  const gap = (server: Server) =>
    server === "one"
      ? [rows.one.y + rows.one.h, rows.owner.y]
      : [rows.owner.y + rows.owner.h, rows.two.y];
  /** Up or down at this moment, between a server and the owner. */
  const trips = flights.map(({ from, to, ...rest }) => {
    const server = (from === "owner" ? to : from) as Server;
    const x = Math.min(Math.max(at(now), 50), l.width - 50);
    const { y, h } = screens[server];
    const ends: Point[] = [
      [x, server === "one" ? y + h - 14 : y + 14],
      [x, rows.owner.y + rows.owner.h / 2],
    ];
    return {
      ...rest,
      key: `${from} ${to}`,
      points: from === "owner" ? ends.toReversed() : ends,
    };
  });
  const held = [[0, null] as const, ...owners].flatMap(
    ([from, server], i, all) => {
      const to = Math.min(all[i + 1]?.[0] ?? 1, now);
      return to > from ? [{ from, to, server }] : [];
    },
  );
  return (
    <>
      <Screen box={chart} />
      <text className="tick" x={time.x} y={chart.y + 20}>
        time
      </text>
      <path
        className="rule"
        d={`M${time.x + 38} ${chart.y + 16}H${time.x + time.w}m-5 -4l5 4l-5 4`}
        fill="none"
      />
      <rect
        className="chip"
        x={time.x}
        y={rows.owner.y}
        width={time.w}
        height={rows.owner.h}
        rx={3}
      />
      <text className="aside" x={time.x} y={rows.owner.y - 7}>
        owner
      </text>
      {held.map(({ from, to, server }) => {
        const box = {
          x: at(from),
          ...rows.owner,
          w: at(to) - at(from),
        };
        const name = server ? clients[server] : "NULL";
        return (
          <Bar
            key={name}
            box={box}
            hot={server === "one"}
            second={server === "two"}
            dim={!server}
          >
            {box.w > name.length * 7.2 + 4 && (
              <text
                x={middle(box)}
                y={box.y + box.h / 2 + 4}
                textAnchor="middle"
              >
                {name}
              </text>
            )}
          </Bar>
        );
      })}

      {spans
        .filter(({ from }) => from < now)
        .map(({ server, kind, from, to, waits }) => {
          const start = Math.min(waits ?? from, now);
          const box = {
            x: at(start),
            ...rows[server],
            w: at(Math.min(to, now)) - at(start),
          };
          const [top, bottom] = gap(server);
          const line = box.y + box.h / 2 + 4;
          const done = now >= to;
          const x = at(to);
          return (
            <g key={`${server} ${kind}`}>
              {waits && (
                <Bar box={{ ...box, x: at(from), w: at(start) - at(from) }} dim>
                  {start - from > 0.12 && (
                    <text x={at(from) + 6} y={line}>
                      waits
                    </text>
                  )}
                </Bar>
              )}
              <Bar box={box} hot={server === "one"} second={server === "two"}>
                {box.w > 46 && (
                  <text x={middle(box)} y={line} textAnchor="middle">
                    {kind}
                  </text>
                )}
              </Bar>
              {done && kind === "SELECT" && (
                <>
                  <path className="wire" d={`M${x - 1} ${top}V${bottom}`} />
                  <text className="tick" x={x + 6} y={(top! + bottom!) / 2 + 4}>
                    NULL
                  </text>
                </>
              )}
              {done && kind === "UPDATE" && (
                <>
                  {told[server] && (
                    <path
                      className="lit"
                      data-second={server === "two" || undefined}
                      d={`M${x - 1.5} ${top}V${bottom}`}
                    />
                  )}
                  <text
                    className="title"
                    data-code
                    x={x + 14}
                    y={box.y + box.h / 2 + 5}
                  >
                    {String(told[server])}
                  </text>
                </>
              )}
            </g>
          );
        })}
      {now > 0 && now < 1 && (
        <Playhead x={at(now)} y={chart.y + 26} h={chart.h - 38} />
      )}

      {(["one", "two"] as const).map((server) => {
        const sent = state[server];
        const lines = sent ? linesOf(l, server, sent, single) : [];
        const all = lines.reduce(
          (sum, line) => sum + (line.answer ? 0 : lengthOf(line)),
          0,
        );
        return (
          <g key={server}>
            <Screen
              box={screens[server]}
              title={server === "one" ? "Server 1" : "Server 2"}
              note={`for ${clients[server]}`}
            />
            <Typed
              {...textIn(l, screens[server])}
              lines={lines}
              typed={
                sent?.answer ? Infinity : Math.round(all * (sent?.typed ?? 0))
              }
              cursor={!!sent && !sent.answer}
            />
          </g>
        );
      })}

      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      <Spot box={focus && boxOf(l, focus, state)} />
      {trips.map(({ key, points, at, text, second }) => (
        <Packet key={key} {...{ points, at, text, second }} w={86} />
      ))}
    </>
  );
}

/** Two servers that want to give the same ticket away. */
export function TwoClaims() {
  const { claim, ...live } = useClaims();
  const { busy, single } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Two servers claim ticket 7 for two clients, and a line of time shows who its owner is"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => void claim(single)}>
        Claim ticket 7 twice
      </Button>
      <Switch
        label="Look and write in one statement"
        on={single}
        onChange={(on) => void claim(on)}
      />
    </Stage>
  );
}
