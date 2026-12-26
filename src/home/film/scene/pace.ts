/** Chooses how often to draw and how much detail to show, from the screen's own rate and how long pictures take. */

/** A choice of detail: pixels drawn per CSS pixel, which row of scenery settings, and how many turns of the screen each picture stays up. */
export type Rung = [sharpness: number, row: number, turns: number];

/** Turns of a screen, each `turn` ms long, that make about 60 pictures a second. */
export const turnsFor60 = (turn: number) =>
  Math.max(1, Math.floor(17.2 / turn));

/**
 * Try every refresh first, including on phones. Give up a little resolution before dropping to an even
 * multiple of the refresh interval. At that slower pace there is room to try full detail again.
 */
export function rungs(
  most: number,
  first: number,
  rows: number,
  turns = 1,
): Rung[] {
  const least = Math.min(most, Math.max(0.75, most * 0.62)),
    list: Rung[] = [];
  if (turns > 1) {
    list.push([most, first, 1]);
    if (most * 0.85 > least) list.push([most * 0.85, first, 1]);
    if (turns >= 4) list.push([most, first, 2]);
  }
  for (let s = most; s > least * 1.04; s *= 0.85) list.push([s, first, turns]);
  for (let row = first; row < rows; row++) list.push([least, row, turns]);
  for (let s = least * 0.85; s > Math.max(0.55, most * 0.4); s *= 0.85)
    list.push([s, rows - 1, turns]);
  return list;
}

/** Learns how fast the screen is from the times at which the browser offers to draw. */
export class Screen {
  /** Time between two turns, in ms. Screens show at least 60 pictures a second until one proves to be faster. */
  turn = 1000 / 60;
  private readonly gaps: number[] = [];
  private last = 0;

  /** Takes the time of each offer. Returns true when the screen is faster than was thought: busy moments can only make it look slower. */
  offer(now: number) {
    const gap = now - this.last;
    this.last = now;
    if (gap < 2 || gap > 100) return false;
    this.gaps.push(gap);
    if (this.gaps.length < 24) return false;
    const usual = this.gaps.sort((a, b) => a - b)[8];
    if (usual > this.turn * 0.85) {
      this.gaps.length = 0;
      return false;
    }
    // Safari may round timestamps to whole milliseconds. Average the offers near the
    // usual interval so 8, 8, 9 ms is recognised as 120 Hz.
    const regular = this.gaps.filter((gap) => Math.abs(gap - usual) < 1.5);
    this.gaps.length = 0;
    // Long frames can be followed by a burst of short ones during startup.
    // Require two thirds of the offers to agree before raising the target.
    if (regular.length < 16) return false;
    const total = regular.reduce((sum, gap) => sum + gap, 0),
      mean = total / regular.length,
      standard = 1000 / 60 / Math.round(1000 / 60 / mean);
    // A partial run of rounded timestamps can be one millisecond short in all.
    this.turn =
      regular.every(Number.isInteger) &&
      Math.abs(standard * regular.length - total) < 1
        ? standard
        : mean;
    return true;
  }
}

/**
 * Turns the browser's clock into steps of motion. The clock wobbles by a few ms, but a screen shows its pictures at even
 * times, so everything moves on by whole turns of the screen. What is left over is made up too slowly to see.
 */
export class Beat {
  private owed = 0;
  private own = 0;
  private readonly gaps: number[] = [];

  reset() {
    this.own = this.owed = this.gaps.length = 0;
  }

  /** How far to move on, in ms, when the clock says `ms` went by since the last picture and a turn of the screen takes `turn` ms. */
  step(ms: number, turn: number) {
    // A slow clock can speed up as soon as the user touches the screen. Never
    // advance by its old interval and then spend the next second paying it back.
    if (this.own && ms < this.own * 0.75) this.reset();
    if (ms < turn * 0.75 && turn - ms > 4) return ms;
    // Screens slower than 60 Hz never prove their speed. If the pictures keep a beat of their own that fits better, follow that.
    this.gaps.push(ms);
    if (this.gaps.length === 30) {
      const usual = this.gaps.sort((a, b) => a - b)[15],
        off = (beat: number) =>
          this.gaps.reduce(
            (sum, gap) =>
              sum + Math.abs(gap - Math.max(1, Math.round(gap / beat)) * beat),
            0,
          );
      this.own = off(usual) < off(turn) * 0.5 ? usual : 0;
      this.gaps.length = 0;
    }
    const beat = this.own || turn,
      whole = Math.max(1, Math.round(ms / beat)) * beat;
    // Until a 24 Hz clock is known, rounding 41 and 42 ms to turns of a
    // 60 Hz screen would alternate between 33 and 50 ms of motion.
    if (Math.abs(ms - whole) > 5) return ms;
    this.owed += ms - whole;
    const more = this.owed * 0.02;
    this.owed -= more;
    return whole + more;
  }
}

const FIRST_WAIT = 4_000,
  LONGEST_WAIT = 300_000;

export class Pace {
  /** Place on the ladder; 0 is the most detail. */
  step = 0;
  /** Time between pictures lately, in ms. */
  average = 1000 / 60;
  /** Time between pictures that is wanted at this step, and whether even a few late ones are too many. */
  private want = 1000 / 60;
  private strict = false;
  /** Time between pictures however little is drawn, once that is known: battery savers and slow screens allow no less. */
  private limit = 0;
  /** The slow spell going on now: its length in ms, how many pictures it had, how many took as long as the one before, and their time. */
  private slow = 0;
  private pictures = 0;
  private steady = 0;
  private steadyTime = 0;
  /** Time spent running smoothly, and the share of pictures that came late. */
  private smooth = 0;
  private late = 0;
  /** Time per picture in the last slow spell, and how many steps down in a row have left it unchanged. */
  private before = 0;
  private same = 0;
  /** Time since the last step up, in ms. */
  private sinceUp = Infinity;
  private last = 0;
  /** How long each step must run smoothly before the one above it is tried. Grows each time that fails. */
  private readonly wait = new Map<number, number>();

  /** Time between pictures that this device is held to now, in ms. */
  get goal() {
    return Math.max(this.want, this.limit);
  }

  /** Say how long each picture should stay up at the present step. `strict` steps are only worth it when no picture comes late. */
  aim(ms: number, strict = false) {
    if (ms === this.want && strict === this.strict) return;
    if (ms < this.want) this.limit = 0;
    this.want = ms;
    this.strict = strict;
    this.fresh();
  }

  /**
   * Takes the time since the last picture, in ms, and the number of the lowest step. Returns true when the step changed.
   * When a slower browser clock is likely, ask if this picture finished within budget. An answer may come a frame later.
   */
  next(
    ms: number,
    lowest: number,
    fits?: (budget: number) => boolean | undefined,
  ): boolean {
    // One picture a second is a browser resting a covered page, not a slow computer.
    if (ms > 900) {
      this.fresh();
      return false;
    }
    ms = Math.min(ms, 200);
    this.sinceUp += ms;
    this.average += (ms - this.average) * 0.06;
    this.late +=
      (((ms > this.goal * 1.5 ? 1 : 0) - this.late) *
        Math.min(ms, 2 * this.goal)) /
      2_000;
    if (this.average > this.goal * 1.17) {
      this.slow += ms;
      this.pictures++;
      if (Math.abs(ms - this.last) < 1.5) {
        this.steady++;
        this.steadyTime += ms;
      }
    } else this.calm();
    this.last = ms;
    this.smooth = this.average < this.goal * 1.06 ? this.smooth + ms : 0;
    if (this.slow > 400) {
      // A capped browser can offer e.g. 24 frames/s even when drawing takes only 12 ms.
      // Check the last whole refresh deadline comfortably before the next offer.
      const each = this.slow / this.pictures,
        turns = Math.floor((each * 0.85) / this.want);
      if (
        fits &&
        turns &&
        (this.steady > this.pictures * 0.65 ||
          (!this.strict && each > this.goal * 1.8))
      ) {
        const quick = fits(turns * this.want);
        if (quick === undefined) return false;
        if (quick) {
          this.limit = each;
          this.same = this.before = 0;
          this.fresh();
          return false;
        }
      }
      return this.down(lowest, !fits);
    }
    // Regularly missing one refresh in eight looks jerky even if the average looks fine.
    if (!this.slow && this.late > (this.strict ? 0.08 : 0.12))
      return this.down(lowest);
    if (this.limit && this.average < this.goal * 0.86 && this.smooth > 100) {
      // A touch can bring back the faster clock. We already draw on every
      // offer, so resume budgeting for it after a few quick pictures.
      this.limit = 0;
      this.fresh();
    }
    if (
      this.step > 0 &&
      this.smooth > (this.wait.get(this.step) ?? FIRST_WAIT)
    ) {
      this.step--;
      this.sinceUp = this.same = this.before = 0;
      this.fresh();
      return true;
    }
    return false;
  }

  /** Forget recent timings, as after a rest. */
  fresh() {
    this.average = this.goal;
    this.smooth = this.late = 0;
    this.calm();
  }

  private calm() {
    this.slow = this.pictures = this.steady = this.steadyTime = 0;
  }

  private down(lowest: number, inferLimit = false) {
    // Battery savers allow 30 pictures a second, and some screens show 48 or 50. Then every picture takes
    // equally long and less detail changes nothing, so accept that pace and put the detail back.
    const each = this.steadyTime / this.steady,
      held =
        inferLimit &&
        !this.strict &&
        this.steady / this.pictures >= 0.8 &&
        each < 36;
    this.same = held && Math.abs(this.before - each) < 1.2 ? this.same + 1 : 0;
    this.before = each;
    if (this.same === 2) {
      this.limit = each;
      this.step = this.same = this.before = 0;
      this.fresh();
      return true;
    }
    this.fresh();
    if (this.step >= lowest) return false;
    this.step++;
    if (this.sinceUp < 5_000)
      this.wait.set(
        this.step,
        Math.min(LONGEST_WAIT, (this.wait.get(this.step) ?? FIRST_WAIT) * 4),
      );
    return true;
  }
}
