/** Turn the observed page hit rate into a sample of 1,000 reads. The order
 * is illustrative. Group twenty reads per pulse so a burst stays legible. */
export const requests = 1000;
const misses = requests - Math.round(requests * 0.987);
const group = 20;
export const fromDisk = (i: number) =>
  Math.round(((i + 1) * misses) / requests) >
  Math.round((i * misses) / requests);

export type Route = "query" | "check" | "miss" | "fetch" | "page" | "rows";
interface Pulse {
  route: Route;
  start: number;
  duration: number;
}
const pulses: Pulse[] = [];
const checks: number[] = [];
const diskReads: number[] = [];

for (let first = 0; first < requests; first += group) {
  const query = first === 0 ? 0 : 1580 + (first / group - 1) * 234;
  const check = query + 690;
  const lookup = check + 520;
  const hasMiss = Array.from({ length: group }, (_, i) =>
    fromDisk(first + i),
  ).some(Boolean);
  pulses.push(
    { route: "query", start: query, duration: 690 },
    { route: "check", start: check, duration: 520 },
  );
  checks.push(lookup);
  if (hasMiss) {
    pulses.push(
      { route: "miss", start: lookup, duration: 500 },
      { route: "fetch", start: lookup + 500, duration: 570 },
    );
    diskReads.push(lookup + 500);
  }
  const page = lookup + (hasMiss ? 1070 : 0);
  pulses.push(
    { route: "page", start: page, duration: 520 },
    { route: "rows", start: page + 520, duration: 690 },
  );
}
export const lastMiss = diskReads.at(-1)!;
export const duration =
  Math.max(...pulses.map(({ start, duration }) => start + duration)) + 480;

export function readCounts(elapsed: number) {
  const checked = checks.filter((t) => t <= elapsed).length * group;
  const disk = diskReads.filter((t) => t <= elapsed).length;
  const hits = checked - Math.round((checked * misses) / requests);
  const events = (route: Route, tail = 0) =>
    pulses.filter(
      (p) =>
        p.route === route &&
        p.start < elapsed &&
        elapsed < p.start + p.duration + tail,
    );
  const arrived = (route: Route) =>
    pulses.some((p) => p.route === route && p.start + p.duration <= elapsed);
  return { hits, disk, checked, events, arrived };
}
