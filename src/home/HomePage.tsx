import { createIsomorphicFn } from "@tanstack/react-start";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { SITE_URL } from "~/lib/sitemap/generators";
import { BayView } from "./film/BayView";
import filmStyles from "./film/bay-view.css?inline";
import { firstScript, shaderScripts } from "./film/first";
import homeStyles from "./home.css?inline";
import type { Icons } from "./icons/live";
import { HOME_LINKS } from "./links";

/**
 * Where the links are. `sky`: in a row above the horizon, while the camera
 * hangs high over the bay. `folding`: on their way into the menu button, as the
 * camera dives. `menu`: behind that button.
 */
type Place = "sky" | "folding" | "menu";

/** Milliseconds until the row has folded away. home.css has the movement. */
const FOLDING = 700;
/** Milliseconds that a menu opened by hovering stays once the pointer left. */
const LEAVING = 280;

/** Part of the page's HTML, so nothing has to arrive before the first picture. */
const styles = filmStyles + homeStyles;
/** The stills of the icons. They come after the picture of the bay, because a new connection brings only about 14 kB at once, and that should be enough to see it. */
const iconStyles = HOME_LINKS.map(
  ({ icon, still }) =>
    `[data-icon=${icon}]::before{background-image:url(${still});animation:bay-appear .3s}`,
).join("");
/** Only the build writes these. When React arrives, they have already run. */
const first = createIsomorphicFn()
    .server(firstScript)
    .client(() => ""),
  shaders = createIsomorphicFn()
    .server(shaderScripts)
    .client(() => "");

/** Hovering is for mice. Fingers send the same events just before a click. */
const byMouse = (act: () => void) => (event: PointerEvent) => {
  if (event.pointerType === "mouse") act();
};

/** An evening on Williams Bay, and on top of it the way to everything else. */
export function HomePage() {
  const [place, setPlace] = useState<Place>("sky");
  const [open, setOpen] = useState(false);
  /** After a click the menu stays. Without one it leaves with the pointer. */
  const [pinned, setPinned] = useState(false);
  /** Someone is about to use a link in the sky, so the camera waits. */
  const [pointing, setPointing] = useState(false);
  /** How often the film has started. Losing the graphics starts it again. */
  const [starts, setStarts] = useState(0);
  const header = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Whether the build wrote this page. False once React has taken it over. */
  const written = useSyncExternalStore(
    () => () => {},
    () => false,
    () => true,
  );

  const show = (stay: boolean) => {
    clearTimeout(closing.current);
    setPlace("menu");
    setOpen(true);
    setPinned(stay);
  };
  const close = useCallback(() => {
    clearTimeout(closing.current);
    setOpen(false);
    setPinned(false);
  }, []);
  const leave = () => {
    clearTimeout(closing.current);
    if (open && !pinned) closing.current = setTimeout(close, LEAVING);
  };

  const onAbove = useCallback(
    (above: boolean) => {
      setPlace(above ? "sky" : "folding");
      close();
    },
    [close],
  );
  const onReady = useCallback(() => setStarts((n) => n + 1), []);

  useEffect(() => {
    if (place !== "folding") return;
    const timer = setTimeout(() => setPlace("menu"), FOLDING);
    return () => clearTimeout(timer);
  }, [place]);

  // Escape, or a press anywhere else, closes the menu.
  useEffect(() => {
    if (!open) return;
    const press = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (links.current?.contains(document.activeElement))
        button.current?.focus();
      close();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open, close]);
  useEffect(() => () => clearTimeout(closing.current), []);

  useEffect(() => {
    if (new URLSearchParams(location.search).has("time"))
      void import("./film/time");
  }, []);

  const stage = useRef<HTMLDivElement>(null);
  const live = useLiveIcons(links, stage, starts, place !== "menu" || open);

  return (
    <>
      {written && (
        <script
          dangerouslySetInnerHTML={{ __html: first() }}
          suppressHydrationWarning
        />
      )}
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <noscript>
        <style>{".bay-loading { display: none }"}</style>
      </noscript>
      <div
        className="home"
        data-place={place}
        data-open={open}
        data-pinned={pinned}
        data-live={live}
      >
        <div className="home-sky" suppressHydrationWarning />
        <header
          ref={header}
          className="h-card"
          onBlur={(event: FocusEvent) => {
            const next = event.relatedTarget;
            if (open && next && !event.currentTarget.contains(next)) close();
          }}
        >
          <h1 className="p-name">Will Cygan</h1>
          <data className="u-url u-uid" value={`${SITE_URL}/`} />
          <button
            ref={button}
            type="button"
            className="home-button"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="home-links"
            onPointerEnter={byMouse(() => show(pinned))}
            onPointerLeave={byMouse(leave)}
            onClick={() => (pinned ? close() : show(true))}
          >
            <i />
            <i />
            <i />
          </button>
          <nav
            ref={links}
            id="home-links"
            className="home-links"
            aria-label="Main"
            onPointerEnter={byMouse(() => {
              clearTimeout(closing.current);
              setPointing(true);
            })}
            onPointerLeave={byMouse(() => {
              setPointing(false);
              leave();
            })}
            onFocus={(event) => {
              if (event.target.matches(":focus-visible")) setPointing(true);
            }}
            onBlur={() => setPointing(false)}
          >
            <div ref={stage} className="home-live" aria-hidden="true" />
            <ul>
              {HOME_LINKS.map(({ icon, label, href, rel }, n) => (
                <li key={icon} style={{ animationDelay: `${32 * n}ms` }}>
                  <a href={href} rel={rel} target={rel && "_blank"}>
                    <span className="home-icon" data-icon={icon} />
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <footer>
              <p>
                <a
                  href="https://xn--sr8hvo.ws/previous"
                  aria-label="Previous site in the IndieWeb Webring"
                >
                  ←
                </a>{" "}
                An <a href="https://xn--sr8hvo.ws">IndieWeb Webring</a> 🕸💍{" "}
                <a
                  href="https://xn--sr8hvo.ws/next"
                  aria-label="Next site in the IndieWeb Webring"
                >
                  →
                </a>
              </p>
              <p>
                <MapCredit />
              </p>
            </footer>
          </nav>
        </header>
        <main>
          <BayView
            className="home-film"
            waits={pointing}
            onAbove={onAbove}
            onReady={onReady}
          />
          <p className="home-credit">
            <MapCredit />
          </p>
        </main>
        <style dangerouslySetInnerHTML={{ __html: iconStyles }} />
      </div>
      {written && (
        <div
          hidden
          dangerouslySetInnerHTML={{ __html: shaders() }}
          suppressHydrationWarning
        />
      )}
    </>
  );
}

/** The license of the map data asks for this. */
function MapCredit() {
  return (
    <>
      Map data ©{" "}
      <a href="https://www.openstreetmap.org/copyright">
        OpenStreetMap contributors
      </a>
    </>
  );
}

/**
 * Puts moving icons in the place of the stills, but only once the film runs, so
 * that they never hold it up. Tells whether they are there.
 */
function useLiveIcons(
  links: RefObject<HTMLElement | null>,
  stage: RefObject<HTMLElement | null>,
  starts: number,
  shown: boolean,
) {
  const [live, setLive] = useState(false);
  const icons = useRef<Icons>(null);
  const wanted = useRef(shown);

  useEffect(() => {
    if (!starts || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const stop = new AbortController();
    import("./icons/live")
      .then(({ bringToLife }) =>
        bringToLife(links.current!, stage.current!, stop.signal, setLive),
      )
      .then((made) => {
        icons.current = made;
        made?.run(wanted.current);
      })
      .catch((error) => {
        // The stills stay.
        if (!stop.signal.aborted) console.warn(error);
      });
    return () => stop.abort();
  }, [starts, links, stage]);

  useEffect(() => {
    wanted.current = shown;
    icons.current?.run(shown);
  }, [shown]);

  return live;
}
