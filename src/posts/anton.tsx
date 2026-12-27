import { Button, Switch } from "~/pieces";
import { Check } from "~/pieces/screen";
import {
  Ground,
  middle,
  rect,
  Spots,
  Stage,
  useServer,
  Wire,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";
import {
  Connector,
  effectsOf,
  Flows,
  inside,
  mover,
  System,
  type Going,
} from "~/pieces/systems";

/** The way of a request, from the browser to the program that answers it. */
const ahead = ["cloudflare", "cloudflared", "envoy", "echo"] as const;
type Ahead = (typeof ahead)[number];
/** Each way is named after its end. The answer goes back on the same ones. */
type Way =
  | Ahead
  | `back to ${Exclude<Ahead, "echo"> | "browser"}`
  /** Straight to the house, where nothing lets it in. */
  | "router";
type Place =
  | "browser"
  | "router"
  | Ahead
  /** Where the connections go through the router. */
  | "crossing";
interface State extends Live<Place> {
  /** How many connections are open. The one that is being made counts in part. */
  open: number;
  /** Whether cloudflared is running. */
  running: boolean;
  page: "blank" | "answer" | "error";
  /** The program that has the request or the answer now. */
  holds: "cloudflared" | "envoy" | null;
  events: readonly Going<Way>[];
}
/** cloudflared makes this many connections, one after the other. */
const connections = 4;
const came =
  "Your request came in over a connection that was opened from the inside.";
const done: State = {
  lines: [],
  flights: [],
  events: [],
  busy: false,
  open: connections,
  running: true,
  page: "answer",
  holds: null,
  focus: "crossing",
  says: came,
};
const fresh: State = {
  ...done,
  open: 0,
  page: "blank",
  focus: null,
  says: "Three computers in a basement, behind a home router.",
};

/** Milliseconds along each way. */
const along: Readonly<Record<Way, number>> = {
  router: 700,
  cloudflare: 1000,
  cloudflared: 1500,
  envoy: 900,
  echo: 750,
  "back to envoy": 750,
  "back to cloudflared": 900,
  "back to cloudflare": 1500,
  "back to browser": 1000,
};

function useTunnel() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);
  const step = mover<Place, Way, State>(set, along);

  const connect = async ({ look, over }: Tools<Place>) => {
    await look(
      "cloudflared",
      "cloudflared runs on the inside, and calls out to Cloudflare.",
      1800,
    );
    set({ focus: null });
    await over(3600, (at) => set({ open: at * connections }));
    await look("cloudflare", "Its four connections stay open.", 2000);
  };

  const ask = async (tools: Tools<Place>) => {
    const { look, pause } = tools;
    set({ page: "blank" });
    await step(
      tools,
      "You open echo.wcygan.net. That name leads to Cloudflare.",
      ["browser", "cloudflare"],
      { to: "cloudflare", there: {} },
    );
    if (!now.current.running) {
      await look(
        "cloudflare",
        "Cloudflare has no connection to send it down.",
        1400,
      );
      await step(
        tools,
        "Cloudflare has no connection to send it down.",
        ["cloudflare", "browser"],
        { to: "back to browser", there: { page: "error" } },
      );
      await look("browser", "You get an error page.", 1800);
      await look(
        "cloudflare",
        "Without cloudflared, Cloudflare has no way into the basement.",
        0,
      );
      return;
    }
    await step(
      tools,
      "Cloudflare sends it down a connection that is already open.",
      ["cloudflare", "cloudflared"],
      { to: "cloudflared", there: { holds: "cloudflared" } },
    );
    await step(
      tools,
      "Envoy Gateway passes it to echo, which sends it back.",
      ["cloudflared", "echo"],
      { to: "envoy", there: { holds: "envoy", focus: null } },
      {
        to: "echo",
        wait: along.envoy + inside,
        there: { holds: null },
      },
    );
    // Through both programs again, and through Cloudflare.
    let wait = 0;
    const back = (to: Way, there: Partial<State>) => {
      const trip = { to, wait, there: { focus: null, ...there } };
      wait += along[to] + inside;
      return trip;
    };
    await step(
      tools,
      "The answer takes the same way back.",
      ["echo", "browser"],
      back("back to envoy", { holds: "envoy" }),
      back("back to cloudflared", { holds: "cloudflared" }),
      back("back to cloudflare", { holds: null }),
      back("back to browser", { page: "answer", focus: "browser" }),
    );
    await pause(900);
    await look("crossing", came, 0);
  };

  const play = () =>
    run(async (tools) => {
      await step(
        tools,
        "A home router turns away what nobody inside has asked for.",
        ["browser", "router"],
        { to: "router", there: {} },
      );
      await tools.pause(1300);
      await connect(tools);
      await ask(tools);
    });

  const turn = (running: boolean) => {
    set({ running, events: [], holds: null });
    return run(async (tools) => {
      if (running) {
        set({ open: 0 });
        await connect(tools);
      } else {
        const { open } = now.current;
        set({
          focus: "cloudflared",
          says: "cloudflared has stopped, and its connections are gone.",
        });
        await tools.over(700, (at) => set({ open: open * (1 - at) }));
        await tools.pause(1700);
      }
      await ask(tools);
    });
  };

  const again = () => {
    stop();
    set(fresh);
  };
  return {
    state,
    send: () => void run(ask),
    turn,
    again,
    play: () => void play(),
    stop,
  };
}

interface Layout {
  width: number;
  height: number;
  boxes: Record<Exclude<Place, "crossing">, Box>;
  /** Where the four connections run, from cloudflared up to Cloudflare. */
  lines: { x: readonly number[]; from: number; to: number };
  ways: Record<Ahead | "router", readonly [Point, Point]>;
  /** What stands beside the two ways into the house. */
  notes: { closed: Point; open: Point };
  router: { name: Point; note: Point };
  basement: Box;
  kubernetes: Box & { name: Point };
  computers: readonly Box[];
}
const wide: Layout = {
  width: 644,
  height: 416,
  boxes: {
    browser: { x: 1, y: 1, w: 300, h: 92 },
    cloudflare: { x: 408, y: 1, w: 190, h: 92 },
    router: { x: 1, y: 138, w: 642, h: 38 },
    cloudflared: { x: 467, y: 252, w: 72, h: 42 },
    envoy: { x: 318, y: 252, w: 44, h: 42 },
    echo: { x: 150, y: 256, w: 84, h: 34 },
  },
  lines: { x: [482, 496, 510, 524], from: 252, to: 93 },
  ways: {
    router: [
      [60, 93],
      [60, 129],
    ],
    cloudflare: [
      [301, 66],
      [408, 66],
    ],
    cloudflared: [
      [496, 93],
      [496, 252],
    ],
    envoy: [
      [467, 273],
      [362, 273],
    ],
    echo: [
      [318, 273],
      [234, 273],
    ],
  },
  notes: { closed: [78, 120], open: [468, 120] },
  router: { name: [34, 161.5], note: [122, 161.5] },
  basement: { x: 0, y: 206, w: 644, h: 210 },
  kubernetes: { x: 12, y: 238, w: 620, h: 86, name: [28, 277.5] },
  computers: [12, 224, 436].map((x) => ({ x, y: 336, w: 196, h: 50 })),
};
const narrow: Layout = {
  width: 342,
  height: 500,
  boxes: {
    browser: { x: 1, y: 1, w: 340, h: 70 },
    cloudflare: { x: 151, y: 98, w: 190, h: 82 },
    router: { x: 1, y: 216, w: 340, h: 46 },
    cloudflared: { x: 214, y: 352, w: 64, h: 34 },
    envoy: { x: 130, y: 352, w: 40, h: 34 },
    echo: { x: 20, y: 352, w: 74, h: 34 },
  },
  lines: { x: [228, 240, 252, 264], from: 352, to: 180 },
  ways: {
    router: [
      [32, 71],
      [32, 207],
    ],
    cloudflare: [
      [272, 71],
      [272, 98],
    ],
    cloudflared: [
      [240, 180],
      [240, 352],
    ],
    envoy: [
      [214, 369],
      [170, 369],
    ],
    echo: [
      [130, 369],
      [94, 369],
    ],
  },
  notes: { closed: [46, 146], open: [214, 202] },
  router: { name: [34, 238], note: [34, 254] },
  basement: { x: 0, y: 292, w: 342, h: 208 },
  kubernetes: { x: 10, y: 322, w: 322, h: 92, name: [21, 341] },
  computers: [10, 121, 232].map((x) => ({ x, y: 426, w: 100, h: 46 })),
};

/** The reader's browser, with the page that it got. */
function Browser({
  box: { x, y, w, h },
  page,
}: {
  box: Box;
  page: State["page"];
}) {
  const line = y + 30 + (h - 30) / 2 + 4;
  return (
    <>
      <rect className="glass" {...{ x, y }} width={w} height={h} rx={10} />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={x + 16 + i * 12}
          cy={y + 17}
          r={3.5}
          fill="#6b6962"
        />
      ))}
      <rect
        className="chip"
        x={x + 54}
        y={y + 7}
        width={w - 64}
        height={20}
        rx={10}
      />
      <text className="tick" x={x + 66} y={y + 21}>
        echo.wcygan.net
      </text>
      {page === "answer" && (
        <>
          <g className="row" data-small="">
            <text x={x + 16} y={line}>
              {'{"path": "/", "method": "GET", …'}
            </text>
          </g>
          <Check x={x + w - 22} y={line - 4} />
        </>
      )}
      {page === "error" && (
        <text className="title" x={x + 16} y={line}>
          Error 1033: Cloudflare Tunnel error
        </text>
      )}
    </>
  );
}

/** The network of someone else, drawn as everyone draws it. */
function Cloud({ box, name, note }: { box: Box; name: string; note: string }) {
  const [across, down] = [box.w / 190, box.h / 92];
  /** One round part, from the end of the one before it to a place in a cloud of 190 by 92. */
  const round = (r: number, x: number, y: number, large = 0) =>
    `A${r * across} ${r * down} 0 ${large} 1 ${box.x + x * across} ${box.y + y * down}`;
  const start = `M${box.x + 27 * across} ${box.y + box.h}`;
  return (
    <g className="system" data-kind="service">
      <path
        className="body"
        d={`${start}${round(27, 33.1, 38.7, 1)}${round(37, 93.9, 12.8)}${round(35, 156, 34.4)}${round(29, 161, 92, 1)}z`}
      />
      {[name, note].map((text, i) => (
        <text
          key={i}
          data-note={i ? "" : undefined}
          x={middle(box)}
          y={box.y + box.h * 0.62 + i * 19}
          textAnchor="middle"
        >
          {text}
        </text>
      ))}
    </g>
  );
}

/** What stands between the house and the internet, all the way across. */
function Router({
  box: { x, y, w, h },
  router: { name, note },
}: {
  box: Box;
  router: Layout["router"];
}) {
  const corner = (dx: number, dy: number) => `a10 10 0 0 1 ${dx} ${dy}`;
  return (
    <g className="system" data-kind="service">
      <path
        className="body"
        d={`M${x + 10} ${y}h${w - 20}${corner(10, 10)}v${h - 20}${corner(-10, 10)}h${20 - w}${corner(-10, -10)}v${20 - h}${corner(10, -10)}z`}
      />
      <path
        className="icon"
        d="M1.5 8.5h13v5h-13zM4.5 8.5V3M11.5 8.5V3M4.5 11h.01M7.5 11h.01"
        transform={`translate(${name[0] - 22} ${name[1] - 12.5})`}
      />
      <text x={name[0]} y={name[1]}>
        Home router
      </text>
      <text data-note="" x={note[0]} y={note[1]}>
        no open port needed
      </text>
    </g>
  );
}

/** The front of an MS-01, as in the photo: slots for air, a blue light and ports. */
function Computer({ box, name }: { box: Box; name: string }) {
  const { x, y, w, h } = box;
  const band = y + h - 16;
  const slots = Array.from({ length: Math.floor((w - 20) / 8) }, (_, i) =>
    [6, 18].map((down) => `M${x + 9 + i * 8} ${y + down}l5 8`),
  );
  return (
    <>
      <rect className="switch" {...rect(box)} rx={4} />
      <path
        d={slots.flat().join("")}
        stroke="#1b1b19"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path d={`M${x + 1} ${band}h${w - 2}`} stroke="#5d5b54" />
      <rect
        x={x + 9}
        y={band + 4}
        width={10}
        height={7}
        rx={1.5}
        fill="#5aa9ff"
      />
      <circle cx={x + 29} cy={band + 7.5} r={2.5} fill="#1b1b19" />
      {[38, 54, 70].map((at) => (
        <rect
          key={at}
          x={x + at}
          y={band + 5}
          width={12}
          height={5}
          fill="#1b1b19"
        />
      ))}
      <text
        className="place"
        x={middle(box)}
        y={y + h + 18}
        textAnchor="middle"
      >
        {name}
      </text>
    </>
  );
}

/** Where the request goes after a program, and where the answer goes. */
const next = {
  cloudflared: { request: "envoy", answer: "back to cloudflare" },
  envoy: { request: "echo", answer: "back to cloudflared" },
} as const;

function Route({ l, state }: { l: Layout; state: State }) {
  const { open, running, page, holds, events, focus } = state;
  const { boxes, lines, ways, notes } = l;
  const { on, through } = effectsOf(events);
  const made = Math.floor(open + 0.001);
  const answers = events.some(({ to }) => to.startsWith("back"));
  /** How full a program is. The answer goes through it from the other side. */
  const passing = (name: keyof typeof next) => ({
    toward: "left" as const,
    back: answers,
    full:
      holds !== name
        ? undefined
        : answers
          ? through(`back to ${name}`, next[name].answer)
          : through(name, next[name].request),
  });
  const lineTo = (way: Ahead | "router") => ({
    points: ways[way],
    events: on(way),
  });
  const lineBack = (way: Ahead, to: Way) => ({
    points: ways[way].toReversed(),
    events: on(to),
    drawn: true,
  });
  const [first, last] = [lines.x[0]!, lines.x.at(-1)!];
  return (
    <>
      <Ground box={l.basement} name="Basement" />
      <rect {...rect(l.kubernetes)} rx={10} fill="#f4f2ec" />
      <text className="place" x={l.kubernetes.name[0]} y={l.kubernetes.name[1]}>
        Kubernetes
      </text>
      {l.computers.map((box, i) => (
        <Computer key={box.x} box={box} name={`k8s-${i + 1}`} />
      ))}
      <Router box={boxes.router} router={l.router} />

      <text className="place" x={notes.closed[0]} y={notes.closed[1]}>
        no way in
      </text>
      <text
        className="place"
        x={notes.open[0]}
        y={notes.open[1]}
        textAnchor="end"
        opacity={open / connections}
      >
        opened from the inside
      </text>
      {lines.x.map((x, i) => {
        const part = Math.min(Math.max(open - i, 0), 1);
        const tip = lines.from + (lines.to - lines.from) * part;
        // The arrow says who opened it.
        return (
          part > 0 && (
            <Wire
              key={x}
              points={[
                [x, lines.from],
                [x, tip],
              ]}
            />
          )
        );
      })}
      <Flows
        lines={[
          { ...lineTo("router"), off: true },
          lineTo("cloudflare"),
          // It goes down one of the four connections.
          { ...lineTo("cloudflared"), drawn: true },
          { ...lineTo("envoy"), off: !running },
          lineTo("echo"),
          lineBack("echo", "back to envoy"),
          lineBack("envoy", "back to cloudflared"),
          lineBack("cloudflared", "back to cloudflare"),
          lineBack("cloudflare", "back to browser"),
        ]}
      />
      <g
        className="system"
        data-kind="service"
        transform={`translate(${ways.router[1][0]} ${boxes.router.y})`}
      >
        <path className="body" d="M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0z" />
        <path d="M-2.8 -2.8L2.8 2.8M2.8 -2.8L-2.8 2.8" />
      </g>

      <Browser box={boxes.browser} page={page} />
      <Cloud
        box={boxes.cloudflare}
        name="Cloudflare"
        note={`${made || "no"} connection${made === 1 ? "" : "s"}`}
      />
      <Connector
        name="cloudflared"
        label="below"
        box={boxes.cloudflared}
        down={!running}
        {...passing("cloudflared")}
      />
      <Connector
        name="Envoy Gateway"
        work="fork"
        label="below"
        box={boxes.envoy}
        {...passing("envoy")}
      />
      <System kind="service" name="echo" box={boxes.echo} />
      <Spots
        focus={focus}
        boxes={{
          ...boxes,
          crossing: {
            x: first - 9,
            y: boxes.router.y - 3,
            w: last - first + 18,
            h: boxes.router.h + 6,
          },
        }}
      />
    </>
  );
}

/** A request from the internet, which gets in although the house has no way in. */
export function Tunnel() {
  const { send, turn, ...live } = useTunnel();
  const { busy, running } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A browser, Cloudflare, a home router, and the basement behind it, where cloudflared, Envoy Gateway and echo run on Kubernetes on three computers. cloudflared holds four connections open to Cloudflare, and requests come in over them"
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <Route l={l} state={live.state} />}
    >
      <Button replays working={busy} onClick={send}>
        Send a request
      </Button>
      <Switch
        label="cloudflared is running"
        on={running}
        onChange={(on) => void turn(on)}
      />
    </Stage>
  );
}
