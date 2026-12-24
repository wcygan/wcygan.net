/**
 * Whole numbers, each packed into about as many bits as it is surprising. A number is told as a few yes-or-no answers, and every answer is
 * guessed from earlier answers of its kind, so good guesses cost next to nothing. One description of a file both writes it, where the data is made,
 * and reads it, in the browser. Guesses may only use + - * / and square roots, which come out the same in every browser.
 */
export interface Coder {
  /** Reads a yes or no, or writes `value`. `slot` says which earlier answers it is guessed from. */
  bit(slot: number, value?: boolean): boolean;
  /** Reads a whole number, or writes `value`. Takes up WIDE slots. */
  number(slot: number, value?: number): number;
}

/** Slots that one kind of number takes up. */
export const WIDE = 160;
const SLOTS = 1 << 17;

/** How many digits a whole number has, written in twos. */
export const digits = (n: number) => 32 - Math.clz32(Math.abs(n));

abstract class Guesses implements Coder {
  /** How likely a yes is in each slot, from the last few answers and from more of them, out of 65,536. */
  private readonly lately = new Uint16Array(SLOTS).fill(32768);
  private readonly usually = new Uint16Array(SLOTS).fill(32768);
  private readonly seen = new Uint8Array(SLOTS);

  abstract bit(slot: number, value?: boolean): boolean;

  protected chance(slot: number) {
    return Math.min(
      65000,
      Math.max(536, (this.lately[slot] + this.usually[slot]) >> 1),
    );
  }

  protected learn(slot: number, yes: boolean) {
    const n = this.seen[slot],
      a = this.lately[slot],
      b = this.usually[slot],
      quick = n < 3 ? n + 1 : 4,
      slow = n < 6 ? n + 1 : 7;
    if (n < 6) this.seen[slot] = n + 1;
    if (yes) {
      this.lately[slot] = a + ((65535 - a) >> quick);
      this.usually[slot] = b + ((65535 - b) >> slow);
    } else {
      this.lately[slot] = a - (a >> quick);
      this.usually[slot] = b - (b >> slow);
    }
  }

  number(slot: number, value?: number) {
    // Whether it is zero, its sign, how many digits follow the first, and those digits.
    const told = value !== undefined,
      size = told ? Math.abs(value) : 0;
    if (this.bit(slot, told ? value === 0 : undefined)) return 0;
    const minus = this.bit(slot + 1, told ? value < 0 : undefined),
      top = digits(size) - 1;
    let more = 0,
      n = 1;
    while (this.bit(slot + 2 + more, told ? more < top : undefined)) more++;
    for (let k = more - 1; k >= 0; k--)
      n =
        n * 2 +
        (this.bit(
          more - k < 4 ? slot + 18 + more * 7 + (n % 8) : slot + 130 + k,
          told ? ((size >> k) & 1) === 1 : undefined,
        )
          ? 1
          : 0);
    return minus ? -n : n;
  }
}

export class Reader extends Guesses {
  private low = 0;
  private high = 0xffffffff;
  private value: number;
  private at = 4;

  constructor(private readonly bytes: Uint8Array) {
    super();
    this.value =
      ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  }

  bit(slot: number) {
    const middle =
        this.low +
        Math.floor(((this.high - this.low) * this.chance(slot)) / 65536),
      yes = this.value <= middle;
    if (yes) this.high = middle;
    else this.low = middle + 1;
    this.learn(slot, yes);
    while (((this.low ^ this.high) & 0xff000000) === 0) {
      this.low = (this.low << 8) >>> 0;
      this.high = ((this.high << 8) | 255) >>> 0;
      this.value =
        ((this.value << 8) |
          (this.at < this.bytes.length ? this.bytes[this.at++] : 0)) >>>
        0;
    }
    return yes;
  }
}

export class Writer extends Guesses {
  private low = 0;
  private high = 0xffffffff;
  private readonly out: number[] = [];

  bit(slot: number, value = false) {
    const middle =
      this.low +
      Math.floor(((this.high - this.low) * this.chance(slot)) / 65536);
    if (value) this.high = middle;
    else this.low = middle + 1;
    this.learn(slot, value);
    while (((this.low ^ this.high) & 0xff000000) === 0) {
      this.out.push(this.high >>> 24);
      this.low = (this.low << 8) >>> 0;
      this.high = ((this.high << 8) | 255) >>> 0;
    }
    return value;
  }

  finish() {
    const { high } = this;
    return Uint8Array.from([
      ...this.out,
      high >>> 24,
      (high >>> 16) & 255,
      (high >>> 8) & 255,
      high & 255,
    ]);
  }
}
