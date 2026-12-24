import { useState } from "react";
import {
  Choice,
  line,
  move,
  note,
  onPhone,
  Picture,
  px,
  request,
  touch,
  union,
  type Point,
  type Scene,
} from "~/pieces";

const hot = { paint: "follow" } as const;

/**
 * Drawn by hand, so that each search is closest to the sentences that mean the
 * same. Places are in pixels, measured from the search.
 */
const topics = [
  {
    search: "a purring pet",
    wide: [112, 40],
    narrow: [104, 40],
    sentences: [
      ["a sleeping cat", -14, -29],
      ["a playful kitten", 32, 25],
      ["a tiny puppy", -26, 56],
    ],
  },
  {
    search: "a warm drink",
    wide: [306, 158],
    narrow: [104, 296],
    sentences: [
      ["a cup of tea", 18, -27],
      ["hot chocolate", 32, 26],
      ["a milky latte", -24, 55],
    ],
  },
  {
    search: "a ride to work",
    wide: [500, 58],
    narrow: [192, 168],
    sentences: [
      ["the morning train", -18, -27],
      ["a bus downtown", 25, 29],
      ["a taxi across town", -10, 57],
    ],
  },
] as const;

const near =
  (asked: number): Scene =>
  () => {
    const [phone, dot] = [onPhone(), px(14)];
    /** From the edge of one dot to the edge of another. */
    const join = (a: Point, b: Point) => {
      const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [x, y] = [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
      const clear = dot / 2 + touch();
      return line(
        [
          [a[0] + x * clear, a[1] + y * clear],
          [b[0] - x * clear, b[1] - y * clear],
        ],
        hot,
      );
    };
    // It starts level with the first name, whatever the reader searches for.
    const first = topics[0];
    const [left] = (phone ? first.narrow : first.wide).map(px) as [
      number,
      number,
    ];
    const start = move(
      note(first.search, { align: "end" }),
      left - dot / 2 - px(7),
      0,
    ).box[0];
    return union(
      move(
        note(`The closest is “${topics[asked]!.sentences[0][0]}”`),
        start,
        -px(28),
      ),
      ...topics.flatMap(({ search, wide, narrow, sentences }, i) => {
        const [left, top] = phone ? narrow : wide;
        const [x, y] = [px(left), px(top)];
        return [
          ...sentences.flatMap(([says, dx, dy]) => {
            const at = [x + px(dx), y + px(dy)] as const;
            return [
              ...(i === asked ? [join([x, y], at)] : []),
              request("", {
                id: says,
                paint: "record",
                w: dot,
                x: at[0],
                y: at[1],
              }),
              move(note(says), at[0] + dot / 2 + px(7), at[1]),
            ];
          }),
          ...(i === asked
            ? [
                request("", { id: "search", w: dot, x, y }),
                move(
                  note(search, { ...hot, align: "end" }),
                  x - dot / 2 - px(7),
                  y,
                ),
              ]
            : []),
        ];
      }),
    );
  };
const maps = topics.map((_, i) => near(i));

export function Near() {
  const [asked, setAsked] = useState(0);
  const { search, sentences } = topics[asked]!;
  return (
    <Picture
      scene={maps[asked]!}
      room={maps}
      label={`A map of nine sentences in three groups: pets, drinks and ways to get around. The search “${search}” lands among ${sentences.map(([says]) => `“${says}”`).join(", ")}.`}
    >
      <Choice
        label="Search for"
        value={asked}
        options={topics.map((topic, value) => ({ value, label: topic.search }))}
        onChange={setAsked}
      />
    </Picture>
  );
}
