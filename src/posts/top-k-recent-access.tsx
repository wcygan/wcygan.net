import { Button } from "~/pieces";
import { Screen } from "~/pieces/screen";
import { Spots, Stage, useServer, type Box, type Live } from "~/pieces/server";

const keys = ["theme", "language", "timezone", "currency", "avatar"] as const;
type Key = (typeof keys)[number];
/** One read of a key, in hours after Friday, 15:00. */
interface Read {
  key: Key;
  at: number;
}
/** Example data, with a few reads that were too old from the start. */
const examples: Record<Key, readonly number[]> = {
  theme: [
    -4.9, -2.2, -0.8, 1.6, 4.3, 7.3, 8.4, 9.5, 10.5, 11.6, 12.8, 13.8, 14.9,
    16.1, 17.1, 18.2, 19.3, 20.3, 21.5, 22.5, 23.6,
  ],
  language: [
    -3.7, -1.4, 3.2, 7.6, 9.2, 10.9, 12.2, 13.9, 15.3, 16.6, 18.4, 20, 21.3,
    23.1,
  ],
  timezone: [-2.9, 1.8, 2.9, 4.1, 5.3, 9.9, 15.2, 21.1],
  currency: [-2.6, 8.2, 12.6, 17.5, 22.3],
  avatar: [14.1],
};
const first = keys.flatMap((key) =>
  examples[key].map((at): Read => ({ key, at })),
);
/** A read counts for this many hours, and a query asks for this many keys. */
const day = 24;
const k = 3;
/** Saturday at 15:00, and six hours later. */
const [start, evening] = [day, day + 6];
/** The reads of timezone that get too old in between. */
const four = examples.timezone.filter((at) => at > 0 && at < 6);

/** All keys, from the busiest on. When two tie, the first by name wins. */
const rank = (reads: readonly Read[], now: number) =>
  keys
    .map((key) => ({
      key,
      count: reads.filter(
        (read) => read.key === key && read.at <= now && read.at >= now - day,
      ).length,
    }))
    .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
type Ranking = ReturnType<typeof rank>;
const answerOf = (ranking: Ranking) =>
  ranking
    .filter(({ count }) => count > 0)
    .slice(0, k)
    .map(({ key }) => key);

const places = ["first", "second", "third"];
const times = (n: number) => (n === 1 ? "1 read" : `${n} reads`);
const name = (key: Key) => key[0]!.toUpperCase() + key.slice(1);
/** What six hours without a read have changed. */
function waited(before: Ranking, after: Ranking) {
  const [was, is] = [answerOf(before), answerOf(after)];
  if (!is.length)
    return "Nobody read a key in the last 24 hours, so the answer is empty.";
  if (is.length < k)
    return `Only ${is.join(" and ")} ${is.length === 1 ? "was" : "were"} read in the last 24 hours.`;
  const out = was.find((key) => !is.includes(key));
  const come = is.find((key) => !was.includes(key));
  if (!out || !come)
    return "The counts are lower, but the answer has the same keys.";
  const count = (ranking: Ranking) =>
    ranking.find(({ key }) => key === out)!.count;
  return `Nobody read a key, but ${out} lost ${times(count(before) - count(after))}. Now ${come} is ${places[is.indexOf(come)]}.`;
}
/** What one more read of a key has changed. */
function read(key: Key, after: Ranking) {
  const place = after.findIndex((one) => one.key === key);
  const { count } = after[place]!;
  const last = after[k - 1]!;
  if (place < k) return `With ${times(count)}, ${key} is ${places[place]}.`;
  return last.count === count
    ? `${name(key)} and ${last.key} both have ${times(count)}. ${name(last.key)} comes first by name.`
    : `${name(key)} has ${times(count)} now, and ${last.key} still has more.`;
}

type Place = "window" | "answer" | "four" | "counts";
interface State extends Live<Place> {
  reads: readonly Read[];
  now: number;
  /** The time that it will be when nothing moves any more. */
  until: number;
  /** Whether somebody has asked for the busiest keys. */
  asked: boolean;
}
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  reads: first,
  now: start,
  until: start,
  asked: true,
  focus: "four",
  says: "In 6 hours these 4 reads are too old, and then currency is third.",
};
const fresh: State = {
  ...done,
  asked: false,
  focus: null,
  says: "Every dot is a read of a key.",
};

function useReads() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const play = () =>
    run(async ({ look, over }) => {
      await look(
        "window",
        "Every dot is a read. Only those of the last 24 hours count.",
        2400,
      );
      set({ asked: true });
      await look(
        "answer",
        "The three keys with the most reads are the answer.",
        2200,
      );
      set({
        until: evening,
        focus: "four",
        says: "Then nobody reads a key for 6 hours, and these 4 reads get too old.",
      });
      await over(6000, (at) => set({ now: start + (evening - start) * at }));
      await look(
        "counts",
        "Timezone has 3 reads left, and currency still has 4.",
        2400,
      );
      await look("four", waited(rank(first, start), rank(first, evening)), 0);
    });

  /** Lets some hours pass, and says what that has changed. */
  const pass = (
    hours: number,
    ms: number,
    change: Partial<State>,
    result: (before: Ranking, after: Ranking) => Partial<State>,
  ) =>
    run(async ({ over }) => {
      const { reads, now: from, until } = now.current;
      const before = rank(reads, until);
      const to = until + hours;
      set({ ...change, until: to, asked: true });
      await over(ms, (at) => set({ now: from + (to - from) * at }));
      set(result(before, rank(now.current.reads, to)));
    });
  const wait = () => {
    // Follow those four dots only during the first six hours.
    const early = now.current.until === start;
    return pass(
      6,
      early ? 4200 : 3000,
      {
        focus: early ? "four" : null,
        says: "Nobody reads a key for 6 hours.",
      },
      (before, after) => ({
        // Unless enough new reads keep timezone in the answer.
        focus:
          early && !answerOf(after).includes("timezone") ? "four" : "answer",
        says: waited(before, after),
      }),
    );
  };
  const readOne = (key: Key) =>
    pass(
      0.5,
      600,
      {
        focus: null,
        reads: [...now.current.reads, { key, at: now.current.until + 0.5 }],
      },
      (_, after) => ({ focus: "counts", says: read(key, after) }),
    );
  const again = () => {
    stop();
    set(fresh);
  };
  return { state, wait, readOne, again, play: () => void play(), stop };
}

interface Layout {
  width: number;
  height: number;
  /** The last 24 hours. */
  frame: Box;
  /** Where the counts end. */
  counts: number;
  /** The size of a dot and of the names, and the width of a letter. */
  dot: number;
  text: number;
  letter: number;
}
const wide: Layout = {
  width: 644,
  height: 288,
  frame: { x: 204, y: 70, w: 380, h: 190 },
  counts: 628,
  dot: 5,
  text: 13,
  letter: 7.8,
};
const narrow: Layout = {
  width: 342,
  height: 288,
  frame: { x: 120, y: 70, w: 176, h: 190 },
  counts: 326,
  dot: 3.6,
  text: 12,
  letter: 7.2,
};

/** Such as "Sat 21:00", for some hours after Friday, 15:00. */
function clock(hours: number) {
  const minutes = Math.floor(((15 + hours) * 60) / 10 + 1e-6) * 10;
  const [d, h] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24];
  const days = ["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"];
  return `${days[d % 7]} ${String(h).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function Reads({
  l,
  state,
  ranking,
}: {
  l: Layout;
  state: State;
  ranking: Ranking;
}) {
  const { reads, now, asked, focus } = state;
  const { frame, dot, letter } = l;
  const answer = asked ? answerOf(ranking) : [];
  const answered = asked ? answer.join(", ") || "[]" : "";
  const hour = (frame.w - dot - 4) / day;
  const x = (at: number) => frame.x + (at - now + day) * hour;
  const y = (key: Key) =>
    frame.y + ((keys.indexOf(key) + 0.5) * frame.h) / keys.length;
  /** The names end here, and old reads disappear before they get there. */
  const edge = 16 + 8 * letter + 6;
  const seen = reads.filter(
    (read) => read.at <= now && x(read.at) - dot > edge,
  );

  const spots: Record<Place, Box> = {
    window: {
      x: frame.x + 5,
      y: frame.y + 5,
      w: frame.w - 10,
      h: frame.h - 10,
    },
    answer: {
      x: l.width - 16 - answered.length * letter - 1,
      y: 16,
      w: answered.length * letter + 2,
      h: 13,
    },
    // It goes with the reads, out of the frame.
    four: {
      x: x(four[0]!) - dot,
      y: y("timezone") - dot - 2,
      w: x(four.at(-1)!) - x(four[0]!) + 2 * dot,
      h: 2 * dot + 4,
    },
    counts: {
      x: l.counts - 13,
      y: y("timezone") - 10,
      w: 15,
      h: y("currency") - y("timezone") + 20,
    },
  };

  return (
    <>
      <Screen
        box={{ x: 0, y: 0, w: l.width, h: l.height }}
        title="GET /top-k?k=3"
        code
      />
      <text
        className="tick"
        data-hot=""
        x={l.width - 16}
        y={26}
        textAnchor="end"
        style={{ fontSize: l.text }}
      >
        {answered}
      </text>
      <text
        className="aside"
        x={(edge + frame.x) / 2}
        y={frame.y - 11}
        textAnchor="middle"
      >
        too old
      </text>
      <text
        className="title"
        x={frame.x + frame.w / 2}
        y={frame.y - 11}
        textAnchor="middle"
      >
        the last 24 hours
      </text>
      <text className="aside" x={l.counts} y={frame.y - 11} textAnchor="end">
        reads
      </text>
      <rect
        {...{ x: frame.x, y: frame.y, width: frame.w, height: frame.h }}
        rx={4}
        fill="#3b3a35"
        stroke="#d8d3c5"
        strokeWidth={1.5}
      />
      <text className="tick" x={frame.x} y={frame.y + frame.h + 18}>
        {clock(now - day)}
      </text>
      <text
        className="tick"
        x={frame.x + frame.w}
        y={frame.y + frame.h + 18}
        textAnchor="end"
      >
        {clock(now)}
      </text>
      {ranking.map(({ key, count }) => {
        const hot = answer.includes(key) || undefined;
        return (
          <g key={key} data-key={key}>
            <text
              className="tick"
              data-hot={hot}
              x={16}
              y={y(key) + 4}
              style={{ fontSize: l.text }}
            >
              {key}
            </text>
            {seen
              .filter((read) => read.key === key)
              .map(({ at }) => {
                const counts = at >= now - day;
                return (
                  <circle
                    key={at}
                    data-counts={counts || undefined}
                    cx={x(at)}
                    cy={y(key)}
                    r={counts ? dot : dot - 0.6}
                    fill={
                      !counts
                        ? "none"
                        : hot
                          ? "var(--pieces-follow)"
                          : "#b9b7ae"
                    }
                    // Two reads that are close together stay two dots.
                    stroke={counts ? "#3b3a35" : "#a5a298"}
                    strokeWidth={1.2}
                  />
                );
              })}
            <text
              className="tally"
              data-hot={hot}
              x={l.counts}
              y={y(key) + 6}
              textAnchor="end"
            >
              {count}
            </text>
          </g>
        );
      })}
      <Spots focus={focus} boxes={spots} />
    </>
  );
}

/** The reads of five keys, and the three keys with the most in the last day. */
export function Busiest() {
  const { wait, readOne, ...live } = useReads();
  const { reads, now, asked } = live.state;
  const ranking = rank(reads, now);
  const counts = ranking.map(({ key, count }) => key + " " + count).join(", ");
  const answer = answerOf(ranking);
  const result = !asked
    ? ""
    : answer.length
      ? " The query returns " + answer.join(", ") + "."
      : " The answer is empty.";
  return (
    <Stage<Place, State, Layout>
      label={`Each dot is a read. Reads in the last 24 hours ending ${clock(now)}. ${counts}.${result}`}
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Reads l={l} state={live.state} ranking={ranking} />}
    >
      <Button onClick={() => void wait()}>Wait 6 hours</Button>
      <Button kind="other" onClick={() => void readOne("timezone")}>
        Read timezone
      </Button>
    </Stage>
  );
}
