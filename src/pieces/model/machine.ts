/**
 * What a model does, apart from how it looks. A post describes the movement here,
 * in plain numbers, so that it can be tested without a browser.
 */
export abstract class Machine<Now> {
  #listeners = new Set<() => void>();
  #now: Now | undefined;
  #wake = () => {};
  #used = false;

  /** What a reader can read off the machine now. */
  protected abstract read(): Now;
  /** Moves on by a moment. Returns whether anything still moves. */
  protected abstract move(seconds: number): boolean;
  /** What it does by itself, once, when the reader first sees it. */
  protected abstract greet(): void;

  now = (): Now => (this.#now ??= this.read());
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  /** Calls back whenever the machine has something to do. */
  onWake(wake: () => void) {
    this.#wake = wake;
  }
  /** The reader sees it move for the first time. They may have used it already. */
  arrive() {
    if (!this.#used) this.greet();
  }
  /** Say this after something was asked of it. */
  protected begin() {
    this.#used = true;
    this.#tell();
    this.#wake();
  }

  /** Moves on by some time, in moments of the same length. */
  step(seconds: number): boolean {
    const moments = Math.max(1, Math.round(seconds / MOMENT));
    let moving = false;
    for (let i = 0; i < moments; i += 1) moving = this.move(seconds / moments);
    this.#tell();
    return moving;
  }
  /** Goes straight to the end of what has begun. */
  settle() {
    for (let i = 0; i < 60 / MOMENT; i += 1) if (!this.move(MOMENT)) break;
    this.#tell();
  }

  #tell() {
    const next = this.read();
    if (JSON.stringify(next) === JSON.stringify(this.#now)) return;
    this.#now = next;
    for (const listener of this.#listeners) listener();
  }
}

/** Seconds. Short enough that nothing passes through anything else. */
const MOMENT = 1 / 240;
