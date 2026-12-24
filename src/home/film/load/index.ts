/** Brings the scene's parts, in no hurry to give up on a bad connection. Workers make everything that takes long. */
import baja from "../files/baja.bin?url";
import clouds from "../files/clouds.avif?url";
import far from "../files/far.avif?url";
import land from "../files/land.bin?url";
import near from "../files/near.avif?url";
import shade from "../files/shade.avif?url";
import { early, type Job } from "./early";
import type { Give, PartName, Parts } from "./make";
import type { News } from "./worker";
import code from "./worker.ts?worker&url";

/** All there is to do. Each worker has about the same amount of work, and does first what the scene needs first. */
export const JOBS: Job[] = [
  ["land", land, 0],
  ["trees", "", 1],
  ["baja", baja, 1],
  ["shapes", "", 2],
  ["shade", shade, 2],
  ["near", near, 2],
  ["far", far, 2],
  ["clouds", clouds, 2],
];
const PARTS: PartName[] = [...JOBS.map(([name]) => name), "scenery"];
/** About how many bytes the files have together, for the progress bar. */
const BYTES = 538_000;
/** Milliseconds to wait before each new try. */
const PAUSES = [400, 1_500, 4_000];

/** Each part comes as soon as it is ready. */
export type Loading = { [N in PartName]: Promise<Parts[N]> };

/** This browser can't make sense of the files. Trying again won't help. */
export class TooOld extends Error {}

interface Ends {
  done: (part: unknown) => void;
  failed: (error: Error) => void;
}
/** Promises with a name. Whoever waits for one hears when it fails. */
function promises<N extends string>(names: N[]) {
  const ends = new Map<N, Ends>(),
    all = Object.fromEntries(
      names.map((name) => {
        const p = new Promise((done, failed) =>
          ends.set(name, { done, failed }),
        );
        p.catch(() => {});
        return [name, p];
      }),
    ) as Record<N, Promise<unknown>>;
  return { all, end: (name: N) => ends.get(name)! };
}

export function load(
  signal: AbortSignal,
  onProgress?: (share: number) => void,
): Loading {
  const begun = window.bayEarly ?? early(code, JOBS),
    { workers, sent } = begun;
  window.bayEarly = undefined;
  const parts = promises(PARTS),
    told = promises(JOBS.map(([name]) => name)),
    give: Give = (name, part) => parts.end(name).done(part),
    stop = () => {
      begun.over.abort();
      for (const w of workers) w.terminate();
    };
  begun.more = () => onProgress?.(Math.min(0.96, begun.got / BYTES));
  begun.more();
  signal.addEventListener("abort", stop);

  const hear = (news: News) => {
    if ("part" in news) give(news.name, news.part as never);
    else if (news.error) told.end(news.job).failed(new Error(news.error));
    else told.end(news.job).done(null);
  };
  const lose = (n: number) => {
    for (const [name, , worker] of JOBS)
      if (worker === n) told.end(name).failed(new Error("Its worker failed"));
  };
  begun.news.splice(0).forEach(hear);
  begun.broken.forEach(lose);
  if (!workers.length) [0, 1, 2].forEach(lose);
  workers.forEach((w, n) => {
    w.onmessage = (e: MessageEvent<News>) => hear(e.data);
    w.onerror = (e) => {
      e.preventDefault();
      lose(n);
    };
  });

  const work = JOBS.map(async (job) => {
    const [name] = job,
      bytes = await insist(signal, () => {
        const first = sent.get(name);
        sent.delete(name);
        return first ?? begun.send(job);
      });
    // Some browsers can't do all of it in a worker, such as Safari before 16.4. Then the page loads the same code and does it.
    try {
      await told.all[name];
    } catch {
      await insist(signal, () => import(/* @vite-ignore */ code));
      try {
        await window.bayMake!(name, bytes, give);
      } catch (error) {
        throw new TooOld(String(error));
      }
    }
  });
  Promise.all(work).catch((error) => {
    for (const name of PARTS) parts.end(name).failed(error);
  });
  Promise.allSettled(work).then(() => {
    signal.removeEventListener("abort", stop);
    stop();
  });
  return parts.all as Loading;
}

/** Does something that needs the connection. If that fails it tries again a few times, and waits while there is no connection at all. */
export async function insist<T>(
  signal: AbortSignal,
  attempt: () => Promise<T>,
): Promise<T> {
  for (let tries = 0; ; tries++) {
    signal.throwIfAborted();
    try {
      return await attempt();
    } catch (error) {
      if (signal.aborted || tries >= PAUSES.length) throw error;
    }
    await new Promise<void>((go) => {
      if (navigator.onLine === false)
        addEventListener("online", () => go(), { once: true });
      else setTimeout(go, PAUSES[tries]);
    });
  }
}
