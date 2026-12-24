import { useState } from "react";
import {
  bars,
  column,
  gone,
  link,
  move,
  note,
  onPhone,
  over,
  Picture,
  px,
  record,
  row,
  sheet,
  Switch,
  tree,
  union,
  type Group,
  type Scene,
} from "~/pieces";

const follow = { paint: "follow" } as const;
const people = "Liam Ava Noah Emma Oliver Mia Leo Isla Zoe".split(" ");
const wanted = "Zoe";
const table = people.map((name, i) => ({ name, text: `${i + 1} ${name}` }));
const names = people
  .map((name, i) => ({ name, text: `${name} ${i + 1}` }))
  .sort((a, b) => a.text.localeCompare(b.text));

interface Line {
  text: string;
  read?: boolean;
}
/** A page with rows on it. A row that is read lies on top of the page. */
function page(id: string, lines: readonly Line[], there = true): Group {
  const w = px(onPhone() ? 102 : 92);
  const [top, deep] = [px(16), px(25)];
  const paper = sheet("", {
    id,
    w,
    d: top + deep * lines.length + px(7),
    ...(there ? { paint: "board", h: 0.06 } : gone),
  });
  return union(
    paper,
    ...(there ? lines : []).map(({ text, read }, i) => {
      const y = paper.box[1] + top + deep * (i + 0.5);
      return read
        ? record(text, {
            id: `${id} ${text}`,
            y,
            z: 0.1,
            w: w - px(10),
            d: deep - px(1),
            r: 0.12,
            ...follow,
          })
        : move(note(text, { mono: true, align: "middle" }), 0, y);
    }),
  );
}

/** Three pages of rows below the page that says where to look. */
function index(
  id: string,
  title: string,
  rows: readonly { name: string; text: string }[],
  {
    read,
    found,
    there,
  }: { read: "one" | "all"; found?: boolean; there?: boolean },
): Group {
  const first = (n: number) => rows[n]!.text.split(" ")[0]!;
  const pages = tree(
    {
      node: page(id, [{ text: `${first(3)} ${first(6)}` }], there),
      children: [0, 1, 2].map((n) => ({
        node: page(
          `${id} ${n}`,
          rows.slice(n * 3, n * 3 + 3).map(({ name, text }) => ({
            text,
            read: read === "all" || name === wanted,
          })),
          there,
        ),
        followed: found && n === 2,
      })),
    },
    { across: px(8), down: 0.7 },
  );
  const [x0, y0] = pages.box;
  return union(
    // Nothing leads to pages that are not there.
    there
      ? pages
      : { ...pages, items: pages.items.filter((i) => i.kind !== "link") },
    move(note(title, { quiet: !there }), x0, y0 + px(9)),
  );
}

const search =
  (indexed: boolean): Scene =>
  () => {
    const phone = onPhone();
    const sorted = index(
      "names",
      indexed ? "Index on name" : "No index",
      names,
      {
        read: "one",
        found: indexed,
        there: indexed,
      },
    );
    const rows = index("rows", "Table, by ID", table, {
      read: indexed ? "one" : "all",
      found: indexed,
      there: true,
    });
    const both = phone
      ? column([sorted, rows], { gap: 0.9 })
      : row([sorted, rows], { gap: 1 });
    return over(
      union(
        both,
        ...(indexed
          ? [
              link(
                "names 2",
                "rows",
                phone
                  ? { ...follow, exit: "bottom", enter: "top" }
                  : // It turns between the two trees, not behind a page.
                    { ...follow, exit: "right", enter: "left", bend: 0.15 },
              ),
            ]
          : []),
      ),
      note(indexed ? "Reads 1 row" : "Reads all 9 rows"),
      18,
    );
  };
const scenes = [search(false), search(true)];

export function Search() {
  const [indexed, setIndexed] = useState(true);
  return (
    <Picture
      scene={scenes[Number(indexed)]!}
      room={scenes}
      label={
        indexed
          ? "The index on name leads to Zoe, who has ID 9. Looking up ID 9 in the table reads one row."
          : "Without an index on name, finding Zoe means reading all nine rows of the table."
      }
    >
      <Switch label="Index on name" on={indexed} onChange={setIndexed} />
    </Picture>
  );
}

const rowsRead: Scene = () =>
  bars(
    [
      { name: "No index", value: 1_000_000, text: "1,000,000" },
      { name: "Index on state", value: 20_087, text: "20,087" },
      { name: "Index on product", value: 886, text: "886" },
      { name: "Index on both", value: 24, text: "24", ...follow },
    ],
    { length: px(onPhone() ? 255 : 420) },
  );
export const RowsRead = () => (
  <Picture
    scene={rowsRead}
    label="Rows read to find the same 24 orders: 1,000,000 without an index, 20,087 with an index on state, 886 with an index on product, and 24 with an index on both."
  />
);
