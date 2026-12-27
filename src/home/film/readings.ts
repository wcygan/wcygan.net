/** Sums up how the film is running, for visits with ?time in the address. Nothing leaves the page. */

/** What the scene says about itself. */
export interface Detail {
  /** Place on the ladder of detail, where 0 is the most, and how many places there are. */
  step: number;
  steps: number;
  /** Row of scenery settings, where 0 is the most, and how many rows there are. */
  level: number;
  levels: number;
  /** Size of the picture in pixels, and how many of them there are per CSS pixel. */
  wide: number;
  high: number;
  ratio: number;
}

/** Milliseconds of pictures that the readings are about. */
const SPAN = 5_000;

export class Readings {
  private readonly pictures: { ms: number; late: boolean }[] = [];
  private time = 0;
  private goal = 0;
  private lateInAll = 0;

  /** Takes the time since the picture before, and the time that was wanted, in ms. Late means half as long again, as in Pace. */
  add(ms: number, goal: number) {
    this.goal = goal;
    const late = ms > goal * 1.5;
    this.pictures.push({ ms, late });
    this.time += ms;
    if (late) this.lateInAll++;
    while (this.pictures.length > 1 && this.time > SPAN)
      this.time -= this.pictures.shift()!.ms;
  }

  /** Short enough for a phone held upright. */
  lines({ step, steps, level, levels, wide, high, ratio }: Detail): string[] {
    const times = this.pictures.map((p) => p.ms).sort((a, b) => a - b),
      late = this.pictures.filter((p) => p.late).length;
    return [
      times.length
        ? `frame time   ${times[times.length >> 1].toFixed(1)} ms, slowest ${times.at(-1)!.toFixed(1)}`
        : "frame time   none yet",
      `late frames  ${late} of ${times.length}, ${this.lateInAll} in all`,
      this.time > 0
        ? `frame rate   ${Math.round((1000 * times.length) / this.time)} fps, target ${Math.round(1000 / this.goal)}`
        : "frame rate   none yet",
      `quality      ${step + 1} of ${steps}, scenery ${level + 1} of ${levels}`,
      `resolution   ${wide} × ${high}, ${ratio.toFixed(2)}x`,
    ];
  }
}
