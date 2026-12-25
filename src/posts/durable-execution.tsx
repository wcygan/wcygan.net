import { Choice } from "~/pieces";
import {
  Ground,
  Packet,
  pathOf,
  rect,
  Spot,
  Stage,
  Table,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";

/**
 * An order in Temporal, whose worker crashes. The numbers of the events, and
 * what is charged, are from real runs of these three lines with a worker that
 * was killed at each of the two moments.
 */
const steps = [
  { name: "chargeCard", result: "paid", events: [5, 6, 7] },
  { name: "startPlan", result: "active", events: [11, 12, 13] },
  { name: "sendReceipt", result: "sent", events: [20, 21, 22] },
] as const;
type Step = 0 | 1 | 2;
type Worker = "one" | "two";
type Place = `${Worker | "event"}${Step}` | "one" | "known" | "charges";

/** When Worker 1 crashes, and whether the payment has a key by then. */
type Crash = "late" | "early" | "keyed";
/** A line that `reads` its result from the history doesn't run again. */
type Line = "waits" | "ran" | "reads" | "read";
interface State extends Live<Place>, Record<Worker, readonly Line[]> {
  crash: Crash;
  crashed: boolean;
  /** The step that someone really does, or did last. */
  hot: Step | null;
  /** What the history has of each step: nothing, its first event, or all. */
  events: readonly (0 | 1 | 3)[];
  charges: number;
  /** Whether a request for money has just arrived. */
  asked: boolean;
}

const waiting: readonly Line[] = ["waits", "waits", "waits"];
const fresh = (crash: Crash): State => ({
  crash,
  one: waiting,
  two: waiting,
  crashed: false,
  hot: null,
  events: [0, 0, 0],
  charges: 0,
  asked: false,
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "An order comes in. Worker 1 will run these three lines.",
});
/** What there is to see before anything moves. */
const done: State = {
  ...fresh("late"),
  one: ["ran", "ran", "waits"],
  two: ["read", "read", "ran"],
  crashed: true,
  hot: 2,
  events: [3, 3, 3],
  charges: 1,
  focus: "known",
  says: "Worker 2 read these two results, so it only had to send the receipt.",
};

function useOrder() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  const change = <T,>(all: readonly T[], i: Step, to: T) =>
    all.map((one, j) => (i === j ? to : one));
  const line = (worker: Worker, i: Step, to: Line) =>
    set({ [worker]: change(now.current[worker], i, to) });
  const event = (i: Step, to: 1 | 3) =>
    set({ events: change(now.current.events, i, to) });
  /** Temporal writes that a step is asked for before anyone does it. */
  const begin = (i: Step) => {
    set({ hot: i, asked: false });
    if (!now.current.events[i]) event(i, 1);
  };

  const order = (crash: Crash) =>
    run(async ({ look, send, pause }) => {
      const money = crash === "keyed" ? "$50 key 42" : "$50";
      /** A worker does what a line says, and Temporal writes down the result. */
      const report = async (worker: Worker, i: Step, ms: number) => {
        await send(`${worker}${i}`, `event${i}`, steps[i].result, { ms });
        event(i, 3);
        line(worker, i, "ran");
      };
      set(fresh(crash));
      await pause(900);
      begin(0);
      await look("one0", "The first line charges the card.");
      await send("one0", "charges", money);
      set({ charges: 1, asked: true });
      await pause(700);

      if (crash !== "late") {
        set({ crashed: true, hot: null, asked: false });
        await look("one", "Worker 1 crashes before it can report that.", 2200);
        await look(
          "event0",
          "The history only has event 5, which asks for the charge.",
          2400,
        );
        set({ says: "After a timeout, Temporal gives the step to Worker 2." });
        await send("event0", "two0", steps[0].name, { ms: 2200 });
        begin(0);
        await look("two0", "No event has a result, so it asks for the $50.");
        await send("two0", "charges", money);
        set({ charges: crash === "early" ? 2 : 1, asked: true });
        if (crash === "early")
          await look("charges", "That is the second time.");
        else
          await look(
            "charges",
            "The payment service knows key 42, so it doesn’t charge again.",
            2600,
          );
        await report("two", 0, 1900);
        await look(
          "charges",
          crash === "early"
            ? "The card is charged twice, because event 7 came too late."
            : "Both requests had the same key, so the card is charged once.",
          0,
        );
        return;
      }

      await report("one", 0, 2000);
      await look("event0", "Temporal writes down the result, as event 7.");
      begin(1);
      await look("one1", "The second line starts the plan.", 1300);
      await report("one", 1, 1700);
      await look("event1", "That result is event 13.", 1300);
      set({ crashed: true, hot: null, asked: false });
      await look("one", "Then Worker 1 crashes.", 2200);
      await look("two0", "Worker 2 runs the same code, from the first line.");
      line("two", 0, "reads");
      await look(
        "event0",
        "It doesn’t charge the card again. Event 7 has the result.",
        2000,
      );
      const again = { ms: 1900, second: true };
      await send("event0", "two0", steps[0].result, again);
      line("two", 0, "read");
      line("two", 1, "reads");
      await look("event1", "Event 13 has the next one.", 1200);
      await send("event1", "two1", steps[1].result, again);
      line("two", 1, "read");
      await look(
        "event2",
        "Nothing is there for the last line, so Worker 2 runs it.",
        2200,
      );
      begin(2);
      await report("two", 2, 1900);
      await look("known", done.says, 0);
    });

  const again = () => {
    stop();
    set(fresh("late"));
  };
  return { state, order, again, play: () => void order("late"), stop };
}

/** A service, with what it has to show: code, a history, or a list. */
interface Card {
  ground: Box;
  table: Box;
}
interface Layout {
  width: number;
  height: number;
  /** Where messages go up and down, beside the cards. */
  lane: number;
  workers: Record<Worker, Card>;
  temporal: Card;
  payments: Card;
  /** On a phone, the text is smaller, and the cards name what is in them. */
  small: boolean;
}
const step = 21;
const wide: Layout = {
  width: 644,
  height: 276,
  lane: 316,
  workers: {
    one: {
      ground: { x: 0, y: 0, w: 256, h: 132 },
      table: { x: 10, y: 30, w: 236, h: 92 },
    },
    two: {
      ground: { x: 0, y: 144, w: 256, h: 132 },
      table: { x: 10, y: 174, w: 236, h: 92 },
    },
  },
  temporal: {
    ground: { x: 376, y: 0, w: 268, h: 153 },
    table: { x: 386, y: 30, w: 248, h: 113 },
  },
  payments: {
    ground: { x: 376, y: 165, w: 268, h: 111 },
    table: { x: 386, y: 195, w: 248, h: 71 },
  },
  small: false,
};
const narrow: Layout = {
  width: 342,
  height: 468,
  lane: 327,
  workers: {
    one: {
      ground: { x: 0, y: 0, w: 312, h: 111 },
      table: { x: 8, y: 30, w: 296, h: 73 },
    },
    two: {
      ground: { x: 0, y: 119, w: 312, h: 111 },
      table: { x: 8, y: 149, w: 296, h: 73 },
    },
  },
  temporal: {
    ground: { x: 0, y: 238, w: 312, h: 132 },
    table: { x: 8, y: 268, w: 296, h: 94 },
  },
  payments: {
    ground: { x: 0, y: 378, w: 312, h: 90 },
    table: { x: 8, y: 408, w: 296, h: 52 },
  },
  small: true,
};

/** A row of a table. Its name is above the rows, if it has one. */
const rowOf = (l: Layout, { x, y, w }: Box, i: number): Box => ({
  x: x + 4,
  y: y + (l.small ? 5 : 24) + i * step,
  w: w - 8,
  h: step - 2,
});
/** The history has the names of its columns in its first row. */
const eventOf = (l: Layout, i: number) => rowOf(l, l.temporal.table, i + 1);
const chargeOf = (l: Layout, i: number) => rowOf(l, l.payments.table, i);
const lineOf = (l: Layout, worker: Worker, i: number) =>
  rowOf(l, l.workers[worker].table, i);

/** What the red box is around. It runs between the lines, never through them. */
function spotOf(l: Layout, place: Place): Box {
  const around = ({ x, y, w }: Box, rows: number): Box => ({
    x: x + 2,
    y: y + 4.5,
    w: w - 4,
    h: rows * step - 10,
  });
  if (place === "one") {
    const { x, y, w, h } = l.workers.one.ground;
    return { x: x + 5, y: y + 5, w: w - 10, h: h - 10 };
  }
  if (place === "charges") {
    const { x, y, w, h } = l.payments.table;
    return { x: x + 3, y: y + 4, w: w - 6, h: h - 7 };
  }
  if (place === "known") return around(eventOf(l, 0), 2);
  const i = Number(place.at(-1));
  return around(
    place.startsWith("event")
      ? eventOf(l, i)
      : lineOf(l, place.slice(0, -1) as Worker, i),
    1,
  );
}
/** The cell that a message leaves, or that it fills. */
function cellOf(l: Layout, place: Place, charge: number): Point {
  if (place === "charges") {
    const { x, y, h } = chargeOf(l, charge);
    return [x + 24, y + h / 2];
  }
  const { x, y, w, h } = spotOf(l, place);
  return [x + w - 28, y + h / 2];
}

/** A row of text, with its last cell at the end. */
function Written({
  l,
  box,
  cells,
  end,
  hot,
  second,
}: {
  l: Layout;
  box: Box;
  cells: readonly (readonly [column: number, text: string])[];
  end?: string;
  hot?: boolean;
  second?: boolean;
}) {
  const y = box.y + 14;
  const size = l.small ? 7.2 : 7.8;
  return (
    <g
      className="row"
      data-small={l.small || undefined}
      data-hot={hot || second || undefined}
      data-second={second || undefined}
    >
      <rect {...rect(box)} rx={2} />
      {cells.map(([column, text]) => (
        <text key={column} x={box.x + 6 + column * size} y={y}>
          {text}
        </text>
      ))}
      {end && (
        <text x={box.x + box.w - 6} y={y} textAnchor="end">
          {end}
        </text>
      )}
    </g>
  );
}

/** What the last sentence speaks about: who got something, and from where. */
function Way({
  l,
  from,
  to,
  second,
}: {
  l: Layout;
  from: { card: Card; y: number };
  to: { card: Card; y: number };
  second?: boolean;
}) {
  /** The edge of a table that messages come to, outside a red box. */
  const edge = ({ ground, table }: Card) =>
    ground.x > l.lane ? table.x - 9 : table.x + table.w + 9;
  const tip = edge(to.card);
  const back = Math.sign(l.lane - tip) * 6;
  return (
    <path
      className="lit"
      data-second={second || undefined}
      d={`${pathOf([
        [edge(from.card), from.y],
        [l.lane, from.y],
        [l.lane, to.y],
        [tip, to.y],
      ])}M${tip + back} ${to.y - 5}L${tip} ${to.y}l${back} 5`}
    />
  );
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, crashed, hot, events, charges, asked, crash } = state;
  const { workers, temporal, payments, small } = l;
  const middleOf = ({ y, h }: Box) => y + h / 2;
  const keyed = crash === "keyed";
  /** The row that the next request fills. The same key leads to the same row. */
  const next = keyed ? 0 : charges;
  const trips = flights.map(({ from, to, text, at, second }) => {
    const [start, end] = [cellOf(l, from, next), cellOf(l, to, next)];
    const points: Point[] = [start, [l.lane, start[1]], [l.lane, end[1]], end];
    return { key: `${from} ${to}`, points, text, at, second };
  });
  const total =
    charges === 0
      ? "No charges yet"
      : charges === 1
        ? "1 charge"
        : `${charges} charges`;
  const header = rowOf(l, temporal.table, 0);
  const size = small ? 7.2 : 7.8;
  return (
    <>
      <Ground
        box={temporal.ground}
        name="Temporal"
        note={small ? "Event History" : undefined}
      />
      <Ground
        box={payments.ground}
        name="Payments"
        note={small ? total : undefined}
      />
      {(["one", "two"] as const).map((worker, n) => {
        const active = (worker === "two") === crashed;
        return (
          <Ground
            key={worker}
            box={workers[worker].ground}
            name={`Worker ${n + 1}`}
            note={
              active
                ? state[worker][2] === "ran"
                  ? "done"
                  : "runs"
                : worker === "one"
                  ? "crashed"
                  : "waits"
            }
          />
        );
      })}
      {/* The tables lie on top of this, so it is seen only between them. */}
      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      {focus === "known" && (
        <Way
          l={l}
          from={{ card: temporal, y: middleOf(spotOf(l, "known")) }}
          to={{ card: workers.two, y: lineOf(l, "two", 1).y - 1 }}
          second
        />
      )}
      {focus === "charges" && crashed && asked && (
        <Way
          l={l}
          from={{ card: workers.two, y: middleOf(lineOf(l, "two", 0)) }}
          to={{ card: payments, y: middleOf(chargeOf(l, charges - 1)) }}
        />
      )}

      {(["one", "two"] as const).map((worker) => {
        const mine = state[worker];
        const active = (worker === "two") === crashed;
        return (
          <g
            key={worker}
            data-down={(worker === "one" && crashed) || undefined}
          >
            <Table
              box={workers[worker].table}
              name={small ? undefined : "workflows.ts"}
              inset={10}
            />
            {steps.map(({ name, result }, i) => (
              <Written
                key={name}
                l={l}
                box={lineOf(l, worker, i)}
                cells={[[0, `await ${name}()`]]}
                end={
                  mine[i] === "ran" || mine[i] === "read" ? result : undefined
                }
                hot={active && hot === i}
                second={mine[i] === "read"}
              />
            ))}
          </g>
        );
      })}

      <Table
        box={temporal.table}
        name={small ? undefined : "Event History"}
        inset={10}
      />
      <text className="name" x={header.x + 6} y={header.y + 14}>
        Events
      </text>
      <text className="name" x={header.x + 6 + 10 * size} y={header.y + 14}>
        Step
      </text>
      <text
        className="name"
        x={header.x + header.w - 6}
        y={header.y + 14}
        textAnchor="end"
      >
        Result
      </text>
      {steps.map(({ name, result, events: numbers }, i) =>
        events[i] ? (
          <Written
            key={name}
            l={l}
            box={eventOf(l, i)}
            cells={[
              [0, numbers.slice(0, events[i]).join(" ")],
              [10, name],
            ]}
            end={events[i] === 3 ? result : undefined}
            hot={hot === i}
            second={state.two[i] === "reads" || state.two[i] === "read"}
          />
        ) : null,
      )}

      <Table box={payments.table} name={small ? undefined : total} inset={10} />
      {Array.from({ length: charges }, (_, i) => (
        <Written
          key={i}
          l={l}
          box={chargeOf(l, i)}
          cells={
            keyed
              ? [
                  [0, "$50"],
                  [10, "key 42"],
                ]
              : [[0, "$50"]]
          }
          end="succeeded"
          hot={asked && i === charges - 1}
        />
      ))}

      <Spot box={focus && spotOf(l, focus)} />
      {trips.map(({ key, points, at, text, second }) => {
        const w = text.length * 7.8 + 20;
        // On a phone the lane is at the edge, and what is in it stays inside.
        const inside = points.map(
          ([x, y]): Point => [Math.min(x, l.width - w / 2 - 1), y],
        );
        return (
          <Packet key={key} points={inside} {...{ at, text, second, w }} />
        );
      })}
    </>
  );
}

/** An order whose worker crashes, and the worker that carries on. */
export function Resume() {
  const { order, ...live } = useOrder();
  return (
    <Stage<Place, State, Layout>
      label="Two workers with the same three lines of code, the Event History that Temporal keeps, and the payment service. Worker 1 crashed, and Worker 2 ran the code again with the results from the history."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Choice<Crash>
        label="Worker 1 crashes"
        value={live.state.crash}
        options={[
          { value: "late", label: "After event 13" },
          { value: "early", label: "Before event 7" },
          { value: "keyed", label: "Before event 7, with a key" },
        ]}
        onChange={(crash) => void order(crash)}
      />
    </Stage>
  );
}
