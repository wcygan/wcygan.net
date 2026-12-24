import { boundStep } from "~/demos/temporal-2d/model";

/** A bounded teaching model of two steps that save the same order. */
export interface Order {
  receipt: "pending" | "sent";
  plan: "pending" | "active";
  version: number;
}

/** `UPDATE orders SET ... WHERE id = 42`, optionally with `AND version = :version`. */
export function saveOrder(row: Order, copy: Order, checksVersion: boolean) {
  if (checksVersion && copy.version !== row.version)
    return { row, rowsChanged: 0 };
  return { row: { ...copy, version: row.version + 1 }, rowsChanged: 1 };
}

const TITLES = [
  "Both steps read the order",
  "Step A saves the receipt",
  "Step B saves its old copy",
  "Step B rereads the order",
  "Step B saves again",
] as const;

export const RACE_LAST_STEP = TITLES.length - 1;

const INITIAL_ORDER: Order = {
  receipt: "pending",
  plan: "pending",
  version: 7,
};

function raceLane(step: number, checksVersion: boolean) {
  let row = INITIAL_ORDER;
  // Each step works from the copy it read, not from the current row.
  const copyA = row;
  let copyB = row;
  let rowsChangedA: number | null = null;
  let rowsChangedB: number | null = null;

  if (step >= 1) {
    const saved = saveOrder(row, { ...copyA, receipt: "sent" }, checksVersion);
    row = saved.row;
    rowsChangedA = saved.rowsChanged;
  }
  if (step >= 2) {
    const saved = saveOrder(row, { ...copyB, plan: "active" }, checksVersion);
    row = saved.row;
    rowsChangedB = saved.rowsChanged;
  }
  if (step >= 3 && rowsChangedB === 0) {
    copyB = row;
    rowsChangedB = null;
  }
  if (step >= 4 && rowsChangedB === null) {
    const saved = saveOrder(row, { ...copyB, plan: "active" }, checksVersion);
    row = saved.row;
    rowsChangedB = saved.rowsChanged;
  }

  return {
    checksVersion,
    row,
    a: { readVersion: copyA.version, rowsChanged: rowsChangedA },
    b: { readVersion: copyB.version, rowsChanged: rowsChangedB },
    /** Step A was told its write succeeded, but the row no longer has it. */
    receiptLost: rowsChangedA === 1 && row.receipt === "pending",
    bothSaved: row.receipt === "sent" && row.plan === "active",
  };
}

export type RaceLane = ReturnType<typeof raceLane>;

export function raceSnapshot(input: number) {
  const step = boundStep(input, RACE_LAST_STEP);
  return {
    step,
    title: TITLES[step],
    lanes: [raceLane(step, false), raceLane(step, true)],
  };
}
