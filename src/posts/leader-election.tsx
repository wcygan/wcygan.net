import { memo, useRef } from "react";
import { Button } from "~/pieces";
import {
  heightOf,
  Pulse,
  Rack,
  reading,
  Unit,
  unitOf,
  wayOver,
  type Shelves,
} from "~/pieces/rack";
import {
  rect,
  Session,
  Stage,
  useServer,
  type Box,
  type Live,
  type Tools,
} from "~/pieces/server";

const names = ["A", "B", "C", "D", "E"] as const;
type Name = (typeof names)[number];
type Place = "sql" | "count" | Name | `${Name}.vote` | `${Name}.timer`;

interface Machine {
  name: Name;
  on: boolean;
  role: "leader" | "follower" | "candidate";
  /** What it has stored: the newest term, and whom it voted for in it. */
  term: number;
  vote: Name | null;
  /** When it last heard from a leader, and how long it waits after that. */
  heard: number;
  wait: number;
}
interface State extends Live<Place> {
  machines: readonly Machine[];
  /** Milliseconds. A message is much faster than a timer. */
  clock: number;
  /** The heartbeats that are on their way, and how far they are. */
  beat: { from: Name; at: number } | null;
  /** Who asks for votes in the newest term, and how many said yes so far. */
  tally: readonly { name: Name; votes: number }[];
}

/** The time from one heartbeat to the next, and how long one is on its way. */
const [period, travel] = [60, 24];
/**
 * How long each of the others waits, from the one below the leader on. It is
 * random, from 150 to 300 ms. The next leader is the one with the shortest.
 */
const waits = [160, 236, 292, 174];
const retry = [152, 268, 226, 294];
const below = (leader: Name, i: number) =>
  names[(names.indexOf(leader) + i) % names.length]!;

/** Everyone hears from this leader. `votes` says whom each has voted for. */
const led = (leader: Name, term: number, votes: string): readonly Machine[] =>
  names.map((name, i) => ({
    name,
    on: true,
    role: name === leader ? "leader" : "follower",
    term,
    vote: names.find((one) => one === votes[i]) ?? null,
    heard: 0,
    wait: waits[(i - names.indexOf(leader) + 4) % names.length] ?? 0,
  }));
const fresh: State = {
  machines: led("A", 2, "AAAAA"),
  clock: 28,
  beat: null,
  tally: [{ name: "A", votes: 5 }],
  lines: [
    "C cast MsgVote for A at term 2",
    "D cast MsgVote for A at term 2",
    "E cast MsgVote for A at term 2",
    "A became leader at term 2",
  ],
  flights: [],
  busy: false,
  focus: null,
  says: "A leads. Each heartbeat starts the others’ timers again.",
};
const law = "Each node votes once per term, so only one can get three.";
/** What there is to see before anything moves. */
const done: State = {
  ...fresh,
  machines: led("B", 3, "-BBBE"),
  tally: [
    { name: "B", votes: 3 },
    { name: "E", votes: 1 },
  ],
  lines: [
    "D rejected MsgVote from E at term 3",
    "C cast MsgVote for B at term 3",
    "B became leader at term 3",
    "A became follower at term 3",
  ],
  focus: "count",
  says: law,
};

const termOf = (machines: State["machines"]) =>
  Math.max(...machines.map(({ term }) => term));

function useElection() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  /** Whether anyone is looking, so the heartbeats are worth drawing. */
  const seen = useRef(false);
  const find = (name: Name) =>
    now.current.machines.find((machine) => machine.name === name)!;
  const change = (name: Name, how: Partial<Machine>) =>
    set({
      machines: now.current.machines.map((machine) =>
        machine.name === name ? { ...machine, ...how } : machine,
      ),
    });
  const leader = () =>
    now.current.machines.find(({ role, on }) => on && role === "leader")!.name;
  const count = (name: Name) =>
    set({
      tally: now.current.tally.map((one) =>
        one.name === name ? { ...one, votes: one.votes + 1 } : one,
      ),
    });

  /** Lets the time go on. The timers go with it. */
  const pass = ({ over }: Tools<Place>, model: number, ms: number) => {
    const from = now.current.clock;
    return over(ms, (at) => set({ clock: from + model * at }));
  };
  /** What is on its way arrives, and starts the timers again. */
  const arrive = async ({ over, print }: Tools<Place>) => {
    const { beat, clock } = now.current;
    if (!beat) return;
    const left = 1 - beat.at;
    await over(1000 * left, (at) =>
      set({
        beat: { ...beat, at: beat.at + left * at },
        clock: clock + travel * left * at,
      }),
    );
    set({ beat: null });
    const { term } = find(beat.from);
    for (const { name, on, term: old, vote } of now.current.machines) {
      if (!on || name === beat.from) continue;
      const knew = old === term;
      if (!knew) print(`${name} became follower at term ${term}`);
      const heard = now.current.clock;
      change(name, { role: "follower", term, vote: knew ? vote : null, heard });
    }
  };
  /** One heartbeat of the leader, and the time until the next one. */
  const beat = async (tools: Tools<Place>) => {
    set({ beat: now.current.beat ?? { from: leader(), at: 0 } });
    await arrive(tools);
    await pass(tools, period - travel, 1300);
  };
  /** Nothing else happens, so the leader just goes on. */
  const rest = () =>
    run(async (tools) => {
      set({ busy: false });
      while (!tools.calm && seen.current) await beat(tools);
    });

  /** A machine starts a new term, or joins it, and votes for itself. */
  const stand = ({ print }: Tools<Place>, name: Name, wait: number) => {
    const newest = termOf(now.current.machines);
    const term = find(name).term + 1;
    const heard = now.current.clock;
    change(name, { role: "candidate", term, vote: name, heard, wait });
    const rivals = term > newest ? [] : now.current.tally;
    set({ tally: [...rivals, { name, votes: 1 }] });
    print(`${name} became candidate at term ${term}`);
  };
  /** A machine that has not voted yet in this term stores its vote. */
  const vote = ({ print }: Tools<Place>, name: Name, whom: Name) => {
    const { term } = find(whom);
    // Now that it has voted for someone, it gives them time.
    const heard = now.current.clock;
    change(name, { role: "follower", term, vote: whom, heard });
    print(`${name} cast MsgVote for ${whom} at term ${term}`);
  };

  const ask = { ms: 2200, focus: null };
  const answer = { ms: 1700, focus: null };
  const blue = { second: true };
  type Four = [first: Name, other: Name, both: Name, second: Name];

  /** Two ask for votes, and the machine that both ask can only vote once. */
  const win = async (tools: Tools<Place>, four: Four, term: number) => {
    const { look, send, pause, print, calm } = tools;
    const [first, other, both, second] = four;
    set({ says: `${first} asks ${other} and ${both} for their votes.` });
    await Promise.all([
      send(first, both, "vote?", { ...ask, focus: `${both}.vote` }),
      // The network is never equally fast for everyone.
      pause(500).then(() =>
        send(first, other, "vote?", { ...ask, part: [0, calm ? 1 : 0.8] }),
      ),
      pass(tools, 5, 2200),
    ]);
    await look(
      `${both}.vote`,
      `${both} still has its vote. It stores “vote ${first}”, and says yes.`,
      1500,
    );
    vote(tools, both, first);
    await pause(1300);
    await send(both, first, "yes", answer);
    count(first);
    set({
      says: `${second} asks ${both} too, but ${both} has voted in term ${term}. It says no.`,
    });
    await send(second, both, "vote?", { ...ask, ...blue });
    print(`${both} rejected MsgVote from ${second} at term ${term}`);
    await pause(1700);
    await send(both, second, "no", { ...answer, ...blue });
    set({
      focus: `${other}.vote`,
      says: `${other} votes for ${first} too. That makes three of five, so ${first} leads.`,
    });
    if (!calm)
      await send(first, other, "vote?", { ...ask, ms: 700, part: [0.8, 1] });
    vote(tools, other, first);
    await pause(1300);
    await send(other, first, "yes", answer);
    count(first);
  };

  /** Each of the two gets one more vote, so everyone has to wait again. */
  const tie = async (tools: Tools<Place>, four: Four, term: number) => {
    const { look, send, pause } = tools;
    const [first, other, both, second] = four;
    await look(
      `${first}.vote`,
      `This time, ${first} reaches ${other} first, and ${second} reaches ${both} first.`,
      1300,
    );
    await Promise.all([
      send(first, other, "vote?", ask),
      send(second, both, "vote?", { ...ask, ...blue }),
      pass(tools, 5, 2200),
    ]);
    vote(tools, other, first);
    vote(tools, both, second);
    await pause(900);
    await Promise.all([
      send(other, first, "yes", answer),
      send(both, second, "yes", { ...answer, ...blue }),
    ]);
    count(first);
    count(second);
    await look(
      "count",
      `Two votes each. Everyone has voted, so term ${term} gets no leader.`,
      3200,
    );
    for (const [i, name] of four.entries())
      change(name, { wait: retry[i]!, heard: now.current.clock });
    set({
      focus: `${first}.timer`,
      says: "They wait again, each for a new random time.",
    });
    await pass(tools, retry[0]!, 3800);
    await look(
      `${first}.vote`,
      `${first} starts term ${term + 1}. In a new term, everyone has a new vote.`,
      1100,
    );
    stand(tools, first, 240);
    await pause(1500);
    await Promise.all(
      [other, both, second].map(async (name, i) => {
        await pause(i * 500);
        await send(first, name, "vote?", ask);
        vote(tools, name, first);
        await pause(500);
        await send(name, first, "yes", answer);
        count(first);
      }),
    );
    set({ says: `${first} has four of five votes, so it leads now.` });
  };

  /** The leader crashes, and the others choose a new one. */
  const crash = async (tools: Tools<Place>, tied: boolean) => {
    const { look, pause, print } = tools;
    const old = leader();
    const four = [1, 2, 3, 4].map((i) => below(old, i)) as Four;
    const [first, , , second] = four;
    const term = termOf(now.current.machines) + 1;

    change(old, { on: false, role: "follower" });
    await Promise.all([
      look(old, `${old} crashes, and its heartbeats stop.`, 2400),
      arrive(tools).then(() => pass(tools, 36, 1400)),
    ]);
    set({
      focus: `${first}.timer`,
      says: `The others wait, each for a different time. ${first}’s runs out first.`,
    });
    const { heard, wait } = find(first);
    await pass(tools, heard + wait - now.current.clock, 2700);
    await look(
      `${first}.vote`,
      `So ${first} starts term ${term}, and votes for itself.`,
      800,
    );
    stand(tools, first, 220);
    await pause(1400);
    const late = find(second);
    await pass(tools, late.heard + late.wait - now.current.clock, 500);
    await look(
      `${second}.vote`,
      `A moment later, ${second} does the same.`,
      600,
    );
    stand(tools, second, 260);
    await pause(1400);

    await (tied ? tie : win)(tools, four, term);
    change(first, { role: "leader" });
    for (const [i, wait] of waits.entries())
      change(below(first, i + 1), { wait });
    print(`${first} became leader at term ${find(first).term}`);
    set({ focus: "count" });
    await beat(tools);
    change(old, { on: true, heard: now.current.clock });
    set({
      focus: old,
      says: `${old} is back. It starts as a follower, and hears from ${first}.`,
    });
    await pause(500);
    await beat(tools);
    await look(
      "count",
      tied
        ? `Nobody got three votes in term ${term}, so there had to be another.`
        : law,
      0,
    );
  };

  const press = (tied: boolean) =>
    void run((tools) => crash(tools, tied)).then(rest);
  const play = () =>
    void run(async (tools) => {
      await beat(tools);
      await crash(tools, false);
    }).then(rest);
  const again = () => {
    stop();
    set(fresh);
  };
  /** The heartbeats go on for as long as someone looks. */
  const sight = (there: boolean) => {
    seen.current = there;
    if (!now.current.busy) void (there ? rest() : stop());
  };
  return { state, press, again, play, stop, sight };
}

interface Layout extends Shelves {
  height: number;
  role: number;
  /** How wide a millisecond of a timer is. */
  ms: number;
  /** Where the vote of a server begins, and how wide it is. */
  vote: { x: number; w: number };
  vent?: readonly [from: number, to: number];
}
const wide: Layout = {
  width: 644,
  height: heightOf(names.length),
  unit: 566,
  servers: names.length,
  role: 66,
  ms: 0.44,
  vote: { x: 300, w: 236 },
  vent: [216, 270],
};
const narrow: Layout = {
  width: 342,
  height: heightOf(names.length),
  unit: 274,
  servers: names.length,
  role: 56,
  ms: 0.2,
  vote: { x: 131, w: 121 },
};

const voteOf = (l: Layout, i: number): Box => ({
  ...l.vote,
  y: unitOf(l, i).y + 7,
  h: 32,
});
function placeOf(l: Layout, place: Place): Box | null {
  if (place === "sql") return null;
  if (place === "count") return reading;
  const [name, part] = place.split(".") as [Name, string?];
  const i = names.indexOf(name);
  const { x, y, ...size } = unitOf(l, i);
  if (part === "vote") return voteOf(l, i);
  if (part === "timer")
    return { x: x + 13, y: y + 7, w: l.role + 300 * l.ms - 20, h: 32 };
  return { x, y, ...size };
}

type Paint = "hot" | "second" | null;
const painted = (paint: Paint) => ({
  "data-hot": paint === "hot" || undefined,
  "data-second": paint === "second" || undefined,
});

type Still = Pick<State, "machines" | "tally" | "flights" | "focus">;
/** The rack without what moves all the time, so that a heartbeat costs little. */
const Servers = memo(function Servers({
  l,
  machines,
  tally,
  flights,
  focus,
}: Still & { l: Layout }) {
  const term = termOf(machines);
  /** Orange for who asked first, and blue for who asked second. */
  const paint = (name: Name | null): Paint =>
    term === fresh.machines[0]!.term
      ? null
      : name === tally[0]!.name
        ? "hot"
        : name === tally[1]?.name
          ? "second"
          : null;
  return (
    <Rack
      l={l}
      trips={flights.map(({ from, to, ...rest }) => ({
        ...rest,
        key: `${from} ${to}`,
        points: wayOver(
          l,
          names.indexOf(from as Name),
          names.indexOf(to as Name),
        ),
      }))}
      focus={focus && placeOf(l, focus)}
      shows={
        <>
          <text className="reading" x={28} y={34}>
            votes
          </text>
          {tally.map(({ name, votes }, i) => (
            <text
              key={name}
              className="reading"
              x={84 + i * 48}
              y={34}
              {...painted(paint(name))}
            >
              {name} {votes}
            </text>
          ))}
        </>
      }
    >
      {machines.map(({ name, on, role, wait, term: at, vote }, i) => {
        const box = unitOf(l, i);
        const leads = on && role === "leader";
        const talks = flights.some(
          ({ from, to }) => from === name || to === name,
        );
        return (
          <Unit key={name} {...{ box, name, on, talks }}>
            <text
              className="role"
              data-leads={leads || undefined}
              x={l.role}
              y={box.y + (on && !leads ? 22 : 28)}
            >
              {on ? role : "crashed"}
            </text>
            {on && !leads && <Timer l={l} i={i} ms={wait} />}
            {l.vent &&
              [15, 23, 31].map((dy) => (
                <path
                  key={dy}
                  className="vent"
                  d={`M${l.vent![0]} ${box.y + dy}H${l.vent![1]}`}
                />
              ))}
            <Ballot
              box={voteOf(l, i)}
              term={at}
              vote={vote}
              paint={at === term ? paint(vote) : null}
            />
          </Unit>
        );
      })}
    </Rack>
  );
});

/** How long a server waits for a heartbeat, or how long it has waited. */
const Timer = ({
  l,
  i,
  ms,
  runs,
}: {
  l: Layout;
  i: number;
  ms: number;
  runs?: boolean;
}) => (
  <rect
    className="timer"
    data-run={runs || undefined}
    x={l.role}
    y={unitOf(l, i).y + 30}
    width={ms * l.ms}
    height={5}
    rx={2.5}
  />
);

function Cluster({ l, state }: { l: Layout; state: State }) {
  const { machines, tally, flights, focus, clock, beat } = state;
  return (
    <>
      <Servers {...{ l, machines, tally, flights, focus }} />
      {machines.map(
        ({ name, on, role, heard, wait }, i) =>
          on &&
          role !== "leader" && (
            <Timer
              key={name}
              {...{ l, i }}
              ms={Math.min(Math.max(clock - heard, 0), wait)}
              runs
            />
          ),
      )}
      {beat &&
        machines.map(
          ({ name, on }, i) =>
            on &&
            name !== beat.from && (
              <Pulse
                key={name}
                points={wayOver(l, names.indexOf(beat.from), i)}
                at={beat.at}
              />
            ),
        )}
    </>
  );
}

/** What a server has stored: the newest term, and its one vote in it. */
function Ballot({
  box,
  term,
  vote,
  paint,
}: {
  box: Box;
  term: number;
  vote: Name | null;
  paint: Paint;
}) {
  const w = (box.w - 10) / 2;
  return (
    <>
      <rect className="chip" {...rect(box)} rx={3} />
      {[`term ${term}`, vote ? `vote ${vote}` : "no vote"].map((text, i) => {
        const x = box.x + 4 + i * (w + 2);
        return (
          <g
            key={i}
            className="tile"
            data-read={(i && paint) || undefined}
            data-second={(i && paint === "second") || undefined}
          >
            <rect x={x} y={box.y + 4} width={w} height={box.h - 8} rx={2} />
            <text x={x + w / 2} y={box.y + 20}>
              {text}
            </text>
          </g>
        );
      })}
    </>
  );
}

/** Five nodes and their votes. The reader can crash the one that leads. */
export function Election() {
  const { press, sight, ...live } = useElection();
  const { busy, lines } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Five etcd servers in a rack, each with the current term and its one vote in it"
      live={live}
      layouts={{ wide, narrow }}
      above={
        <Session
          name="etcd’s log, from all five"
          lines={lines}
          rows={4}
          focus={false}
          on={false}
        />
      }
      onSight={sight}
      draw={(l) => <Cluster l={l} state={live.state} />}
    >
      <Button working={busy} onClick={() => press(false)}>
        Crash the leader
      </Button>
      <Button kind="other" working={busy} onClick={() => press(true)}>
        Split the vote
      </Button>
    </Stage>
  );
}
