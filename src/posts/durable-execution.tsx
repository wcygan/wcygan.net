import { useState } from "react";
import {
  coin,
  column,
  gone,
  line,
  link,
  machine,
  move,
  note,
  onPhone,
  over,
  Picture,
  place,
  px,
  reach,
  record,
  sidesAt,
  Switch,
  touch,
  union,
  type Box,
  type Group,
  type Scene,
} from "~/pieces";

const follow = { paint: "follow" } as const;
const steps = ["Charge the card", "Start the plan", "Send the receipt"];

interface Moment {
  says: string;
  /** How many steps are written down. */
  written: number;
  crashed?: boolean;
  /** What the second worker does. */
  second?: "reads" | "works";
}
const resume =
  ({ says, written, crashed, second }: Moment): Scene =>
  () => {
    const history = over(
      column(
        steps.map((step, i) =>
          record(
            { text: step, name: true },
            {
              id: `step ${i}`,
              w: px(162),
              d: px(38),
              h: 0.16,
              ...(i < written ? (i === 2 ? follow : {}) : gone),
            },
          ),
        ),
        { gap: 0.18 },
      ),
      note("Event History", { quiet: true }),
      10,
    );
    const [first, , last] = steps.map((_, i) => reach(history, `step ${i}`));
    const right = first![2];
    /** Each worker is level with the step it writes down. */
    const worker = (name: string, [, y0, , y1]: Box, crashed = false) =>
      place(
        machine(name, { id: name, ...(crashed ? gone : {}) }),
        right + 1.9,
        (y0 + y1) / 2,
      );
    const [one, two] = [worker("1", first!, crashed), worker("2", last!)];
    const writes = (g: Group, hot: boolean) =>
      line(
        [
          [g.box[0] - touch(), g.mid[1]],
          [right + touch(), g.mid[1]],
        ],
        { arrow: true, ...(hot ? follow : {}) },
      );
    return over(
      union(
        history,
        one,
        crashed
          ? move(
              note("crashed", { quiet: true }),
              one.box[2] + px(10),
              one.mid[1],
            )
          : writes(one, false),
        ...(second ? [two] : []),
        ...(second === "reads"
          ? [link("step 1", "2", { ...follow, exit: "right", enter: "top" })]
          : second
            ? [writes(two, true)]
            : []),
      ),
      note(says),
      16,
    );
  };
const resumed = (
  [
    { says: "A worker writes down each finished step", written: 1 },
    { says: "It crashes before the last one", written: 2, crashed: true },
    {
      says: "Another worker reads what is done",
      written: 2,
      crashed: true,
      second: "reads",
    },
    {
      says: "It only has to do the last step",
      written: 3,
      crashed: true,
      second: "works",
    },
  ] satisfies Moment[]
).map(resume);
export const Resume = () => (
  <Picture
    scene={resumed}
    label="Worker 1 finished two of three steps and crashed. Worker 2 read the Event History and did the last step."
  />
);

/** The card is charged, and the worker stops before that is written down. */
const charge =
  (keyed: boolean, retried: boolean): Scene =>
  () => {
    const phone = onPhone();
    const [near, far] = [0, px(phone ? 196 : 300)];
    const down = 1.6;
    const bank = place(machine("Payments", { w: px(108) }), far, down / 2);
    const worker = (name: string, y: number, crashed = false) =>
      place(machine(name, { id: name, ...(crashed ? gone : {}) }), near, y);
    /** Both requests arrive on the slanted left side of the hexagon. */
    const ask = (y: number, hot: boolean): Group => {
      const from = sidesAt(worker("", y), y)[1] + touch();
      const edge = sidesAt(bank, y)[0] - touch();
      return union(
        line(
          [
            [from, y],
            [edge, y],
          ],
          { arrow: true, ...(hot ? follow : {}) },
        ),
        place(
          note(keyed ? "$50, key 7" : "$50", { align: "middle", mono: true }),
          (from + edge) / 2,
          y - px(13),
        ),
      );
    };
    const paid = (y: number, again: boolean) =>
      place(
        coin({
          id: again ? "again" : "paid",
          ...(again ? (keyed ? gone : follow) : {}),
        }),
        bank.box[2] + 0.9,
        y,
      );
    return over(
      union(
        worker("1", 0, retried),
        bank,
        ask(0, false),
        paid(0, false),
        ...(retried
          ? [worker("2", down), ask(down, true), paid(down, true)]
          : []),
      ),
      note(
        !retried
          ? "The first worker charges the card"
          : keyed
            ? "Same key, so the card is charged once"
            : "The card is charged twice",
      ),
      16,
    );
  };
const charges = [false, true].map((keyed) => [
  charge(keyed, false),
  charge(keyed, true),
]);
export function Charge() {
  const [keyed, setKeyed] = useState(false);
  return (
    <Picture
      scene={charges[Number(keyed)]!}
      room={charges.flat()}
      label={
        keyed
          ? "Two workers send the same $50 charge with the same key, so the payment service charges the card once."
          : "Two workers send the same $50 charge, so the card is charged twice."
      }
    >
      <Switch label="Send a key" on={keyed} onChange={setKeyed} />
    </Picture>
  );
}
