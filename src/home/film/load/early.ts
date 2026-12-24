/** Starts the workers that make the parts of the scene, and fetches the file that most of them are made from. Neither waits for the page, and the page doesn't wait for them. */
import type { JobName } from "./make";
import type { News } from "./worker";

/** What to make, and which of the three workers does it. */
export type Job = [name: JobName, worker: number];

export interface Early {
  /** None where a page may not have workers. */
  workers: Worker[];
  /** Those that didn't start, by number. */
  broken: Set<number>;
  /** What the workers have said while nobody listened. */
  news: News[];
  /** The parts of the file that have come. */
  parts: ArrayBuffer[];
  /** How much of the file that is, from 0 to 1, when the last of it came, and who wants to know. */
  share: number;
  last: number;
  heard?: (share: number) => void;
  /** Fetches the file, and gives every part to its worker as soon as all of it is there. After a failure this can begin again. */
  begin: () => void;
  coming: Promise<void>;
  stop: AbortController;
}

declare global {
  interface Window {
    /** What the page's first script has begun with. */ bayEarly?: Early;
  }
}

/**
 * Begins at once with everything that the first picture needs. `packed` are the jobs that wait for their parts of `file`, in its order, and `others` need no file.
 * Its source is also written into the page's HTML, to run before any other script has arrived, so it must not use anything from outside.
 */
export function early(
  code: string,
  file: string,
  packed: Job[],
  others: Job[],
): Early {
  const e = {
    workers: [],
    broken: new Set(),
    news: [],
    parts: [],
    share: 0,
    begin() {
      const { signal } = (e.stop = new AbortController()),
        bring = async () => {
          const { ok, status, body } = await fetch(file, { signal });
          if (!ok || !body) throw new Error(`${file}: ${status}`);
          const reader = body.getReader(),
            count = packed.length,
            size = (n: number) =>
              all[3 * n] | (all[3 * n + 1] << 8) | (all[3 * n + 2] << 16);
          let all = new Uint8Array(1 << 18),
            got = 0,
            n = 0,
            next = 3 * count,
            total = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (got + value.length > all.length) {
              const more = new Uint8Array(2 * (got + value.length));
              more.set(all);
              all = more;
            }
            all.set(value, got);
            got += value.length;
            e.last = performance.now();
            if (got < 3 * count) continue;
            total ||= packed.reduce((sum, _, i) => sum + size(i), next);
            e.share = got / total;
            e.heard?.(e.share);
            for (; n < count && got >= next + size(n); n++) {
              const part = all.slice(next, (next += size(n))).buffer,
                [name, worker] = packed[n];
              if (e.parts[n]) continue; // it had come before the connection broke
              e.parts[n] = part;
              e.workers[worker]?.postMessage([name, part]);
            }
          }
          if (n < count) throw new Error(`${file} ended too early`);
        };
      e.last = performance.now();
      e.coming = bring();
      e.coming.catch(() => {});
    },
  } as Partial<Early> as Early;
  try {
    for (let n = 0; n < 3; n++) {
      const mine = others.filter(([, worker]) => worker === n),
        // Whatever comes before the code that can do it has to wait. The worker has no address of its own, so it needs a whole one.
        begin = `self.bayJobs=${JSON.stringify(mine)};onmessage=e=>bayJobs.push(e.data);import(${JSON.stringify(new URL(code, location.href).href)}).catch(e=>setTimeout(()=>{throw e}))`,
        w = new Worker(
          URL.createObjectURL(new Blob([begin], { type: "text/javascript" })),
          { type: "module" },
        );
      w.onmessage = (m) => e.news.push(m.data);
      w.onerror = () => e.broken.add(n);
      e.workers.push(w);
    }
  } catch {
    /* the page does the work */
  }
  e.begin();
  return e;
}
