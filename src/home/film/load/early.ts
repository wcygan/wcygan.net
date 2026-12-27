/** Fetches what the workers run and the file that a visit begins with, and starts the workers that make the parts of the scene out of it. The page doesn't wait for any of that. */
import type { News, Work } from "./worker";

export interface Early {
  /** Starts the workers, if they aren't there yet. */
  staff: () => void;
  /** None where a page may not have workers. */
  workers: Worker[];
  /** Those that didn't start, by number. */
  broken: Set<number>;
  /** What the workers have said while nobody listened. */
  news: News[];
  /** The parts of the file that have come: which worker has each, and what it was told. */
  parts: [worker: number, work: Work][];
  /** How much of the file that is, from 0 to 1, when the last of it came, and who wants to know. */
  share: number;
  last: number;
  heard?: (share: number) => void;
  /** Fetches the file, and gives every part to its worker as soon as all of it is there. After a failure this can begin again. */
  begin: () => void;
  coming?: Promise<void>;
  stop: AbortController;
}

declare global {
  interface Window {
    /** What the page's first script has begun with. */ bayEarly?: Early;
  }
}

/**
 * Begins at once with everything that the first picture needs, except for `file`, which is a bundle and waits for `begin`. `code` is what the workers run, and
 * `others` is the work that needs no file, worker by worker.
 * Its source is also written into the page's HTML, to run before any other script has arrived, so it must not use anything from outside.
 */
export function early(code: string, file: string, others: Work[][]): Early {
  // The still goes first. Safari always lets those with a high priority go first, but holds back the ones with a low one until almost everything else is there.
  const priority = /Apple/.test(navigator.vendor) ? "auto" : "low";
  const e = {
    workers: [],
    broken: new Set(),
    news: [],
    parts: [],
    share: 0,
    begin() {
      const { signal } = (e.stop = new AbortController()),
        // The browser may have kept what went wrong before.
        cache = e.last ? "reload" : "default",
        bring = async () => {
          const { ok, status, body } = await fetch(file, {
            signal,
            cache,
            priority,
          });
          if (!ok || !body) throw new Error(`${file}: ${status}`);
          const reader = body.getReader(),
            // See bundle.ts for what the first bytes say about the parts.
            about = (n: number, i: number) => all[1 + 6 * n + i],
            size = (n: number) =>
              about(n, 3) | (about(n, 4) << 8) | (about(n, 5) << 16);
          let all = new Uint8Array(1 << 18),
            got = 0,
            n = 0,
            next = 0,
            count = 0,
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
            if (!next) {
              count = all[0];
              if (got < 1 + 6 * count) continue;
              total = next = 1 + 6 * count;
              for (let i = 0; i < count; i++) total += size(i);
            }
            e.share = got / total;
            e.heard?.(e.share);
            for (; n < count && got >= next + size(n); n++) {
              const part = all.slice(next, (next += size(n))).buffer,
                worker = about(n, 0) >> 4,
                work: Work = [
                  about(n, 0) & 15,
                  about(n, 1) | (about(n, 2) << 8),
                  part,
                ];
              if (e.parts[n]) continue; // it had come before the connection broke
              e.parts[n] = [worker, work];
              e.workers[worker]?.postMessage(work);
            }
          }
          if (!count || n < count) throw new Error(`${file} ended too early`);
        };
      e.last = performance.now();
      e.coming = bring();
      e.coming.catch(() => {});
    },
  } as Partial<Early> as Early;
  // Chrome sends one piece of code after the other, but lets all else share the connection. So it hears of this as code first, or the film's own would come before it.
  if (priority === "low")
    document.head.append(
      Object.assign(document.createElement("link"), {
        rel: "modulepreload",
        href: code,
        crossOrigin: "anonymous",
        fetchPriority: "low",
      }),
    );
  // The page fetches it once for all of them. If they did, browsers would find it more urgent than the still.
  const text = fetch(code, { priority }).then((answer) => {
    if (!answer.ok) throw new Error(`${code}: ${answer.status}`);
    return answer.text();
  });
  text.catch(() => {});
  let there = false;
  e.staff = () => {
    if (there) return;
    there = true;
    try {
      others.forEach((mine, n) => {
        // Whatever comes before the code that can do it has to wait. The only text that comes is that code. To load it from an address would take longer.
        const begin = `self.bayJobs=${JSON.stringify(mine)};onmessage=({data})=>{typeof data=="string"?(0,eval)("'use strict';"+data):bayJobs.push(data)}`,
          w = new Worker(
            URL.createObjectURL(new Blob([begin], { type: "text/javascript" })),
          );
        w.onmessage = (m) => e.news.push(m.data);
        w.onerror = () => e.broken.add(n);
        e.workers.push(w);
        text.then(
          (code) => w.postMessage(code),
          () => w.dispatchEvent(new Event("error", { cancelable: true })),
        );
      });
    } catch {
      /* the page does the work */
    }
    for (const [worker, work] of e.parts) e.workers[worker]?.postMessage(work);
  };
  // They hold the page up a little, and have nothing to do before their code is there. So the page is shown first, unless that takes longer.
  requestAnimationFrame(() => setTimeout(e.staff));
  text.then(e.staff, e.staff);
  return e;
}
