/** Milliseconds to wait before each new try. */
const PAUSES = [400, 1_500, 4_000];

/** Does something that needs the connection. If that fails it tries again a few times, and waits while there is no connection at all. */
export async function insist<T>(
  attempt: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  for (let tries = 0; ; tries++) {
    signal?.throwIfAborted();
    try {
      return await attempt();
    } catch (error) {
      if (signal?.aborted || tries >= PAUSES.length) throw error;
    }
    await new Promise<void>((go) => {
      if (navigator.onLine === false)
        addEventListener("online", () => go(), { once: true });
      else setTimeout(go, PAUSES[tries]);
    });
  }
}
