import { useRef } from "react";
import { Button } from "~/pieces";
import {
  Board,
  bendOf,
  middle,
  pathOf,
  Spots,
  type Point,
  type Tools,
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
import { Check } from "~/pieces/screen";
import {
  Connector,
  effectsOf,
  Flows,
  mover,
  type Going,
} from "~/pieces/systems";

type Plan = "free" | "pro";
type Page = Readonly<Record<number, Plan>>;
type ChipName = "page" | "buffer" | "log" | "file";
type Place = "sql" | ChipName | "ram";
/** Each chip has one path. The controller links the processor and the drive. */
type Path = ChipName | "controller";
const duration: Record<Path, number> = {
  page: 750,
  buffer: 750,
  controller: 430,
  log: 590,
  file: 590,
};
interface State extends Live<Place> {
  /** One SQL statement on the client connection. A result exists only once mysqld has it. */
  query: string | null;
  reply: string | null;
  travel: number | null;
  events: readonly Going<Path>[];
  used: readonly Path[];
  /** The arrows on these paths point back toward the processor. */
  reverse: readonly Path[];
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
  query: null,
  reply: null,
  travel: null,
  page: old,
  buffer: null,
  log: [],
  file: old,
  lines: [prompt],
  next: 0,
  flights: [],
  events: [],
  used: [],
  reverse: [],
  busy: false,
  focus: null,
  says: "Everyone is on the free plan, in memory and on the drive.",
};
const update = (id: number) => [
  "START TRANSACTION;",
  "UPDATE users",
  "SET plan = 'pro'",
  `WHERE id = ${id};`,
];
const safe = "The change is safe in the log. The data file can catch up later.";
const committed: State = {
  ...fresh,
  query: "COMMIT",
  reply: "Query OK",
  page: { ...old, 42: "pro" },
  log: [{ id: 42, needed: true }],
  lines: [
    prompt + update(42)[0],
    "Query OK",
    prompt + update(42)[1],
    more + update(42)[2],
    more + update(42)[3],
    "Query OK, 1 row affected",
    `${prompt}COMMIT;`,
    "Query OK",
    prompt,
  ],
  next: 2,
  used: ["page", "buffer", "controller", "log"],
  reverse: ["buffer"],
  focus: "file",
  says: safe,
};

/** The database. A cut in the power stops whatever it was doing. */
function useDatabase() {
  const { state, now, set, run, stop } = useServer<Place, State>(committed);

  const move = mover<Place, Path, State>(set, duration);

  /** A write goes through the controller. Reads take the same paths back. */
  const transfer = (
    tools: Tools<Place>,
    from: "cpu" | ChipName,
    to: ChipName,
    there: Partial<State>,
  ) => {
    const paths: Path[] = from === "cpu" ? [to] : [from, "controller", to];
    // Only the paths we take can change direction. A read from the file
    // still points toward memory when the next read comes from the log.
    const reverse = now.current.reverse.filter((path) => !paths.includes(path));
    if (from !== "cpu") reverse.push(from);
    if (to === "page" && from !== "cpu") reverse.push("controller");
    set({ reverse });
    let wait = 0;
    let used = now.current.used;
    const trips = paths.map((path, i) => {
      if (!used.includes(path)) used = [...used, path];
      const last = i === paths.length - 1;
      const trip = {
        to: path,
        wait,
        there: { used, ...(last ? { ...there, focus: to } : {}) },
      };
      wait += duration[path] + 150;
      return trip;
    });
    return move(tools, null, [to, null], ...trips);
  };
  /** Only a complete statement leaves the application, and the console
   * prints its result only after the reply gets back. */
  const trip = async (
    { over }: Tools<Place>,
    message: { query: string } | { reply: string },
  ) => {
    set({
      ...message,
      ...("query" in message ? { reply: null } : {}),
      travel: 0,
      focus: null,
    });
    await over(840, (travel) => set({ travel }));
    set({ travel: null });
  };
  const step = async (tools: Tools<Place>) => {
    const { type, print, look } = tools;
    const { next } = now.current;
    if (next === 4) {
      set({ used: [], reverse: [] });
      await look("page", "MySQL writes the changed page when it has time.");
      await transfer(tools, "page", "file", {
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
      set({ used: [], reverse: [] });
      const [begin, change, plan, where] = update(id);
      await look("sql", `The session moves user ${id} to the pro plan.`, 700);
      await type(begin!);
      await trip(tools, { query: "START" });
      await trip(tools, { reply: "Query OK" });
      print("Query OK", prompt);
      set({ focus: "sql" });
      await type(change!);
      print(more);
      await type(plan!, more);
      print(more);
      await type(where!, more);
      await trip(tools, { query: `UPDATE ${id}` });
      await transfer(tools, "cpu", "page", {
        page: { ...now.current.page, [id]: "pro" },
        next: next + 1,
      });
      await look("page", "The row changes in memory first.", 1200);
      await transfer(tools, "cpu", "buffer", { buffer: id });
      await look(
        "buffer",
        "The change goes into the log buffer in memory.",
        1150,
      );
      await trip(tools, { reply: "1 row" });
      print("Query OK, 1 row affected", prompt);
      await look("ram", "So far, the change is only in memory.", 0);
    } else {
      await look("sql", "Now the session commits.", 700);
      await type("COMMIT;");
      await trip(tools, { query: "COMMIT" });
      await look("buffer", "COMMIT sends the entry to the drive.", 1300);
      await transfer(tools, "buffer", "log", {
        buffer: null,
        log: [...now.current.log, { id, needed: true }],
        next: next + 1,
      });
      await look("log", "With the log entry on disk, MySQL can reply.", 950);
      await trip(tools, { reply: "Query OK" });
      print("Query OK", prompt);
      await look("sql", "The app has MySQL’s reply.", 1050);
      await look("file", safe, 0);
    }
  };

  const cut = () => {
    const { log, next, page } = now.current;
    const waiting = log.filter(({ needed }) => needed);
    const lost = next % 2 === 1 && next < 4 && page;
    set({
      power: false,
      query: null,
      reply: null,
      travel: null,
      page: null,
      buffer: null,
      flights: [],
      events: [],
      used: [],
      reverse: [],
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
    run(async (tools) => {
      const { type, print, look } = tools;
      const { file, log, next } = now.current;
      const waiting = log.filter(({ needed }) => needed);
      set({ power: true, lines: [""] });
      await look("file", "MySQL loads the page from the data file, as it was.");
      await transfer(tools, "file", "page", { page: file });
      if (waiting.length) {
        await look("page", "The page is old. It doesn’t have the change yet.");
        await look("log", "So MySQL replays the log, in order.");
      }
      for (const { id } of waiting) {
        await transfer(tools, "log", "page", {
          page: { ...now.current.page, [id]: "pro" },
        });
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
      await type("SELECT plan FROM users");
      print(more);
      await type(`WHERE id = ${asked};`, more);
      await trip(tools, { query: `SELECT ${asked}` });
      await look("page", end, 800);
      const reply = now.current.page![asked]!;
      await trip(tools, { reply });
      print(reply, prompt);
      set({ focus: "sql" });
    });

  const again = () => {
    stop();
    set(fresh);
  };
  /** The first transaction runs as one interruptible sequence. */
  const play = () =>
    void run(async (tools) => {
      await step(tools);
      await tools.pause(1200);
      await step(tools);
    });
  return { state, step: () => run(step), cut, start, again, play, stop };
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
  height: 416,
  ram: { x: 18, y: 14, w: 608, h: 136 },
  page: { x: 101, y: 28, w: 211, h: 92 },
  buffer: { x: 332, y: 28, w: 211, h: 92 },
  spare: [
    { x: 34, y: 28, w: 52, h: 92 },
    { x: 558, y: 28, w: 52, h: 92 },
  ],
  cpu: { x: 280, y: 172, w: 84, h: 54 },
  ssd: { x: 18, y: 250, w: 608, h: 152 },
  controller: { x: 252, y: 262, w: 140, h: 32 },
  file: { x: 66, y: 306, w: 238, h: 86 },
  log: { x: 340, y: 306, w: 238, h: 86 },
};
const narrow: Layout = {
  width: 342,
  height: 398,
  ram: { x: 10, y: 10, w: 322, h: 132 },
  page: { x: 22, y: 22, w: 142, h: 92 },
  buffer: { x: 178, y: 22, w: 142, h: 92 },
  spare: [],
  cpu: { x: 135, y: 164, w: 72, h: 52 },
  ssd: { x: 10, y: 238, w: 322, h: 148 },
  controller: { x: 116, y: 248, w: 110, h: 32 },
  file: { x: 36, y: 288, w: 128, h: 88 },
  log: { x: 178, y: 288, w: 128, h: 88 },
};

/** End each trace at the chip's edge. Nothing has to cross the labels. */
function Connections({ l, state }: { l: Layout; state: State }) {
  const { cpu, controller } = l;
  const branch = (source: Box, chip: Box, up: boolean) => {
    const x = middle(chip);
    const left = x < middle(source);
    // The app uses the lower two sockets to the left of mysqld.
    const y = source.y + (left && up ? 7 : source.h / 2);
    const socket = up ? 6 : 0;
    return bendOf(
      [
        [left ? source.x - socket : source.x + source.w + socket, y],
        [x, y],
        [x, up ? chip.y + chip.h : chip.y],
      ],
      up ? 16 : 10,
    );
  };
  const paths: Record<Path, Point[]> = {
    page: branch(cpu, l.page, true),
    buffer: branch(cpu, l.buffer, true),
    controller: [
      [middle(cpu), cpu.y + cpu.h + 6],
      [middle(controller), controller.y],
    ],
    log: branch(controller, l.log, false),
    file: branch(controller, l.file, false),
  };
  const { on } = effectsOf(state.events);
  const lines = (Object.keys(paths) as Path[]).map((path) => {
    const points = paths[path];
    return {
      points: state.reverse.includes(path) ? points.reverse() : points,
      events: on(path),
      drawn: true,
      trace: true,
      lit: state.used.includes(path) ? 1 : 0,
    };
  });
  return (
    <>
      {lines.map(({ points }, i) => (
        <path className="trace" d={pathOf(points)} key={i} />
      ))}
      <Flows lines={lines} />
      <Client l={l} state={state} />
    </>
  );
}

/** The two directions share one connection. Keep the SQL and the reply
 * next to their own arrows, clear of the paths to memory and disk. */
function Client({ l, state }: { l: Layout; state: State }) {
  const { query, reply, travel, power } = state;
  const y = l.cpu.y + 37;
  const app = { x: l.width === 342 ? 8 : 51, y: y - 16, w: 48, h: 32 };
  const start = app.x + app.w - (11 * 7) / 16;
  const end = l.cpu.x - 6;
  const x = (start + end) / 2;
  return (
    <g data-client="">
      <Flows
        lines={[
          {
            points: [
              [start, y - 7],
              [end - 2, y - 7],
            ],
            off: !power,
            trace: true,
            bare: true,
            lit: query && (travel === null || reply) ? 1 : 0,
            events: travel !== null && !reply ? [travel] : [],
          },
          {
            points: [
              [end, y + 7],
              [start + 2, y + 7],
            ],
            off: !power,
            trace: true,
            bare: true,
            second: true,
            lit: reply && travel === null ? 1 : 0,
            events: travel !== null && reply ? [travel] : [],
          },
        ]}
      />
      <Connector box={app} work="app" name="App" />
      <text x={x} y={y - 15} className="etched" data-query>
        {query ?? (power ? "SQL" : "Offline")}
      </text>
      {power && (
        <text x={x} y={y + 25} className="etched" data-reply>
          {reply ?? (query ? "…" : "Reply")}
        </text>
      )}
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
  const { power, page, buffer, log, file, events, focus } = state;
  const path = effectsOf(events);
  const written = (name: ChipName) =>
    state.reverse.includes(name) ? 1 : path.written(name);
  return (
    <Board
      hardware={l}
      className={className}
      on={power}
      connections={<Connections l={l} state={state} />}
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
            <Row
              box={l.buffer}
              written={written("buffer")}
              line={0}
              text={`${buffer} 'pro'`}
              hot
            />
          )}
        </>
      }
      drive={
        <>
          <Chip box={l.log} name="Redo log" />
          <Chip box={l.file} name="Data file" />
          {log.map(({ id, needed }, i) => (
            <g key={id}>
              <Row
                box={l.log}
                line={i}
                text={`${id} 'pro'`}
                hot={needed}
                written={i === log.length - 1 ? written("log") : 1}
              />
              <Check x={l.log.x + l.log.w - 19} y={l.log.y + 33 + 21 * i} />
            </g>
          ))}
          {Object.entries(file).map(([id, plan], i) => (
            <Row key={id} box={l.file} line={i} text={`${id} '${plan}'`} />
          ))}
        </>
      }
    >
      <Spots
        boxes={{
          ram: l.ram,
          page: l.page,
          buffer: l.buffer,
          log: l.log,
          file: l.file,
        }}
        focus={focus}
      />
    </Board>
  );
}

/** What a transaction does to the memory and the drive of its server. */
export function Replay() {
  const { state, step, cut, start, again, play, stop } = useDatabase();
  const figure = useRef<HTMLElement>(null);
  const on = state.power;
  const plans = (page: Page) =>
    users.map((id) => id + " " + page[id]).join(", ");
  const saved =
    state.log.map((entry) => entry.id + " pro").join(", ") || "empty";

  usePlayOnce(figure, { again, play, stop });

  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-server"
      aria-label={`App. ${state.query ?? ""} ${state.reply ?? ""}. MySQL. ${on ? (state.page ? "In memory, " + plans(state.page) : "Loading the page") : "Power off. Memory is empty"}. Redo log, ${saved}. Data file, ${plans(state.file)}.`}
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
