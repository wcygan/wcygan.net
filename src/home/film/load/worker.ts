/** Runs in the workers that `early` has started. Where a worker can't do this, the page loads the same file and does the work itself. */
import { KINDS } from "../pack/bundle";
import { make, type JobName } from "./make";

/** What to make, or its number among the kinds of a bundle, which one of them, and from what. */
export type Work = [name: JobName | number, n?: number, bytes?: ArrayBuffer];
/** Something finished, or what went wrong with it. */
export interface News {
  name: JobName;
  n: number;
  part?: unknown;
  error?: string;
}

declare global {
  interface Window {
    bayMake?: typeof make;
  }
}

const here = self as unknown as {
  /** What has come before this code. */
  bayJobs: Work[];
  onmessage: (e: MessageEvent<Work>) => void;
  postMessage: (news: News, hands?: Transferable[]) => void;
};

/** Adds everything in a part that can change hands instead of being copied. */
function owned(x: unknown, all: Set<Transferable>): Set<Transferable> {
  if (ArrayBuffer.isView(x)) all.add(x.buffer as ArrayBuffer);
  else if (x instanceof ArrayBuffer) all.add(x);
  else if (x && typeof x === "object")
    for (const part of Object.values(x))
      if (typeof part === "object") owned(part, all);
  return all;
}

async function work([what, n = 0, bytes = new ArrayBuffer(0)]: Work) {
  const name =
    typeof what === "number" ? (KINDS[what] as JobName) : (what as JobName);
  try {
    const part = await make(name, n, bytes);
    here.postMessage({ name, n, part }, [...owned(part, new Set())]);
  } catch (error) {
    here.postMessage({ name, n, error: String(error) });
  }
}

if (typeof document !== "undefined") window.bayMake = make;
else {
  here.onmessage = ({ data }) => void work(data);
  here.bayJobs.forEach((job) => void work(job));
}
