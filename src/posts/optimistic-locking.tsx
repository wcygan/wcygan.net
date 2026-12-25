import { Button, Switch } from "~/pieces";
import {
  around,
  lengthOf,
  Screen,
  Typed,
  type Line,
  type Text,
} from "~/pieces/screen";
import {
  Ground,
  Packet,
  Spot,
  Stage,
  Table,
  Tile,
  Trail,
  useServer,
  Wire,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

interface Order {
  receipt: string | null;
  plan: string | null;
  version: number;
}
type Step = "one" | "two";
/** A statement that a step has sent, and how much of it is typed. */
interface Sent {
  /** The order that it writes. Without one, it only reads. */
  saves?: Order;
  /** Whether it asks for the version that it has read. */
  checks?: boolean;
  /** From 0 to 1. */
  typed: number;
  answer?: string;
}
/** Where to look, in a statement of the second step. */
type Part = "old receipt" | "asks" | "answer";
type Place = Step | "door" | "row" | keyof Order | Part;
interface State extends Live<Place>, Record<Step, Sent | null> {
  order: Order;
  check: boolean;
}

const empty: Order = { receipt: null, plan: null, version: 7 };
const receipt = "R-981";
const plan = "active";
const one: Order = { ...empty, receipt };
const two: Order = { ...empty, plan };
const affected = (n: number) =>
  `Query OK, ${n} ${n === 1 ? "row" : "rows"} affected`;

const fresh: State = {
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "Two steps are about to change the same order.",
  one: null,
  two: null,
  order: empty,
  check: true,
};
/** What there is to see before anything moves. */
const refused: State = {
  ...fresh,
  one: { saves: one, checks: true, typed: 1, answer: affected(1) },
  two: { saves: two, checks: true, typed: 1, answer: affected(0) },
  order: { ...one, version: 8 },
  focus: "answer",
  says: "The order is at version 8, so a save that asks for version 7 changes no row.",
};

const rowOf = ({ receipt, plan }: Order) =>
  [receipt, plan].map((value) => value ?? "NULL").join(" ");

function useOrder() {
  const { state, now, set, run, stop } = useServer<Place, State>(refused);

  const save = (check: boolean) =>
    run(async (tools) => {
      const { look, send, over, pause } = tools;
      const type = (step: Step, sent: Omit<Sent, "typed">, ms: number) =>
        over(ms, (typed) =>
          set({ [step]: { ...sent, typed } } as Partial<State>),
        );
      const answer = (step: Step, text: string) =>
        set({
          [step]: { ...now.current[step], answer: text },
        } as Partial<State>);
      const read = async (step: Step, ms: number) => {
        await type(step, {}, ms);
        const { order } = now.current;
        await send("row", step, `version ${order.version}`, {
          ms: 1700,
          focus: null,
          second: step === "two",
        });
        answer(
          step,
          `42  ${rowOf(order).replace(" ", "  ")}  ${order.version}`,
        );
      };
      const write = async (step: Step, order: Order) => {
        set({ order: { ...order, version: now.current.order.version + 1 } });
        answer(step, affected(1));
      };
      const carry = (step: Step, order: Order, to: "door" | "row") =>
        send(to === "row" ? "door" : step, to, rowOf(order), {
          ms: 1000,
          second: step === "two",
          focus: to === "row" ? "row" : null,
          // It waits outside until it is clear whether it may go in.
          ...(to === "row" ? {} : { part: [0, 0.999] as const }),
        });
      const land = async (step: Step, order: Order) => {
        set({ flights: [] });
        await carry(step, order, "row");
        await write(step, order);
      };

      set({ ...fresh, check, busy: true });
      set({ says: "Both steps read order 42, and both get version 7." });
      await Promise.all([read("one", 1000), read("two", 1000)]);
      await look("version", now.current.says, 1300);

      await look(
        "one",
        "Step 1 adds the receipt, and saves the whole order.",
        500,
      );
      await type("one", { saves: one, checks: check }, 1900);
      await carry("one", one, "door");
      await land("one", one);
      await look(
        "row",
        "The order has its receipt now, and is at version 8.",
        2300,
      );

      await look(
        "two",
        "Step 2 adds the plan, and saves the whole order too.",
        500,
      );
      await type("two", { saves: two, checks: check }, 1900);
      await look(
        "old receipt",
        "But it read the order before there was a receipt.",
        2300,
      );
      if (!check) {
        set({ says: "Nothing stops it, so the old order goes in." });
        await carry("two", two, "door");
        await land("two", two);
        await look(
          "receipt",
          "The receipt is gone, and MySQL says that all went well.",
          0,
        );
        return;
      }
      set({
        focus: "asks",
        says: "It also asks for version 7, the one that it read.",
      });
      await carry("two", two, "door");
      await look("version", "But the order is at version 8 now.", 2300);
      set({ flights: [] });
      answer("two", affected(0));
      await look("answer", "So no row changes. The receipt is safe.", 2500);

      set({
        focus: "two",
        says: "Step 2 reads the order again, and redoes its change.",
      });
      await read("two", 1000);
      await pause(900);
      const both: Order = { ...now.current.order, plan };
      await type("two", { saves: both, checks: check }, 1700);
      await carry("two", both, "door");
      await land("two", both);
      await look("row", "Now the order has both, and is at version 9.", 0);
    });

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, save, again, play: () => void save(true), stop };
}

interface Layout {
  width: number;
  height: number;
  small: boolean;
  screens: Record<Step, Box>;
  mysql: Box;
  table: Box;
  /** The columns of the table: their names, and where their cells are. */
  columns: Record<"id" | keyof Order, { x: number; w: number }>;
}
const wide: Layout = {
  width: 644,
  height: 392,
  small: false,
  screens: {
    one: { x: 0, y: 0, w: 644, h: 110 },
    two: { x: 0, y: 282, w: 644, h: 110 },
  },
  mysql: { x: 0, y: 129, w: 644, h: 134 },
  table: { x: 12, y: 159, w: 620, h: 92 },
  columns: {
    id: { x: 24, w: 84 },
    receipt: { x: 112, w: 186 },
    plan: { x: 302, w: 186 },
    version: { x: 492, w: 128 },
  },
};
const narrow: Layout = {
  width: 342,
  height: 432,
  small: true,
  screens: {
    one: { x: 0, y: 0, w: 342, h: 130 },
    two: { x: 0, y: 302, w: 342, h: 130 },
  },
  mysql: { x: 0, y: 149, w: 342, h: 134 },
  table: { x: 8, y: 179, w: 326, h: 94 },
  columns: {
    id: { x: 16, w: 36 },
    receipt: { x: 56, w: 96 },
    plan: { x: 156, w: 96 },
    version: { x: 256, w: 70 },
  },
};

const textIn = ({ small }: Layout, { x, y }: Box): Text => ({
  x: x + 16,
  y: y + 50,
  small,
});
/** The lines of a statement. A phone needs one more of them. */
function linesOf(l: Layout, { saves, checks, answer }: Sent): Line[] {
  const back: Line[] = answer ? [{ words: [answer], answer: true }] : [];
  if (!saves)
    return [{ words: ["SELECT * FROM orders WHERE id = 42;"] }, ...back];
  const value = (text: string | null) => (text ? `'${text}'` : "NULL");
  const first = [
    "UPDATE orders SET receipt = ",
    { text: value(saves.receipt), hot: saves.receipt !== null },
    ",",
  ];
  const second = [
    " plan = ",
    { text: value(saves.plan), second: saves.plan !== null },
    ", version = version + 1",
  ];
  const where = `WHERE id = 42${checks ? ` AND version = ${saves.version}` : ""};`;
  return [
    ...(l.small
      ? [{ words: first }, { words: second }]
      : [{ words: [...first, ...second] }]),
    { words: [where] },
    ...back,
  ];
}

const cells = ["receipt", "plan", "version"] as const;
function boxOf(l: Layout, place: Place, state: State): Box {
  const cell = (name: keyof Order): Box => ({
    ...l.columns[name],
    y: l.table.y + 51,
    h: 30,
  });
  const text = textIn(l, l.screens.two);
  switch (place) {
    case "one":
    case "two":
      return l.screens[place];
    case "row": {
      const [first, last] = [l.columns.id, l.columns.version];
      return { ...cell("version"), x: first.x, w: last.x + last.w - first.x };
    }
    case "old receipt":
      return around(text, 0, 15, 18);
    case "asks":
      return around(text, l.small ? 2 : 1, 12, 18);
    case "answer": {
      const lines = state.two ? linesOf(l, state.two) : [];
      return around(text, lines.length - 1, lengthOf(lines.at(-1)!));
    }
    default: {
      if (place === "door") return l.mysql;
      // The cells beside it stay readable.
      const { x, w, ...box } = cell(place);
      return { ...box, x: x + 3, w: w - 6 };
    }
  }
}
/** Where the receipt ends and the plan begins, as in the orders that are sent. */
const laneOf = ({ columns: { receipt, plan } }: Layout) =>
  (receipt.x + receipt.w + plan.x) / 2;
/** Between a step, the edge of MySQL and the row, straight up or down. */
function wayOf(l: Layout, step: Step, from: Place, to: Place): Point[] {
  const { screens, mysql } = l;
  const { y, h } = boxOf(l, "row", fresh);
  const at = (place: Place) =>
    place === "row"
      ? y + h / 2 + (from !== "row" ? 0 : step === "one" ? -11 : 11)
      : place !== "door"
        ? screens[step].y + 58
        : step === "one"
          ? mysql.y
          : mysql.y + mysql.h;
  return [from, to].map((place) => [laneOf(l), at(place)]);
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, order } = state;
  const { screens, mysql, table, columns } = l;
  const x = laneOf(l);
  const trips = flights.map(({ from, to, second, ...rest }) => ({
    ...rest,
    second,
    key: `${from} ${to}`,
    points: wayOf(l, second ? "two" : "one", from, to),
  }));
  const values = {
    id: "42",
    receipt: order.receipt ?? "NULL",
    plan: order.plan ?? "NULL",
    version: String(order.version),
  };
  return (
    <>
      <Ground box={mysql} name="MySQL" />
      {[
        [screens.one.h, mysql.y],
        [screens.two.y, mysql.y + mysql.h],
      ].map(([from, to]) => (
        <Wire
          key={from}
          points={[
            [x, from!],
            [x, to!],
          ]}
        />
      ))}

      <Table box={table} name="orders" inset={columns.id.x - table.x} />
      {(["id", ...cells] as const).map((name) => {
        const column = columns[name];
        const hot = name === "receipt" && order.receipt !== null;
        const second = name === "plan" && order.plan !== null;
        const center = column.x + column.w / 2;
        return (
          <g key={name}>
            <text
              className="name"
              x={center}
              y={table.y + 37}
              textAnchor="middle"
            >
              {name}
            </text>
            <Tile
              box={{ ...column, y: table.y + 51, h: 30 }}
              read={hot}
              second={second}
              large
            >
              {values[name]}
            </Tile>
          </g>
        );
      })}

      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      {(["one", "two"] as const).map((step) => {
        const sent = state[step];
        const lines = sent ? linesOf(l, sent) : [];
        const all = lines
          .filter(({ answer }) => !answer)
          .reduce((sum, line) => sum + lengthOf(line), 0);
        return (
          <g key={step}>
            <Screen
              box={screens[step]}
              title={step === "one" ? "Step 1" : "Step 2"}
              note={step === "one" ? "adds the receipt" : "activates the plan"}
            />
            <Typed
              {...textIn(l, screens[step])}
              lines={lines}
              cursor={!sent?.answer}
              typed={
                sent?.answer ? Infinity : Math.round(all * (sent?.typed ?? 0))
              }
            />
          </g>
        );
      })}

      <Spot box={focus && boxOf(l, focus, state)} />
      {trips.map(({ key, points, at, text, second }) => (
        <Packet key={key} {...{ points, at, text, second }} w={104} />
      ))}
    </>
  );
}

/** Two steps that save the same order, and the version that protects it. */
export function Race() {
  const { save, ...live } = useOrder();
  const { busy, check } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Two steps save the same row of a MySQL table, and each asks for the version that it has read"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => void save(check)}>
        Run both steps
      </Button>
      <Switch
        label="Check the version"
        on={check}
        onChange={(on) => void save(on)}
      />
    </Stage>
  );
}
