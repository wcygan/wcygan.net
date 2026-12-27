/** The peers chosen in the original example. This is one simulation,
 * not timings measured on a Cassandra cluster. */
export const nodes = [8, 1, 2, 3, 4, 5, 6, 7] as const;
export type Peer = (typeof nodes)[number];

const gossip: Record<Peer, { at: number; picks: readonly Peer[] }> = {
  1: { at: 0.53, picks: [4, 3, 3] },
  2: { at: 0.77, picks: [5, 1, 8] },
  3: { at: 0.12, picks: [4, 6, 4] },
  4: { at: 0.84, picks: [7, 2, 8] },
  5: { at: 0.62, picks: [6, 4, 6] },
  6: { at: 0.76, picks: [3, 7, 2] },
  7: { at: 0.38, picks: [2, 5, 3] },
  8: { at: 0, picks: [1, 7, 1] },
};
export const end = 3;
/** When 10.0.0.1 crashes. It has told one other node by then. */
export const crash = 0.68;

export interface Exchange {
  at: number;
  from: Peer;
  to: Peer;
}
/** Information can travel either way, whoever initiated the exchange.
 * Keep only the first time a peer learns about the new address. */
export function spread(crashes: boolean): Exchange[] {
  const knows = new Set<Peer>([8]);
  const meetings = nodes
    .flatMap((by) =>
      gossip[by].picks.map((to, i) => ({ at: gossip[by].at + i, by, to })),
    )
    .sort((a, b) => a.at - b.at);
  const news: Exchange[] = [];
  for (const { at, by, to } of meetings) {
    if (crashes && at >= crash && (by === 1 || to === 1)) continue;
    if (knows.has(by) === knows.has(to)) continue;
    const [source, target] = knows.has(by) ? [by, to] : [to, by];
    knows.add(target);
    news.push({ at, from: source, to: target });
  }
  return news;
}

/** Exchanges happen at the times in the simulation. Slow the clock down for
 * the reader. The first introduction ends at zero. Once everybody knows,
 * advance to the end of the observation window in one more second. */
export function timeline(crashes: boolean) {
  const intro = 1420;
  const rate = 5600;
  const arrivals = new Map<Peer, number>([[8, 0]]);
  const hops = spread(crashes).map((exchange) => {
    const arrive = intro + exchange.at * rate;
    const start = Math.max(arrivals.get(exchange.from)!, arrive - 2900);
    arrivals.set(exchange.to, arrive);
    return { ...exchange, start, arrive };
  });
  const last = hops.at(-1)!;
  const duration = last.arrive + 1050;
  const seconds = (ms: number) =>
    ms >= last.arrive
      ? last.at + (end - last.at) * Math.min(1, (ms - last.arrive) / 1050)
      : Math.max(0, (ms - intro) / rate);
  return { hops, duration, seconds };
}
