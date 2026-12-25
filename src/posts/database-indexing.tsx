import { useRef } from "react";
import { bars, Button, onPhone, Picture, px, type Scene } from "~/pieces";
import {
  Board,
  Chip,
  more,
  prompt,
  Row,
  Session,
  usePlayOnce,
  useServer,
  type Box,
  type Hardware,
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
/** A row as it is on a page, with its columns below each other. */
const rowOf = ({ id, name, city }: (typeof people)[number]) =>
  `${`${id}`.padStart(2, "\u00a0")} ${name.padEnd(4, "\u00a0")} ${city}`;
const wanted = people.find(({ name }) => name === "Zoe")!;
const before = people.find(({ name }) => name === "Wes")!;

const perPage = 3;
/** The pages of the table, from 0. */
const pages = Array.from({ length: people.length / perPage }, (_, n) => {
  const rows = people.slice(n * perPage, (n + 1) * perPage);
  return { rows, range: `${rows[0]!.id}–${rows.at(-1)!.id}` };
});
const home = pages.findIndex(({ rows }) => rows.includes(wanted));
/** An entry of the index has only a name and an ID, so more of them fit. */
const leaves = [0, 1, 2].map((n) => {
  const names = sorted.slice(n * 16, (n + 1) * 16);
  return `${names[0]![0]}–${names.at(-1)![0]}`;
});

type Place =
  | "sql"
  | "table"
  | "index"
  | "table top"
  | "index top"
  | "without"
  | "with"
  | `page ${number}`
  | `leaf ${number}`
  | `frame ${number}`;
interface Loaded {
  /** A page of the table, or the last page of the index. */
  page: number | "leaf";
  checked: boolean;
}
interface State extends Live<Place> {
  /** How many pages of the index are on the drive. */
  indexed: number;
  /** The pages in memory, next to the top page of each tree. */
  frames: readonly (Loaded | null)[];
  /** What this query has read from the drive. */
  read: readonly Place[];
  /** The top page that is being looked at. */
  top: "table" | "index" | null;
  /** Pages read by the last query of each kind. */
  without: number | null;
  with: number | null;
  /** The index can't be changed while it is. */
  changing: boolean;
}
const empty = Array.from({ length: 4 }, () => null);
const answer = [`${wanted.id}  ${wanted.name}  ${wanted.city}`, "1 row in set"];
const select = ["SELECT * FROM people", "WHERE name = 'Zoe';"] as const;
const fresh: State = {
  lines: [prompt],
  flights: [],
  busy: false,
  focus: null,
  says: "There are 48 people in the table, and no index on their names.",
  indexed: 0,
  frames: empty,
  read: [],
  top: null,
  without: null,
  with: null,
  changing: false,
};
/** What there is to see before anything moves. */
const both: State = {
  ...fresh,
  lines: [prompt + select[0], more + select[1], ...answer, prompt],
  focus: "with",
  says: `With the index, MySQL reads 2 pages. Without it, all ${pages.length}.`,
  indexed: leaves.length,
  frames: [
    { page: "leaf", checked: true },
    { page: home, checked: true },
    ...empty.slice(2),
  ],
  read: ["leaf 2", `page ${home}`],
  without: pages.length,
  with: 2,
};

function useDatabase() {
  const { state, now, set, run, stop } = useServer<Place, State>(both);

  const find = () =>
    run(async ({ type, print, send, look }) => {
      const kind = now.current.indexed ? "with" : "without";
      set({
        lines: [prompt],
        frames: empty,
        read: [],
        top: null,
        [kind]: null,
        flights: [],
        changing: false,
      });
      /** Brings one page into memory, and counts it. */
      const load = async (
        from: `page ${number}` | `leaf ${number}`,
        frame: number,
        how: { ms: number; focus?: Place },
      ) => {
        const page = from === "leaf 2" ? "leaf" : Number(from.split(" ")[1]);
        const name = page === "leaf" ? leaves[2]! : pages[page]!.range;
        set({ read: [...now.current.read, from] });
        await send(from, `frame ${frame}`, name, how);
        set({
          frames: now.current.frames.map((old, i) =>
            i === frame ? { page, checked: false } : old,
          ),
          [kind]: (now.current[kind] ?? 0) + 1,
        });
      };
      const check = (frame: number) =>
        set({
          frames: now.current.frames.map((old, i) =>
            i === frame && old ? { ...old, checked: true } : old,
          ),
        });

      await look("sql", "The query looks for a person by name.", 700);
      await type(select[0]);
      print(more);
      await type(select[1], more);

      if (kind === "with") {
        set({ top: "index" });
        await look(
          "index top",
          "The top page of the index leads to M–Z.",
          2200,
        );
        await load("leaf 2", 0, { ms: 1800 });
        set({ top: null });
        await look("frame 0", "The names are sorted, so Zoe is easy to find.");
        check(0);
        await look(
          "frame 0",
          `The index says that Zoe has ID ${wanted.id}.`,
          2200,
        );
        set({ top: "table" });
        await look(
          "table top",
          `The top page of the table leads to ID ${wanted.id}.`,
          2200,
        );
        await load(`page ${home}`, 1, { ms: 1800 });
        set({ top: null });
        check(1);
        await look(
          "frame 1",
          "Her whole row is there, also with her city.",
          2200,
        );
        print(...answer, prompt);
        const { without } = now.current;
        await look(
          "with",
          without
            ? `MySQL read 2 pages this time, instead of ${without}.`
            : "MySQL read 2 pages, and skipped all the others.",
          0,
        );
        return;
      }

      await look(
        "table",
        "The table is sorted by ID, so Zoe could be on any page.",
        2400,
      );
      let frame = 0;
      for (let page = 0; page < pages.length; page += 1) {
        const slow = page < 2 || page === home;
        if (page === 2)
          await look("table", "Then the next page, and the next.", 500);
        if (page === home + 1)
          await look("table", "So it reads the rest of the table too.", 500);
        await load(`page ${page}`, frame, {
          ms: page === 0 ? 1800 : slow ? 1200 : 480,
          ...(slow ? {} : { focus: "table" }),
        });
        if (page === 0)
          await look(
            "frame 0",
            "It reads the first page, and checks each row.",
          );
        check(frame);
        if (page === 0) await look("frame 0", "Zoe isn’t here.", 1300);
        if (page === 1)
          await look(`frame ${frame}`, "Zoe isn’t on the second page either.");
        if (page === home) {
          await look(`frame ${frame}`, `Here is Zoe, with ID ${wanted.id}.`);
          await look(
            `frame ${frame}`,
            "But there may be another Zoe, so MySQL can’t stop.",
            2600,
          );
        }
        // New pages take the place of old ones, but not of the one with Zoe.
        do frame = (frame + 1) % empty.length;
        while (now.current.frames[frame]?.page === home);
      }
      print(...answer, prompt);
      await look(
        "without",
        `MySQL read all ${pages.length} pages to find one row.`,
        0,
      );
    });

  const change = () => {
    const { busy, indexed } = now.current;
    return run(async ({ type, print, look }) => {
      set({
        lines: [prompt],
        frames: empty,
        read: [],
        top: null,
        flights: [],
        changing: true,
        // A query that was stopped has not read everything.
        ...(busy ? { [indexed ? "with" : "without"]: null } : {}),
      });
      if (indexed) {
        await look("sql", "The index goes away again.", 500);
        await type("DROP INDEX by_name ON people;");
        set({ indexed: 0 });
        print("Query OK, 0 rows affected", prompt);
        await look("index", "Now nothing is sorted by name.", 0);
      } else {
        await look("sql", "An index is a second list, sorted by name.", 700);
        await type("CREATE INDEX by_name");
        print(more);
        await type("ON people (name);", more);
        for (let n = 1; n <= leaves.length; n += 1) {
          set({ indexed: n });
          await look("index", "It has only each person’s name and ID.", 700);
        }
        print("Query OK, 0 rows affected", prompt);
        await look("index", "So it needs 3 pages, where the table needs 16.");
        await look("index top", "Its top page says which names are where.", 0);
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

interface Layout extends Hardware {
  /** The places in memory. The first two hold the top pages. */
  chips: readonly Box[];
  table: Box;
  index: Box;
  tile: { w: number; h: number; gap: number; leaf: number };
  without: Box;
  with: Box;
  indexName: string;
}
const wide: Layout = {
  width: 644,
  height: 426,
  ram: { x: 18, y: 18, w: 608, h: 128 },
  chips: [
    ...[33, 106].map((x) => ({ x, y: 32, w: 67, h: 84 })),
    ...[179, 288, 397, 506].map((x) => ({ x, y: 32, w: 103, h: 84 })),
  ],
  cpu: { x: 282, y: 170, w: 80, h: 72 },
  without: { x: 60, y: 182, w: 176, h: 48 },
  with: { x: 408, y: 182, w: 176, h: 48 },
  ssd: { x: 18, y: 266, w: 608, h: 142 },
  controller: { x: 48, y: 282, w: 86, h: 110 },
  table: { x: 148, y: 282, w: 286, h: 110 },
  index: { x: 448, y: 282, w: 146, h: 110 },
  tile: { w: 65, h: 18, gap: 3, leaf: 25 },
  indexName: "Index, by name",
};
const narrow: Layout = {
  width: 342,
  height: 472,
  ram: { x: 10, y: 10, w: 322, h: 208 },
  chips: [
    ...[22, 112].map((y) => ({ x: 20, y, w: 72, h: 80 })),
    ...[0, 1, 2, 3].map((i) => ({
      x: 100 + (i % 2) * 112,
      y: 22 + Math.floor(i / 2) * 90,
      w: 106,
      h: 80,
    })),
  ],
  cpu: { x: 137, y: 238, w: 68, h: 52 },
  without: { x: 16, y: 240, w: 104, h: 48 },
  with: { x: 222, y: 240, w: 104, h: 48 },
  ssd: { x: 10, y: 310, w: 322, h: 150 },
  controller: { x: 32, y: 322, w: 78, h: 38 },
  table: { x: 120, y: 322, w: 198, h: 126 },
  index: { x: 32, y: 370, w: 78, h: 78 },
  tile: { w: 43, h: 21, gap: 4, leaf: 14 },
  indexName: "By name",
};

/** Where the page is within its chip on the drive. */
const tileOf = ({ table, tile: { w, h, gap } }: Layout, n: number): Box => ({
  x: table.x + 8 + (n % 4) * (w + gap),
  y: table.y + 25 + Math.floor(n / 4) * (h + gap),
  w,
  h,
});
const leafOf = ({ index, tile: { gap, leaf } }: Layout, n: number): Box => ({
  x: index.x + 8,
  y: index.y + 25 + n * (leaf + gap),
  w: index.w - 16,
  h: leaf,
});
const boxIn =
  (l: Layout) =>
  (place: Place): Box | null => {
    const [kind, n] = place.split(" ");
    if (place === "sql") return null;
    if (place === "table top") return l.chips[0]!;
    if (place === "index top") return l.chips[1]!;
    if (kind === "frame") return l.chips[Number(n) + 2]!;
    if (kind === "page") return tileOf(l, Number(n));
    if (kind === "leaf") return leafOf(l, Number(n));
    return l[place as "table" | "index" | "without" | "with"];
  };

function Tile({ box, text, read }: { box: Box; text: string; read: boolean }) {
  return (
    <g className="tile" data-read={read || undefined}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={2} />
      <text x={box.x + box.w / 2} y={box.y + box.h / 2 + 4}>
        {text}
      </text>
    </g>
  );
}

function Server({
  layout: l,
  state,
  className,
}: {
  layout: Layout;
  state: State;
  className: string;
}) {
  const { flights, focus, indexed, frames, read, top } = state;
  const topRows = (box: Box, rows: readonly string[], hot: number) =>
    rows.map((text, i) => (
      <Row key={text} box={box} line={i} text={text} hot={i === hot} small />
    ));
  return (
    <Board<Place>
      hardware={l}
      boxOf={boxIn(l)}
      wired={["frame 0", "frame 2", "frame 3", "table", "index"]}
      {...{ flights, focus, className }}
      memory={
        <>
          {l.chips.map((box, i) => {
            const page = frames[i - 2]?.page;
            return (
              <Chip
                key={i}
                box={box}
                inset={8}
                {...(i === 0
                  ? { name: "Table" }
                  : i === 1
                    ? indexed
                      ? { name: "Index" }
                      : {}
                    : page === undefined
                      ? {}
                      : {
                          name:
                            page === "leaf" ? leaves[2]! : pages[page]!.range,
                        })}
              />
            );
          })}
          {top === "table"
            ? topRows(l.chips[0]!, ["⋯", pages[home]!.range, "⋯ "], 1)
            : topRows(l.chips[0]!, [pages[0]!.range, pages[1]!.range, "⋯"], -1)}
          {indexed === leaves.length &&
            topRows(l.chips[1]!, leaves, top === "index" ? 2 : -1)}
          {frames.map((loaded, i) => {
            if (!loaded) return null;
            const rows =
              loaded.page === "leaf"
                ? ["⋯", `${before.name} ${before.id}`, `Zoe ${wanted.id}`]
                : pages[loaded.page]!.rows.map(rowOf);
            return rows.map((text, line) => (
              <Row
                key={`${i} ${text}`}
                box={l.chips[i + 2]!}
                line={line}
                text={text}
                hot={loaded.checked && text.includes("Zoe")}
                dim={loaded.checked && !text.includes("Zoe")}
                small
              />
            ));
          })}
        </>
      }
      drive={
        <>
          <Chip box={l.table} name="Table, by ID" inset={8} />
          {pages.map(({ range }, n) => (
            <Tile
              key={range}
              box={tileOf(l, n)}
              text={range}
              read={read.includes(`page ${n}`)}
            />
          ))}
          <Chip
            box={l.index}
            name={indexed ? l.indexName : "No index"}
            inset={8}
          />
          {leaves.slice(0, indexed).map((range, n) => (
            <Tile
              key={range}
              box={leafOf(l, n)}
              text={range}
              read={read.includes(`leaf ${n}`)}
            />
          ))}
        </>
      }
    >
      {(["without", "with"] as const).map((kind) => {
        const { x, y, w } = l[kind];
        const count = state[kind];
        return (
          <g className="count" key={kind}>
            <text x={x + w / 2} y={y + 17}>
              {kind === "with" ? "With the index" : "No index"}
            </text>
            <text className="total" x={x + w / 2} y={y + 39}>
              {count === null ? "–" : `${count} page${count === 1 ? "" : "s"}`}
            </text>
          </g>
        );
      })}
    </Board>
  );
}

/** What one query reads from the drive, with and without an index. */
export function Search() {
  const { state, find, change, again, play, stop } = useDatabase();
  const figure = useRef<HTMLElement>(null);
  usePlayOnce(figure, { again, play, stop });
  const { busy, changing, indexed, without } = state;
  // Without the index, making one is what there is to try.
  const next = !indexed && without !== null && !busy;

  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-server"
      aria-label="A MySQL query, and the pages it reads from the drive into memory"
    >
      <Session lines={state.lines} rows={5} focus={state.focus === "sql"} />
      <Server layout={wide} state={state} className="pieces-wide" />
      <Server layout={narrow} state={state} className="pieces-narrow" />
      <p className="pieces-now" aria-live="polite">
        {state.says}
      </p>
      <div className="pieces-controls">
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
      </div>
    </figure>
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
