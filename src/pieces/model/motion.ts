/**
 * How the parts of a model move. Everything steps on by a moment, in seconds, and
 * says whether it still moves, so that a machine can add these up in its `move`.
 */

export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));
/** Goes from 0 to 1, and starts and ends gently. */
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const mix = (from: number, to: number, part: number) =>
  from + (to - from) * part;
/** Moves a number towards a goal, by so much at most. */
export const toward = (value: number, goal: number, most: number) =>
  value + clamp(goal - value, -most, most);

/**
 * A part that a hand or a motor moves: it speeds up, slows down and stops exactly
 * at its goal. Set `goal` at any time, also on the way.
 */
export class Glide {
  goal: number;
  speed = 0;
  readonly #fast: number;
  readonly #quick: number;

  /** `fast` is its top speed for each second, and `quick` how soon it gets there. */
  constructor(
    public at: number,
    { fast, quick = fast * 6 }: { fast: number; quick?: number },
  ) {
    this.goal = at;
    this.#fast = fast;
    this.#quick = quick;
  }
  get still() {
    return this.at === this.goal && this.speed === 0;
  }
  /** Is there at once. */
  put(at: number) {
    this.at = this.goal = at;
    this.speed = 0;
  }
  step(seconds: number) {
    if (this.still) return false;
    const left = this.goal - this.at;
    // As fast as it can still stop from, over what is left.
    const most = Math.min(this.#fast, Math.sqrt(2 * this.#quick * Math.abs(left))); // prettier-ignore
    this.speed = toward(this.speed, Math.sign(left) * most, this.#quick * 1.5 * seconds); // prettier-ignore
    const next = this.at + this.speed * seconds;
    const close = this.#quick * seconds * seconds * 2;
    if (
      Math.abs(this.goal - next) <= close &&
      Math.abs(this.speed) <= this.#quick * seconds * 4
    )
      // prettier-ignore
      this.put(this.goal);
    else this.at = next;
    return !this.still;
  }
}

/**
 * A part that swings before it rests: a scale, a bell, a flag. `stiff` is how
 * strongly it is pulled to its goal, and `loose` how long it swings, from 0 for not
 * at all to 1 for ever. `low` and `high` stop it, and it bounces off them a little.
 */
export class Swing {
  goal: number;
  speed = 0;
  readonly #how: { stiff: number; loose: number; low: number; high: number };

  constructor(
    public at: number,
    {
      stiff = 120,
      loose = 0.7,
      low = -Infinity,
      high = Infinity,
    }: { stiff?: number; loose?: number; low?: number; high?: number } = {},
  ) {
    this.goal = at;
    this.#how = { stiff, loose, low, high };
  }
  get still() {
    return this.at === this.goal && this.speed === 0;
  }
  put(at: number) {
    this.at = this.goal = at;
    this.speed = 0;
  }
  step(seconds: number) {
    if (this.still) return false;
    const { stiff, loose, low, high } = this.#how;
    const drag = 2 * Math.sqrt(stiff) * (1 - loose);
    this.speed += (stiff * (this.goal - this.at) - drag * this.speed) * seconds;
    this.at += this.speed * seconds;
    if (this.at < low || this.at > high) {
      this.at = clamp(this.at, low, high);
      this.speed *= -0.3;
    }
    const size = Math.max(1, Math.abs(this.goal)) * 1e-3;
    if (
      Math.abs(this.goal - this.at) < size &&
      Math.abs(this.speed) < size * 12
    )
      this.put(this.goal);
    return !this.still;
  }
}

/** What a script waits for: some seconds, or until something is so. */
export type Wait = number | (() => boolean);
export type Script = Generator<Wait, void>;

/**
 * Plays things that happen one after the other. Write them as a generator that
 * yields what to wait for:
 *
 *   *serve() {
 *     this.arm.goal = 90;
 *     yield () => this.arm.still;
 *     this.served += 1;
 *     yield 0.3;
 *   }
 */
export class Player {
  #script: Script | undefined;
  #wait: Wait = 0;

  get busy() {
    return this.#script !== undefined;
  }
  /** Drops what it was playing. Leave the machine in a state that this can go on from. */
  play(script: Script) {
    this.#script = script;
    this.#wait = 0;
  }
  stop() {
    this.#script = undefined;
  }
  step(seconds: number) {
    let left = seconds;
    // Several things can happen in the same moment.
    for (let i = 0; this.#script && i < 100; i += 1) {
      if (typeof this.#wait === "number") {
        if (this.#wait > left) {
          this.#wait -= left;
          return true;
        }
        left -= this.#wait;
      } else if (!this.#wait()) return true;
      const script: Script = this.#script;
      const next = script.next();
      // It may have started another script itself.
      if (this.#script !== script) continue;
      if (next.done) this.#script = undefined;
      else this.#wait = next.value;
    }
    return this.busy;
  }
}

/** Numbers from 0 to 1 that look random, and are the same on every visit. */
export function dice(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
