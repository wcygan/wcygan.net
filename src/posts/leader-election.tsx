import { useState } from "react";
import {
  Button,
  column,
  gone,
  heart,
  machine,
  move,
  note,
  onPhone,
  Picture,
  place,
  request,
  row,
  speech,
  union,
  type Point,
  type Scene,
} from "~/pieces";

const names = ["A", "B", "C", "D", "E"];
/** Five machines in a ring, clockwise from the top. */
const at = (name: string): Point => {
  const turn = ((names.indexOf(name) * 72 - 90) * Math.PI) / 180;
  return [2.5 * Math.cos(turn), 2.5 * Math.sin(turn)];
};

interface Moment {
  term: number;
  /** Who has voted, beginning with the one that asked. */
  votes: string;
  says: string;
  leader?: string;
  asks?: string;
  down?: string;
  /** The one whose heartbeats no longer arrive. */
  silent?: string;
}
const moment =
  ({ term, votes, says, leader, asks, down, silent }: Moment): Scene =>
  () => {
    const from = leader ?? silent;
    const others = names.filter((name) => name !== from && name !== down);
    const [left, right] = [at("E")[0] - 0.8, at("B")[0] + 0.8];
    const vote = (name = "") =>
      request(name, {
        w: 0.8,
        name: true,
        ...(name ? { id: `vote ${name}` } : gone),
      });
    const ballot = column([
      note(`Term ${term}`),
      row(
        names.map((_, i) => vote(votes[i])),
        { gap: 0.14 },
      ),
      note(says),
    ]);
    const bubble = speech("Vote for me");
    return union(
      ...names.map((name) =>
        place(
          machine(name, {
            id: name,
            ...(name === leader ? { paint: "follow" } : {}),
            ...(name === down ? gone : {}),
          }),
          ...at(name),
        ),
      ),
      ...(from ? others : []).map((name) => {
        const [a, b] = [at(from!), at(name)];
        return place(
          heart({ id: `heart ${name}`, w: 0.7, ...(silent ? gone : {}) }),
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2,
        );
      }),
      ...(asks
        ? [
            move(
              bubble,
              at(asks)[0] + 0.66 - bubble.box[0],
              at(asks)[1] - 0.4 - bubble.box[3],
            ),
            // On their way from the machines that will vote.
            ...["B", asks === "A" ? "E" : "D"].map((name) =>
              place(vote(name), ...at(name)),
            ),
          ].map((g, i) =>
            i ? { ...g, items: g.items.map((x) => ({ ...x, opacity: 0 })) } : g,
          )
        : []),
      onPhone()
        ? move(ballot, left - ballot.box[0], 3.4 - ballot.box[1])
        : move(ballot, right + 1.7 - ballot.box[0], -ballot.mid[1]),
    );
  };

const votesFor: Readonly<Record<string, string>> = { A: "ABE", C: "CBD" };
const steady = (leader: string, term: number, down?: string): Moment => ({
  term,
  votes: votesFor[leader]!,
  says: `3 of 5, so ${leader} leads`,
  leader,
  down,
});
/** The leader is gone. The others notice, and one of them wins the vote. */
const election = (down: string, next: string, term: number): Moment[] => [
  {
    ...steady(down, term - 1),
    leader: undefined,
    says: `No heartbeat from ${down}`,
    down,
    silent: down,
  },
  { term, votes: next, says: "1 of 5", asks: next, down },
  { term, votes: votesFor[next]!, says: "3 of 5", down },
  steady(next, term, down),
];
const other = (name: string) => (name === "A" ? "C" : "A");
const room = [
  steady("A", 1),
  ...election("A", "C", 2),
  steady("C", 2),
  ...election("C", "A", 3),
].map(moment);

export function Election() {
  const [leader, setLeader] = useState("A");
  const [term, setTerm] = useState(1);
  const [down, setDown] = useState<string>();
  const crash = () => {
    setLeader(other(leader));
    setTerm(term + 1);
    setDown(leader);
  };
  return (
    <Picture
      scene={
        down
          ? election(down, leader, term).map(moment)
          : moment(steady(leader, term))
      }
      room={room}
      label={
        down
          ? `${down} crashed and its heartbeats stopped. ${leader} asked for votes in term ${term}, got three of five, and leads.`
          : `Five machines. ${leader} leads in term ${term}, and sends the others a heartbeat.`
      }
    >
      {down ? (
        <Button kind="other" onClick={() => setDown(undefined)}>
          Start {down} again
        </Button>
      ) : (
        <Button onClick={crash}>Crash the leader</Button>
      )}
    </Picture>
  );
}
