import { Choice } from "~/pieces";
import { Check } from "~/pieces/screen";
import {
  bendOf,
  close,
  middle,
  lineOf,
  Row,
  Spots,
  Stage,
  Table,
  useServer,
  type Box,
  type Live,
  type Point,
} from "~/pieces/server";
import {
  Connector,
  effectsOf,
  Flows,
  mover,
  System,
  type Going,
} from "~/pieces/systems";

/**
 * An order in Temporal, whose worker crashes. The numbers of the events, and
 * what is charged, are from real runs of these three lines with a worker that
 * was killed at each of the two moments.
 */
const steps = [
  { name: "chargeCard", result: "paid", events: [5, 7] },
  { name: "startPlan", result: "active", events: [11, 13] },
  { name: "sendReceipt", result: "sent", events: [20, 22] },
] as const;
type Step = 0 | 1 | 2;
type Worker = "one" | "two";
type Place =
  | `${Worker | "event"}${Step}`
  | Worker
  | "known"
  | "charges"
  | "queue"
  | "app"
  | "history";
type Way =
  | `${Worker} pays`
  | `${Worker} reports`
  | `${Worker} gets`
  | "start"
  | "write"
  | "read";
type Task = "placeOrder" | "Replay" | (typeof steps)[number]["name"];
/** When Worker 1 crashes, and whether the payment has a key by then. */
type Crash = "late" | "early" | "keyed";
/** A line that `reads` its result from the history doesn’t run again. */
type Line = "waits" | "ran" | "reads" | "read";
interface State extends Live<Place>, Record<Worker, readonly Line[]> {
  crash: Crash;
  started: boolean;
  task: Task | null;
  crashed: boolean;
  /** The step that someone really does, or did last. */
  hot: Step | null;
  /** What the history has of each step: nothing, its first event, or its result too. */
  history: readonly (0 | 1 | 2)[];
  /** Whose request for money has come to the payment service. */
  paid: readonly Worker[];
  events: readonly Going<Way>[];
}

const waiting: readonly Line[] = ["waits", "waits", "waits"];
const fresh = (crash: Crash): State => ({
  crash,
  started: false,
  task: null,
  one: waiting,
  two: waiting,
  crashed: false,
  hot: null,
  history: [0, 0, 0],
  paid: [],
  events: [],
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "The app starts an order. Both workers have the same code.",
});
/** What there is to see before anything moves. */
const done: State = {
  ...fresh("late"),
  started: true,
  one: ["ran", "ran", "waits"],
  two: ["read", "read", "ran"],
  crashed: true,
  hot: 2,
  history: [2, 2, 2],
  paid: ["one"],
  focus: "known",
  says: "Worker 2 read these two results, so it only had to send the receipt.",
};

/** A worker contacts the server for tasks. Only the server touches MySQL. */
const along: Record<Way, number> = {
  start: 810,
  write: 470,
  read: 510,
  "one reports": 720,
  "one gets": 720,
  "two reports": 560,
  "two gets": 560,
  "one pays": 690,
  "two pays": 690,
};

function useOrder() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  const move = mover<Place, Way, State>(set, along);
  const change = <T,>(all: readonly T[], i: Step, to: T) =>
    all.map((one, j) => (i === j ? to : one));
  const line = (worker: Worker, i: Step, to: Line) => ({
    [worker]: change(now.current[worker], i, to),
  });

  const order = (crash: Crash) =>
    run(async (tools) => {
      const { look, pause } = tools;
      const send = (
        to: Way,
        there: Partial<State> = {},
        focus: Place | null = null,
      ) => move(tools, null, ["queue", focus], { to, there });
      const receive = async (
        worker: Worker,
        task: Task,
        hot: Step | null,
        says: string,
      ) => {
        set({ task, says });
        // Keep the name visible while the server hands the task to the worker.
        await look("queue", says, 840);
        await send(
          `${worker} gets`,
          { hot, task: null },
          hot === null ? worker : `${worker}${hot}`,
        );
      };
      const schedule = async (worker: Worker, i: Step, says: string) => {
        const { name } = steps[i];
        set({ says, hot: null });
        await send(`${worker} reports`);
        await send(
          "write",
          { history: change(now.current.history, i, 1) },
          `event${i}`,
        );
        await receive(worker, name, i, says);
      };
      const report = async (worker: Worker, i: Step, says: string) => {
        set({ says, ...line(worker, i, "ran") });
        await send(`${worker} reports`);
        await send(
          "write",
          { history: change(now.current.history, i, 2) },
          `event${i}`,
        );
      };
      const charge = async (worker: Worker, says: string) => {
        await look(`${worker}0`, says, 800);
        await send(
          `${worker} pays`,
          { paid: [...now.current.paid, worker] },
          "charges",
        );
        await pause(450);
      };
      set({ ...fresh(crash), busy: true });
      await look("app", "The app asks Temporal Server to start order 42.", 850);
      await send("start");
      set({ says: "Temporal stores the workflow’s history in MySQL." });
      await send("write", { started: true }, "history");
      set({
        task: "placeOrder",
        says: "Worker 1 polls for work on the orders task queue.",
      });
      await send("one reports");
      await receive(
        "one",
        "placeOrder",
        null,
        "Worker 1 receives a workflow task and runs the order code.",
      );
      await schedule(
        "one",
        0,
        "The workflow schedules chargeCard. Event 5 records that request.",
      );
      await charge(
        "one",
        "Worker 1 runs the activity. The payment service charges $50.",
      );

      if (crash !== "late") {
        set({ crashed: true, hot: null });
        await look(
          "one",
          "Worker 1 crashes before it can report the payment.",
          1550,
        );
        await look(
          "event0",
          "Event 5 is there. Event 7, the result, is missing.",
          1570,
        );
        set({
          task: "chargeCard",
          says: "The activity times out. Worker 2 polls for the retry.",
        });
        await send("two reports");
        await receive(
          "two",
          "chargeCard",
          0,
          "Temporal sends the same activity to Worker 2.",
        );
        await charge("two", "Worker 2 asks for the same $50.");
        await look(
          "charges",
          crash === "early"
            ? "The payment service charges the card again."
            : "The payment service recognizes key 42 and returns the first result.",
          1700,
        );
        await report(
          "two",
          0,
          "Worker 2 reports the payment. Temporal records event 7.",
        );
        await look(
          "charges",
          crash === "early"
            ? "The card is charged twice. Only the second result reached Temporal."
            : "Both requests had the same key, so the card is charged once.",
          0,
        );
        return;
      }
      await report(
        "one",
        0,
        "Worker 1 reports the payment. Temporal records event 7.",
      );
      await receive(
        "one",
        "placeOrder",
        null,
        "Temporal sends the payment result back to the workflow.",
      );
      await schedule(
        "one",
        1,
        "The workflow schedules startPlan. Worker 1 activates the plan.",
      );
      await report("one", 1, "Temporal records the second result as event 13.");
      set({ crashed: true, hot: null });
      await look(
        "one",
        "Worker 1 crashes. Both results are safe in MySQL.",
        1600,
      );
      set({
        task: "Replay",
        says: "Worker 2 polls for a workflow task. Temporal loads the history.",
      });
      await send("two reports");
      await send("read");
      await receive(
        "two",
        "Replay",
        null,
        "Worker 2 receives the history and replays the workflow code.",
      );
      for (const i of [0, 1] as const) {
        set(line("two", i, "reads"));
        const says =
          i === 0
            ? "Event 7 supplies the payment result. The card stays charged just once."
            : "Event 13 supplies the plan result.";
        await look(`event${i}`, says, 880);
        set(line("two", i, "read"));
        await look(`two${i}`, says, 710);
      }
      await schedule("two", 2, "Only sendReceipt still needs to run.");
      await report(
        "two",
        2,
        "Worker 2 sends the receipt and reports the result.",
      );
      await look("known", done.says, 0);
    });
  const again = () => {
    stop();
    set(fresh("late"));
  };
  return { state, order, again, play: () => void order("late"), stop };
}

interface Layout {
  width: number;
  height: number;
  short: boolean;
  boxes: Readonly<
    Record<Worker | "temporal" | "payments" | "app" | "mysql" | "queue", Box>
  >;
  sheets: Readonly<Record<Worker | "mysql" | "payments", Box>>;
  ways: Readonly<Record<Way, readonly Point[]>>;
}

/** Keep the server between every worker and the database. Both workers
 * have the same application code. They can run workflow and activity tasks. */
function layout(width: number): Layout {
  const short = width < 500;
  const app = { x: short ? 6 : 62, y: 6, w: 50, h: 30 };
  const mysql = { x: short ? 1 : 26, y: 60, w: short ? 198 : 266, h: 151 };
  const temporal = { x: short ? 221 : 379, y: 1, w: short ? 120 : 239, h: 210 };
  const queue = { x: temporal.x + 8, y: 119, w: temporal.w - 16, h: 80 };
  const one = { x: short ? 1 : 26, y: 269, w: short ? 165 : 251, h: 114 };
  const two = { ...one, x: width - one.x - one.w };
  const payments = {
    x: short ? 20 : 65,
    y: 423,
    w: width - (short ? 40 : 130),
    h: 66,
  };
  const sheet = (b: Box) => ({ x: b.x + 6, y: b.y + 33, w: b.w - 12, h: 73 });
  const payWidth = short ? 170 : 288;
  const left = middle(one),
    right = middle(two);
  const edge = temporal.x + 20;
  const x2 = short ? 298 : right;
  return {
    width,
    height: 490,
    short,
    boxes: { app, mysql, temporal, queue, one, two, payments },
    sheets: {
      one: sheet(one),
      two: sheet(two),
      mysql: { x: mysql.x + 6, y: mysql.y + 44, w: mysql.w - 12, h: 95 },
      payments: {
        x: payments.x + payments.w - payWidth - 9,
        y: 430,
        w: payWidth,
        h: 52,
      },
    },
    ways: {
      start: [
        [app.x + app.w, 21],
        [temporal.x - 2, 21],
      ],
      write: [
        [temporal.x, 97],
        [mysql.x + mysql.w + 2, 97],
      ],
      read: [
        [mysql.x + mysql.w, 139],
        [temporal.x - 2, 139],
      ],
      "one reports": bendOf(
        [
          [left - 12, 269],
          [left - 12, 230],
          [edge, 230],
          [edge, 213],
        ],
        9,
      ),
      "one gets": bendOf(
        [
          [edge + 20, 211],
          [edge + 20, 250],
          [left + 12, 250],
          [left + 12, 267],
        ],
        9,
      ),
      "two reports": [
        [x2 - 11, 269],
        [x2 - 11, 213],
      ],
      "two gets": [
        [x2 + 11, 211],
        [x2 + 11, 267],
      ],
      "one pays": [
        [left, 383],
        [left, 421],
      ],
      "two pays": [
        [right, 383],
        [right, 421],
      ],
    },
  };
}
const wide = layout(644),
  narrow = layout(342);

/** Where the rows of a sheet without a name are. They begin at its top. */
const rowsIn = ({ y, ...sheet }: Box): Box => ({ ...sheet, y: y - 18 });
/** The history has a name, and room for a red box below it. */
const eventsIn = ({ y, ...sheet }: Box): Box => ({ ...sheet, y: y + 4 });
const row = { small: true, roomy: true } as const;
/** Spaces that stay as wide as they are. */
const spaced = (text: string) => text.replaceAll(" ", "\u00a0");
/** A row of the history: its events so far, the step, and its result. */
function eventOf(i: Step, known: number) {
  const { name, result, events } = steps[i];
  const numbers = events.slice(0, known).join("–");
  return spaced(
    `${numbers.padEnd(5)} ${name.padEnd(11)} ${known > 1 ? result : ""}`,
  );
}

/** What the red box goes around. */
function boxesOf({ boxes, sheets }: Layout, charges: number) {
  const rows = (sheet: Box, name: string) =>
    steps.map((_, i) => [`${name}${i}`, close(lineOf(sheet, i))] as const);
  /** The first rows of a sheet. */
  const top = (sheet: Box, n: number) => {
    const first = lineOf(sheet, 0);
    return close({ ...first, h: first.h + (n - 1) * 22 });
  };
  return Object.fromEntries([
    ...rows(rowsIn(sheets.one), "one"),
    ...rows(rowsIn(sheets.two), "two"),
    ...rows(eventsIn(sheets.mysql), "event"),
    ["one", boxes.one],
    ["two", boxes.two],
    ["app", close(boxes.app)],
    ["history", close(sheets.mysql)],
    ["queue", close(boxes.queue)],
    ["known", top(eventsIn(sheets.mysql), 2)],
    ["charges", top(rowsIn(sheets.payments), Math.max(charges, 1))],
  ]) as Readonly<Record<Place, Box>>;
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { crash, crashed, hot, history, paid, events, focus } = state;
  const { boxes, sheets, ways } = l;
  const { on, written, entering } = effectsOf(events);
  /** The key shows that the second request is the same as the first. */
  const charges = crash === "keyed" ? Math.min(paid.length, 1) : paid.length;
  const used: readonly Way[] =
    focus === "known"
      ? ["start", "write", "read", "two gets", "two reports", "one pays"]
      : paid.length > 1
        ? ["one pays", "two pays"]
        : [];
  const lineTo = (way: Way) => ({
    points: ways[way],
    events: on(way),
    bare: true,
    trace: true,
    lit: used.includes(way) ? 1 : 0,
    second: way === "read" || way.endsWith("gets"),
    off: crashed && way.startsWith("one") && !used.includes(way),
  });
  const charge = `$50${crash === "keyed" ? " key 42" : ""}${l.short ? "" : " succeeded"}`;
  const { temporal, app, queue } = boxes;
  const center = middle(temporal);
  const task = state.task;
  const taskKind =
    task === "placeOrder" || task === "Replay" ? "Workflow" : "Activity";
  const last = history.findLastIndex((n) => n > 0);
  const event =
    last < 0
      ? state.started
        ? 1
        : null
      : steps[last]!.events[history[last]! - 1];
  return (
    <>
      <Flows lines={(Object.keys(ways) as Way[]).map(lineTo)} />
      <Connector box={app} name="App" label="below" work="app" />
      <text className="etched" x={(app.x + app.w + temporal.x) / 2} y={40}>
        placeOrder(42)
      </text>
      <System
        kind="service"
        name="Temporal Server"
        small={l.short}
        box={temporal}
      />
      <text className="etched" x={center} y={44}>
        order-42
      </text>
      <path className="trace" d={`M${temporal.x + 10} 56h${temporal.w - 20}`} />
      <text className="role" x={center} y={78} textAnchor="middle">
        History
      </text>
      <text className="etched" data-last-event="" x={center} y={99}>
        {event ? `Event ${event}` : "Not started"}
      </text>
      <g data-task={task ?? "empty"}>
        <System kind="queue" name="Task Queue" box={queue} small={l.short} />
        <text className="role" x={center} y={queue.y + 44} textAnchor="middle">
          {task ? taskKind : "orders"}
        </text>
        <text className="etched" x={center} y={queue.y + 64}>
          {task ?? "Empty"}
        </text>
      </g>
      <System
        kind="database"
        name="MySQL"
        box={boxes.mysql}
        lit={entering("write")}
      />
      <Table box={sheets.mysql} name="Event History" />
      {state.started && last < 0 && (
        <Row
          {...row}
          box={eventsIn(sheets.mysql)}
          line={0}
          text="1 Workflow started"
          hot
        />
      )}
      {steps.map((_, n) => {
        const i = n as Step;
        const known = history[i]!;
        const second = state.two[i] === "reads" || state.two[i] === "read";
        return (
          known > 0 && (
            <Row
              key={i}
              {...row}
              box={eventsIn(sheets.mysql)}
              line={i}
              text={eventOf(i, known)}
              before={eventOf(i, 1)}
              written={hot === i ? written("write") : 1}
              hot={hot === i || second}
              second={second}
            />
          )
        );
      })}

      <System kind="service" name="Payments" box={boxes.payments} />
      <Table box={sheets.payments} />
      {charges ? (
        Array.from({ length: charges }, (_, i) => (
          <Row
            key={i}
            {...row}
            box={rowsIn(sheets.payments)}
            line={i}
            text={charge}
            before=""
            written={
              i === charges - 1
                ? Math.min(written("one pays"), written("two pays"))
                : 1
            }
            hot={hot === 0 || focus === "charges"}
          />
        ))
      ) : (
        <Row
          {...row}
          box={rowsIn(sheets.payments)}
          line={0}
          text="none yet"
          dim
        />
      )}

      {(["one", "two"] as const).map((worker, n) => {
        const down = crashed && worker === "one";
        const active = (worker === "two") === crashed;
        const sheet = rowsIn(sheets[worker]);
        const note = down
          ? "crashed"
          : !active
            ? "polls"
            : state.two.includes("reads")
              ? "replays"
              : on(`${worker} reports`).length
                ? task
                  ? "polls"
                  : "reports"
                : on(`${worker} gets`).length
                  ? "gets task"
                  : undefined;
        return (
          <g key={worker} data-down={down || undefined}>
            <System
              kind="service"
              name={`Worker ${n + 1}`}
              note={note}
              lit={entering(`${worker} gets`)}
              box={boxes[worker]}
              down={down}
            />
            <Table box={sheets[worker]} />
            {steps.map(({ name }, i) => {
              const mine = state[worker][i]!;
              const { x, y, w, h } = lineOf(sheet, i);
              return (
                <g key={name}>
                  <Row
                    {...row}
                    box={sheet}
                    line={i}
                    text={`${l.short ? "" : "await "}${name}()`}
                    hot={(active && hot === i) || mine === "read"}
                    second={mine === "read"}
                  />
                  {(mine === "ran" || mine === "read") && (
                    <Check small x={x + w - 10} y={y + h / 2} />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
      <Spots focus={focus} boxes={boxesOf(l, charges)} />
    </>
  );
}

/** An order whose worker crashes, and the worker that carries on. */
export function Resume() {
  const { order, ...live } = useOrder();
  return (
    <Stage<Place, State, Layout>
      label="The app starts order 42 on Temporal Server. Two workers poll its task queue and run the application code. The server stores Event History in MySQL. Worker 2 replays recorded results if Worker 1 crashes. The payment service records each charge."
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
