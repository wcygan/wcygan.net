import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { kindle, openCard, snuff, type Kindled } from "./draw/kindle";
import { TooOld, insist, load } from "./load/index";
import type { Listing, Scene, Spot } from "./scene/index";
import { STILLS, begin, calm } from "./still";

export interface BayViewProps {
  /** `zoom`: the wheel always zooms. `modifier`: only with Ctrl or Command, so the page can still scroll past. */
  wheel?: "zoom" | "modifier";
  /** `own`: fingers move the picture. `page`: one finger still scrolls the page up and down, and moves the picture sideways. */
  touch?: "own" | "page";
  /** Fixes the routes and the shots, so a visit can be repeated. Without it every visit is different. */
  seed?: number;
  /** While true, the camera stays high above the shore, where the film begins. */
  waits?: boolean;
  /** Tells whether the camera is up there: true with every start, false once it dives to the Baja or goes to see something else. */
  onAbove?: (above: boolean) => void;
  /** The moving picture is there. */
  onReady?: () => void;
  className?: string;
  style?: CSSProperties;
}

/** `waiting`: only the still is there until someone presses play. `failed`: something didn't load, so trying again may help. `unable`: this browser can't draw the scene. */
type Status = "waiting" | "loading" | "ready" | "failed" | "unable";
const TITLE =
    "Williams Bay on a July evening, following a Baja 236 across the water",
  STILL =
    "The Baja 236 out on Williams Bay in evening light, seen from high above the shore";
const HELP = `${TITLE}. Arrow keys look around, plus and minus move closer and farther, space pauses, Escape goes back to the Baja.`;
/** Milliseconds until the buttons fade away and leave only the picture. */
const QUIET = 3500;
/** When a server or the build has written the page, this shows the still long before React is there. */
const FIRST = `(${begin})(document.currentScript.previousElementSibling,${JSON.stringify(STILLS)})`;

/** A film of an evening on the bay that is never the same twice. Look around, move closer, and visit other things. */
export function BayView({
  wheel = "zoom",
  touch = "own",
  seed,
  waits = false,
  onAbove,
  onReady,
  className = "",
  style,
}: BayViewProps) {
  const stage = useRef<HTMLDivElement>(null),
    label = useRef<HTMLDivElement>(null),
    still = useRef<HTMLImageElement>(null),
    scene = useRef<Scene>(null),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [status, setStatus] = useState<Status>("loading"),
    [share, setShare] = useState(0),
    [playing, setPlaying] = useState(true),
    [spot, setSpot] = useState<Spot | null>(null),
    [follow, setFollow] = useState("baja"),
    [things, setThings] = useState<Listing[]>([]),
    [quiet, setQuiet] = useState(false);
  const [above, setAbove] = useState(true),
    waiting = useRef(waits);
  /** Whether someone pressed play, and how many fresh starts there were after the browser took the graphics away. */
  const [asked, setAsked] = useState(false),
    [round, setRound] = useState(0);
  /** Whether this page came from a server or the build. It turns false once React has taken the page over. */
  const written = useSyncExternalStore(
    () => () => {},
    () => false,
    () => true,
  );
  /** Where the latest press began. One on the picture never counts for a button, even if it has just brought that button back under the finger. */
  const pressed = useRef<EventTarget>(null);
  const stir = () => {
    setQuiet(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setQuiet(true), QUIET);
  };

  useEffect(() => {
    const stop = new AbortController(),
      { signal } = stop,
      room = stage.current!,
      picture = still.current!,
      shown = picture.dataset.beginning;
    let lit: Kindled | null = null,
      made: Scene | null = null;
    const beginning =
      shown !== undefined &&
      (seed === undefined || Number(shown) === seed % STILLS.length)
        ? Number(shown)
        : begin(picture, STILLS, seed);
    setShare(0);
    setFollow("baja");
    setAbove(true);
    (async () => {
      if (!asked && calm()) {
        setStatus("waiting");
        return;
      }
      setStatus("loading");
      if (!asked) await near(room, signal);
      const shown = painted(picture);
      try {
        const parts = load(signal, setShare),
          code = insist(signal, () => import("./scene/index"));
        code.catch(() => {}); // the line after next reports it
        // The page's first script may have begun with the shaders already.
        lit =
          window.bayKindled ??
          kindle(
            openCard(),
            (await insist(signal, () => import("./draw/shaders"))).SHADERS,
          );
        window.bayKindled = undefined;
        const { start } = await code;
        signal.throwIfAborted();
        if (!lit) throw new TooOld("no WebGL 2");
        const canvas = lit.gl.canvas as HTMLCanvasElement;
        canvas.tabIndex = 0;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", HELP);
        made = await start({
          kindled: lit,
          shown,
          room,
          label: label.current!,
          parts,
          wheel,
          touch,
          beginning,
          seed: seed ?? crypto.getRandomValues(new Uint32Array(1))[0],
          signal,
          onPlaying: setPlaying,
          onSpot: setSpot,
          onFollow: setFollow,
          onDive: () => setAbove(false),
          onReady: (list) => {
            setThings(list);
            setStatus("ready");
            stir();
            if (asked) canvas.focus({ preventScroll: true });
          },
          onLost: () => {
            if (signal.aborted) return;
            setSpot(null);
            setStatus(round < 3 ? "loading" : "failed");
            if (round < 3) setRound(round + 1);
          },
        });
        if (signal.aborted) made.dispose();
        else {
          scene.current = made;
          made.wait(waiting.current);
          if (import.meta.env.DEV) Object.assign(window, { bay: made });
        }
      } catch (error) {
        if (!signal.aborted) {
          console.error(error);
          setStatus(error instanceof TooOld ? "unable" : "failed");
        }
      }
    })();
    return () => {
      stop.abort();
      clearTimeout(timer.current);
      made?.dispose();
      if (lit) {
        snuff(lit);
        (lit.gl.canvas as HTMLCanvasElement).remove();
      }
      scene.current = null;
    };
  }, [wheel, touch, seed, asked, round]);
  useEffect(() => {
    waiting.current = waits;
    scene.current?.wait(waits);
  }, [waits]);
  useEffect(() => onAbove?.(above), [above, onAbove]);
  useEffect(() => {
    if (status === "ready") onReady?.();
  }, [status]);

  return (
    <section
      className={`bay ${className}`}
      style={style}
      data-status={status}
      data-touch={touch}
      data-quiet={quiet && playing}
      data-above={above}
      aria-label={TITLE}
      onPointerMove={stir}
      onPointerDown={(e) => {
        pressed.current = e.target;
        stir();
      }}
      onKeyDown={stir}
      onFocus={stir}
      onClickCapture={(e) => {
        if (
          e.detail &&
          pressed.current instanceof HTMLCanvasElement &&
          (e.target as Element).closest("button")
        )
          e.stopPropagation();
      }}
    >
      <div className="bay-film">
        <img
          ref={still}
          className="bay-still"
          alt={STILL}
          fetchPriority="high"
          draggable={false}
          suppressHydrationWarning
        />
        {written && (
          <script
            dangerouslySetInnerHTML={{ __html: FIRST }}
            suppressHydrationWarning
          />
        )}
        <div ref={stage} className="bay-film" />
      </div>
      <div
        ref={label}
        className="bay-label"
        data-on={Boolean(spot)}
        aria-live="polite"
      >
        {spot && (
          <div>
            <strong>{spot.name}</strong>
            <span>{spot.fact}</span>
          </div>
        )}
      </div>
      {status === "waiting" && (
        <button
          type="button"
          className="bay-play"
          onClick={() => setAsked(true)}
        >
          <Icon d={PLAY} />
          <span>Play</span>
          <small>0.8 MB</small>
        </button>
      )}
      {status === "loading" && (
        <div className="bay-loading" role="status">
          <span>Loading the bay</span>
          <i style={{ transform: `scaleX(${share})` }} />
        </div>
      )}
      {status === "unable" && (
        <p className="bay-failed" role="alert">
          This browser can’t draw the moving picture. A newer one can.
        </p>
      )}
      {status === "failed" && (
        <p className="bay-failed" role="alert">
          The bay didn’t load.{" "}
          <button type="button" onClick={() => location.reload()}>
            Try again
          </button>
        </p>
      )}
      {status === "ready" && (
        <>
          <nav className="bay-things" aria-label="Things to follow">
            {things.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={follow === t.id}
                onClick={() => scene.current?.visit(t.id)}
              >
                {t.button}
              </button>
            ))}
          </nav>
          <div className="bay-tools" role="group" aria-label="View">
            <button
              type="button"
              aria-label="Move closer"
              onClick={() => scene.current?.zoom(0.7)}
            >
              <Icon d="M8 3v10M3 8h10" />
            </button>
            <button
              type="button"
              aria-label="Move farther away"
              onClick={() => scene.current?.zoom(1.43)}
            >
              <Icon d="M3 8h10" />
            </button>
            <button
              type="button"
              aria-label={playing ? "Pause" : "Play"}
              onClick={() => scene.current?.play(!playing)}
            >
              <Icon d={playing ? "M5.5 3.5v9M10.5 3.5v9" : PLAY} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Resolves once the element is on the screen, or less than a screen away from it. */
const near = (element: Element, signal: AbortSignal) =>
  new Promise<void>((go) => {
    const { top, bottom } = element.getBoundingClientRect();
    if (top < 2 * innerHeight && bottom > -innerHeight) {
      go();
      return;
    }
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen.disconnect();
          go();
        }
      },
      { rootMargin: "100%" },
    );
    seen.observe(element);
    signal.addEventListener("abort", () => seen.disconnect());
  });

/** Resolves once the picture is on the screen, or if it takes too long. */
async function painted(picture: HTMLImageElement) {
  await Promise.race([
    picture.decode().catch(() => {}),
    new Promise((done) => setTimeout(done, 1500)),
  ]);
  if (!document.hidden)
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  performance.mark("bay still");
}

const PLAY = "M5 3.2v9.6L12.6 8z";
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
