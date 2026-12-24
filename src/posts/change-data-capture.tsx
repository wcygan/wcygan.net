import { useState } from "react";
import {
  Button,
  link,
  list,
  move,
  note,
  onPhone,
  over,
  Picture,
  place,
  px,
  reach,
  request,
  union,
  type Scene,
} from "~/pieces";

/** The change each reader has reached, before and after the last update. */
const first = 7;
const more = 2;
interface Now {
  written: number;
  search: number;
  cache: number;
}
const stream =
  ({ written, search, cache }: Now): Scene =>
  () => {
    const phone = onPhone();
    const seen = phone ? 7 : first + more;
    // On a phone, the oldest have scrolled away.
    const from = phone ? more : 0;
    const changes = list(
      Array.from({ length: seen }, (_, i) => {
        const n = from + i + 1;
        return {
          id: `change ${n}`,
          text: n <= written ? String(n) : "",
          ...(n <= written ? {} : { missing: true, h: 0 }),
        };
      }),
    );
    const reader = (name: string, at: number, paint: "follow" | "second") => {
      const [x0, , x1, y1] = reach(changes, `change ${at}`);
      const x =
        (x0 + x1) / 2 +
        (search === cache ? (paint === "follow" ? -0.24 : 0.24) : 0);
      const y = y1 + 0.95;
      return union(
        place(request("", { paint, id: name, w: 0.4 }), x, y),
        move(
          note(name, {
            align:
              search === cache
                ? paint === "follow"
                  ? "end"
                  : "start"
                : "middle",
          }),
          x + (search === cache ? (paint === "follow" ? 0.2 : -0.2) : 0),
          y + px(23),
        ),
        link(name, `change ${at}`, {
          paint,
          exit: "top",
          enter: "bottom",
          ...(search === cache
            ? { aside: paint === "follow" ? -0.24 : 0.24 }
            : {}),
        }),
      );
    };
    return union(
      over(changes, note("Changes, oldest first", { quiet: true })),
      reader("Search", search, "follow"),
      reader("Cache", cache, "second"),
    );
  };
const start: Now = { written: first, search: 5, cache: 7 };
const scenes = {
  start: [stream(start)],
  after: [
    stream({ written: first + more, search: 5, cache: 7 }),
    stream({ written: first + more, search: 7, cache: 9 }),
  ],
};

export function Readers() {
  const [after, setAfter] = useState(false);
  return (
    <Picture
      scene={after ? scenes.after : scenes.start}
      room={[...scenes.start, ...scenes.after]}
      label={
        after
          ? "Two new changes were added at the end of the list. The cache has read both, and search has reached change 7."
          : "A list of seven changes. Search has read up to change 5, and the cache has read all seven."
      }
    >
      {after ? (
        <Button kind="other" onClick={() => setAfter(false)}>
          Start again
        </Button>
      ) : (
        <Button onClick={() => setAfter(true)}>Change two rows</Button>
      )}
    </Picture>
  );
}
