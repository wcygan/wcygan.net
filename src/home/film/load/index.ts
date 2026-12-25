/** Brings the scene's parts, in no hurry to give up on a bad connection. Workers make everything that takes long. */
import baja from "../files/baja.bin?url";
import bay from "../files/bay.bin?url";
import { PACKED } from "../pack/bay";
import { early, type Job } from "./early";
import { insist } from "./insist";
import type { Give, JobName, PartName, Parts } from "./make";
import type { News } from "./worker";
import code from "./worker.ts?worker&url";

/** Which worker does what, so that each has about as much to do as the others. */
const WORKERS: Record<JobName, number> = {
  land: 0,
  trees: 1,
  lite: 1,
  baja: 1,
  shapes: 2,
  details: 2,
  shade: 2,
  near: 2,
  far: 2,
  clouds: 2,
};
/** What only shows from close by. Nobody is there for some seconds, so it comes after everything else. */
const LATER: PartName[] = ["baja", "details"];
const JOBS = Object.keys(WORKERS) as JobName[],
  PARTS: PartName[] = [...JOBS, "scenery"],
  job = (name: JobName): Job => [name, WORKERS[name]];
/** What `early` fetches and has done, behind the address of the workers' code: all that the first picture needs. */
export const FIRST: [file: string, packed: Job[], others: Job[]] = [
  bay,
  PACKED.map(job),
  (["trees", "shapes"] as const).map(job),
];
/** Milliseconds without a single byte before a download counts as failed. */
const SILENCE = 10_000;
/** Each part comes as soon as it is ready. */
export type Loading = { [N in PartName]: Promise<Parts[N]> };

/** This browser can't make sense of the files. Trying again won't help. */
export class TooOld extends Error {}

interface Ends {
  done: (part: unknown) => void;
  failed: (error: Error) => void;
}
/** Promises with a name. Whoever waits for one hears when it fails. */
function promises<N extends string>(names: readonly N[]) {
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

/** Tells how much has arrived, from 0 to 1. At 1, everything is there that the first picture needs. */
export function load(
  signal: AbortSignal,
  onProgress: (share: number) => void,
): Loading {
  const begun = window.bayEarly ?? early(code, ...FIRST),
    { workers, broken, news } = begun;
  window.bayEarly = undefined;
  const parts = promises(PARTS),
    told = promises(JOBS),
    give: Give = (name, part) => parts.end(name).done(part),
    stop = () => {
      begun.stop.abort();
      for (const w of workers) w.terminate();
    };
  signal.addEventListener("abort", stop);

  begun.heard = (share) => onProgress(Math.min(0.96, share));
  begun.heard(begun.share);
  let tries = 0;
  /** All of the first file. */
  const arrived = insist(async () => {
    if (tries++) begun.begin();
    const watch = setInterval(() => {
      if (performance.now() - begun.last > SILENCE) begun.stop.abort();
    }, 500);
    try {
      await begun.coming;
    } finally {
      clearInterval(watch);
    }
  }, signal);
  arrived.catch((error) => {
    for (const name of PACKED) told.end(name).failed(error);
  });

  const hear = (n: News) => {
    if ("part" in n) give(n.name, n.part as never);
    else if (n.error) told.end(n.job).failed(new Error(n.error));
    else told.end(n.job).done(null);
  };
  const lose = (n: number) => {
    for (const name of JOBS)
      if (WORKERS[name] === n)
        told.end(name).failed(new Error("Its worker failed"));
  };
  news.splice(0).forEach(hear);
  broken.forEach(lose);
  if (!workers.length) [0, 1, 2].forEach(lose);
  workers.forEach((w, n) => {
    w.onmessage = (e: MessageEvent<News>) => hear(e.data);
    w.onerror = (e) => {
      e.preventDefault();
      lose(n);
    };
  });

  const first = Promise.all(
    PARTS.filter((name) => !LATER.includes(name)).map(
      (name) => parts.all[name],
    ),
  );
  first.then(
    () => onProgress(1),
    () => {},
  );
  const work = JOBS.map(async (name) => {
    let bytes = new ArrayBuffer(0);
    if (LATER.includes(name)) {
      await first;
      if (name === "baja") bytes = await insist(() => read(baja), signal);
      workers[WORKERS[name]]?.postMessage([name, bytes]);
    }
    try {
      await told.all[name];
    } catch {
      // Some browsers can't do all of it in a worker, such as Safari before 16.4. Then the page loads the same code and does it.
      const packed = PACKED.findIndex((part) => part === name);
      if (packed >= 0) {
        await arrived;
        bytes = begun.parts[packed];
      }
      await insist(() => import(/* @vite-ignore */ code), signal);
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

async function read(file: string) {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.arrayBuffer();
}
