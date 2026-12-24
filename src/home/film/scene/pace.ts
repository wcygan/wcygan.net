/** Chooses how often to draw and how much detail to show, from the screen's own rate and how long pictures take. */

/** A choice of detail: pixels drawn per CSS pixel, which row of scenery settings, and how many turns of the screen each picture stays up. */
export type Rung = [sharpness: number, row: number, turns: number];

/** Turns of a screen, each `turn` ms long, that make about 60 pictures a second. */
export const turnsFor60 = (turn: number) =>
  Math.max(1, Math.floor(17.2 / turn));

/**
 * All choices from the most to the least. Screens faster than 60 Hz first get more than 60 pictures a second, unless `cool` is set.
 * After that comes a softer picture, then less scenery, then a blurry one.
 */
export function rungs(
  most: number,
  first: number,
  rows: number,
  turns = 1,
  cool = false,
): Rung[] {
  const least = Math.min(most, Math.max(0.75, most * 0.62)),
    list: Rung[] = [];
  if (turns > 1 && !cool) list.push([most, first, Math.ceil(turns / 2)]);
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
    this.gaps.length = 0;
    if (usual > this.turn * 0.85) return false;
    this.turn = usual;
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

  /** How far to move on, in ms, when the clock says `ms` went by since the last picture and a turn of the screen takes `turn` ms. */
  step(ms: number, turn: number) {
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
    this.want = ms;
    this.strict = strict;
    this.fresh();
  }

  /**
   * Takes the time since the last picture, in ms, and the number of the lowest step. Returns true when the step changed.
   * `cost` draws one picture and says how many ms that took. It is only asked before detail would be taken away.
   */
  next(ms: number, lowest: number, cost?: () => number): boolean {
    // One picture a second is a browser resting a covered page, not a slow computer.
    if (ms > 900) {
      this.fresh();
      return false;
    }
    ms = Math.min(ms, 200);
    this.sinceUp += ms;
    this.average += (ms - this.average) * 0.06;
    this.late +=
      ((ms > this.goal * 1.5 ? 1 : 0) - this.late) * Math.min(1, ms / 2_500);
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
    if (this.slow > 800 && !this.strict && cost && this.capped(cost()))
      return false;
    if (this.slow > 800 || (this.strict && this.late > 0.08))
      return this.down(lowest);
    if (this.limit && this.average < this.goal * 0.86 && this.smooth > 2_000)
      this.limit = 0; // the screen or the battery saver lets go again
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

  /**
   * Whether pictures take more turns of the screen than drawing one needs. Then something else holds them back, like the
   * battery saver of an iPhone, which can allow as few as 24 a second. Less detail would change nothing, so that pace is accepted.
   */
  private capped(cost: number) {
    const each = this.slow / this.pictures,
      needs = Math.max(1, Math.ceil((cost * 1.1) / this.want)) * this.want;
    if (needs > each * 0.85) return false;
    this.limit = each;
    this.same = this.before = 0;
    this.fresh();
    return true;
  }

  private down(lowest: number) {
    // Battery savers allow 30 pictures a second, and some screens show 48 or 50. Then every picture takes
    // equally long and less detail changes nothing, so accept that pace and put the detail back.
    const each = this.steadyTime / this.steady,
      held = this.steady / this.pictures > 0.85 && each < 36;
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
