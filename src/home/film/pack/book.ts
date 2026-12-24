/** A file of several parts, one after the other, each packed on its own because what is likely in one says little about the next. */
import { Reader, Writer, type Coder } from "./coder";

export interface Book {
  part<T>(tell: (c: Coder) => T): T;
}

export class ReadBook implements Book {
  private at = 0;
  constructor(private readonly bytes: Uint8Array) {}
  part<T>(tell: (c: Coder) => T) {
    const { bytes, at } = this,
      size = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16),
      from = at + 3;
    if (!size || from + size > bytes.length)
      throw new Error("This file ends too early");
    this.at = from + size;
    return tell(new Reader(bytes.subarray(from, this.at)));
  }
}

export class WriteBook implements Book {
  /** How many bytes each part took. */
  readonly sizes: number[] = [];
  private readonly out: Uint8Array[] = [];
  part<T>(tell: (c: Coder) => T) {
    const c = new Writer(),
      told = tell(c),
      bytes = c.finish(),
      n = bytes.length;
    this.sizes.push(n);
    this.out.push(Uint8Array.of(n & 255, (n >> 8) & 255, n >> 16), bytes);
    return told;
  }
  finish() {
    return new Uint8Array(Buffer.concat(this.out));
  }
}
