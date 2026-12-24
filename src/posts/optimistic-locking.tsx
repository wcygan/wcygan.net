import { useState } from "react";
import {
  area,
  boxOf,
  gone,
  line,
  move,
  note,
  onPhone,
  over,
  Picture,
  px,
  row,
  sheet,
  Switch,
  ticket,
  touch,
  union,
  type Box,
  type Group,
  type Scene,
} from "~/pieces";

/** What an order holds, and the version it had when it was read or saved. */
interface Order {
  receipt?: boolean;
  plan?: boolean;
  version: number;
}
interface Moment {
  says: readonly [wide: string, phone: string];
  order: Order;
  /** What the second step wants to save. */
  second: Order;
  /** Whose save is on its way, or was refused. */
  saves?: "first" | "second" | "refused";
}

const first: Order = { receipt: true, version: 7 };
const stale: Order = { plan: true, version: 7 };
const read: Moment = {
  says: ["Both steps read the order", "Both steps read the order"],
  order: { version: 7 },
  second: stale,
};
const saved: Moment = {
  says: ["The first step saves", "The first step saves"],
  order: { receipt: true, version: 8 },
  second: stale,
  saves: "first",
};
const unchecked: readonly Moment[] = [
  read,
  saved,
  {
    says: [
      "The second save erases the receipt",
      "The second save erases the receipt",
    ],
    order: { plan: true, version: 9 },
    second: stale,
    saves: "second",
  },
];
const checked: readonly Moment[] = [
  read,
  saved,
  {
    says: [
      "The order is not at version 7 anymore",
      "The order is past version 7",
    ],
    order: { receipt: true, version: 8 },
    second: stale,
    saves: "refused",
  },
  {
    says: [
      "The second step reads the order again, and both changes are kept",
      "It reads again, and both are kept",
    ],
    order: { receipt: true, plan: true, version: 9 },
    second: { receipt: true, plan: true, version: 8 },
    saves: "second",
  },
];

const race =
  (now: Moment, versions: boolean): Scene =>
  () => {
    const phone = onPhone();
    /** An order is a tray with a place for the receipt and one for the plan. */
    const order = (name: string, title: string, has: Order): Group => {
      const inside = row(
        [
          sheet("", {
            id: `${name} receipt`,
            ...(has.receipt ? { paint: "follow" } : gone),
          }),
          ticket("", {
            id: `${name} plan`,
            w: 1,
            ...(has.plan ? { paint: "second" } : gone),
          }),
        ],
        { gap: 0.16 },
      );
      const tray = area(inside, { pad: 0.16 });
      const [x0, y0, x1, y1] = tray.box;
      const middle = (x0 + x1) / 2;
      return union(
        tray,
        move(note(title, { align: "middle" }), middle, y0 - px(16)),
        ...(versions
          ? [
              move(
                note(`version ${has.version}`, {
                  quiet: true,
                  align: "middle",
                }),
                middle,
                y1 + px(16),
              ),
            ]
          : []),
      );
    };
    const [one, store, two] = [
      order("one", phone ? "Step 1" : "Add the receipt", first),
      order("order", "The order", now.order),
      order("two", phone ? "Step 2" : "Activate the plan", now.second),
    ];
    const apart = px(phone ? 126 : 214);
    const trays = [one, store, two].map((g, i) =>
      move(g, i * apart - (g.box[0] + g.box[2]) / 2, 0),
    );
    const [a, b, c] = trays.map((g) => boxOf(g.items[0]!)) as [Box, Box, Box];
    const y = (b[1] + b[3]) / 2;
    const save = (from: number, to: number, paint: "follow" | "second") =>
      line(
        [
          [from, y],
          [to, y],
        ],
        { arrow: true, paint, dashed: now.saves === "refused" },
      );
    return over(
      union(
        ...trays,
        ...(now.saves
          ? [
              now.saves === "first"
                ? save(a[2] + touch(), b[0] - touch(), "follow")
                : save(c[0] - touch(), b[2] + touch(), "second"),
            ]
          : []),
      ),
      note(now.says[phone ? 1 : 0]),
      16,
    );
  };
const scenes = {
  unchecked: unchecked.map((now) => race(now, false)),
  checked: checked.map((now) => race(now, true)),
};

export function Race() {
  const [check, setCheck] = useState(false);
  return (
    <Picture
      scene={check ? scenes.checked : scenes.unchecked}
      room={[...scenes.unchecked, ...scenes.checked]}
      label={
        check
          ? "Two steps read version 7 of an order. The first saves its receipt as version 8, so the second one's save is refused. It reads the order again and saves both changes as version 9."
          : "Two steps read the same order. The first saves its receipt. The second saves the plan with the order as it first read it, which erases the receipt."
      }
    >
      <Switch label="Check the version" on={check} onChange={setCheck} />
    </Picture>
  );
}
