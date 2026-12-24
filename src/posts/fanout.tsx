import { useState } from "react";
import {
  gone,
  move,
  note,
  onPhone,
  over,
  Picture,
  place,
  px,
  record,
  request,
  Slider,
  tree,
  union,
  type Branch,
  type Scene,
} from "~/pieces";
import { size } from "~/pieces/tokens";

const most = { calls: 3, reads: 4 };
const count = (n: number, thing: string) =>
  `${n} ${thing}${n === 1 ? "" : "s"}`;

/** One request, the calls it leads to, and the reads that each call leads to. */
const spread =
  (calls: number, reads: number): Scene =>
  () => {
    const phone = onPhone();
    const [dot, apart] = phone ? [px(16), px(5)] : [px(20), px(14)];
    const node = (id: string, below: readonly Branch[] = []): Branch => ({
      node: request("", {
        id,
        w: dot,
        paint: below.length ? "record" : "follow",
      }),
      children: below,
      followed: true,
    });
    const times = <T,>(n: number, each: (i: number) => T) =>
      Array.from({ length: n }, (_, i) => each(i));
    const all = tree(
      node(
        "0",
        times(calls, (i) =>
          node(
            `${i}`.padStart(2, "c"),
            times(reads, (j) => node(`c${i} r${j}`)),
          ),
        ),
      ),
      { across: apart, down: 1.1 },
    );
    const widest = most.calls * most.reads * (dot + apart) - apart;
    const names = [
      count(1, "request"),
      phone ? count(calls, "call") : `${count(calls, "call")} to one service`,
      phone
        ? count(calls * reads, "read")
        : count(calls * reads, "database read"),
    ];
    const left = px(phone ? 74 : 156);
    const placed = place(all, left + widest / 2, all.mid[1]);
    return union(
      placed,
      ...names.map((name, i) =>
        move(
          note(name, i === 2 ? { paint: "follow" } : {}),
          0,
          placed.box[1] + dot / 2 + i * (dot + 1.1),
        ),
      ),
    );
  };
const spreads = Array.from({ length: most.calls }, (_, c) =>
  Array.from({ length: most.reads }, (_, r) => spread(c + 1, r + 1)),
);

export function Multiply() {
  const [calls, setCalls] = useState(3);
  const [reads, setReads] = useState(2);
  return (
    <Picture
      scene={spreads[calls - 1]![reads - 1]!}
      room={spreads.flat()}
      label={`One request makes ${count(calls, "call")} to the same service. Each call makes ${count(reads, "database read")}, so there are ${calls * reads} in all.`}
    >
      <Slider
        label="Calls for each request"
        value={calls}
        min={1}
        max={most.calls}
        onChange={setCalls}
      />
      <Slider
        label="Reads for each call"
        value={reads}
        min={1}
        max={most.reads}
        onChange={setReads}
      />
    </Picture>
  );
}

/** A hundred requests, of which one had to be made. */
const hundred =
  (fixed: boolean): Scene =>
  () => {
    const step = px(onPhone() ? 16 : 30);
    const needed = 47;
    const tray = size.board.h;
    return over(
      union(
        record("", {
          paint: "board",
          h: tray,
          r: size.board.r,
          x: step * 9.5,
          y: step * 2,
          w: step * 20.6,
          d: step * 5.6,
        }),
        ...Array.from({ length: 100 }, (_, i) =>
          request("", {
            id: `request ${i}`,
            w: step * 0.68,
            x: (i % 20) * step,
            y: Math.floor(i / 20) * step,
            z: tray,
            ...(fixed && i !== needed
              ? { ...gone, paint: "record" }
              : { h: 0.12, paint: i === needed ? "follow" : "record" }),
          }),
        ),
      ),
      note(
        fixed
          ? "1 of every 100 requests was needed"
          : "100 requests to the partner team",
      ),
      12,
    );
  };
const hundreds = [hundred(false), hundred(true)];
export const Needed = () => (
  <Picture
    scene={hundreds}
    label="A hundred requests to the partner team. Only one of them was needed."
  />
);
