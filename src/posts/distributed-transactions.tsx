import { Button, Switch } from "~/pieces";
import { lengthOf, Screen, Typed, type Line } from "~/pieces/screen";
import {
  close,
  entryOf,
  Ground,
  Log,
  Packet,
  pathOf,
  Row,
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

type Database = "a" | "b";
/** What a database knows about payment 9, and the account that it changes. */
interface Half {
  /** As MySQL calls it. Before the payment, there is none. */
  state: "" | "ACTIVE" | "PREPARED" | "COMMITTED";
  balance: number;
  locked: boolean;
}
const payment = 9;
const parts = { a: -50, b: 50 };
const accounts = { a: 1, b: 2 };
const signed = (amount: number) =>
  `${amount < 0 ? "−" : "+"}$${Math.abs(amount)}`;

type Place =
  | "coordinator"
  | "log"
  | "decision"
  | "promise"
  | Database
  | "account a"
  | "account b"
  | "next";
interface State extends Live<Place>, Record<Database, Half> {
  /** The last payment in the log of the coordinator. */
  logged: number;
  /** Whether the coordinator runs. */
  up: boolean;
  /** Whether it stops after it has told B. */
  stops: boolean;
  /** How much of the next payment is typed, from 0 to 1. */
  typed: number;
  paid: boolean;
}

const fresh: State = {
  lines: [],
  flights: [],
  busy: false,
  focus: null,
  says: "Payment 9 moves $50 from database A to database B.",
  a: { state: "", balance: 800, locked: false },
  b: { state: "", balance: 300, locked: false },
  logged: payment - 1,
  up: true,
  stops: true,
  typed: 0,
  paid: false,
};
/** The next payment waits outside, halfway to its account. */
const waiting = {
  from: "next",
  to: "a",
  text: signed(-20),
  at: 0.5,
  second: true,
} as const;
/** What there is to see before anything moves. */
const stuck: State = {
  ...fresh,
  a: { state: "PREPARED", balance: 800, locked: true },
  b: { state: "COMMITTED", balance: 350, locked: false },
  logged: payment,
  up: false,
  typed: 1,
  flights: [waiting],
  focus: "account a",
  says: "A promised to commit, but was never told to. So its row stays locked.",
};

function usePayment() {
  const { state, now, set, run, stop } = useServer<Place, State>(stuck);

  const change = (database: Database, half: Partial<Half>) =>
    set({
      [database]: { ...now.current[database], ...half },
    } as Partial<State>);
  const commit = async ({ send }: Tools<Place>, database: Database) => {
    await send("coordinator", database, "XA COMMIT", { ms: 1500, focus: null });
    change(database, {
      state: "COMMITTED",
      balance: now.current[database].balance + parts[database],
      locked: false,
    });
  };
  /** The next payment takes $20 from the same account, unless that is locked. */
  const arrive = async ({ over, send }: Tools<Place>) => {
    const { typed, flights, a } = now.current;
    if (typed < 1)
      await over(1700 * (1 - typed), (at) =>
        set({ typed: typed + (1 - typed) * at }),
      );
    const { from, to, text, at, second } = waiting;
    const start = flights.find((flight) => flight.from === from)?.at ?? 0;
    await send(from, to, text, {
      ms: 900,
      focus: null,
      second,
      part: [start, a.locked ? at : 1],
    });
    if (a.locked) return set({ flights: [waiting] });
    set({ paid: true, a: { ...a, balance: a.balance - 20 } });
  };

  const pay = (stops: boolean) =>
    run(async (tools) => {
      const { look, send, pause, over } = tools;
      const both = (work: (database: Database) => Promise<void>) =>
        Promise.all([work("a"), pause(300).then(() => work("b"))]);

      set({ ...fresh, stops, busy: true });
      await look(
        "coordinator",
        "Each database gets its half of the payment, and locks its row.",
        900,
      );
      await both(async (database) => {
        await send("coordinator", database, signed(parts[database]), {
          ms: 1500,
          focus: null,
        });
        change(database, { state: "ACTIVE", locked: true });
      });
      await look(
        "coordinator",
        "Then the coordinator asks both to prepare.",
        900,
      );
      await both(async (database) => {
        await send("coordinator", database, "XA PREPARE", {
          ms: 1500,
          focus: null,
        });
        change(database, { state: "PREPARED" });
      });
      await look(
        "promise",
        "PREPARED is a promise: they can commit, whatever happens.",
        2100,
      );
      await both((database) =>
        send(database, "coordinator", "Query OK", { ms: 1300, focus: null }),
      );
      await look(
        "log",
        "Both said yes, so it writes the decision in its log.",
        700,
      );
      await over(600, (at) => set({ logged: payment - 1 + at }));
      set({ focus: "decision" });
      await pause(1500);

      if (!stops) {
        await look("coordinator", "It tells both to commit, and both do.", 300);
        await both((database) => commit(tools, database));
        await look(
          "account a",
          "Nobody waits for an answer, so both rows are free.",
        );
        await look(
          "next",
          "The next payment takes $20 from the same account.",
          300,
        );
        await arrive(tools);
        await look(
          "account a",
          "The next payment took its $20 at once. Nothing was locked anymore.",
          0,
        );
        return;
      }
      await look("account b", "It tells B to commit, and B has its $50.", 300);
      await commit(tools, "b");
      await pause(1500);
      set({ up: false });
      await look("coordinator", "Then it stops, before it has told A.", 2000);
      await look(
        "account a",
        "A has promised, but it heard nothing. So its row stays locked.",
        2400,
      );
      await look(
        "next",
        "The next payment needs that row, so it has to wait as well.",
        400,
      );
      await arrive(tools);
      await pause(1300);
      await look(
        "account a",
        "A can’t decide alone. The answer is in the log of the coordinator.",
        0,
      );
    });

  /** The coordinator starts again, and finds what it had decided. */
  const recover = () =>
    run(async (tools) => {
      const { look } = tools;
      set({ stops: false, up: true });
      await look(
        "decision",
        "The coordinator is back. Its log still has the decision.",
        2300,
      );
      await look("account a", "So it tells A to commit too.", 300);
      await commit(tools, "a");
      await look(
        "account a",
        "A has committed, and its row is free again.",
        2000,
      );
      await arrive(tools);
      await look("account a", "The next payment went on, and took its $20.", 0);
    });

  const turn = (stops: boolean) =>
    stops || now.current.up ? pay(stops) : recover();
  const again = () => {
    stop();
    set(fresh);
  };
  return { state, pay, turn, again, play: () => void pay(true), stop };
}

interface Layout {
  width: number;
  height: number;
  small: boolean;
  coordinator: Box;
  log: Box & { rows: number };
  databases: Record<Database, Box>;
  next: Box;
  /** From the coordinator to each database, and from the next payment to A. */
  ways: Record<Database | "next", readonly Point[]>;
  /** The part of each way that is outside. */
  wires: readonly (readonly Point[])[];
}
const wide: Layout = {
  width: 644,
  height: 284,
  small: false,
  coordinator: { x: 238, y: 0, w: 168, h: 164 },
  log: { x: 248, y: 30, w: 148, h: 124, rows: 4 },
  databases: {
    a: { x: 0, y: 0, w: 200, h: 164 },
    b: { x: 444, y: 0, w: 200, h: 164 },
  },
  next: { x: 0, y: 194, w: 644, h: 90 },
  ways: {
    a: [
      [322, 66],
      [100, 66],
    ],
    b: [
      [322, 66],
      [544, 66],
    ],
    next: [
      [100, 225],
      [100, 133],
    ],
  },
  wires: [
    [
      [238, 66],
      [200, 66],
    ],
    [
      [406, 66],
      [444, 66],
    ],
    [
      [100, 194],
      [100, 164],
    ],
  ],
};
const narrow: Layout = {
  width: 342,
  height: 446,
  small: true,
  coordinator: { x: 0, y: 0, w: 342, h: 108 },
  log: { x: 8, y: 30, w: 326, h: 70, rows: 2 },
  databases: {
    a: { x: 0, y: 146, w: 165, h: 162 },
    b: { x: 177, y: 146, w: 165, h: 162 },
  },
  next: { x: 0, y: 338, w: 342, h: 108 },
  ways: {
    a: [
      [82, 80],
      [82, 212],
    ],
    b: [
      [260, 80],
      [260, 212],
    ],
    next: [
      [82, 367],
      [82, 279],
    ],
  },
  wires: [
    [
      [82, 108],
      [82, 146],
    ],
    [
      [260, 108],
      [260, 146],
    ],
    [
      [82, 338],
      [82, 308],
    ],
  ],
};

/** The two sheets of a database: its transactions, and its accounts. */
function sheetsOf(l: Layout, database: Database) {
  const { x, y, w } = l.databases[database];
  const edge = l.small ? 8 : 10;
  const sheet = { x: x + edge, w: w - 2 * edge };
  return {
    transactions: { ...sheet, y: y + 30, h: 50 },
    accounts: { ...sheet, y: y + 88, h: 66 },
  };
}
/** The cells of an account: its number, its balance and its lock. */
function cellsOf(l: Layout, database: Database) {
  const { x, y, w } = sheetsOf(l, database).accounts;
  const [id, lock] = l.small ? [22, 54] : [28, 62];
  const cell = { y: y + 32, h: 26 };
  const balance = w - 20 - id - lock;
  return {
    id: { ...cell, x: x + 6, w: id },
    balance: { ...cell, x: x + 10 + id, w: balance },
    lock: { ...cell, x: x + 14 + id + balance, w: lock },
  };
}
function boxOf(l: Layout, place: Place): Box {
  switch (place) {
    case "coordinator":
    case "log":
    case "next":
      return l[place];
    case "decision":
      return close(entryOf(l.log, l.log.rows, payment, payment));
    case "promise": {
      const { x, y, w } = sheetsOf(l, "a").transactions;
      return close({ x: x + 3, y: y + 28, w: w - 6, h: 16 });
    }
    case "a":
    case "b":
      return l.databases[place];
    default: {
      const { id, lock } = cellsOf(l, place === "account a" ? "a" : "b");
      return { ...id, w: lock.x + lock.w - id.x };
    }
  }
}

const statement = [
  "UPDATE accounts SET balance = balance ",
  "WHERE id = 1;",
] as const;
/** What the next payment has sent. A phone needs one more line. */
function linesOf({ small }: Layout, paid: boolean): Line[] {
  const [first, where] = statement;
  const words = [first, { text: "- 20", second: true }];
  return [
    ...(small
      ? [{ words }, { words: [where] }]
      : [{ words: [...words, ` ${where}`] }]),
    ...(paid ? [{ words: ["Query OK, 1 row affected"], answer: true }] : []),
  ];
}

function Pictured({ l, state }: { l: Layout; state: State }) {
  const { flights, focus, logged, up, typed, paid } = state;
  const trips = flights.map(({ from, to, ...rest }) => {
    const back = to === "coordinator";
    const way = l.ways[(from === "next" ? from : back ? from : to) as Database];
    return {
      ...rest,
      key: `${from} ${to}`,
      points: back ? way.toReversed() : way,
    };
  });
  const lines = linesOf(l, paid);
  const all = lines.reduce((sum, line) => sum + lengthOf(line), 0);
  return (
    <>
      {l.wires.map((points) => (
        <Wire key={pathOf(points)} points={points} />
      ))}
      {trips.map(({ key, points, at, second }) => (
        <Trail key={key} {...{ points, at, second }} />
      ))}
      <Ground
        box={l.coordinator}
        name="Coordinator"
        note={up ? undefined : "stopped"}
      />
      {(["a", "b"] as const).map((database) => (
        <Ground
          key={database}
          box={l.databases[database]}
          name={`Database ${database.toUpperCase()}`}
          note={signed(parts[database])}
        />
      ))}

      <g data-down={!up || undefined}>
        <Log
          box={l.log}
          name="Log of decisions"
          rows={l.log.rows}
          last={logged}
          textOf={(n) => `pay${n} COMMIT`}
          hot={(n) => n === payment}
        />
      </g>
      {(["a", "b"] as const).map((database) => {
        const { transactions, accounts: table } = sheetsOf(l, database);
        const { id, balance, lock } = cellsOf(l, database);
        const half = state[database];
        const done = half.state === "COMMITTED";
        const later = database === "a" && paid;
        return (
          <g key={database}>
            <Table box={transactions} name="XA transactions" />
            {half.state && (
              <Row
                box={{ ...transactions, y: transactions.y + 4 }}
                line={0}
                text={`pay${payment} ${half.state}`}
                hot={done}
                small
              />
            )}
            <Table box={table} name="accounts" />
            <Tile box={id} large>
              {String(accounts[database])}
            </Tile>
            <Tile box={balance} read={done && !later} second={later} large>
              {`$${half.balance}`}
            </Tile>
            {half.locked && (
              <Tile box={lock} plain>
                locked
              </Tile>
            )}
          </g>
        );
      })}

      <Screen box={l.next} title="The next payment" note="from account 1 too" />
      <Typed
        x={l.next.x + 16}
        y={l.next.y + 50}
        small={l.small}
        lines={lines}
        typed={paid ? Infinity : Math.round(all * typed)}
        cursor={typed > 0 && !paid}
      />

      <Spot box={focus && boxOf(l, focus)} />
      {trips.map(({ key, points, at, text, second }) => (
        <Packet
          key={key}
          {...{ points, at, text, second }}
          w={text.length > 6 ? 92 : 56}
        />
      ))}
    </>
  );
}

/** One payment in two databases, and a coordinator that stops halfway. */
export function TwoPhases() {
  const { pay, turn, ...live } = usePayment();
  const { busy, stops } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A coordinator with its log, two databases that each do half of a payment, and the next payment, which needs the same account"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Pictured l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => void pay(stops)}>
        Move $50 from A to B
      </Button>
      <Switch
        label="Stop the coordinator halfway"
        on={stops}
        onChange={(on) => void turn(on)}
      />
    </Stage>
  );
}
