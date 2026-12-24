import { useState } from "react";
import {
  bracket,
  Choice,
  column,
  follow,
  gone,
  grid,
  list,
  machine,
  note,
  Picture,
  reach,
  row,
  union,
  type Scene,
} from "~/pieces";

interface Moment {
  /** Who has entry 4. */
  stored: string;
  leader?: string;
  /** A stopped, and nobody can reach its log. */
  crashed?: boolean;
  says: string;
}
const moment =
  ({ stored, leader, crashed, says }: Moment): Scene =>
  () =>
    column(
      [
        note(says),
        grid(
          ["A", "B", "C"].map((name) => {
            const down = crashed && name === "A";
            const out = down ? gone : {};
            return [
              machine(name, { id: name, ...out }),
              list([
                ...[1, 2, 3].map((n) => ({ text: String(n), ...out })),
                stored.includes(name)
                  ? down
                    ? { text: "4", ...gone }
                    : follow(4, { id: `4 at ${name}` })
                  : null,
              ]),
              note(down ? "crashed" : name === leader ? "leader" : " ", {
                quiet: down,
              }),
            ];
          }),
        ),
      ],
      { gap: 0.36 },
    );

const start: Moment = { stored: "A", leader: "A", says: "1 of 3 has entry 4" };
const crashes = {
  after: [
    start,
    { stored: "AB", leader: "A", says: "2 of 3 have it, so it is safe" },
    { stored: "AB", crashed: true, says: "The leader crashes" },
    {
      stored: "ABC",
      leader: "B",
      crashed: true,
      says: "B leads, and entry 4 is still there",
    },
  ],
  before: [
    start,
    { stored: "A", crashed: true, says: "The leader crashes" },
    {
      stored: "A",
      leader: "B",
      crashed: true,
      says: "B leads without entry 4",
    },
  ],
} as const satisfies Record<string, readonly Moment[]>;
const scenes = {
  after: crashes.after.map(moment),
  before: crashes.before.map(moment),
};
const room = [...scenes.after, ...scenes.before];

export function LeaderCrash() {
  const [when, setWhen] = useState<"after" | "before">("after");
  return (
    <Picture
      scene={scenes[when]}
      room={room}
      label={
        when === "after"
          ? "Two of three machines had stored entry 4 when the leader A crashed. B became the leader, and copied it to C."
          : "Only the leader A had stored entry 4 when it crashed. B became the leader without it."
      }
    >
      <Choice
        label="The leader crashes"
        value={when}
        options={[
          { value: "after", label: "After most have entry 4" },
          { value: "before", label: "Before most have it" },
        ]}
        onChange={setWhen}
      />
    </Picture>
  );
}

const overlap: Scene = () => {
  const five = row(
    ["A", "B", "C", "D", "E"].map((name) =>
      machine(name, {
        id: name,
        w: 1.36,
        ...(name === "C" ? { paint: "follow" } : {}),
      }),
    ),
    { gap: 0.26 },
  );
  const [first, last] = [reach(five, "A", "C"), reach(five, "C", "E")];
  return union(
    five,
    bracket(first[0], first[2], first[1] - 0.34, "stored the entry", {
      above: true,
    }),
    bracket(last[0], last[2], last[3] + 0.34, "elect the next leader"),
  );
};
export const Overlap = () => (
  <Picture
    scene={overlap}
    label="Five machines. A, B and C stored the entry, and C, D and E elect the next leader. C is in both groups."
  />
);
