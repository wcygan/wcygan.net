import { createIsomorphicFn } from "@tanstack/react-start";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import blurred from "./blur.avif?inline";
import { stillScript } from "./first";
import type { Film, State } from "./play";

export interface BayViewProps {
  /** While true, the camera stays high above the shore, where the film begins. */
  waits?: boolean;
  /** Tells whether the camera is up there: true with every start, false once it dives to the Baja or goes to see something else. */
  onAbove?: (above: boolean) => void;
  /** The moving picture is there. */
  onReady?: () => void;
  className?: string;
}

const TITLE =
    "Geneva Lake on a July evening, following a Baja 236 across the water",
  STILL =
    "The Baja 236 out on Geneva Lake in evening light, seen from high above the shore",
  /** For people who can't see it. It also makes Safari show the page at once: with less than 200 letters to read, it would wait for a picture. */
  STORY =
    "A film of a July evening on Geneva Lake in Wisconsin that is drawn live and never the same twice. It begins high above the shore. Then the camera follows a small speedboat past sailboats, piers, old houses and people who swim.";
/** Milliseconds until the buttons fade away and leave only the picture. */
const QUIET = 3500;
/** What React may think is in the film's place. It has to be the same object every time, or React clears the place. */
const NOTHING = { __html: "" };
/** Before the film has said anything. */
const BEFORE: State = {
  status: "loading",
  share: 0,
  playing: true,
  above: true,
  spot: null,
  follow: "baja",
  things: [],
};
/** Asks for the film's code up to four times. `load/insist.ts` does the same for its data, but sharing that would make the film wait for React's files. */
async function fetchFilm(pauses = [400, 1_500, 4_000]) {
  for (const pause of pauses)
    try {
      return await import("./play");
    } catch {
      await new Promise<unknown>((go) => {
        if (navigator.onLine) setTimeout(go, pause);
        else addEventListener("online", go, { once: true });
      });
    }
  return import("./play");
}
/** Only the build writes these two. When React arrives, the script has already run. */
const script = createIsomorphicFn()
    .server(stillScript)
    .client(() => ""),
  blur = createIsomorphicFn()
    .server((): string | undefined => blurred)
    .client(() => undefined);

/** A film of an evening on Geneva Lake that is never the same twice. Look around, move closer, and visit other things. */
export function BayView({
  waits = false,
  onAbove,
  onReady,
  className = "",
}: BayViewProps) {
  const [film, setFilm] = useState<Film | null>(null),
    /** Only the still is there until someone presses play. */
    [resting, setResting] = useState(false),
    /** The film's code didn't come. */
    [lost, setLost] = useState(false),
    [quiet, setQuiet] = useState(false),
    stills = useRef<HTMLDivElement>(null),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hear = useCallback(
    (changed: () => void) => {
      film?.told.add(changed);
      return () => void film?.told.delete(changed);
    },
    [film],
  );
  const { share, playing, above, spot, follow, things, ...state } =
    useSyncExternalStore(
      hear,
      () => film?.state ?? BEFORE,
      () => BEFORE,
    );
  const status = lost ? "failed" : resting ? "waiting" : state.status;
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

  const begin = (asked: boolean) => {
    setResting(false);
    fetchFilm()
      .then(({ play }) => play(asked))
      .then(setFilm, () => setLost(true));
  };
  useEffect(() => {
    // Usually the page's first script has begun already. It didn't for people who only want the still for now.
    if (window.bayFilm || window.bayEarly) begin(false);
    else setResting(true);
    // React writes the page anew if something else has changed it. The still is gone then.
    const box = stills.current!;
    if (!box.style.height)
      void import("./still-again").then(({ again }) => again(box));
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => film?.wait(waits), [film, waits]);
  useEffect(() => onAbove?.(above), [above, onAbove]);
  useEffect(() => {
    if (status !== "ready") return;
    stir();
    onReady?.();
  }, [status]);

  return (
    <section
      className={`bay ${className}`}
      data-status={status}
      suppressHydrationWarning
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
      <p className="bay-story">{STORY}</p>
      <div className="bay-film">
        <div ref={stills} className="bay-still" suppressHydrationWarning>
          {written && (
            <script
              dangerouslySetInnerHTML={{ __html: script() }}
              suppressHydrationWarning
            />
          )}
          <img
            className="bay-blur"
            src={blur()}
            alt=""
            draggable={false}
            suppressHydrationWarning
          />
          <img
            className="bay-sharp"
            alt={STILL}
            draggable={false}
            suppressHydrationWarning
          />
        </div>
        {/* The film puts its canvas in here, perhaps before React has come. */}
        <div
          className="bay-film bay-room"
          dangerouslySetInnerHTML={NOTHING}
          suppressHydrationWarning
        />
      </div>
      <div className="bay-label" data-on={Boolean(spot)} aria-live="polite">
        {spot && (
          <div>
            <strong>{spot.name}</strong>
            <span>{spot.fact}</span>
          </div>
        )}
      </div>
      {status === "waiting" && (
        <button type="button" className="bay-play" onClick={() => begin(true)}>
          <Icon d={PLAY} />
          <span>Play</span>
          <small>0.6 MB</small>
        </button>
      )}
      {status === "loading" && (
        <div className="bay-loading" role="status">
          <span>Loading the lake</span>
          <i
            style={{ transform: `scaleX(${share})` }}
            suppressHydrationWarning
          />
        </div>
      )}
      {status === "unable" && (
        <p className="bay-failed" role="alert">
          This browser can’t draw the moving picture. A newer one can.
        </p>
      )}
      {status === "failed" && (
        <p className="bay-failed" role="alert">
          The lake didn’t load.{" "}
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
                onClick={() => film?.scene?.visit(t.id)}
              >
                {t.button}
              </button>
            ))}
          </nav>
          <div className="bay-tools" role="group" aria-label="View">
            <button
              type="button"
              aria-label="Move closer"
              onClick={() => film?.scene?.zoom(0.7)}
            >
              <Icon d="M8 3v10M3 8h10" />
            </button>
            <button
              type="button"
              aria-label="Move farther away"
              onClick={() => film?.scene?.zoom(1.43)}
            >
              <Icon d="M3 8h10" />
            </button>
            <button
              type="button"
              aria-label={playing ? "Pause" : "Play"}
              onClick={() => film?.scene?.play(!playing)}
            >
              <Icon d={playing ? "M5.5 3.5v9M10.5 3.5v9" : PLAY} />
            </button>
          </div>
        </>
      )}
    </section>
  );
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
