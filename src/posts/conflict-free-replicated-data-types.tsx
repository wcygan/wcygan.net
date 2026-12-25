import { Button } from "~/pieces";
import {
  Arrow,
  Ground,
  middle,
  Packet,
  Spot,
  Stage,
  Table,
  Tile,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

const names = ["A", "B"] as const;
type Name = (typeof names)[number];
const others = { A: "B", B: "A" } as const;
/** How many page views A and B have counted, as far as one of them knows. */
type Counts = Readonly<Record<Name, number>>;
const none: Counts = { A: 0, B: 0 };
const sum = ({ A, B }: Counts) => A + B;
/** The larger number in each place. That is the whole rule. */
const merge = (a: Counts, b: Counts): Counts => ({
  A: Math.max(a.A, b.A),
  B: Math.max(a.B, b.B),
});
/** How many more each of them counts while they are apart, time after time. */
const rounds: readonly Counts[] = [
  { A: 1, B: 3 },
  { A: 4, B: 1 },
  { A: 2, B: 2 },
  { A: 3, B: 5 },
];

type Place =
  | Name
  | "start"
  | "sums"
  | "kept"
  | `${Name} ${"own" | "got" | Name}`;
interface State extends Live<Place> {
  round: number;
  /** What both had when they were last in touch. */
  start: Counts;
  /** How many each has counted since then. */
  more: Counts;
  /** How often each has got the numbers of the other one. */
  got: Counts;
  /** In how many of the two places each has kept the larger number. */
  kept: Counts;
}
/** What a machine has before it hears from the other one. */
const ownOf = ({ start, more }: State, name: Name): Counts => ({
  ...start,
  [name]: start[name] + more[name],
});
const resultOf = (state: State) => merge(ownOf(state, "A"), ownOf(state, "B"));
const end = (state: State): Partial<State> => ({
  more: rounds[state.round % rounds.length]!,
  got: { A: Math.max(state.got.A, 1), B: Math.max(state.got.B, 1) },
  kept: { A: 2, B: 2 },
  flights: [],
});
const agree = (state: State) =>
  `Both keep the larger number in each place, so both say ${sum(resultOf(state))}.`;
const opening = ({ start }: Pick<State, "start">) =>
  `Both say ${sum(start)} views. A counted ${start.A} of them, and B ${start.B}.`;

const viewsOf = (n: number) => (n === 1 ? "one more view" : `${n} more views`);

const start = { A: 2, B: 1 };
const fresh: State = {
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  round: 0,
  start,
  more: none,
  got: none,
  kept: none,
  says: opening({ start }),
};
const merged: State = { ...fresh, ...end(fresh), focus: "kept" };
const done: State = { ...merged, says: agree(merged) };

function useCounter() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  /** Sends both numbers of a machine to the other one. */
  const tell = async ({ send }: Tools<Place>, from: Name) => {
    const to = others[from];
    const { A, B } = ownOf(now.current, from);
    await send(from, to, `A ${A}, B ${B}`, { ms: 1900, focus: `${to} got` });
    const { got } = now.current;
    set({ got: { ...got, [to]: Math.min(got[to] + 1, 2) } });
  };
  const keep = (name: Name, places: number) =>
    set({ kept: { ...now.current.kept, [name]: places } });

  const count = (round: number, start: Counts) =>
    run(async (tools) => {
      const { look, pause } = tools;
      const more = rounds[round % rounds.length]!;
      set({ round, start, more: none, got: none, kept: none, flights: [] });
      await look("start", opening({ start }), 2400);
      set({ says: `Each goes on by itself. A counts ${viewsOf(more.A)}.` });
      for (const name of names) {
        set({ focus: `${name} own` });
        if (name === "B") set({ says: `And B counts ${viewsOf(more.B)}.` });
        for (let n = 1; n <= more[name]; n++) {
          await pause(n === 1 ? 900 : 450);
          set({ more: { ...now.current.more, [name]: n } });
        }
        await pause(1000);
      }
      const [a, b] = names.map((name) => ownOf(now.current, name)) as [
        Counts,
        Counts,
      ];
      await look("sums", `Now A says ${sum(a)}, and B says ${sum(b)}.`, 1900);
      set({ says: "A sends both of its numbers to B." });
      await tell(tools, "A");
      set({ says: "And B sends both of its numbers to A." });
      await tell(tools, "B");
      await look(
        "A A",
        `A keeps the larger number in each place: ${a.A}, and not ${b.A}.`,
        1900,
      );
      keep("A", 1);
      await pause(700);
      await look("A B", `And ${b.B}, and not ${a.B}.`, 1500);
      keep("A", 2);
      await pause(900);
      set({ focus: "B", says: "B does the same." });
      await pause(900);
      keep("B", 1);
      await pause(500);
      keep("B", 2);
      await pause(900);
      await look("kept", agree(now.current), 0);
    });

  const more = () =>
    count(
      now.current.round + 1,
      resultOf({ ...now.current, ...end(now.current) }),
    );
  const resend = () =>
    run(async (tools) => {
      set({
        ...end(now.current),
        says: "The same two messages go out once more.",
      });
      await tell(tools, "A");
      await tell(tools, "B");
      const { A, B } = resultOf(now.current);
      await tools.look(
        "kept",
        `${A} and ${B} are the larger numbers already, so nothing changes.`,
        0,
      );
    });

  const again = () => {
    stop();
    set(fresh);
  };
  const play = () => void count(0, start);
  return { state, more, resend, again, play, stop };
}

/** The four lines of a table, and how far apart they are. */
const [first, step, high] = [30, 40, 30];
interface Layout {
  width: number;
  height: number;
  grounds: Readonly<Record<Name, Box>>;
  /** From the ground to its table. */
  inset: number;
  /** From the left of a table to the words, the two numbers and the sum. */
  words: number;
  tiles: Readonly<Record<Name, number>>;
  tile: number;
  sum: number;
}
const height = 230;
const wide: Layout = {
  width: 644,
  height,
  grounds: {
    A: { x: 0, y: 0, w: 288, h: height },
    B: { x: 356, y: 0, w: 288, h: height },
  },
  inset: 10,
  words: 14,
  tiles: { A: 74, B: 140 },
  tile: 54,
  sum: 232,
};
const narrow: Layout = {
  width: 342,
  height,
  grounds: {
    A: { x: 0, y: 0, w: 162, h: height },
    B: { x: 180, y: 0, w: 162, h: height },
  },
  inset: 5,
  words: 7,
  tiles: { A: 44, B: 80 },
  tile: 28,
  sum: 131,
};
const tableOf = ({ grounds, inset }: Layout, name: Name): Box => {
  const { x, w } = grounds[name];
  return { x: x + inset, y: 30, w: w - 2 * inset, h: height - 30 - inset };
};
/** Where a machine has a number: in the line `line`, and in the place of A or B. */
const cellOf = (l: Layout, name: Name, line: number, place: Name): Box => ({
  x: tableOf(l, name).x + l.tiles[place],
  y: 30 + first + line * step,
  w: l.tile,
  h: high,
});
/** Two cells, and all that is between them. */
const around = (a: Box, b: Box): Box => ({
  x: a.x,
  y: a.y,
  w: b.x + b.w - a.x,
  h: b.y + b.h - a.y,
});
/** From the edge of a table to the edge of the other one, and to its numbers. */
function wayOf(l: Layout, from: Name): readonly [Point, Point, Point] {
  const to = others[from];
  const [here, there] = [tableOf(l, from), tableOf(l, to)];
  const into = around(cellOf(l, to, 2, "A"), cellOf(l, to, 2, "B"));
  const y = into.y + high / 2;
  const right = from === "A";
  return [
    [right ? here.x + here.w : here.x, y - step],
    [right ? there.x : there.x + there.w, y],
    [middle(into), y],
  ];
}

function spotsOf(l: Layout, place: Place): Box[] {
  const pair = (name: Name, line: number) =>
    around(cellOf(l, name, line, "A"), cellOf(l, name, line, "B"));
  const total = (name: Name, line: number): Box => ({
    x: tableOf(l, name).x + l.sum - 11,
    y: 30 + first + line * step + 4,
    w: 22,
    h: high - 8,
  });
  if (place === "start") return names.map((name) => total(name, 0));
  if (place === "sums") return names.map((name) => total(name, 1));
  if (place === "kept") return names.map((name) => total(name, 3));
  const [name, what] = place.split(" ") as [Name, "own" | "got" | Name];
  if (!what) return [pair(name, 3)];
  if (what === "own") return [cellOf(l, name, 1, name)];
  if (what === "got") return [pair(name, 2)];
  return [around(cellOf(l, name, 1, what), cellOf(l, name, 2, what))];
}

/** Two numbers. What was counted since the start is orange or blue. */
function Pair({
  cells,
  counts,
  start,
  places = 2,
}: {
  cells: Readonly<Record<Name, Box>>;
  counts: Counts;
  start: Counts;
  /** How many of them there are so far. */
  places?: number;
}) {
  return names.slice(0, places).map((place) => {
    const news = counts[place] > start[place];
    return (
      <Tile
        key={place}
        box={cells[place]}
        read={news && place === "A"}
        second={news && place === "B"}
        large
      >
        {String(counts[place])}
      </Tile>
    );
  });
}

function Machine({ l, state, name }: { l: Layout; state: State; name: Name }) {
  const { start, more, got, kept } = state;
  const box = tableOf(l, name);
  const own = ownOf(state, name);
  const theirs = ownOf(state, others[name]);
  const lines = [
    { word: "start", counts: start, places: 2, total: true },
    {
      word: `+${more[name]}`,
      counts: own,
      places: more[name] && 2,
      total: true,
    },
    {
      word: got[name] > 1 ? "again" : "got",
      counts: theirs,
      places: got[name] && 2,
      total: false,
    },
    {
      word: "kept",
      counts: merge(own, theirs),
      places: kept[name],
      total: kept[name] === 2,
    },
  ];
  const middleOf = (line: number) => 30 + first + line * step + high / 2;
  return (
    <>
      <Ground box={l.grounds[name]} name={`Machine ${name}`} />
      <Table box={box} />
      {names.map((place) => {
        const { x, w } = cellOf(l, name, 0, place);
        return (
          <text
            key={place}
            className="name"
            x={x + w / 2}
            y={box.y + 19}
            textAnchor="middle"
          >
            {place}
          </text>
        );
      })}
      <text
        className="name"
        x={box.x + l.sum}
        y={box.y + 19}
        textAnchor="middle"
      >
        views
      </text>
      {lines.map(
        ({ word, counts, places, total }, line) =>
          places > 0 && (
            <g key={line}>
              <text className="name" x={box.x + l.words} y={middleOf(line) + 4}>
                {word}
              </text>
              <Pair
                cells={{
                  A: cellOf(l, name, line, "A"),
                  B: cellOf(l, name, line, "B"),
                }}
                {...{ counts, start, places }}
              />
              {total && (
                <text
                  className="tally"
                  x={box.x + l.sum}
                  y={middleOf(line) + 6}
                  textAnchor="middle"
                >
                  {sum(counts)}
                </text>
              )}
            </g>
          ),
      )}
      {kept[name] > 0 && (
        <path
          className="rule"
          d={`M${box.x + l.words} ${middleOf(3) - step / 2}H${box.x + box.w - l.words}`}
        />
      )}
    </>
  );
}

function Machines({ l, state }: { l: Layout; state: State }) {
  const { got, flights, focus } = state;
  return (
    <>
      {names.map((name) => (
        <Machine key={name} {...{ l, state, name }} />
      ))}
      {names.map(
        (from) =>
          got[others[from]] > 0 && (
            <Arrow
              key={from}
              points={[wayOf(l, from)[0], wayOf(l, from)[1]]}
              second={from === "B"}
            />
          ),
      )}
      {focus && spotsOf(l, focus).map((box, i) => <Spot key={i} box={box} />)}
      {flights.map(({ from, at, text }) => {
        const points = wayOf(l, from as Name);
        const second = from === "B";
        return (
          <g key={from}>
            <Trail {...{ points, at, second }} />
            <Packet {...{ points, at, second, text }} w={76} />
          </g>
        );
      })}
    </>
  );
}

/** A counter on two machines that count apart, and then agree. */
export function Counter() {
  const { more, resend, ...live } = useCounter();
  const { busy } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Two machines that count page views. Each has a table with the number of A, the number of B, and their sum."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Machines l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => void more()}>
        Count more views
      </Button>
      <Button kind="other" working={busy} onClick={() => void resend()}>
        Send it again
      </Button>
    </Stage>
  );
}
