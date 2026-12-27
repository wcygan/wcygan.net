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
  elapsed: number;
  timedOut: number;
  /** The last two requests that never reached MySQL, and when they left. */
  missed: readonly { query: Query; at: number }[];
  /** The longest wait of a lookup since the pool was last at rest. */
  longest: number;
}

export const length = 4;
/** Maximum time to borrow a connection in this example, in seconds. */
export const limit = 15;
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
  elapsed: 0,
  timedOut: 0,
  missed: [],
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

/** Advance to the next release or deadline. A wait that reaches the
 * limit expires before a connection freed at that instant can be lent. */
export function advance(pool: Pool, seconds: number): Pool {
  let now = pool;
  let left = seconds;
  while (left > 1e-9) {
    const step = Math.min(
      left,
      ...now.connections.map(({ work }) =>
        work ? work.takes - work.spent : Infinity,
      ),
      limit - (now.waiting[0]?.waited ?? -Infinity),
    );
    const elapsed = now.elapsed + step;
    const queue = now.waiting.map((q) => ({ ...q, waited: q.waited + step }));
    const failed = queue.filter((q) => q.waited >= limit - 1e-9);
    now = lend({
      ...now,
      elapsed,
      timedOut: now.timedOut + failed.length,
      missed: failed.length
        ? [
            ...now.missed,
            ...failed.map((query) => ({ query, at: elapsed })),
          ].slice(-2)
        : now.missed,
      waiting: queue.slice(failed.length),
      connections: now.connections.map(({ id, work, idle }) => {
        if (!work) return { id, work, idle: idle + step };
        const spent = work.spent + step;
        return spent >= work.takes - 1e-9
          ? { id, work: null, idle: 0 }
          : { id, work: { ...work, spent }, idle: 0 };
      }),
    });
    left -= step;
  }
  return now;
}
