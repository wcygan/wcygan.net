/** Fetches the scene's files and hands each to a worker, so that neither has to wait for the page. */
import type { JobName } from "./make";
import type { News } from "./worker";

/** The address of its file, or nothing if it needs none, and which of the three workers does it. */
export type Job = [name: JobName, file: string, worker: number];

export interface Early {
  /** None where a page may not have workers. */
  workers: Worker[];
  /** Those that didn't start, by number. */
  broken: Set<number>;
  /** What the workers have said while nobody listened. */
  news: News[];
  /** Bytes that have arrived so far, and who wants to know about more. */
  got: number;
  more?: () => void;
  /** The files, each as soon as it has gone to its worker. */
  sent: Map<JobName, Promise<ArrayBuffer>>;
  /** Fetches a file and sends it to its worker. */
  send: (job: Job) => Promise<ArrayBuffer>;
  /** Stops the downloads. */
  over: AbortController;
}

declare global {
  interface Window {
    /** What the page's first script has begun with. */ bayEarly?: Early;
  }
}

/** Begins with everything at once. Its source is also written into the page's HTML, to run before any other script has arrived, so it must not use anything from outside. */
export function early(code: string, jobs: Job[]): Early {
  /** Milliseconds without a single byte of any file before the unfinished downloads count as failed. A file alone may well wait longer for its turn on a slow connection. */
  const silence = 8_000,
    over = new AbortController();
  let last = performance.now();
  const e: Early = {
    workers: [],
    broken: new Set(),
    news: [],
    got: 0,
    sent: new Map(),
    over,
    async send([name, file, n]) {
      let bytes = new ArrayBuffer(0);
      if (file) {
        const stop = new AbortController(),
          end = () => stop.abort(new Error(`${file} stopped coming`)),
          stopped = new Promise<never>((_, no) =>
            stop.signal.addEventListener("abort", () => no(stop.signal.reason)),
          ),
          watch = setInterval(() => {
            if (performance.now() - last > silence) end();
          }, 500);
        last = performance.now();
        over.signal.addEventListener("abort", end);
        try {
          const answer = await Promise.race([
              fetch(file, { signal: stop.signal, priority: "low" }),
              stopped,
            ]),
            all: Uint8Array[] = [];
          if (!answer.ok || !answer.body)
            throw new Error(`${file}: ${answer.status}`);
          for (const from = answer.body.getReader(); ; ) {
            const { done, value } = await Promise.race([from.read(), stopped]);
            if (done) break;
            all.push(value);
            e.got += value.length;
            last = performance.now();
            e.more?.();
          }
          const joined = new Uint8Array(
            all.reduce((sum, a) => sum + a.length, 0),
          );
          let at = 0;
          for (const a of all) {
            joined.set(a, at);
            at += a.length;
          }
          bytes = joined.buffer;
        } finally {
          clearInterval(watch);
          over.signal.removeEventListener("abort", end);
        }
      }
      e.workers[n]?.postMessage({ job: name, bytes });
      return bytes; // a copy goes to the worker, so the page still has them if that one fails
    },
  };
  try {
    for (let n = 0; n < 3; n++) {
      const w = new Worker(code, { type: "module" });
      w.onmessage = (m) => e.news.push(m.data);
      w.onerror = () => e.broken.add(n);
      e.workers.push(w);
    }
  } catch {
    /* the page does the work */
  }
  for (const job of jobs) {
    const sent = e.send(job);
    sent.catch(() => {});
    e.sent.set(job[0], sent);
  }
  return e;
}
