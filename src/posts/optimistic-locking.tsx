import {
  ConcurrentWrites,
  type Field,
  type Race,
  type Update,
} from "~/pieces/sequence";

interface Order {
  receipt: string | null;
  plan: string | null;
  version: number;
}
const fields = ({ receipt, plan, version }: Order): Field[] => [
  {
    name: "receipt",
    value: receipt ?? "NULL",
    by: receipt ? "left" : undefined,
  },
  { name: "plan", value: plan ?? "NULL", by: plan ? "right" : undefined },
  { name: "version", value: String(version) },
];

function save(guarded: boolean): Race {
  const initial: Order = { receipt: null, plan: null, version: 7 };
  // Both steps read the same row. Each writes all its fields back.
  const receipt = { ...initial, receipt: "R-981" };
  const plan = { ...initial, plan: "active" };
  let stored = initial;
  const update = (order: Order): Pick<Update, "condition" | "row"> => {
    const condition = guarded ? `AND version = ${order.version}` : undefined;
    if (guarded && order.version !== stored.version) return { condition };
    stored = { ...order, version: stored.version + 1 };
    return { condition, row: fields(stored) };
  };
  const writes: Update[] = [
    {
      from: "left",
      action: "Save receipt",
      ...update(receipt),
      send: "Step 1 saves the order with receipt R-981.",
      result: "MySQL saves the receipt and increments the version to 8.",
    },
    {
      from: "right",
      action: "Activate plan",
      ...update(plan),
      send: "Step 2 read version 7. The database now holds version 8.",
      result: guarded
        ? "Version 7 doesn’t match 8. MySQL changes zero rows."
        : "Step 2 saves its old copy and erases the receipt.",
    },
  ];
  if (!writes[1]!.row)
    writes.push({
      from: "right",
      action: "Retry plan",
      reread: stored.version,
      ...update({ ...stored, plan: "active" }),
      send: "Step 2 reads version 8 with the receipt and retries its change.",
      result: "Version 8 matches. Version 9 has the receipt and the plan.",
    });
  return {
    initial: fields(initial),
    version: initial.version,
    read: "Read version 7",
    start: "Both steps read version 7 of order 42.",
    writes,
    end: guarded
      ? "Step 2 kept the receipt by retrying with version 8."
      : "The receipt is gone. Both writes reported success.",
    focus: "receipt",
  };
}

export function Race() {
  return (
    <ConcurrentWrites
      writers={{
        table: "orders",
        id: 42,
        actors: { left: ["Step 1", "Receipt"], right: ["Step 2", "Plan"] },
      }}
      label="Two steps save order 42. Checking the version prevents the second step from overwriting the receipt."
      raceOf={save}
      guarded
      action="Run both steps"
      guard="Check version"
    />
  );
}
