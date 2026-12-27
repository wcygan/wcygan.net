/** Brings the scene's parts, in no hurry to give up on a bad connection. Workers make everything that takes long. */
import { LAKE } from "virtual:home-film-files";
import baja from "../files/baja.bin?url";
import { OPENINGS, startOf } from "../openings";
import { KINDS } from "../pack/bundle";
import type { Chosen } from "../still";
import { early } from "./early";
import { insist } from "./insist";
import type { JobName, Parts } from "./make";
import type { News, Work } from "./worker";
import code from "./worker.ts?worker&url";

/** What each worker makes at the start without a file. Whatever the file brings for the first picture says itself who makes it. */
export const OTHERS: Work[][] = [[], [["trees"]], [["shapes"]]];
/** Who makes what comes later. The first one stays for as long as the film runs, and brings the shore. */
const LATER = {
  land: 0,
  block: 0,
  shore: 0,
  far: 1,
  baja: 1,
  clouds: 2,
  details: 2,
} satisfies Partial<Record<JobName, number>>;
/** After these, only the first worker still has something to do. */
const LAST = ["far 1", "baja 0", "clouds 1", "details 0"];
/** Milliseconds without a single byte before a download counts as failed. */
const SILENCE = 10_000;

/** This browser can't make sense of the files. Trying again won't help. */
export class TooOld extends Error {}

/** Brings parts, each as soon as it is ready. Where one comes more than once, `n` tells which. */
export interface Loading {
  /** What the first picture needs, and is on its way already. Each block can be had only once. */
  first<N extends JobName>(name: N, n?: number): Promise<Parts[N]>;
  /** What comes after that, on demand. If it fails it can be asked for again. */
  later<N extends keyof typeof LATER>(name: N, n?: number): Promise<Parts[N]>;
}

interface Wait {
  promise: Promise<unknown>;
  done: (part: unknown) => void;
  failed: (error: unknown) => void;
  over?: boolean;
  /** Somebody has it, so nobody else needs it. */ taken?: boolean;
}

/** Tells how much has arrived, from 0 to 1. At 1, everything is there that the first picture needs. */
export function load(
  { n, tall }: Pick<Chosen, "n" | "tall">,
  signal: AbortSignal,
  onProgress: (share: number) => void,
): Loading {
  const begun =
      window.bayEarly ??
      early(
        // The same as in home-film-plugin.ts.
        import.meta.env.DEV
          ? `data:text/javascript,import(location.origin+${JSON.stringify(code)})`
          : code,
        LAKE + startOf(n % OPENINGS.length, tall),
        OTHERS,
      ),
    { workers, broken, news } = begun,
    /** Everything that somebody waits for or has not asked for yet. */
    waits = new Map<string, Wait>(),
    /** What the workers have to do, and what for. */
    asked = new Map<string, { worker: number; work: Work }>(),
    last = new Set(LAST);
  window.bayEarly = undefined;
  begun.staff();
  if (!begun.coming) begun.begin();
  let lost: unknown,
    /** So many parts of the first file have been noted. */
    noted = 0;

  const wait = (key: string) => {
    let w = waits.get(key);
    if (!w) {
      w = {} as Wait;
      w.promise = new Promise((done, failed) => {
        Object.assign(w!, { done, failed });
      });
      w.promise.catch(() => {});
      waits.set(key, w);
      if (lost) w.failed(lost);
    }
    return w;
  };
  const end = (key: string, how: (w: Wait) => void) => {
    const w = wait(key);
    how(w);
    w.over = true;
    asked.delete(key);
    if (w.taken) waits.delete(key);
    if (last.delete(key) && !last.size)
      for (const w of workers.slice(1)) w.terminate();
  };
  /** The whole film ends with this. */
  const lose = (error: unknown) => {
    lost ??= error;
    for (const w of waits.values()) w.failed(lost);
  };
  const stop = () => {
    begun.stop.abort();
    for (const w of workers) w.terminate();
    lose(signal.reason);
  };
  signal.addEventListener("abort", stop, { once: true });

  /** Some browsers can't do all of it in a worker, such as Safari before 16.4. Then the page loads the same code and does it. */
  const redo = async (key: string) => {
    const [what, n = 0, bytes = new ArrayBuffer(0)] = asked.get(key)!.work;
    asked.delete(key);
    try {
      await insist(() => import(/* @vite-ignore */ code), signal);
      const part = await window.bayMake!(nameOf(what), n, bytes).catch(
        (error) => {
          throw new TooOld(String(error));
        },
      );
      end(key, (w) => w.done(part));
    } catch (error) {
      end(key, (w) => w.failed(error));
    }
  };
  const give = (worker: number, work: Work, posted = false) => {
    const key = keyOf(work);
    if (waits.get(key)?.over) return;
    asked.set(key, { worker, work });
    if (broken.has(worker) || !workers[worker]) void redo(key);
    else if (!posted) workers[worker].postMessage(work);
  };
  /** Takes note of what the workers have been given from the first file. */
  const note = () => {
    for (; noted < begun.parts.length; noted++)
      give(...begun.parts[noted], true);
  };
  const hear = (n: News) => {
    note();
    const key = `${n.name} ${n.n}`;
    if (!n.error) end(key, (w) => w.done(n.part));
    else if (asked.has(key)) void redo(key);
  };
  const fail = (worker: number) => {
    broken.add(worker);
    note();
    for (const [key, job] of asked) if (job.worker === worker) void redo(key);
  };
  news.splice(0).forEach(hear);
  OTHERS.forEach((mine, worker) =>
    mine.forEach((work) => give(worker, work, true)),
  );
  workers.forEach((w, n) => {
    w.onmessage = (e: MessageEvent<News>) => hear(e.data);
    w.onerror = (e) => {
      e.preventDefault();
      fail(n);
    };
  });

  // ---- The file that a visit begins with
  begun.heard = (share) => onProgress(Math.min(0.96, share));
  begun.heard(begun.share);
  let tries = 0;
  insist(async () => {
    if (tries++) begun.begin();
    const watch = setInterval(() => {
      if (performance.now() - begun.last > SILENCE) begun.stop.abort();
    }, 500);
    try {
      await begun.coming;
    } finally {
      clearInterval(watch);
    }
  }, signal).then(note, lose);
  const need = (name: JobName, n = 0) => wait(`${name} ${n}`).promise;
  need("land")
    .then((land) =>
      Promise.all([
        ...(["far", "clouds", "lite", "trees", "shapes"] as const).map((name) =>
          need(name),
        ),
        ...(land as Parts["land"]).near.map((n) => need("block", n)),
      ]),
    )
    .then(
      () => onProgress(1),
      () => {},
    );

  // ---- And everything else
  const fetched = async (name: keyof typeof LATER, n: number) =>
    // The shore follows from the land, and the details of boats and people are made without a file.
    name === "shore" || name === "details"
      ? undefined
      : insist(
          () =>
            read(
              name === "baja"
                ? baja
                : `${LAKE}${name === "block" ? n : name}.bin`,
            ),
          signal,
        );
  return {
    first(name, n = 0) {
      const w = wait(`${name} ${n}`);
      if (name === "block") {
        w.taken = true;
        if (w.over) waits.delete(`${name} ${n}`);
      }
      return w.promise as never;
    },
    later(name, n = 0) {
      const key = `${name} ${n}`,
        known = waits.get(key);
      if (known) return known.promise as never;
      const w = wait(key);
      w.taken = true;
      fetched(name, n).then(
        (bytes) => give(LATER[name], [name, n, bytes]),
        (error) => end(key, (w) => w.failed(error)),
      );
      return w.promise as never;
    },
  };
}

const nameOf = (what: Work[0]) =>
  typeof what === "number" ? (KINDS[what] as JobName) : what;
const keyOf = ([what, n = 0]: Work) => `${nameOf(what)} ${n}`;

async function read(file: string) {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.arrayBuffer();
}
