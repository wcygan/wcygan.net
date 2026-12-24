import { useState } from "react";
import {
  Button,
  grid,
  note,
  onPhone,
  Picture,
  request,
  row,
  type Scene,
} from "~/pieces";

/** How often each machine has counted, as far as one copy knows. */
type Copy = readonly [byA: number, byB: number];
type Copies = readonly [a: Copy, b: Copy];
const most = 5;
const paints = ["follow", "second"] as const;

const counters =
  (copies: Copies): Scene =>
  () => {
    const quiet = { quiet: true } as const;
    return grid(
      [
        [null, note("A counted", quiet), note("B counted", quiet), null],
        ...copies.map((copy, c) => [
          note(`Copy ${"AB"[c]}`),
          ...copy.map((count, who) =>
            row(
              Array.from({ length: most }, (_, i) =>
                request("", {
                  id: `${c} ${who} ${i}`,
                  paint: paints[who],
                  // Room for the ones that have not been counted.
                  opacity: i < count ? 1 : 0,
                }),
              ),
              { gap: 0.1 },
            ),
          ),
          note(String(copy[0] + copy[1]), { mono: true, weight: 600 }),
        ]),
      ],
      { gap: [onPhone() ? 0.5 : 0.8, 0.4] },
    );
  };

const start: Copies = [
  [3, 1],
  [2, 4],
];
const full: Copies = [
  [most, most],
  [most, most],
];
const room = [counters(full)];
const total = (copy: Copy) => copy[0] + copy[1];

export function Merge() {
  const [copies, setCopies] = useState(start);
  const [a, b] = copies;
  /** Keep the larger number in each place. */
  const merged: Copy = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  const agree = total(a) === total(merged) && total(b) === total(merged);
  return (
    <Picture
      scene={counters(copies)}
      room={room}
      label={`Copy A knows of ${a[0]} from A and ${a[1]} from B, so it says ${total(a)}. Copy B knows of ${b[0]} from A and ${b[1]} from B, so it says ${total(b)}.`}
    >
      {agree && total(merged) === most * 2 ? (
        <Button onClick={() => setCopies(start)}>Start again</Button>
      ) : (
        <>
          <Button onClick={() => setCopies([merged, merged])}>Merge</Button>
          <Button
            kind="other"
            disabled={a[0] === most}
            onClick={() => setCopies([[a[0] + 1, a[1]], b])}
          >
            Count at A
          </Button>
          <Button
            kind="other"
            disabled={b[1] === most}
            onClick={() => setCopies([a, [b[0], b[1] + 1]])}
          >
            Count at B
          </Button>
        </>
      )}
    </Picture>
  );
}
