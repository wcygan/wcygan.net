import { bars, Button, onPhone, Picture, px, type Scene } from "~/pieces";
import { Check } from "~/pieces/screen";
import { Flows } from "~/pieces/systems";
import {
  close,
  Ground,
  middle,
  more,
  fallOf,
  prompt,
  rect,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
} from "~/pieces/server";

const sorted = (
  "Ada Amy Ana Ava Ben Bob Cal Dan Dev Eli Ella Emma Eva Finn Gia Hugo " +
  "Ian Ida Ira Isla Ivan Jack Jane Joe John Josh Kai Kim Lea Leo Lily Luke " +
  "Max Mia Nina Noah Nora Omar Otto Pia Rosa Ruby Sam Tim Tom Uma Wes Zoe"
).split(" ");
const cities = "Oslo Rome Lima Bonn Cork Kyiv Nice Pisa Riga Bern Lyon Graz";
/** The rows by ID, which says nothing about the name. */
const people = sorted.map((_, i) => ({
  id: i + 1,
  name: sorted[(i * 17 + 3) % sorted.length]!,
  city: cities.split(" ")[(i * 5 + 4) % 12]!,
}));
const wanted = people.find(({ name }) => name === "Zoe")!;

const perPage = 3;
/** The pages of the table, from 0. */
const pages = Array.from({ length: people.length / perPage }, (_, n) =>
  people.slice(n * perPage, (n + 1) * perPage),
);
const home = pages.findIndex((rows) => rows.includes(wanted));
/** An entry of the index has only a name and an ID, so more of them fit. */
const leaves = [0, 1, 2].map((n) => {
  const names = sorted.slice(n * 16, (n + 1) * 16);
  return {
    range: `${names[0]![0]}–${names.at(-1)![0]}`,
    entries: names.map(
      (name) => `${name} ${people.find((one) => one.name === name)!.id}`,
    ),
  };
});
/** Every page of the table, and the one at its top. */
const everything = pages.length + 1;

type Page = "index top" | "table top" | `leaf ${number}` | `page ${number}`;
type Place =
  | "sql"
  | "index"
  | "index top"
  | "range"
  | "leaf 2"
  | "table"
  | "root"
  | "key"
  | "opened"
  | "with"
  | "without";
interface State extends Live<Place> {
  /** How many pages of the index there are below its top. */
  indexed: number;
  /** Progress down the name index, across to the primary key, then down the table. */
  trace: number;
  /** What this query has read. */
  read: readonly Page[];
  /** The page of the table whose rows are shown, and if they were checked. */
  opened: number | null;
  checked: boolean;
  /** Pages read by the last query of each kind. */
  with: number | null;
  without: number | null;
  /** The index can't be changed while it is. */
  changing: boolean;
}
const answer = [`${wanted.id}  ${wanted.name}  ${wanted.city}`, "1 row in set"];
const select = ["SELECT * FROM people", "WHERE name = 'Zoe';"] as const;
const fresh: State = {
  lines: [prompt],
  flights: [],
  busy: false,
  focus: null,
  says: "There are 48 people in the table, and no index on their names.",
  indexed: 0,
  trace: 0,
  read: [],
  opened: null,
  checked: false,
  with: null,
  without: null,
  changing: false,
};
/** What there is to see before anything moves. */
const both: State = {
  ...fresh,
  lines: [prompt + select[0], more + select[1], ...answer, prompt],
  focus: "with",
  says: `With the index, MySQL reads 4 pages. Without it, all ${everything}.`,
  indexed: leaves.length,
  trace: 3,
  read: ["index top", "leaf 2", "table top", `page ${home}`],
  opened: home,
  checked: true,
  with: 4,
  without: everything,
};

function useDatabase() {
  const { state, now, set, run, stop } = useServer<Place, State>(both);

  const find = () =>
    run(async ({ type, print, over, look, pause }) => {
      const kind = now.current.indexed ? "with" : "without";
      set({
        ...fresh,
        busy: true,
        indexed: now.current.indexed,
        with: now.current.with,
        without: now.current.without,
        [kind]: null,
      });
      const read = (page: Page) =>
        set({
          read: [...now.current.read, page],
          [kind]: (now.current[kind] ?? 0) + 1,
        });
      const open = (page: number) => {
        read(`page ${page}`);
        set({ opened: page, checked: false });
      };

      const trace = async (from: number, ms: number) => {
        set({ focus: null });
        await over(ms, (t) => set({ trace: from + t }));
      };
      await look("sql", "The query asks for everyone named Zoe.", 700);
      await type(select[0]);
      print(more);
      await type(select[1], more);

      if (kind === "with") {
        read("index top");
        await look(
          "index top",
          "The first page divides the names into three ranges.",
          2100,
        );
        await look("range", "Zoe falls in the last range.", 1500);
        await trace(0, 800);
        read("leaf 2");
        await look(
          "leaf 2",
          "The names on this page are in alphabetical order.",
          2000,
        );
        set({ checked: true });
        await look("leaf 2", `Zoe’s entry gives her ID, ${wanted.id}.`, 1900);
        set({ says: "MySQL uses that ID to find her city in the table." });
        await trace(1, 1450);
        read("table top");
        await look(
          "key",
          `ID ${wanted.id} is on the page that starts at ${pages[home]![0]!.id}.`,
          2300,
        );
        await trace(2, 720);
        open(home);
        await look("opened", "MySQL opens that page.", 1450);
        set({ checked: true });
        await look("opened", "Zoe lives in Oslo.", 1900);
        print(...answer, prompt);
        const { without } = now.current;
        await look(
          "with",
          without
            ? `MySQL read 4 pages this time, instead of ${without}.`
            : "MySQL read two pages in each tree.",
          0,
        );
        return;
      }

      await look(
        "table",
        "The table is in ID order. Zoe could be on any page.",
        2250,
      );
      read("table top");
      await look(
        "root",
        "The top page lists the first ID on each page below it.",
        2300,
      );
      for (let page = 0; page < pages.length; page++) {
        open(page);
        if (page === 0)
          await look(
            "opened",
            "MySQL checks the three names on the first page.",
            1850,
          );
        if (page === 2) set({ says: "It goes on, one page at a time." });
        if (page === home + 1)
          set({ says: "MySQL checks every remaining name." });
        set({ focus: page < 2 || page === home ? "opened" : null });
        await pause(page < 2 || page === home ? 650 : 420);
        set({ checked: true });
        if (page === 0) await look("opened", "Zoe isn’t here.", 1350);
        else if (page === 1)
          await look("opened", "She isn’t on the second page either.", 1700);
        else if (page === home) {
          await look("opened", `Here’s Zoe, with ID ${wanted.id}.`, 1800);
          await look(
            "opened",
            "There could be another Zoe on the next page.",
            2350,
          );
          set({ focus: null });
          await pause(280);
        } else await pause(290);
      }
      print(...answer, prompt);
      await look(
        "without",
        `MySQL read all ${everything} pages to find one row.`,
        0,
      );
    });

  const change = () => {
    const { busy, indexed } = now.current;
    return run(async ({ type, print, look }) => {
      set({
        ...fresh,
        busy: true,
        indexed,
        changing: true,
        // A query that was stopped has not read everything.
        with: busy && indexed ? null : now.current.with,
        without: busy && !indexed ? null : now.current.without,
      });
      if (indexed) {
        await look("sql", "Drop the index on name.", 500);
        await type("DROP INDEX by_name ON people;");
        set({ indexed: 0 });
        print("Query OK, 0 rows affected", prompt);
        await look("table", "Only the table in ID order remains.", 0);
      } else {
        await look("sql", "MySQL builds a second tree, sorted by name.", 700);
        await type("CREATE INDEX by_name");
        print(more);
        await type("ON people (name);", more);
        for (let n = 1; n <= leaves.length; n += 1) {
          set({ indexed: n });
          await look("index", "It pairs each name with an ID.", 800);
        }
        print("Query OK, 0 rows affected", prompt);
        await look(
          "index top",
          "The top page points to each range of names.",
          0,
        );
      }
      set({ changing: false });
    });
  };

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, find, change, again, play: () => void find(), stop };
}

interface Layout {
  width: number;
  height: number;
  index: Box;
  /** The first range at the top of the index. The others are beside it. */
  range: Box;
  /** Its first page, and the space from one to the next. */
  leaf: Box & { step: number };
  /** The entries that a page shows, and how many fit beside each other. */
  entries: { ends: readonly [first: number, last: number]; across: number };
  table: Box;
  /** The first ID at the top of the table, and the page below it. */
  columns: readonly (number | null)[];
  key: Box;
  page: Box;
  opened: Box;
  /** Where the pages are counted: the names, the first square and its step. */
  counts: { x: number; y: number; square: number; step: number; down: number };
}
const wide: Layout = {
  width: 644,
  height: 426,
  index: { x: 0, y: 0, w: 644, h: 144 },
  range: { x: 226, y: 12, w: 64, h: 25 },
  leaf: { x: 10, y: 73, w: 202, h: 61, step: 211 },
  entries: { ends: [4, 4], across: 3 },
  table: { x: 0, y: 168, w: 644, h: 192 },
  columns: pages.map((_, i) => i),
  key: { x: 10, y: 199, w: 39, h: 24 },
  page: { x: 12, y: 242, w: 35, h: 28 },
  opened: { x: 238, y: 285, w: 168, h: 64 },
  counts: { x: 12, y: 382, square: 15, step: 19, down: 28 },
};
const narrow: Layout = {
  width: 342,
  height: 430,
  index: { x: 0, y: 0, w: 342, h: 162 },
  range: { x: 96, y: 31, w: 50, h: 24 },
  leaf: { x: 11, y: 74, w: 104, h: 78, step: 108 },
  entries: { ends: [1, 2], across: 1 },
  table: { x: 0, y: 186, w: 342, h: 178 },
  columns: [0, 1, null, 8, 9, 10, null, 15],
  key: { x: 11, y: 215, w: 40, h: 24 },
  page: { x: 14, y: 256, w: 34, h: 28 },
  opened: { x: 93, y: 295, w: 156, h: 60 },
  counts: { x: 12, y: 385, square: 9, step: 11, down: 27 },
};
const beside = ({ step, ...box }: Box & { step: number }, n: number): Box => ({
  ...box,
  x: box.x + n * step,
});
const rangeOf = ({ range }: Layout, n: number) =>
  beside({ ...range, step: range.w }, n);
const leafOf = ({ leaf }: Layout, n: number) => beside(leaf, n);
/** The first and the last entries of a page. */
function shownOf({ entries }: Layout, n: number) {
  const [first, last] = entries.ends;
  const all = leaves[n]!.entries;
  return [...all.slice(0, first), "⋯", ...all.slice(-last)];
}
/** Where the entry `i` of those that a page shows is. */
function entryOf(l: Layout, n: number, i: number): Box {
  const { x, y, w } = leafOf(l, n);
  const { across } = l.entries;
  const step = (w - 10) / across;
  return {
    x: x + 5 + (i % across) * step,
    y: y + 5 + Math.floor(i / across) * 17,
    w: step,
    h: 17,
  };
}
/** The rows of the page that is open. */
const rowOf = ({ x, y, w, h }: Box, i: number): Box => ({
  x: x + 3,
  y: y + h / 2 - 26 + i * 17.5,
  w: w - 6,
  h: 17,
});
const lastShown = (l: Layout) => l.entries.ends[0] + l.entries.ends[1];

/** A line of text on a page. */
function Entry({
  box,
  hot = false,
  dim = false,
  children,
}: {
  box: Box;
  hot?: boolean;
  dim?: boolean;
  children: string;
}) {
  return (
    <g
      className="entry"
      data-hot={hot || undefined}
      data-dim={dim || undefined}
    >
      <rect {...rect(box)} rx={2} />
      <text x={box.x + 5} y={box.y + 13} xmlSpace="preserve">
        {children}
      </text>
    </g>
  );
}
/** One page of the table, or a key at the top of a tree. */
function PageBox({
  box,
  hot,
  read,
  children,
}: {
  box: Box;
  hot?: boolean;
  read?: boolean;
  children?: string;
}) {
  return (
    <g
      className="index-page"
      data-hot={hot || undefined}
      data-read={read || undefined}
    >
      <rect {...rect(box)} rx={3} />
      {children && (
        <text x={middle(box)} y={box.y + box.h / 2 + 4}>
          {children}
        </text>
      )}
    </g>
  );
}

/** A page holds the same three rows in the full scan and the lookup. */
function Records({
  l,
  n,
  state,
  box,
  compact = false,
}: {
  l: Layout;
  n: number;
  state: State;
  box: Box;
  compact?: boolean;
}) {
  const { opened, checked } = state;
  const read = opened !== null && (opened > n || (opened === n && checked));
  const showCity = !compact || l.width > 342;
  return (
    <g>
      <PageBox box={box} read={read && compact} />
      {pages[n]!.map((row, i) => {
        const hot = read && row === wanted;
        const at = rowOf(box, i);
        return (
          <g key={row.id}>
            <Entry
              box={at}
              hot={hot}
              dim={read && !hot}
            >{`${String(row.id).padStart(2)} ${showCity ? row.name.padEnd(4) + " " + row.city : row.name}`}</Entry>
            {hot && <Check x={at.x + at.w - 9} y={at.y + 9} />}
          </g>
        );
      })}
    </g>
  );
}

/** Without a name index, there is room to see every row of every page. */
function Scan({ l, state }: { l: Layout; state: State }) {
  const { width, table } = l;
  const all = { x: 0, y: 0, w: width, h: table.y + table.h };
  const root = { x: 12, y: 33, w: width - 24, h: 25 };
  const gap = 8;
  const w = (root.w - gap * 3) / 4;
  const top = 70;
  const h = (all.h - top - 12 - 3 * gap) / 4;
  const positions = pages.map((_, n) => ({
    x: root.x + (n % 4) * (w + gap),
    y: top + Math.floor(n / 4) * (h + gap),
    w,
    h,
  }));
  const first = pages.map((rows) => rows[0]!.id);
  const keys =
    width === 342 ? [...first.slice(0, 4), "⋯", ...first.slice(-3)] : first;
  const { focus, opened } = state;
  return (
    <>
      <Ground box={all} name="Table, sorted by ID" note="No index on name" />
      <PageBox
        box={root}
        read={state.read.includes("table top")}
      >{`First IDs    ${keys.join("  ")}`}</PageBox>
      {positions.map((box, n) => (
        <Records key={n} {...{ l, n, state, box }} compact />
      ))}
      <Spots
        focus={focus === "opened" ? `page ${opened}` : focus}
        boxes={{
          table: close(all),
          root: close(root),
          ...Object.fromEntries(
            positions.map((box, n) => [`page ${n}`, close(box)]),
          ),
        }}
      />
    </>
  );
}

const edge = (box: Box) => [middle(box), box.y + box.h] as const;
const down = (from: Box, to: Box) => fallOf(edge(from), [middle(to), to.y]);

function Lookup({ l, state }: { l: Layout; state: State }) {
  const { focus, indexed, read, opened, checked, trace } = state;
  const built = indexed === leaves.length;
  const entry = entryOf(l, 2, lastShown(l));
  const leaf = leafOf(l, 2);

  const shown = l.columns;
  const keyAt = (i: number) => beside({ ...l.key, step: l.key.w }, i);
  const pageAt = (i: number) => beside({ ...l.page, step: l.key.w }, i);
  const start = shown.indexOf(home);
  const key = keyAt(start);
  const page = pageAt(start);
  const part = (n: number) => Math.max(0, Math.min(1, trace - n));
  const range = rangeOf(l, 2);
  return (
    <>
      <Ground box={l.index} name="Index on name" />
      <Ground box={l.table} name="Table, sorted by ID" />
      <Flows
        lines={[
          ...(built
            ? leaves.map((_, i) => ({
                points: down(rangeOf(l, i), leafOf(l, i)),
                lit: i === 2 ? part(0) : 0,
              }))
            : []),
          ...(trace > 1
            ? [
                {
                  points: fallOf(
                    [entry.x + 30, leaf.y + leaf.h],
                    [middle(key), key.y],
                    6,
                  ),
                  lit: part(1),
                },
              ]
            : []),
          ...shown.flatMap((n, i) =>
            n === null
              ? []
              : [
                  {
                    points: down(keyAt(i), pageAt(i)),
                    lit: n === home ? part(2) : 0,
                  },
                ],
          ),
        ]}
      />
      {built &&
        leaves.map(({ range }, n) => (
          <PageBox
            key={range}
            box={rangeOf(l, n)}
            hot={n === 2 && (focus === "range" || trace > 0)}
          >
            {range}
          </PageBox>
        ))}
      {leaves.slice(0, indexed).map(({ range }, n) => (
        <g key={range}>
          <PageBox box={leafOf(l, n)} read={read.includes(`leaf ${n}`)} />
          {shownOf(l, n).map((text, i) => (
            <Entry
              key={text}
              box={entryOf(l, n, i)}
              hot={n === 2 && i === lastShown(l) && (trace > 1 || checked)}
            >
              {text}
            </Entry>
          ))}
        </g>
      ))}
      {shown.map((n, i) => {
        const key = keyAt(i),
          box = pageAt(i);
        if (n === null)
          return (
            <text
              key={i}
              className="role"
              textAnchor="middle"
              x={middle(key)}
              y={key.y + key.h / 2 + 4}
            >
              ⋯
            </text>
          );
        const rows = pages[n]!;
        return (
          <g key={i}>
            <PageBox box={key} hot={n === home && trace >= 2}>
              {String(rows[0]!.id)}
            </PageBox>
            <PageBox box={box} hot={opened === n} />
            {rows.map(({ id, name }, j) => (
              <path
                key={id}
                className="mini"
                d={`M${box.x + 5} ${box.y + 7.5 + j * 6.5}h${(box.w - 10) * (name.length > 3 ? 1 : 0.7)}`}
              />
            ))}
          </g>
        );
      })}
      {opened !== null && (
        <>
          <path
            className="cone"
            d={`M${page.x} ${page.y + page.h}L${l.opened.x} ${l.opened.y}h${l.opened.w}L${page.x + page.w} ${page.y + page.h}Z`}
          />
          <Records l={l} state={state} n={opened} box={l.opened} />
        </>
      )}
      <Spots
        focus={focus}
        boxes={{
          index: close(l.index),
          "index top": { ...l.range, w: 3 * l.range.w },
          range: close(range),
          "leaf 2": close(leaf),
          key: close(key),
          opened: close(l.opened),
        }}
      />
    </>
  );
}

function Trees({ l, state }: { l: Layout; state: State }) {
  const { x, y, down } = l.counts;
  const countBox = (line: number): Box => ({
    x: x - 4,
    y: y + line * down - 8,
    w: l.width - 2 * (x - 4),
    h: 16,
  });
  return (
    <>
      {state.indexed ? (
        <Lookup {...{ l, state }} />
      ) : (
        <Scan {...{ l, state }} />
      )}

      {(["with", "without"] as const).map((kind, i) => {
        const { x, y, square, step, down } = l.counts;
        const count = state[kind];
        const line = y + i * down;
        const start = x + 100;
        return (
          <g key={kind}>
            <text className="role" {...{ x }} y={line + 4.5}>
              {kind === "with" ? "With the index" : "Without it"}
            </text>
            {Array.from({ length: count ?? 0 }, (_, n) => (
              <rect
                key={n}
                className="unit-page"
                data-hot={kind === "with" || undefined}
                x={start + n * step}
                y={line - square / 2}
                width={square}
                height={square}
                rx={2}
              />
            ))}
            <text
              className="column"
              data-strong=""
              x={start + (count ?? 0) * step + 10}
              y={line + 5}
              style={{ textAnchor: "start" }}
            >
              {count === null ? "–" : count}
            </text>
          </g>
        );
      })}

      <Spots
        focus={state.focus}
        boxes={{ with: countBox(0), without: countBox(1) }}
      />
    </>
  );
}

/** One query, and the pages it reads with and without an index. */
export function Search() {
  const { find, change, ...live } = useDatabase();
  const { busy, changing, indexed, without } = live.state;
  // Without the index, making one is what there is to try.
  const next = !indexed && without !== null && !busy;
  return (
    <Stage<Place, State, Layout>
      label={
        indexed
          ? "The name index leads to Zoe’s ID, 29. The table gives her city, Oslo. The query visits four pages in the two trees."
          : "With no name index, MySQL reads the root page and all sixteen pages of rows, including the ones after Zoe."
      }
      live={live}
      layouts={{ wide, narrow }}
      rows={5}
      draw={(l) => <Trees l={l} state={live.state} />}
    >
      <Button
        kind={next ? "other" : "main"}
        working={busy}
        onClick={() => void find()}
      >
        Run the query
      </Button>
      <Button
        kind={next ? "main" : "other"}
        room="Create the index"
        working={busy && changing}
        onClick={() => void change()}
      >
        {indexed ? "Drop the index" : "Create the index"}
      </Button>
    </Stage>
  );
}

const rowsRead: Scene = () =>
  bars(
    [
      { name: "No index", value: 1_000_000, text: "1,000,000" },
      { name: "Index on state", value: 20_087, text: "20,087" },
      { name: "Index on product", value: 886, text: "886" },
      { name: "Index on both", value: 24, text: "24", paint: "follow" },
    ],
    { length: px(onPhone() ? 255 : 420) },
  );
export const RowsRead = () => (
  <Picture
    scene={rowsRead}
    label="Rows read to find the same 24 orders: 1,000,000 without an index, 20,087 with an index on state, 886 with an index on product, and 24 with an index on both."
  />
);
