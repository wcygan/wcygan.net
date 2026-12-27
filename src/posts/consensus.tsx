import { Button } from "~/pieces";
import { Check } from "~/pieces/screen";
import {
  close,
  middle,
  rect,
  Spots,
  Stage,
  Tile,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";
import { ending, eventAt, Flows, System } from "~/pieces/systems";
import {
  behind,
  elect,
  holders,
  majority,
  names,
  type Entry,
  type Log,
  type Machine,
  type Machines,
  type Name,
} from "./consensus.raft";

type Place = "sql" | "copies" | Name | `${Name}.newest`;
interface State extends Live<Place> {
  machines: Machines;
  leader: Name | null;
  term: number;
  latest: { position: number; entry: Entry; committed: boolean } | null;
  /** The followers still receiving a copy, and those who already got it. */
  copies: readonly { to: Name; at: number }[];
  /** A restart requested during a write or election waits for it to finish. */
  returning: Name | null;
}
const shell = "$ ";
const timeout = "Error: context deadline exceeded";
const values = ["pro", "team", "free"];
const old: Log = ["free", "team", "free"].map((value) => ({ value, term: 1 }));
const fresh: State = {
  machines: names.map((name) => ({ name, on: true, log: old })),
  leader: "A",
  term: 1,
  latest: null,
  copies: [],
  returning: null,
  lines: [shell],
  flights: [],
  busy: false,
  focus: null,
  says: "A leads. Each row is one server’s log of writes.",
};
const first: Entry = { value: "pro", term: 1 };
const command = (value: string) => `${shell}etcdctl put plan ${value}`;

/** Without motion the reader sees the moment the third copy is made. */
const most: State = {
  ...fresh,
  machines: fresh.machines.map((machine) =>
    "ABC".includes(machine.name)
      ? { ...machine, log: [...old, first] }
      : machine,
  ),
  latest: { position: old.length, entry: first, committed: true },
  lines: [command(first.value), "OK", shell],
  copies: [
    { to: "B", at: 2 },
    { to: "C", at: 2 },
  ],
  focus: "copies",
  says: "A, B and C have the write. A can commit before D or E replies.",
};

function useCluster() {
  const { state, now, set, run, stop } = useServer<Place, State>(most);
  const find = (name: Name) =>
    now.current.machines.find((m) => m.name === name)!;
  const update = (name: Name, change: Partial<Machine>) =>
    set({
      machines: now.current.machines.map((m) =>
        m.name === name ? { ...m, ...change } : m,
      ),
    });

  // Overlap the sends, leaving two seconds to try a crash with either two
  // or three copies. Slow followers start later so no copy stalls at the fork.
  const copy = async (
    { over, print }: Tools<Place>,
    source: Machine,
    targets: Machines,
    writing: boolean,
  ) => {
    const arrivals = targets.map((_, i) =>
      writing ? [1200, 3300, 5350, 6150][i]! : 1040 + i * 330,
    );
    const duration = arrivals.at(-1)! + ending;
    set({ focus: null });
    const pending = new Set(targets);
    const done = now.current.copies;
    await over(duration, (part) => {
      const ms = duration * part;
      const copies = targets.map((machine, i) => {
        const { name: to } = machine;
        const arrival = arrivals[i]!;
        const delay = writing ? [0, 480, 1350, 1920][i]! : i * 190;
        if (ms >= arrival && pending.delete(machine)) {
          update(to, { log: source.log });
          const { latest, machines } = now.current;
          if (writing && latest && !latest.committed) {
            const n = holders(machines, latest.position, latest.entry).length;
            if (n >= majority) {
              set({
                latest: { ...latest, committed: true },
                focus: "copies",
                says: `${source.name} commits write ${latest.position + 1} and replies OK. Three copies are enough.`,
              });
              print("OK", shell);
            } else
              set({
                says: `Two copies. A crash could still lose write ${latest.position + 1}.`,
              });
          }
        }
        return {
          to,
          at: eventAt(ms - delay, arrival - delay),
        };
      });
      set({ copies: [...done, ...copies] });
    });
  };

  const repair = async (tools: Tools<Place>, leader: Name) => {
    const source = find(leader);
    const lagging = behind(now.current.machines, source);
    if (!lagging.length) return;
    const conflict = lagging.find((m) => m.log.length > source.log.length);
    if (conflict) {
      await tools.look(
        `${conflict.name}.newest`,
        `${conflict.name} must drop the write that ${leader} never received.`,
        1150,
      );
      // Let the highlight clear before the entry disappears.
      set({ focus: null });
      await tools.pause(180);
      // Only client writes are shown. Raft replaces the conflicting suffix
      // when a new leader appends an entry in its own term.
      for (const { name } of lagging) update(name, { log: source.log });
      return;
    }
    await tools.look(
      leader,
      `${leader} sends the missing writes to ${lagging.map((m) => m.name).join(" and ")}.`,
      650,
    );
    await copy(tools, source, lagging, false);
  };
  const rejoin = async (tools: Tools<Place>) => {
    const off = now.current.machines.find((m) => !m.on)!.name;
    update(off, { on: true });
    set({ copies: [], returning: off });
    await tools.look(off, `${off} rejoins as a follower.`, 850);
    await repair(tools, now.current.leader!);
    await tools.look(off, "Now all five have the same log again.", 0);
    set({ returning: null });
  };
  const perform = (work: (tools: Tools<Place>) => Promise<void>) =>
    run(async (tools) => {
      await work(tools);
      if (now.current.returning) await rejoin(tools);
    });

  const write = () =>
    perform(async (tools) => {
      const leader = now.current.leader!;
      const { log } = find(leader);
      const { latest } = now.current;
      const followers = now.current.machines.filter(
        (m) => m.on && m.name !== leader,
      );
      if (latest && !latest.committed) {
        await copy(
          tools,
          find(leader),
          behind(now.current.machines, find(leader)),
          true,
        );
        await tools.look(
          "copies",
          `Write ${latest.position + 1} committed. All five servers have it now.`,
          0,
        );
        return;
      }
      // Catch up from the still frame before starting the next write.
      for (const { name } of behind(now.current.machines, find(leader)))
        update(name, { log });
      const position = log.length;
      const value = values[(position - old.length) % values.length]!;
      const entry = { value, term: now.current.term };
      set({ latest: null, copies: [], lines: [command(value)] });
      await tools.look(
        "sql",
        `A client asks ${leader} to set plan to “${value}”.`,
        725,
      );
      update(leader, { log: [...log, entry] });
      set({ latest: { entry, position, committed: false } });
      await tools.look(
        `${leader}.newest`,
        `${leader} appends write ${position + 1} to its log.`,
        920,
      );
      // With reduced motion there is no timing window for “Crash”. Stop
      // at two copies so the reader can decide whether the third one arrives.
      if (tools.calm && followers.length === names.length - 1) {
        const first = followers[0]!.name;
        update(first, { log: find(leader).log });
        set({
          copies: [{ to: first, at: 2 }],
          focus: "copies",
          says: `Two copies. Crash ${leader} now or let the write finish.`,
        });
        return;
      }
      set({ says: `${leader} sends a copy to each follower.` });
      await copy(tools, find(leader), followers, true);
      await tools.look(
        "copies",
        `All ${followers.length === 4 ? "five" : "four"} running servers have write ${position + 1} now.`,
        0,
      );
    });

  const crash = () => {
    const { leader, latest, lines } = now.current;
    update(leader!, { on: false });
    // The command is complete even when the leader fails before appending it.
    const unanswered = lines.at(-1) !== shell;
    set({
      leader: null,
      copies: [],
      lines: unanswered ? [...lines, timeout, shell] : lines,
    });
    return perform(async (tools) => {
      await tools.look(
        leader!,
        `${leader} crashes. The other four need a new leader.`,
        920,
      );
      const { name: next } = elect(now.current.machines);
      const kept =
        latest &&
        holders([find(next)], latest.position, latest.entry).length > 0;
      set({ leader: next, term: now.current.term + 1 });
      await tools.look(
        next,
        kept
          ? `${next} is the new leader. It has write ${latest.position + 1}.`
          : latest
            ? `${next} wins without write ${latest.position + 1}.`
            : `${next} is the new leader.`,
        1150,
      );
      await repair(tools, next);
      if (!kept) set({ latest: null });
      await tools.look(
        kept ? "copies" : next,
        kept
          ? `Write ${latest.position + 1} survived. No one could win without it.`
          : latest
            ? `Write ${latest.position + 1} never reached three servers. ${next} won without it.`
            : unanswered
              ? "The leader crashed before appending the write."
              : `${next} leads now. All the committed writes survived.`,
        0,
      );
    });
  };
  const restart = (name: Name) =>
    now.current.busy ? set({ returning: name }) : void run(rejoin);
  const again = () => {
    stop();
    set(fresh);
  };
  return {
    state,
    write,
    crash,
    restart,
    again,
    play: () => void write(),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  x: number;
  step: number;
  shown: number;
}
const wide: Layout = { width: 644, height: 358, x: 123, step: 78, shown: 5 };
const narrow: Layout = { width: 342, height: 358, x: 104, step: 42, shown: 4 };
const line = (name: Name) => 58 + names.indexOf(name) * 51;
const cell = ({ x, step }: Layout, name: Name, k: number): Box => ({
  x: x + k * step,
  y: line(name) - 16,
  w: step - 2,
  h: 32,
});

/** A separate arc for each follower. They leave the same edge and fan out. */
function fork(l: Layout, k: number, from: Name, to: Name): Point[] {
  const start = cell(l, from, k);
  const x = start.x + start.w;
  const [a, b] = [line(from), line(to)];
  const reach = (l.width - x - 6) * (0.23 + (0.77 * Math.abs(a - b)) / 204);
  return Array.from({ length: 55 }, (_, i) => {
    const t = i / 54;
    return [
      x + 2.5 * t + 4 * t * (1 - t) * (reach - 1.25),
      a + (b - a) * t * t * (3 - 2 * t),
    ];
  });
}
function Logs({ l, state }: { l: Layout; state: State }) {
  const { machines, leader, latest, copies, focus, term } = state;
  const main =
    machines.find((m) => m.name === leader) ??
    machines.reduce((a, b) => (b.log.length > a.log.length ? b : a));
  const longest = Math.max(...machines.map((m) => m.log.length));
  const skip = Math.max(0, longest - l.shown);
  const newest = (latest?.position ?? longest - 1) - skip;
  const columns = Array.from({ length: l.shown }, (_, i) => i);
  const center = (k: number) => middle(cell(l, "A", k));
  const log = latest
    ? [...main.log.slice(0, latest.position), latest.entry]
    : main.log;
  const boxes: Record<string, Box> = {
    copies: { x: center(newest) - 12, y: 294, w: 24, h: 20 },
  };
  for (const name of names) {
    boxes[name] = { x: 7, y: line(name) - 14, w: l.x - 18, h: 28 };
    boxes[`${name}.newest`] = close(cell(l, name, newest));
  }
  return (
    <>
      <text className="heading" x={6} y={25}>
        Term {term}
      </text>
      {columns.map((k) => (
        <text key={k} className="column" x={center(k)} y={25}>
          {k + skip + 1}
        </text>
      ))}
      {leader && (
        <Flows
          lines={copies.map(({ to, at }) => ({
            points: fork(l, newest, leader, to),
            trace: true,
            lit: at >= 1 ? 1 : 0,
            bare: true,
            events: at > 0 && at < 2 ? [at] : [],
          }))}
        />
      )}
      {machines.map(({ name, on, log }) => {
        const leads = name === leader;
        const y = line(name);
        return (
          <g key={name}>
            <System
              kind="service"
              small
              down={!on}
              name={name}
              box={{ x: 6, y: y - 16, w: 32, h: 32 }}
            />
            <text
              className="role"
              x={43}
              y={y + 4}
              data-leads={leads || undefined}
            >
              {!on ? "crashed" : leads ? "leader" : "follower"}
            </text>
            {columns.map((k) => {
              const position = skip + k;
              const entry = log[position];
              const box = cell(l, name, k);
              return entry ? (
                <g key={position} opacity={on ? 1 : 0.84}>
                  <Tile
                    box={box}
                    read={
                      on &&
                      position === latest?.position &&
                      entry.term === latest.entry.term
                    }
                  >
                    {entry.value}
                  </Tile>
                </g>
              ) : latest?.position === position ? (
                <rect
                  key={position}
                  className="board"
                  data-none
                  rx={3}
                  {...rect(box)}
                />
              ) : null;
            })}
          </g>
        );
      })}
      <text className="role" x={7} y={309}>
        Copies
      </text>
      <text className="role" x={7} y={341}>
        Committed
      </text>
      {columns.map((k) => {
        const i = skip + k;
        const entry = log[i];
        return (
          entry && (
            <g key={i}>
              <text className="column" data-strong="" x={center(k)} y={309}>
                {holders(machines, i, entry).length}
              </text>
              {(latest
                ? i < latest.position || latest.committed
                : i < main.log.length) && <Check x={center(k)} y={336} />}
            </g>
          )
        );
      })}
      <Spots focus={focus} boxes={boxes} />
    </>
  );
}

/** Five machines that agree on a log, and a leader that can crash. */
export function Majority() {
  const { write, crash, restart, ...live } = useCluster();
  const { machines, leader, busy, returning } = live.state;
  const off = machines.find((m) => !m.on);
  const paused = !busy && live.state.latest?.committed === false;
  return (
    <Stage<Place, State, Layout>
      label="Each of five etcd servers has a log. Three copies commit the new write. The client can get OK while two followers are still behind."
      live={live}
      layouts={{ wide, narrow }}
      rows={3}
      draw={(l) => <Logs l={l} state={live.state} />}
    >
      <Button room="Write a value" working={busy} onClick={() => void write()}>
        {paused ? "Finish write" : "Write a value"}
      </Button>
      <Button
        kind="other"
        room="Restart A"
        working={!!returning}
        onClick={() => (off ? restart(off.name) : void crash())}
      >
        {returning || off
          ? `Restart ${returning ?? off?.name}`
          : `Crash ${leader}`}
      </Button>
    </Stage>
  );
}
