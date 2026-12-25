import { useRef } from "react";
import { Button } from "~/pieces";
import {
  cableOf,
  heightOf,
  Rack,
  reading,
  Unit,
  unitOf,
  type Shelves,
} from "~/pieces/rack";
import {
  Session,
  usePlayOnce,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";
import {
  behind,
  candidates,
  holders,
  majority,
  names,
  votes,
  type Entry,
  type Log,
  type Machine,
  type Machines,
  type Name,
} from "./consensus.raft";

type Place = "sql" | "count" | Name;
interface State extends Live<Place> {
  machines: Machines;
  leader: Name | null;
  term: number;
  /** The write to follow, and whether the client heard that it is safe. */
  latest: { position: number; entry: Entry; safe: boolean } | null;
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
  lines: [shell],
  flights: [],
  busy: false,
  focus: null,
  says: "Five machines have the same three writes. A is the leader.",
};
const first: Entry = { value: "pro", term: 1 };
/** What there is to see before anything moves. */
const most: State = {
  ...fresh,
  machines: fresh.machines.map((machine) =>
    "ABC".includes(machine.name)
      ? { ...machine, log: [...old, first] }
      : machine,
  ),
  latest: { position: old.length, entry: first, safe: true },
  lines: [`${shell}etcdctl put plan pro`, "OK", shell],
  focus: "count",
  says: "Three of five machines have write 4, so it’s safe. D and E can catch up later.",
};

const list = (all: readonly { name: Name }[]) =>
  all
    .map(({ name }) => name)
    .join(", ")
    .replace(/, (\w)$/, " and $1");
const have = (all: readonly unknown[]) => (all.length === 1 ? "has" : "have");

function useCluster() {
  const { state, now, set, run, stop } = useServer<Place, State>(most);
  const find = (name: Name) =>
    now.current.machines.find((machine) => machine.name === name)!;
  const give = (name: Name, log: Log) =>
    set({
      machines: now.current.machines.map((machine) =>
        machine.name === name ? { ...machine, log } : machine,
      ),
    });
  const others = (name: Name) =>
    now.current.machines.filter((m) => m.on && m.name !== name);

  /** The leader brings everyone else to its own log. */
  const repair = async ({ pause, send, look }: Tools<Place>, leader: Name) => {
    const old = behind(now.current.machines, find(leader));
    if (!old.length) return;
    const { log } = find(leader);
    const extra = old.filter((machine) => machine.log.length > log.length);
    await look(
      leader,
      extra.length
        ? `${list(extra)} ${have(extra)} a write that ${leader} doesn’t, so it has to go.`
        : `${leader} sends ${list(old)} what they are missing.`.replace(
            /(sends \w) what they are/,
            "$1 what it is",
          ),
      2200,
    );
    await Promise.all(
      old.map(async ({ name }, i) => {
        await pause(i * 350);
        await send(leader, name, "log", { ms: 2400, focus: null });
        give(name, log);
      }),
    );
  };

  const elect = async (tools: Tools<Place>) => {
    const { pause, send, look } = tools;
    for (const candidate of candidates(now.current.machines)) {
      const { name } = candidate;
      set({ term: now.current.term + 1 });
      await look(name, `${name} asks the others for their votes.`);
      const yes = votes(now.current.machines, candidate);
      const no = others(name).filter((m) => !yes.includes(m));
      const second = { ms: 2000, focus: null, second: true };
      await Promise.all(
        others(name).map(async (voter, i) => {
          await pause(i * 350);
          await send(name, voter.name, "vote?", second);
          await send(
            voter.name,
            name,
            yes.includes(voter) ? "yes" : "no",
            second,
          );
        }),
      );
      if (yes.length < majority) {
        await look(
          name,
          `${list(no)} refuse, because ${name} is missing a write that they have.`,
          3000,
        );
        await look(
          name,
          `So ${name} gets ${yes.length} of 5 votes. It needs ${majority}.`,
          2400,
        );
        continue;
      }
      set({ leader: name });
      await look(
        name,
        `${name} has ${yes.length} of 5 votes, so it leads now.`,
        2400,
      );
      await repair(tools, name);
      return name;
    }
    return null;
  };

  /** What became of the write that was on its way when the leader stopped. */
  const fate = async ({ print, look }: Tools<Place>, leader: Name) => {
    const { latest } = now.current;
    if (!latest) return;
    const { position, entry, safe } = latest;
    const kept = holders([find(leader)], position, entry).length;
    if (kept) {
      set({ latest: { ...latest, safe: true } });
      if (!safe) print("OK", shell);
      await look(
        "count",
        `Write ${position + 1} survived, because a majority had it.`,
        0,
      );
      return;
    }
    set({ latest: null });
    print(timeout, shell);
    await look(
      "sql",
      `Write ${position + 1} is gone. It never reached a majority, and the client never got an OK.`,
      0,
    );
  };

  const write = () =>
    run(async (tools) => {
      const { type, print, send, look, calm } = tools;
      const leader = now.current.leader!;
      // Those who were still behind have caught up by now.
      const { log } = find(leader);
      for (const { name } of others(leader)) give(name, log);
      const position = log.length;
      const value = values[(position - old.length) % values.length]!;
      const entry: Entry = { value, term: now.current.term };
      set({ latest: null, lines: [shell] });
      await look("sql", "A client writes a value.", 700);
      await type(`etcdctl put plan ${value}`, shell);
      await send("sql", leader, value, { ms: 1800 });
      give(leader, [...log, entry]);
      set({ latest: { position, entry, safe: false } });
      await look(
        leader,
        `The leader adds it to its log, as write ${position + 1}.`,
        2200,
      );
      set({ says: "Then it sends a copy to every other machine." });
      // The network is never equally fast for everyone.
      const followers = others(leader);
      const copies = followers.map(async ({ name }, i) => {
        await send(leader, name, value, {
          ms: [2600, 4600, 11500, 13500][i]!,
          focus: null,
        });
        give(name, [...log, entry]);
      });
      const quick = majority - 1;
      const slow = copies.slice(quick);
      if (calm) await Promise.all(copies);
      else {
        set({ focus: "count" });
        await Promise.all(copies.slice(0, quick));
      }
      set({ latest: { position, entry, safe: true } });
      print("OK", shell);
      await look(
        "count",
        `Three of five have it. That’s a majority, so it’s safe.`,
        2600,
      );
      await look(
        "sql",
        "The client hears OK now, before the others have it.",
        2600,
      );
      set({ focus: "count" });
      await Promise.all(slow);
      await look(
        "count",
        `Now ${followers.length === 4 ? "everyone has" : "all who are on have"} it.`,
        0,
      );
    });

  const cut = () => {
    const { leader, machines, lines } = now.current;
    const unanswered = lines.at(-1) !== shell;
    set({
      machines: machines.map((m) =>
        m.name === leader ? { ...m, on: false } : m,
      ),
      leader: null,
      flights: [],
    });
    return run(async (tools) => {
      await tools.look(
        leader!,
        `${leader} has no power, so nobody leads.`,
        2200,
      );
      const next = await elect(tools);
      if (!next) return;
      if (now.current.latest) return fate(tools, next);
      if (unanswered) tools.print(timeout, shell);
      await tools.look(
        next,
        unanswered
          ? `${next} leads now. The client never got an OK, so it has to try again.`
          : `${next} leads now, and every write is still there.`,
        0,
      );
    });
  };

  const start = () => {
    const off = now.current.machines.find((m) => !m.on)!.name;
    set({
      machines: now.current.machines.map((m) => ({ ...m, on: true })),
      flights: [],
    });
    return run(async (tools) => {
      await tools.look(off, `${off} is back, as a follower.`, 2000);
      const leader = now.current.leader ?? (await elect(tools))!;
      await repair(tools, leader);
      await tools.look(off, "Now all five have the same log again.", 0);
    });
  };

  const again = () => {
    stop();
    set(fresh);
  };
  return { state, write, cut, start, again, play: () => void write(), stop };
}

interface Layout extends Shelves {
  role: number;
  /** The first write of a log, and the space from one to the next. */
  log: { x: number; w: number; step: number };
  vent?: readonly [from: number, to: number];
  /** Whether there is room for the value beside its number. */
  long: boolean;
}
const wide: Layout = {
  width: 644,
  unit: 566,
  servers: names.length,
  role: 66,
  vent: [142, 188],
  log: { x: 204, w: 74, step: 78 },
  long: true,
};
const narrow: Layout = {
  width: 342,
  unit: 274,
  servers: names.length,
  role: 56,
  log: { x: 119, w: 30, step: 32 },
  long: false,
};
/** How many writes of a log there is room for. */
const shown = 4;
const height = heightOf(names.length);

const placeOf = (l: Layout, place: Place): Box | null =>
  place === "sql"
    ? null
    : place === "count"
      ? reading
      : unitOf(l, names.indexOf(place));
function way(l: Layout, from: Place, to: Place): Point[] {
  const cable = (place: Place): Point[] =>
    place === "sql"
      ? [
          [l.width / 2 + 30, 0],
          [l.width / 2 + 30, 39],
        ]
      : cableOf(l, names.indexOf(place as Name));
  const start = cable(from);
  return [...start, ...cable(to).reverse()];
}

function Cluster({
  layout: l,
  state,
  className,
}: {
  layout: Layout;
  state: State;
  className: string;
}) {
  const { machines, leader, latest, flights, focus } = state;
  const trips = flights.map(({ from, to, ...rest }) => ({
    ...rest,
    key: `${from} ${to}`,
    points: way(l, from, to),
  }));
  // What the leader has counts, and not what is left on a machine that is off.
  const kept = Math.max(
    ...machines
      .filter(({ name, on }) => (leader ? name === leader : on))
      .map(({ log }) => log.length),
  );
  const longest = Math.max(...machines.map(({ log }) => log.length));
  // The last places stay free, so a new write has somewhere to go.
  const skip = Math.max(0, longest - shown);
  const stored = latest && holders(machines, latest.position, latest.entry);
  return (
    <svg
      className={`pieces-drawing ${className}`}
      viewBox={`0 0 ${l.width} ${height}`}
      width={l.width}
      height={height}
      aria-hidden="true"
    >
      <Rack
        l={l}
        trips={trips}
        focus={focus && placeOf(l, focus)}
        shows={
          <text className="reading" x={28} y={34}>
            {latest
              ? `write ${latest.position + 1}: ${stored!.length} of 5`
              : `${kept} writes`}
          </text>
        }
      >
        {machines.map((machine, i) => (
          <Server
            key={machine.name}
            layout={l}
            machine={machine}
            i={i}
            skip={skip}
            leads={machine.name === leader}
            latest={latest}
            talks={flights.some(
              ({ from, to }) => from === machine.name || to === machine.name,
            )}
          />
        ))}
      </Rack>
    </svg>
  );
}

/** One server in the rack, with the log that is on its drive. */
function Server({
  layout: l,
  machine: { name, on, log },
  i,
  skip,
  leads,
  latest,
  talks,
}: {
  layout: Layout;
  machine: Machine;
  i: number;
  skip: number;
  leads: boolean;
  latest: State["latest"];
  talks: boolean;
}) {
  const box = unitOf(l, i);
  const { y, h } = box;
  return (
    <Unit {...{ box, name, on, talks }}>
      <text
        className="role"
        data-leads={leads || undefined}
        x={l.role}
        y={y + 28}
      >
        {!on ? "off" : leads ? "leader" : "follower"}
      </text>
      {l.vent &&
        [15, 23, 31].map((dy) => (
          <path
            key={dy}
            className="vent"
            d={`M${l.vent![0]} ${y + dy}H${l.vent![1]}`}
          />
        ))}
      <rect
        className="chip"
        x={l.log.x - 5}
        y={y + 7}
        width={shown * l.log.step + 6}
        height={h - 14}
        rx={3}
      />
      {log.slice(skip).map((entry, k) => {
        const position = skip + k;
        const hot =
          latest?.position === position &&
          holders([{ name, on, log }], position, latest.entry).length > 0;
        const left = l.log.x + k * l.log.step;
        return (
          <g key={position} className="tile" data-read={hot || undefined}>
            <rect x={left} y={y + 11} width={l.log.w} height={h - 22} rx={2} />
            <text x={left + l.log.w / 2} y={y + 27}>
              {l.long ? `${position + 1} ${entry.value}` : position + 1}
            </text>
          </g>
        );
      })}
    </Unit>
  );
}

/** Five machines that agree on a log, and a leader that can lose its power. */
export function Majority() {
  const { state, write, cut, start, again, play, stop } = useCluster();
  const figure = useRef<HTMLElement>(null);
  usePlayOnce(figure, { again, play, stop });
  const { machines, leader, busy } = state;
  const off = machines.find(({ on }) => !on);

  return (
    <figure
      ref={figure}
      className="pieces-picture pieces-server"
      aria-label="Five etcd servers in a rack, and the writes that each of them has"
    >
      <Session lines={state.lines} rows={3} focus={state.focus === "sql"} />
      <Cluster layout={wide} state={state} className="pieces-wide" />
      <Cluster layout={narrow} state={state} className="pieces-narrow" />
      <p className="pieces-now" aria-live="polite">
        {state.says}
      </p>
      <div className="pieces-controls">
        <Button working={busy} onClick={() => void write()}>
          Write a value
        </Button>
        <Button
          kind="other"
          room="Turn A back on"
          working={!off && !leader}
          onClick={() => void (off ? start() : cut())}
        >
          {off ? `Turn ${off.name} back on` : `Cut ${leader ?? "the"}’s power`}
        </Button>
      </div>
    </figure>
  );
}
