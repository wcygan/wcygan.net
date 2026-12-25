/** A pool of database connections, and the queries that borrow them. */

/** A quick lookup by ID, or a query that reads the whole table. */
export type Kind = "lookup" | "scan";
export interface Query {
  n: number;
  kind: Kind;
  /** How long it needs a connection, in seconds. */
  takes: number;
  spent: number;
  /** How long it waited for one. */
  waited: number;
}
export interface Connection {
  id: number;
  work: Query | null;
  /** How long nobody has used it. */
  idle: number;
}
export interface Pool {
  connections: readonly Connection[];
  /** In the order in which they came. */
  waiting: readonly Query[];
  next: number;
  /** The longest wait of a lookup since the pool was last at rest. */
  longest: number;
}

export const length = 4;
/** A lookup takes far less than this. It is slower here, so you can see it. */
const takes: Readonly<Record<Kind, number>> = { lookup: 5, scan: 40 };

export const empty: Pool = {
  connections: Array.from({ length }, (_, i) => ({
    id: 21 + i,
    work: null,
    idle: 0,
  })),
  waiting: [],
  next: 1,
  longest: 0,
};
export const open = (pool: Pool) =>
  pool.connections.filter(({ work }) => !work).length;
export const longest = (pool: Pool) =>
  Math.max(
    pool.longest,
    ...pool.waiting
      .filter(({ kind }) => kind === "lookup")
      .map(({ waited }) => waited),
  );

/** Whoever waits first gets the first connection that is free. */
function lend(pool: Pool): Pool {
  const waiting = [...pool.waiting];
  let longest = pool.longest;
  const connections = pool.connections.map((connection) => {
    if (connection.work || !waiting.length) return connection;
    const work = waiting.shift()!;
    if (work.kind === "lookup") longest = Math.max(longest, work.waited);
    return { ...connection, work, idle: 0 };
  });
  return { ...pool, connections, waiting, longest };
}

export function add(pool: Pool, kind: Kind): Pool {
  const rest = open(pool) === length && !pool.waiting.length;
  const query = { n: pool.next, kind, takes: takes[kind], spent: 0, waited: 0 };
  return lend({
    ...pool,
    waiting: [...pool.waiting, query],
    next: pool.next + 1,
    longest: rest ? 0 : pool.longest,
  });
}

/** Lets some seconds pass, in steps that are short enough to be fair. */
export function advance(pool: Pool, seconds: number): Pool {
  let now = pool;
  for (let left = seconds; left > 1e-9; left -= 0.5) {
    const step = Math.min(left, 0.5);
    now = lend({
      ...now,
      connections: now.connections.map(({ id, work, idle }) => {
        if (!work) return { id, work, idle: idle + step };
        const spent = work.spent + step;
        return spent >= work.takes - 1e-9
          ? { id, work: null, idle: 0 }
          : { id, work: { ...work, spent }, idle: 0 };
      }),
      waiting: now.waiting.map((query) => ({
        ...query,
        waited: query.waited + step,
      })),
    });
  }
  return now;
}
