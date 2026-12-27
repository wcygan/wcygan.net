/** The part of Raft that decides which writes survive. */

export interface Entry {
  value: string;
  /** The election round in which a leader added it. */
  term: number;
}
export type Log = readonly Entry[];
export const names = ["A", "B", "C", "D", "E"] as const;
export type Name = (typeof names)[number];
export interface Machine {
  name: Name;
  on: boolean;
  log: Log;
}
export type Machines = readonly Machine[];

export const majority = Math.floor(names.length / 2) + 1;

/** Above zero if the first log is newer: a later last term, or a longer log. */
export const compare = (a: Log, b: Log) =>
  (a.at(-1)?.term ?? 0) - (b.at(-1)?.term ?? 0) || a.length - b.length;

/** A machine never votes for someone whose log is older than its own. */
export const votes = (machines: Machines, candidate: Machine) =>
  machines.filter(({ on, log }) => on && compare(log, candidate.log) <= 0);

const same = (a: Entry | undefined, b: Entry | undefined) =>
  a?.term === b?.term && a?.value === b?.value;
/** Who has the entry at that position, whether or not they have power. */
export const holders = (machines: Machines, position: number, entry: Entry) =>
  machines.filter(({ log }) => same(log[position], entry));

/** Who has something else, or less, than the leader. */
export const behind = (machines: Machines, leader: Machine) =>
  machines.filter(
    ({ on, log }) =>
      on &&
      (log.length !== leader.log.length ||
        log.some((entry, i) => !same(entry, leader.log[i]))),
  );

/** Someone with an old log asks first, if there is one, and then the newest. */
export function candidates(machines: Machines): Machine[] {
  const on = machines.filter((machine) => machine.on);
  const newest = on.reduce((a, b) => (compare(b.log, a.log) > 0 ? b : a));
  const old = on.filter(({ log }) => compare(log, newest.log) < 0).at(-1);
  return old ? [old, newest] : [newest];
}

/** One possible election. A candidate with a shorter log may still win if the
 * missing write wasn't committed. At most one of the five servers is down. */
export function elect(machines: Machines): Machine {
  return candidates(machines).find(
    (candidate) => votes(machines, candidate).length >= majority,
  )!;
}
