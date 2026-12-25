import { Button, Switch } from "~/pieces";
import {
  Ground,
  middle,
  Packet,
  pathOf,
  Port,
  rect,
  Row,
  Spot,
  Stage,
  Table,
  Trail,
  useServer,
  type Box,
  type Live,
  type Point,
  type Tools,
} from "~/pieces/server";

type Place =
  | "browser"
  | "cloudflare"
  /** What Cloudflare knows of the basement: the connections it can use. */
  | "tunnel"
  | "router"
  /** Where the connections go through the router. */
  | "crossing"
  | "cloudflared"
  | "envoy"
  | "echo";
interface State extends Live<Place> {
  /** How many connections are open. The one that is being made counts in part. */
  open: number;
  /** Whether cloudflared is running. */
  running: boolean;
  /** How many programs have had the request: Cloudflare, cloudflared, Envoy, echo. */
  far: number;
  page: "blank" | "answer" | "error";
}
/** cloudflared makes this many connections, one after the other. */
const connections = 4;
const came =
  "Your request came in over a connection that was opened from the inside.";
const done: State = {
  lines: [],
  flights: [],
  busy: false,
  open: connections,
  running: true,
  far: 4,
  page: "answer",
  focus: "crossing",
  says: came,
};
const fresh: State = {
  ...done,
  open: 0,
  far: 0,
  page: "blank",
  focus: null,
  says: "Three computers in a basement, behind a home router.",
};
const get = "GET /";

function useTunnel() {
  const { state, now, set, run, stop } = useServer<Place, State>(done);

  const connect = async ({ look, over }: Tools<Place>) => {
    set({ open: 0 });
    await look(
      "cloudflared",
      "cloudflared runs on the inside, and calls out to Cloudflare.",
      1600,
    );
    await over(3600, (at) => set({ open: at * connections }));
    await look("tunnel", "Its four connections stay open.", 2000);
  };

  const ask = async ({ look, send, pause }: Tools<Place>) => {
    set({ far: 0, page: "blank" });
    await look(
      "browser",
      "You open echo.wcygan.net. That name leads to Cloudflare.",
      1500,
    );
    await send("browser", "cloudflare", get, { ms: 1700 });
    set({ far: 1 });
    if (!now.current.running) {
      await look(
        "tunnel",
        "Cloudflare has no connection to send it down.",
        2200,
      );
      await send("cloudflare", "browser", "1033", { ms: 1700 });
      set({ page: "error" });
      await look("browser", "You get an error page.", 1500);
      await look(
        "tunnel",
        "Without cloudflared, Cloudflare has no way into the basement.",
        0,
      );
      return;
    }
    set({
      says: "Cloudflare sends it down a connection that is already open.",
    });
    await send("cloudflare", "cloudflared", get, {
      ms: 3000,
      focus: "crossing",
    });
    set({
      far: 2,
      says: "Envoy Gateway passes it to echo, which sends it back.",
    });
    await send("cloudflared", "envoy", get, { ms: 1300 });
    set({ far: 3 });
    await send("envoy", "echo", get, { ms: 1300 });
    set({ far: 4 });
    await pause(500);
    set({ says: "The answer takes the same way back." });
    await send("echo", "browser", "200 OK", { ms: 4400 });
    set({ page: "answer" });
    await look("browser", "The answer takes the same way back.", 900);
    await look("crossing", came, 0);
  };

  const play = () =>
    run(async (tools) => {
      set({
        focus: "router",
        says: "A home router turns away what nobody inside has asked for.",
      });
      await tools.pause(700);
      await tools.send("browser", "router", get, { ms: 1700 });
      await tools.pause(1100);
      await connect(tools);
      await ask(tools);
    });

  const turn = (running: boolean) => {
    set({ running, flights: [], ...(running ? {} : { open: 0, far: 0 }) });
    return run(async (tools) => {
      if (running) {
        await connect(tools);
        await ask(tools);
        return;
      }
      await tools.look(
        "cloudflared",
        "cloudflared has stopped, and its connections are gone.",
        2400,
      );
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
  boxes: Record<Place, Box>;
  /** Where the four connections run, from Cloudflare down to cloudflared. */
  lines: { x: readonly number[]; from: number; to: number };
  router: { name: Point; note: Point };
  basement: Box;
  kubernetes: Box & { name: Point };
  computers: readonly Box[];
  /** Straight to the house, where nothing lets it in. */
  direct: { way: readonly Point[]; note: Point };
  cable: { way: readonly Point[]; port: Box };
  /** The way of the request, from one program to the next. */
  legs: readonly (readonly Point[])[];
}
const wide: Layout = {
  width: 644,
  height: 414,
  boxes: {
    browser: { x: 0, y: 0, w: 296, h: 92 },
    cloudflare: { x: 340, y: 0, w: 304, h: 92 },
    tunnel: { x: 484, y: 20, w: 146, h: 52 },
    router: { x: 0, y: 138, w: 644, h: 38 },
    crossing: { x: 508, y: 134, w: 98, h: 46 },
    cloudflared: { x: 505, y: 258, w: 104, h: 40 },
    envoy: { x: 366, y: 258, w: 72, h: 40 },
    echo: { x: 246, y: 258, w: 64, h: 40 },
  },
  lines: { x: [521, 545, 569, 593], from: 74, to: 258 },
  router: { name: [34, 162], note: [124, 162] },
  basement: { x: 0, y: 210, w: 644, h: 204 },
  kubernetes: { x: 12, y: 242, w: 620, h: 72, name: [30, 283] },
  computers: [12, 224, 436].map((x) => ({ x, y: 328, w: 196, h: 50 })),
  direct: {
    way: [
      [60, 70],
      [60, 138],
    ],
    note: [100, 120],
  },
  cable: {
    way: [
      [296, 46],
      [484, 46],
    ],
    port: { x: 329, y: 34, w: 22, h: 24 },
  },
  legs: [
    [
      [296, 46],
      [484, 46],
    ],
    [
      [484, 46],
      [545, 46],
      [545, 278],
    ],
    [
      [545, 278],
      [402, 278],
    ],
    [
      [402, 278],
      [278, 278],
    ],
  ],
};
const narrow: Layout = {
  width: 342,
  height: 486,
  boxes: {
    browser: { x: 0, y: 0, w: 342, h: 70 },
    cloudflare: { x: 64, y: 98, w: 278, h: 80 },
    tunnel: { x: 186, y: 112, w: 144, h: 52 },
    router: { x: 0, y: 216, w: 342, h: 46 },
    crossing: { x: 207, y: 212, w: 98, h: 54 },
    cloudflared: { x: 206, y: 352, w: 100, h: 34 },
    envoy: { x: 108, y: 352, w: 62, h: 34 },
    echo: { x: 24, y: 352, w: 52, h: 34 },
  },
  lines: { x: [220, 244, 268, 292], from: 166, to: 352 },
  router: { name: [32, 235], note: [32, 252] },
  basement: { x: 0, y: 294, w: 342, h: 192 },
  kubernetes: { x: 10, y: 324, w: 322, h: 72, name: [22, 342] },
  computers: [10, 121, 232].map((x) => ({ x, y: 410, w: 100, h: 46 })),
  direct: {
    way: [
      [32, 50],
      [32, 216],
    ],
    note: [74, 203],
  },
  cable: {
    way: [
      [172, 70],
      [172, 138],
      [186, 138],
    ],
    port: { x: 160, y: 89, w: 24, h: 18 },
  },
  legs: [
    [
      [172, 70],
      [172, 138],
      [186, 138],
    ],
    [
      [186, 138],
      [244, 138],
      [244, 369],
    ],
    [
      [244, 369],
      [139, 369],
    ],
    [
      [139, 369],
      [50, 369],
    ],
  ],
};

const order: readonly Place[] = [
  "browser",
  "cloudflare",
  "cloudflared",
  "envoy",
  "echo",
];
function wayOf({ legs, direct }: Layout, from: Place, to: Place): Point[] {
  if (to === "router") return [...direct.way];
  const [a, b] = [order.indexOf(from), order.indexOf(to)];
  const way = legs.slice(Math.min(a, b), Math.max(a, b)).flat();
  return a < b ? way : way.toReversed();
}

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
        <g className="row" data-small="">
          <text x={x + 16} y={line}>
            {'{"path": "/", "method": "GET", …'}
          </text>
        </g>
      )}
      {page === "error" && (
        <text className="title" x={x + 16} y={line}>
          Error 1033: Cloudflare Tunnel error
        </text>
      )}
    </>
  );
}
/** A program, with its name. Of one that has stopped, only the outline is left. */
function Program({
  box,
  name,
  stopped = false,
}: {
  box: Box;
  name: string;
  stopped?: boolean;
}) {
  return (
    <>
      {stopped ? (
        <rect
          {...rect(box)}
          rx={6}
          fill="none"
          stroke="#8b8982"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
      ) : (
        <rect className="lid" {...rect(box)} rx={6} />
      )}
      <text className="etched" x={middle(box)} y={box.y + box.h / 2 + 4}>
        {name}
      </text>
    </>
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

function Route({ l, state }: { l: Layout; state: State }) {
  const { open, running, far, page, flights, focus } = state;
  const { boxes, lines, router, direct, cable, legs } = l;
  const trips = flights.map(({ from, to, text, at }) => ({
    key: `${from} ${to}`,
    points: wayOf(l, from, to),
    /** Whether it goes where the request hasn't been. */
    onward: order.indexOf(to) > order.indexOf(from),
    text,
    at,
  }));
  const made = Math.floor(open + 0.001);
  return (
    <>
      <Ground box={boxes.cloudflare} name="Cloudflare" />
      <Ground box={l.basement} name="Basement" />
      <rect {...rect(l.kubernetes)} rx={6} fill="#f4f2ec" />
      <path className="cable" d={pathOf(cable.way)} />
      <path
        d={pathOf([[direct.way[0]![0], boxes.browser.h], direct.way[1]!])}
        stroke="#8b8982"
        strokeWidth={2}
        strokeDasharray="4 4"
      />
      <text className="place" x={direct.note[0]} y={direct.note[1]}>
        no way in
      </text>
      <rect className="switch" {...rect(boxes.router)} rx={4} />
      <circle
        className="led"
        data-on=""
        cx={boxes.router.x + 18}
        cy={router.name[1] - 4}
        r={3.5}
      />
      <text className="title" x={router.name[0]} y={router.name[1]}>
        Home router
      </text>
      <text className="aside" x={router.note[0]} y={router.note[1]}>
        no open port needed
      </text>

      {lines.x.map((x, i) => {
        const part = Math.min(Math.max(open - i, 0), 1);
        const tip = lines.to + (lines.from - lines.to) * part;
        // The arrow says who opened it.
        return (
          part > 0 && (
            <path
              key={x}
              d={`M${x - 4.5} ${lines.to}V${tip + 11}h-4.5L${x} ${tip}l9 11h-4.5V${lines.to}z`}
              fill="#5aa9ff"
            />
          )
        );
      })}
      {legs.slice(0, far).map((points) => (
        <Trail key={pathOf(points)} points={points} at={1} />
      ))}
      {trips.map(
        ({ key, points, at, onward }) =>
          onward && <Trail key={key} {...{ points, at }} />,
      )}

      <Browser box={boxes.browser} page={page} />
      <Port box={cable.port} />
      <Table box={boxes.tunnel} name="Tunnel" inset={12} />
      <Row box={boxes.tunnel} line={0} text={`${made} connections`} />

      <text className="place" x={l.kubernetes.name[0]} y={l.kubernetes.name[1]}>
        Kubernetes
      </text>
      <Program box={boxes.cloudflared} name="cloudflared" stopped={!running} />
      <Program box={boxes.envoy} name="envoy" />
      <Program box={boxes.echo} name="echo" />
      {l.computers.map((box, i) => (
        <Computer key={box.x} box={box} name={`k8s-${i + 1}`} />
      ))}

      <Spot box={focus && boxes[focus]} />
      {trips.map(({ key, points, at, text }) => (
        <Packet key={key} {...{ points, at, text }} w={62} />
      ))}
    </>
  );
}

/** A request from the internet, which gets in although the house has no way in. */
export function Tunnel() {
  const { send, turn, ...live } = useTunnel();
  const { busy, running } = live.state;
  return (
    <Stage<Place, State, Layout>
      label="A browser, Cloudflare, a home router, and the basement behind it, where cloudflared, Envoy and echo run on Kubernetes on three computers"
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
