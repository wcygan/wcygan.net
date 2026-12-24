/** Runs in a worker. Where a worker can't do this, the page loads the same file and does the work itself. */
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

/** Adds everything in a part that can change hands instead of being copied. */
function owned(x: unknown, all: Set<Transferable>): Set<Transferable> {
  if (ArrayBuffer.isView(x)) all.add(x.buffer as ArrayBuffer);
  else if (x instanceof ArrayBuffer) all.add(x);
  else if (x && typeof x === "object")
    for (const part of Object.values(x))
      if (typeof part === "object") owned(part, all);
  return all;
}

const here = self as unknown as {
  onmessage: (e: MessageEvent<{ job: JobName; bytes: ArrayBuffer }>) => void;
  postMessage: (news: News, hands?: Transferable[]) => void;
};
if (typeof document !== "undefined") window.bayMake = make;
else
  here.onmessage = async ({ data: { job, bytes } }) => {
    try {
      await make(job, bytes, (name, part, keep) =>
        here.postMessage(
          { name, part },
          keep ? [] : [...owned(part, new Set())],
        ),
      );
      here.postMessage({ job });
    } catch (error) {
      here.postMessage({ job, error: String(error) });
    }
  };
