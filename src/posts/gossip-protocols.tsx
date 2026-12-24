import { useState } from "react";
import {
  column,
  machine,
  note,
  onPhone,
  Picture,
  Slider,
  union,
  type Scene,
} from "~/pieces";
import { size } from "~/pieces/tokens";

const crowd = 36;
/** Who knows after each round, when everyone who knows tells one other machine. */
const rounds = ((): readonly ReadonlySet<number>[] => {
  // One run, and a typical one: nine rounds is what most runs of 36 take.
  let seed = 296;
  const other = (teller: number) => {
    seed = (seed * 16807) % 2147483647;
    return (teller + 1 + (seed % (crowd - 1))) % crowd;
  };
  const all = [new Set([14])];
  while (all.at(-1)!.size < crowd) {
    const know = all.at(-1)!;
    all.push(new Set([...know, ...[...know].map(other)]));
  }
  return all;
})();
const told = (round: number) =>
  `${rounds[round]!.size} of ${crowd} machines know`;

const after =
  (round: number): Scene =>
  () => {
    const across = onPhone() ? 6 : 9;
    const deep = size.machine.d / size.machine.w;
    const gap = 0.13;
    const machines = Array.from({ length: crowd }, (_, i) => {
      const x = i % across;
      return machine("", {
        id: `m${i}`,
        w: 1,
        h: 0.3,
        x: x * (0.75 + gap * deep),
        y: (Math.floor(i / across) + (x % 2) / 2) * (deep + gap),
        ...(rounds[round]!.has(i) ? { paint: "follow" } : {}),
      });
    });
    return column([note(told(round)), union(...machines)], { gap: 0.36 });
  };
const scenes = rounds.map((_, round) => after(round));

export function Rounds() {
  const [round, setRound] = useState(3);
  return (
    <Picture
      scene={scenes[round]!}
      room={scenes}
      label={`${round ? `After round ${round}` : "Before the first round"}, ${told(round)}.`}
    >
      <Slider
        label="Rounds of gossip"
        value={round}
        min={0}
        max={rounds.length - 1}
        onChange={setRound}
      />
    </Picture>
  );
}
