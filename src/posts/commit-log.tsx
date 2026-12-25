import { useRef } from "react";
import { Button } from "~/pieces";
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

type Plan = "free" | "pro";
type Page = Readonly<Record<number, Plan>>;
/** Where to look: one place, or all of the memory. */
type Place = "sql" | "page" | "buffer" | "log" | "file" | "ram";
interface State extends Live<Place> {
  power: boolean;
  /** What is in memory. Nothing, until it is loaded from the drive. */
  page: Page | null;
  buffer: number | null;
  /** What is on the drive. */
  log: readonly { id: number; needed: boolean }[];
  file: Page;
  /** 0 and 2 are updates, 1 and 3 commits, 4 writes the page, 5 is the end. */
  next: number;
}

const users = [42, 43];
const old: Page = { 41: "free", 42: "free", 43: "free" };
const fresh: State = {
  power: true,
  page: old,
  buffer: null,
  log: [],
  file: old,
  lines: [prompt],
  next: 0,
  flights: [],
  busy: false,
  focus: null,
  says: "Everyone is on the free plan, in memory and on the drive.",
};
const update = (id: number) => [
  "START TRANSACTION;",
  "UPDATE users SET plan = 'pro'",
  `WHERE id = ${id};`,
];
const safe = "The change is safe in the log. The data file can catch up later.";
const committed: State = {
  ...fresh,
  page: { ...old, 42: "pro" },
  log: [{ id: 42, needed: true }],
  lines: [
    prompt + update(42)[0],
    prompt + update(42)[1],
    more + update(42)[2],
    "Query OK, 1 row affected",
    `${prompt}COMMIT;`,
    "Query OK",
    prompt,
  ],
  next: 2,
  focus: "file",
  says: safe,
};

/** The database. A cut in the power stops whatever it was doing. */
function useDatabase() {
  const { state, now, set, run, stop, later } = useServer<Place, State>(
    committed,
  );

  const step = () =>
    run(async ({ type, print, send, look }) => {
      const { next } = now.current;
      if (next === 4) {
        await look("page", "MySQL writes the changed page when it has time.");
        await send("page", "file", "page");
        set({
          file: now.current.page!,
          log: now.current.log.map(({ id }) => ({ id, needed: false })),
          next: 5,
        });
        await look("file", "The data file has caught up.");
        await look("log", "Recovery no longer needs these entries.", 0);
        return;
      }
      const id = users[next >> 1]!;
      if (next % 2 === 0) {
        const [begin, change, where] = update(id);
        await look("sql", `The session moves user ${id} to the pro plan.`, 700);
        await type(begin!);
        print(prompt);
        await type(change!);
        print(more);
        await type(where!, more);
        await send("sql", "page", `${id} 'pro'`, { ms: 1300 });
        set({ page: { ...now.current.page, [id]: "pro" }, next: next + 1 });
        await look("page", "The row changes in memory first.");
        set({ buffer: id });
        await look("buffer", "An entry for the log is ready, in memory too.");
        print("Query OK, 1 row affected", prompt);
        await look("ram", "So far, the change is only in memory.", 0);
      } else {
        await look("sql", "Now the session commits.", 700);
        await type("COMMIT;");
        await look("buffer", "COMMIT sends the entry to the drive.", 1300);
        await send("buffer", "log", `${id} 'pro'`);
        set({
          buffer: null,
          log: [...now.current.log, { id, needed: true }],
          next: next + 1,
        });
        print("Query OK", prompt);
        await look(
          "log",
          "The entry is on the drive, so the commit is done.",
          2200,
        );
        await look("file", safe, 0);
      }
    });

  const cut = () => {
    const { log, next, page } = now.current;
    const waiting = log.filter(({ needed }) => needed);
    const lost = next % 2 === 1 && next < 4 && page;
    set({
      power: false,
      page: null,
      buffer: null,
      flights: [],
      lines: [...now.current.lines, "Lost connection to MySQL server"],
      // Whoever sent the lost change has to send it again.
      next: lost ? next - 1 : next,
    });
    return run(async ({ look }) => {
      await look("ram", "The power is gone, and so is everything in memory.");
      if (waiting.length)
        await look(
          "log",
          lost
            ? "The log still has 42. The change to 43 was never committed."
            : `The log still has ${waiting.length > 1 ? "both changes" : "the change"}.`,
          0,
        );
      else if (lost)
        await look("log", "The change never reached the log, so it’s gone.", 0);
      else await look("file", "The data file has everything.", 0);
    });
  };

  const start = () =>
    run(async ({ type, print, send, look }) => {
      const { file, log, next } = now.current;
      const waiting = log.filter(({ needed }) => needed);
      set({ power: true, lines: [""] });
      await look("file", "MySQL loads the page from the data file, as it was.");
      await send("file", "page", "page");
      set({ page: file });
      if (waiting.length) {
        await look("page", "The page is old. It doesn’t have the change yet.");
        await look("log", "So MySQL replays the log, in order.");
      }
      for (const { id } of waiting) {
        await send("log", "page", `${id} 'pro'`);
        set({ page: { ...now.current.page, [id]: "pro" } });
        await look("page", `User ${id} is on the pro plan again.`, 1300);
      }
      const id = users[Math.min(next >> 1, 1)]!;
      // The entry that was just replayed, or the change that was lost.
      const asked =
        waiting.some((entry) => entry.id === id) || next !== 2 ? id : 42;
      set({ lines: [prompt] });
      const end = waiting.length
        ? "Everything that was committed is back."
        : "There was nothing to replay.";
      await look("sql", end, 500);
      await type(`SELECT plan FROM users WHERE id = ${asked};`);
      print(now.current.page![asked]!, prompt);
    });

  const again = () => {
    stop();
    set(fresh);
  };
  /** Shows the first transaction once, as the reader gets to it. */
  const play = () => {
    void step().then(() =>
      later(2000, () => {
        if (now.current.next === 1) void step();
      }),
    );
  };
  return { state, step, cut, start, again, play, stop };
}

interface Layout extends Hardware {
  page: Box;
  buffer: Box;
  log: Box;
  file: Box;
  /** Chips with nothing to show. */
  spare: readonly Box[];
}
const wide: Layout = {
  width: 644,
  height: 424,
  ram: { x: 18, y: 18, w: 608, h: 136 },
  page: { x: 40, y: 32, w: 196, h: 92 },
  buffer: { x: 248, y: 32, w: 196, h: 92 },
  spare: [
    { x: 462, y: 32, w: 64, h: 92 },
    { x: 538, y: 32, w: 64, h: 92 },
  ],
  cpu: { x: 282, y: 178, w: 80, h: 72 },
  ssd: { x: 18, y: 274, w: 608, h: 128 },
  controller: { x: 48, y: 292, w: 96, h: 92 },
  log: { x: 158, y: 290, w: 210, h: 96 },
  file: { x: 382, y: 290, w: 210, h: 96 },
};
const narrow: Layout = {
  width: 342,
  height: 458,
  ram: { x: 10, y: 10, w: 322, h: 136 },
  page: { x: 22, y: 24, w: 144, h: 92 },
  buffer: { x: 176, y: 24, w: 144, h: 92 },
  spare: [],
  cpu: { x: 135, y: 166, w: 72, h: 64 },
  ssd: { x: 10, y: 250, w: 322, h: 192 },
  controller: { x: 40, y: 264, w: 264, h: 50 },
  log: { x: 40, y: 330, w: 126, h: 96 },
  file: { x: 178, y: 330, w: 126, h: 96 },
};

function Server({
  layout: l,
  state,
  className,
}: {
  layout: Layout;
  state: State;
  className: string;
}) {
  const { power, page, buffer, log, file, flights, focus } = state;
  return (
    <Board<Place>
      hardware={l}
      boxOf={(place) => (place === "sql" ? null : l[place])}
      wired={["page", "buffer", "log", "file"]}
      {...{ flights, focus, className }}
      on={power}
      memory={
        <>
          <Chip box={l.page} name="Page of users" />
          <Chip box={l.buffer} name="Log buffer" />
          {l.spare.map((box) => (
            <Chip key={box.x} box={box} />
          ))}
          {page &&
            Object.entries(page).map(([id, plan], i) => (
              <Row
                key={id}
                box={l.page}
                line={i}
                text={`${id} '${plan}'`}
                hot={plan !== file[Number(id)]}
              />
            ))}
          {buffer !== null && (
            <Row box={l.buffer} line={0} text={`${buffer} 'pro'`} hot />
          )}
        </>
      }
      drive={
        <>
          <Chip box={l.log} name="Redo log" />
          <Chip box={l.file} name="Data file" />
          {log.map(({ id, needed }, i) => (
            <Row
              key={id}
              box={l.log}
              line={i}
              text={`${id} 'pro'`}
              hot={needed}
            />
          ))}
          {Object.entries(file).map(([id, plan], i) => (
            <Row key={id} box={l.file} line={i} text={`${id} '${plan}'`} />
          ))}
        </>
      }
    />
  );
}

/** What a transaction does to the memory and the drive of its server. */
export function Replay() {
  const { state, step, cut, start, again, play, stop } = useDatabase();
  const figure = useRef<HTMLElement>(null);
  const on = state.power;

  usePlayOnce(figure, { again, play, stop });

  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-server"
      aria-label="A MySQL session, and what it changes in the server’s memory and on its drive"
      data-power={on ? "on" : "off"}
    >
      <Session
        lines={state.lines}
        rows={7}
        focus={state.focus === "sql"}
        on={on}
      />
      <Server layout={wide} state={state} className="pieces-wide" />
      <Server layout={narrow} state={state} className="pieces-narrow" />
      <p className="pieces-now" aria-live="polite">
        {state.says}
      </p>
      <div className="pieces-controls">
        {on && (
          <Button
            room="Write the page"
            working={state.busy}
            onClick={state.next === 5 ? again : () => void step()}
          >
            {state.next === 5
              ? "Start over"
              : state.next === 4
                ? "Write the page"
                : state.next % 2
                  ? "Run COMMIT"
                  : "Run UPDATE"}
          </Button>
        )}
        <Button
          kind={on ? "other" : "main"}
          room="Turn it back on"
          onClick={() => void (on ? cut() : start())}
        >
          {on ? "Cut the power" : "Turn it back on"}
        </Button>
      </div>
    </figure>
  );
}
