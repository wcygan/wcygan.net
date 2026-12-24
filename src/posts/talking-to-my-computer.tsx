import {
  line,
  note,
  onPhone,
  Picture,
  place,
  px,
  record,
  touch,
  union,
  type Group,
  type Scene,
} from "~/pieces";

const even = (count: number) => Array<number>(count).fill(1);
/** How wide each key is, from the number row down to the space bar. */
const rows = [
  [...even(13), 1.5],
  [1.5, ...even(13)],
  [1.75, ...even(11), 1.75],
  [2.25, ...even(10), 2.25],
  [1, 1, 1, 1.25, 5, 1.25, 1],
];
/** The last key of the last row, where the arrows begin. */
const trigger = rows[4]!.length - 1;
const across = 14.5;

const keyboard: Scene = () => {
  const key = px(onPhone() ? 22.4 : 42);
  const gap = px(onPhone() ? 3 : 6);
  const cap = (x: number, y: number, w: number, d = 1, hot = false): Group =>
    record("", {
      x: (x + w / 2) * key,
      y: (y + d / 2) * key,
      w: w * key - gap,
      d: d * key - gap,
      r: key * 0.17,
      h: 0.12,
      z: 0.1,
      paint: hot ? "follow" : "record",
    });
  const keys = rows.flatMap((widths, y) => {
    let x = 0;
    return widths.map((w, i) => {
      x += w;
      return cap(x - w, y, w, 1, y === 4 && i === trigger);
    });
  });
  // The arrows are half as tall.
  const arrows = (
    [
      [11.5, 4.5],
      [12.5, 4],
      [12.5, 4.5],
      [13.5, 4.5],
    ] as const
  ).map(([x, y]) => cap(x, y, 1, 0.5));
  const margin = key * 0.22;
  const board = record("", {
    paint: "board",
    h: 0.1,
    x: (across * key) / 2,
    y: 2.5 * key,
    w: across * key + margin * 2,
    d: 5 * key + margin * 2,
    r: key * 0.17 + margin,
  });
  const at = 11 * key;
  const under = board.box[3];
  return union(
    board,
    ...keys,
    ...arrows,
    line(
      [
        [at, under + touch()],
        [at, under + px(20)],
      ],
      { paint: "follow" },
    ),
    place(note("Right Option", { align: "middle" }), at, under + px(33)),
  );
};
export const Keyboard = () => (
  <Picture
    scene={keyboard}
    label="A laptop's keyboard. One key is orange: Option, on the right of the space bar."
  />
);
