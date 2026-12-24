/** Runs in the workers that `early` has started. Where a worker can't do this, the page loads the same file and does the work itself. */
import { make, type JobName, type PartName } from "./make";

/** A finished part, or the end of a job and what went wrong with it. */
export type News =
  | { name: PartName; part: unknown }
  | { job: JobName; error?: string };

declare global {
  interface Window {
    bayMake?: typeof make;
  }
}

/** What to make, and from what. */
type Work = [name: JobName, bytes?: ArrayBuffer];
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

async function work([name, bytes = new ArrayBuffer(0)]: Work) {
  try {
    await make(name, bytes, (part, made, keep) =>
      here.postMessage(
        { name: part, part: made },
        keep ? [] : [...owned(made, new Set())],
      ),
    );
    here.postMessage({ job: name });
  } catch (error) {
    here.postMessage({ job: name, error: String(error) });
  }
}

if (typeof document !== "undefined") window.bayMake = make;
else {
  here.onmessage = ({ data }) => work(data);
  here.bayJobs.forEach(work);
}
