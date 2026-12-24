import { useState } from "react";
import {
  Choice,
  database,
  gone,
  link,
  lock,
  machine,
  move,
  note,
  Picture,
  place,
  px,
  reach,
  record,
  row,
  speech,
  union,
  type Group,
  type PieceOptions,
  type Scene,
} from "~/pieces";

type Ending = "commit" | "abort" | "silence";
type Step = "ask" | "vote" | "end";
const sides = ["A", "B"] as const;
const before = { A: "$800", B: "$300" };
const after = { A: "$750", B: "$350" };

const yes = { paint: "follow" } as const;
const no = { paint: "second" } as const;
const down = { exit: "bottom", enter: "top", bend: 0.24 } as const;
const up = { exit: "top", enter: "bottom", bend: 0.76 } as const;

const step =
  (at: Step, ending: Ending): Scene =>
  () => {
    const votes = { A: "Yes", B: ending === "abort" ? "No" : "Yes" };
    const paint = { A: yes, B: ending === "abort" ? no : yes };
    const stopped = at === "end" && ending === "silence";
    const saved = at === "end" && ending === "commit";
    const both = row(
      sides.map((name) => {
        const held = at === "vote" ? votes[name] === "Yes" : stopped;
        return row(
          [
            database(name, { id: name }),
            record(saved ? after[name] : before[name], {
              id: `${name} has`,
              ...(saved ? yes : {}),
            }),
            lock({
              id: `${name} lock`,
              opacity: held ? 1 : 0,
              ...(stopped ? yes : {}),
            }),
          ],
          { gap: 0.3 },
        );
      }),
      { gap: 0.8 },
    );
    const [a, b] = [reach(both, "A"), reach(both, "B")];
    const middle = (a[0] + b[2]) / 2;
    const head = place(
      machine("", { id: "head", ...(stopped ? gone : {}) }),
      middle,
      a[1] - 2.55,
    );
    const all = union(both, head);
    const beside = (text: Group, x: number) =>
      move(text, x - text.box[0], head.mid[1]);
    /** Words from one of them, up and to the right of whoever speaks. */
    const says = (id: string, text: string, more: PieceOptions = {}) => {
      const [x0, y0, x1, y1] = reach(all, id);
      const bubble = speech(text, more);
      const [right, high] = id === "head" ? [0.66, 0.4] : [0.28, 0.63];
      return move(
        bubble,
        (x0 + x1) / 2 + right - bubble.box[0],
        (y0 + y1) / 2 - high - bubble.box[3],
      );
    };
    const name = note("Coordinator");
    return union(
      all,
      beside(name, head.box[0] - px(12) - (name.box[2] - name.box[0])),
      ...(stopped
        ? [beside(note("no answer", { quiet: true }), head.box[2] + px(12))]
        : []),
      ...sides.map((side) =>
        at === "vote"
          ? link(side, "head", { ...up, ...paint[side] })
          : link("head", side, {
              ...down,
              ...(stopped ? { dashed: true } : {}),
              ...(at === "end" && !stopped ? paint.B : {}),
            }),
      ),
      ...(at === "ask" ? [says("head", "Can you commit?")] : []),
      ...(at === "vote"
        ? sides.map((side) => says(side, votes[side], paint[side]))
        : []),
      ...(at === "end" && !stopped
        ? [says("head", saved ? "Commit" : "Abort", paint.B)]
        : []),
    );
  };

const endings: Readonly<Record<Ending, readonly Scene[]>> = {
  commit: [
    step("ask", "commit"),
    step("vote", "commit"),
    step("end", "commit"),
  ],
  abort: [step("ask", "abort"), step("vote", "abort"), step("end", "abort")],
  silence: [
    step("ask", "silence"),
    step("vote", "silence"),
    step("end", "silence"),
  ],
};
const room = Object.values(endings).flat();
const labels: Readonly<Record<Ending, string>> = {
  commit:
    "Both databases said yes, so the coordinator told them to commit. A went from $800 to $750, and B from $300 to $350.",
  abort:
    "B said no, so the coordinator told both to abort. A still has $800, and B still has $300.",
  silence:
    "Both said yes, and then the coordinator stopped. Neither may decide alone, so both wait with their rows locked.",
};

export function TwoPhases() {
  const [ending, setEnding] = useState<Ending>("commit");
  return (
    <Picture scene={endings[ending]} room={room} label={labels[ending]}>
      <Choice
        label="What happens"
        value={ending}
        options={[
          { value: "commit", label: "Both say yes" },
          { value: "abort", label: "One says no" },
          { value: "silence", label: "The coordinator stops" },
        ]}
        onChange={setEnding}
      />
    </Picture>
  );
}
