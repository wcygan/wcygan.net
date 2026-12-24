import {
  line,
  note,
  onPhone,
  over,
  person,
  Picture,
  place,
  px,
  ticket,
  touch,
  union,
  type Scene,
} from "~/pieces";

const claim: Scene = () => {
  const far = px(onPhone() ? 230 : 330);
  const apart = 2.3;
  const wanted = place(
    ticket("7", { w: 2.4, paint: "follow" }),
    far,
    apart / 2,
  );
  const right = wanted.box[0] - touch();
  const asks = (y: number, won: boolean) => {
    const who = place(person({ id: won ? "first" : "second" }), 0, y);
    const from = who.box[2] + touch();
    const lands = apart / 2 + (won ? -1 : 1) * 0.42;
    const turn = from + (right - from) * 0.72;
    return union(
      who,
      line(
        [
          [from, y],
          [turn, y],
          [turn, lands],
          [right, lands],
        ],
        { arrow: true, ...(won ? { paint: "follow" } : { dashed: true }) },
      ),
      place(
        note(won ? "true" : "false", { align: "middle", mono: true }),
        (from + turn) / 2,
        y - px(13),
      ),
    );
  };
  return over(
    union(wanted, asks(0, true), asks(apart, false)),
    note("Both claim ticket 7"),
    18,
  );
};
export const Claim = () => (
  <Picture
    scene={claim}
    label="Two people claim ticket 7. The first is told true and gets it. The second is told false."
  />
);
