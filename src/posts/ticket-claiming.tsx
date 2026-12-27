import {
  ConcurrentWrites,
  type Field,
  type Race,
  type Update,
} from "~/pieces/sequence";

function claim(guarded: boolean): Race {
  let owner: string | null = null;
  const fields = (by?: Field["by"]): Field[] => [
    { name: "owner", value: owner ?? "NULL", by },
  ];
  const initial = fields();

  function write(from: Update["from"], client: string): Update {
    // With two statements both servers already saw NULL. With one statement
    // the database checks the current owner when each update gets the row.
    const changed = !guarded || owner === null;
    if (changed) owner = client;
    const first = from === "left";
    return {
      from,
      action: `Set ${client}`,
      condition: guarded ? "owner IS NULL" : undefined,
      row: changed ? fields(from) : undefined,
      reply: String(changed),
      send: first
        ? "Server 1 tries to claim the ticket for client‑42."
        : guarded
          ? "Server 2 can write only if the ticket is still free."
          : "Server 2 saw a free ticket before server 1 wrote.",
      result: first
        ? "Server 1 changed one row and returns true."
        : changed
          ? "Server 2 replaces the owner and also returns true."
          : "The ticket has an owner. Server 2 changes no rows.",
    };
  }
  return {
    initial,
    read: guarded ? undefined : "Read NULL",
    start: guarded
      ? "Each server checks the owner in its UPDATE."
      : "Both servers see ticket 7 without an owner.",
    writes: [write("left", "client-42"), write("right", "client-17")],
    end: guarded
      ? "Only client‑42 gets the ticket. Server 2 returns false."
      : "Both clients got true, but only client‑17 owns ticket 7.",
    focus: "owner",
  };
}

export function TwoClaims() {
  return (
    <ConcurrentWrites
      writers={{
        table: "tickets",
        id: 7,
        actors: {
          left: ["Server 1", "client-42"],
          right: ["Server 2", "client-17"],
        },
      }}
      label="Two servers claim ticket 7. Only the first claim succeeds if the database checks the owner as it writes."
      raceOf={claim}
      guarded={false}
      action="Claim twice"
      guard="One statement"
    />
  );
}
