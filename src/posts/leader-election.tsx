import { memo, useRef } from "react";
import { Button } from "~/pieces";
import { arcOf, Countdown, Crown, Skull, Node, ringOf } from "~/pieces/nodes";
import { Check, Screen, Typed } from "~/pieces/screen";
import {
  isCalm,
  Spots,
  Stage,
  useServer,
  type Box,
  type Live,
  type Tools,
} from "~/pieces/server";
import { ending, Flows } from "~/pieces/systems";

const names = ["A", "B", "C", "D", "E"] as const;
type Name = (typeof names)[number];
type Place = "term" | Name | `${Name}.vote`;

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
interface Answer {
  from: Name;
  to: Name;
  yes: boolean;
}
interface State extends Live<Place> {
  machines: readonly Machine[];
  split: boolean;
  /** Milliseconds. A message is much faster than a timer. */
  clock: number;
  /** The heartbeats that are on their way, and how far they are. */
  beat: { from: Name; at: number } | null;
  /** Who asks for votes in the newest term, and what they were told so far. */
  asks: readonly Name[];
  answers: readonly Answer[];
}

/** The time from one heartbeat to the next, and how long one is on its way. */
const [period, travel] = [60, 24];
/**
 * How long each of the others waits, from the one after the leader on. It is
 * random, from 150 to 300 ms. The next leader is the one with the shortest.
 */
const waits = [160, 236, 292, 174];
const retry = [152, 268, 226, 294];
const longest = 300;
const after = (leader: Name, i: number) =>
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
  split: false,
  machines: led("A", 2, "AAAAA"),
  clock: 28,
  beat: null,
  asks: [],
  answers: [],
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
const law = "Two groups of three would need a voter in common.";
/** What there is to see before anything moves. */
const done: State = {
  ...fresh,
  machines: led("B", 3, "-BBBE"),
  asks: ["B", "E"],
  answers: [
    { from: "D", to: "B", yes: true },
    { from: "D", to: "E", yes: false },
    { from: "C", to: "B", yes: true },
  ],
  lines: [
    ...fresh.lines,
    "B became candidate at term 3",
    "E became candidate at term 3",
    "D cast MsgVote for B at term 3",
    "D rejected MsgVote from E at term 3",
    "C cast MsgVote for B at term 3",
    "B became leader at term 3",
    "A became follower at term 3",
  ],
  focus: "B",
  says: `B wins with three votes. ${law}`,
};

const termOf = (machines: State["machines"]) =>
  Math.max(...machines.map(({ term }) => term));
/** Its own vote, and everyone who said yes. */
const votesOf = (answers: readonly Answer[], name: Name) =>
  1 + answers.filter(({ to, yes }) => yes && to === name).length;

function useElection() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  /** Whether anyone is looking, so the heartbeats are worth drawing. */
  const seen = useRef(false);
  const before = useRef(fresh);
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
    await pass(tools, period - travel, 760);
  };
  /** Nothing else happens, so the leader just goes on. */
  const rest = () =>
    run(async (tools) => {
      set({ busy: false });
      while (!tools.calm && seen.current) await beat(tools);
    });

  /** A machine starts a new term, or joins it, and votes for itself. */
  const stand = ({ print }: Tools<Place>, name: Name, wait: number) => {
    const { machines, clock, asks, answers } = now.current;
    const term = find(name).term + 1;
    const starts = term > termOf(machines);
    change(name, { role: "candidate", term, vote: name, heard: clock, wait });
    set({
      asks: starts ? [name] : [...asks, name],
      answers: starts ? [] : answers,
    });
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

  /** Whoever asked second is blue. */
  const paint = (name: Name) => ({ second: now.current.asks[1] === name });
  const ask = { ms: 1100, tail: ending, focus: null };
  const reply = async (
    { send }: Tools<Place>,
    from: Name,
    to: Name,
    yes: boolean,
  ) => {
    const how = { ms: 1030, tail: ending, focus: null, ...paint(to) };
    await send(from, to, yes ? "yes" : "no", how);
    set({ answers: [...now.current.answers, { from, to, yes }] });
  };
  type Four = [first: Name, other: Name, both: Name, second: Name];

  /** Two ask for votes, and the machine that both ask can only vote once. */
  const win = async (tools: Tools<Place>, four: Four, term: number) => {
    const { look, send, print } = tools;
    const [first, other, both, second] = four;
    await look(
      first,
      `${first} asks ${other} and ${both} for their votes.`,
      1100,
    );
    set({ focus: null });
    await Promise.all([
      send(first, both, "request", ask),
      send(first, other, "request", ask),
      pass(tools, 5, 1480),
    ]);
    vote(tools, both, first);
    await look(
      `${both}.vote`,
      `${both} records its vote for ${first} before replying.`,
      1570,
    );
    set({ focus: null });
    await reply(tools, both, first, true);
    await look(first, `${first} has two votes, its own and ${both}’s.`, 1320);
    await look(second, `${second} asks ${both} for the same vote.`, 1100);
    set({ focus: null });
    await send(second, both, "request", { ...ask, ...paint(second) });
    print(`${both} rejected MsgVote from ${second} at term ${term}`);
    await look(
      `${both}.vote`,
      `${both} already voted in term ${term}. It turns ${second} down.`,
      1570,
    );
    set({ focus: null });
    await reply(tools, both, second, false);
    vote(tools, other, first);
    await look(`${other}.vote`, `${other} votes for ${first} too.`, 1150);
    set({ focus: null });
    await reply(tools, other, first, true);
    set({ says: `That’s three of five. ${first} is the new leader.` });
  };

  /** Each of the two gets one more vote, so everyone has to wait again. */
  const tie = async (tools: Tools<Place>, four: Four, term: number) => {
    const { look, send, pause } = tools;
    const [first, other, both, second] = four;
    await look(
      first,
      `This time, ${first} reaches ${other} first, and ${second} reaches ${both} first.`,
      1300,
    );
    set({ focus: null });
    await Promise.all([
      send(first, other, "request", ask),
      send(second, both, "request", { ...ask, ...paint(second) }),
      pass(tools, 5, 1480),
    ]);
    vote(tools, other, first);
    vote(tools, both, second);
    await pause(900);
    await Promise.all([
      reply(tools, other, first, true),
      reply(tools, both, second, true),
    ]);
    await look(first, `Two votes each. No one wins term ${term}.`, 2010);
    for (const [i, name] of four.entries())
      change(name, { wait: retry[i]!, heard: now.current.clock });
    set({
      focus: first,
      says: "They wait again, each for a new random time.",
    });
    await pass(tools, retry[0]!, 2160);
    await look(
      "term",
      `${first} starts term ${term + 1}. In a new term, everyone has a new vote.`,
      1100,
    );
    stand(tools, first, 240);
    await pause(900);
    set({ focus: null });
    await Promise.all(
      [other, both, second].map(async (name, i) => {
        await pause(i * 500);
        await send(first, name, "request", ask);
        vote(tools, name, first);
        await pause(500);
        await reply(tools, name, first, true);
      }),
    );
    set({ says: `${first} has four of five votes, so it leads now.` });
  };

  /** The leader crashes, and the others choose a new one. */
  const crash = async (tools: Tools<Place>, tied: boolean) => {
    const { look, pause, print } = tools;
    const old = leader();
    const four = [1, 2, 3, 4].map((i) => after(old, i)) as Four;
    const [first, , , second] = four;
    const term = termOf(now.current.machines) + 1;

    change(old, { on: false, role: "follower" });
    await Promise.all([
      look(old, `${old} crashes, and its heartbeats stop.`, 1640),
      arrive(tools).then(() => pass(tools, 36, 1400)),
    ]);
    set({
      focus: first,
      says: `${first}’s timer runs out first.`,
    });
    const { heard, wait } = find(first);
    await pass(tools, heard + wait - now.current.clock, 1970);
    await look(
      "term",
      `${first} starts term ${term} and votes for itself.`,
      800,
    );
    stand(tools, first, 220);
    await pause(805);
    const late = find(second);
    await pass(tools, late.heard + late.wait - now.current.clock, 500);
    await look(
      second,
      `${second}’s timer runs out too. It votes for itself.`,
      600,
    );
    stand(tools, second, 260);
    await pause(850);

    await (tied ? tie : win)(tools, four, term);
    change(first, { role: "leader" });
    for (const [i, wait] of waits.entries())
      change(after(first, i + 1), { wait });
    print(`${first} became leader at term ${find(first).term}`);
    set({ focus: first });
    await pause(1160);
    set({ focus: null });
    await beat(tools);
    change(old, { on: true, heard: now.current.clock });
    set({
      focus: old,
      says: `${old} is back. It starts as a follower, and hears from ${first}.`,
    });
    await pause(850);
    set({ focus: null });
    await beat(tools);
    await look(
      first,
      tied
        ? `Nobody got three votes in term ${term}. ${first} won in term ${term + 1}.`
        : `${first} wins. ${law}`,
      0,
    );
  };

  // A reader can try the other outcome while this election is running.
  const press = (split: boolean) => {
    if (!now.current.busy) before.current = now.current;
    set({ ...before.current, split });
    void run((tools) => crash(tools, split)).then(rest);
  };
  const play = () =>
    void run(async (tools) => {
      before.current = fresh;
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
    if (now.current.busy) return;
    if (there) void rest();
    else {
      stop();
      if (isCalm()) set({ beat: null });
    }
  };
  return { state, press, again, play, stop, sight };
}

/** A vote stays beside its voter, clear of all traffic on the ring. */
const [size, timer] = [39, 38];
const spots = ringOf([171, 210], 126, names.length);
const spotOf = (name: Name) => spots[names.indexOf(name)]!;
const wayOf = (from: Name, to: Name) =>
  arcOf(spotOf(from), spotOf(to), size + 1.8);
const above = (name: Name) => name === "A" || name === "B" || name === "E";
const ballotOf = (name: Name): Box => {
  const [x, y] = spotOf(name);
  return { x: x - 32, y: y + (above(name) ? -69 : 51), w: 64, h: 18 };
};
const title: Box = { x: 10, y: 10, w: 80, h: 28 };
const boxes = Object.fromEntries([
  ["term", title],
  ...names.flatMap((name) => {
    const [x, y] = spotOf(name);
    return [
      [name, { x: x - 41, y: y - 41, w: 82, h: 82 }],
      [`${name}.vote`, ballotOf(name)],
    ];
  }),
]);

interface Layout {
  width: number;
  height: number;
  log: Box;
  rows: number;
  step: number;
}
const wide: Layout = {
  width: 644,
  height: 402,
  log: { x: 354, y: 0, w: 290, h: 402 },
  rows: 13,
  step: 26,
};
const narrow: Layout = {
  width: 342,
  height: 534,
  log: { x: 0, y: 408, w: 342, h: 126 },
  rows: 4,
  step: 21,
};

type Still = Pick<State, "machines" | "asks" | "answers" | "focus" | "lines">;
/** A passing heartbeat needn't redraw the log, ballots or nodes. */
const Ring = memo(function Ring({
  l,
  machines,
  asks,
  answers,
  focus,
  lines,
}: Still & { l: Layout }) {
  const term = termOf(machines);
  const deciding = answers.filter(({ yes, to }) => yes && to === asks[0])[1];
  const paint = (name: Name | null) => ({
    hot: name !== null && name === asks[0],
    second: name !== null && name === asks[1],
  });
  return (
    <>
      <text className="heading" x={title.x + 6} y={title.y + 20}>
        Term {term}
      </text>
      <text className="role" x={330} y={29} textAnchor="end">
        3 votes to win
      </text>
      {machines.map(({ name, on, role, term: at, vote }) => {
        const leader = on && role === "leader";
        const asked = on && role !== "follower" && asks.includes(name);
        const letterY = asked ? -8 : 1;
        const voted = at === term ? vote : null;
        const refused = answers.find(
          (answer) => answer.from === name && !answer.yes,
        );
        const [x] = spotOf(name);
        const y = ballotOf(name).y + 13;
        return (
          <g key={name}>
            <Node
              at={spotOf(name)}
              r={size}
              off={!on}
              leads={leader}
              {...(asked ? paint(name) : {})}
            >
              {leader && <Crown x={-10} y={letterY - 7} />}
              {!on && <Skull x={-10} y={letterY - 7} />}
              <text className="letter" x={leader || !on ? 11 : 0} y={letterY}>
                {name}
              </text>
              <text y={asked ? 7 : 17}>{on ? role : "crashed"}</text>
              {asked && (
                <text
                  className="number"
                  y={22}
                >{`${votesOf(answers, name)} of 5`}</text>
              )}
            </Node>
            <text
              className="column"
              data-strong={!!voted || undefined}
              x={x}
              y={y}
            >
              {voted ? `vote ${voted}` : "no vote"}
            </text>
            {refused && (
              <text
                className="column refusal"
                x={x}
                y={y + (above(name) ? -15 : 16)}
              >
                no to {refused.to}
              </text>
            )}
            {deciding?.from === name && <Check x={x + 38} y={y - 5} />}
          </g>
        );
      })}
      <Screen box={l.log} title="etcd log · all five nodes" />
      <Typed
        x={l.log.x + 16}
        y={l.log.y + 52}
        step={l.step}
        small
        cursor={false}
        lines={lines.slice(-l.rows).map((line, i, all) => ({
          words: [line],
          answer: i < all.length - 1,
        }))}
      />
      <Spots focus={focus} boxes={boxes} />
    </>
  );
});

function Cluster({ l, state }: { l: Layout; state: State }) {
  const { clock, beat, machines, asks, answers, flights, focus, lines } = state;
  return (
    <>
      <Flows
        lines={[
          ...answers.map(({ from, to, yes }) => ({
            points: wayOf(from, to),
            off: !yes,
            lit: yes ? 1 : 0,
            second: asks[1] === to,
          })),
          ...flights.map(({ from, to, text, second, at }) => ({
            points: wayOf(from as Name, to as Name),
            bare: true,
            events: [at],
            second,
            trace: text === "yes",
            off: text === "no",
          })),
          // Only votes leave a trace. The leader keeps sending heartbeats.
          ...(beat
            ? machines
                .filter(({ name, on }) => on && name !== beat.from)
                .map(({ name }) => ({
                  points: wayOf(beat.from, name),
                  drawn: true,
                  events: [
                    beat.at < 0.8 ? beat.at / 0.8 : 1 + (beat.at - 0.8) / 0.2,
                  ],
                }))
            : []),
        ]}
      />
      <Ring {...{ l, machines, asks, answers, focus, lines }} />
      {machines.map(
        ({ name, on, role, heard, wait }) =>
          on &&
          role !== "leader" && (
            <Countdown
              key={name}
              at={spotOf(name)}
              r={timer}
              left={Math.min(heard + wait - clock, wait) / longest}
            />
          ),
      )}
    </>
  );
}

/** Five nodes and their votes. The reader can crash the one that leads. */
export function Election() {
  const { press, sight, ...live } = useElection();
  const { busy, split } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="Five etcd nodes, each with a timer and a vote. The check marks the vote that wins the election."
      live={live}
      layouts={{ wide, narrow }}
      onSight={sight}
      draw={(l) => <Cluster l={l} state={live.state} />}
    >
      <Button working={busy && !split} onClick={() => press(false)}>
        Crash the leader
      </Button>
      <Button kind="other" working={busy && split} onClick={() => press(true)}>
        Split the vote
      </Button>
    </Stage>
  );
}
