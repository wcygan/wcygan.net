/** An example clock in seconds since noon. These are illustrative request
 * times, separate from DeepSeek's measured number of serving machines. */
export const submitted = 1;
export const syncEnd = 6;
export const overnight = 15.5 * 3600;
export const complete = overnight + 4;
export const clock = (sinceNoon: number) => {
  const time = (43200 + Math.floor(sinceNoon)) % 86400;
  return [Math.floor(time / 3600), Math.floor(time / 60) % 60, time % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};

export function ticketAt(now: number, asyncBatch: boolean, i: number) {
  const start = asyncBatch ? overnight : i * 2;
  const finish = asyncBatch ? complete : start + 2;
  const progress = Math.max(0, Math.min(1, (now - start) / (finish - start)));
  const done = now >= finish;
  const label = done
    ? clock(finish)
    : now >= start
      ? "Running"
      : asyncBatch
        ? now >= submitted
          ? "Queued"
          : "Sending"
        : "Waiting";
  return { label, progress, done };
}
