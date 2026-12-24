import { boundStep } from "~/demos/temporal-2d/model";

/** A bounded teaching model of a small pool. It does not connect to a database. */
export const POOL_SIZE = 4;

export type Query = "lookup" | "scan";
export type Connection = Query | "idle";

interface PoolStep {
  title: string;
  /** Requests without a connection. */
  waiting: readonly Query[];
  connections: readonly Connection[];
  /** The connection each waiting request takes on the next step. */
  borrows: readonly number[];
  timedOut?: boolean;
}

const pool = (...held: Query[]): readonly Connection[] =>
  Array.from({ length: POOL_SIZE }, (_, index) => held[index] ?? "idle");

const STEPS: readonly PoolStep[] = [
  {
    title: "A lookup needs a connection",
    waiting: ["lookup"],
    connections: pool(),
    borrows: [0],
  },
  {
    title: "It borrows one",
    waiting: [],
    connections: pool("lookup"),
    borrows: [],
  },
  {
    title: "It returns the connection",
    waiting: ["scan"],
    connections: pool(),
    borrows: [0],
  },
  {
    title: "A full table scan borrows it",
    waiting: ["scan", "scan", "scan"],
    connections: pool("scan"),
    borrows: [1, 2, 3],
  },
  {
    title: "A surge of scans takes the rest",
    waiting: [],
    connections: pool("scan", "scan", "scan", "scan"),
    borrows: [],
  },
  {
    title: "Lookups wait",
    waiting: ["lookup", "lookup", "lookup"],
    connections: pool("scan", "scan", "scan", "scan"),
    borrows: [],
  },
  {
    title: "Waiting lookups time out",
    waiting: ["lookup", "lookup", "lookup"],
    connections: pool("scan", "scan", "scan", "scan"),
    borrows: [],
    timedOut: true,
  },
];

export const POOL_LAST_STEP = STEPS.length - 1;

export function poolSnapshot(input: number) {
  const step = boundStep(input, POOL_LAST_STEP);
  const current = STEPS[step];
  return {
    ...current,
    step,
    timedOut: current.timedOut ?? false,
    busy: current.connections.filter((connection) => connection !== "idle")
      .length,
    /** How many steps each connection has been held by the query it runs now. */
    heldFor: current.connections.map((connection, index) => {
      let steps = 0;
      while (
        connection !== "idle" &&
        STEPS[step - steps - 1]?.connections[index] === connection
      )
        steps++;
      return steps;
    }),
  };
}
