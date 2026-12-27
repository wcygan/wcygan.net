/**
 * Plays the film, from its first byte to its last picture. It needs nothing from React, so a script in the page's HTML starts it long before React is there.
 * `BayView.tsx` has the words and the buttons around it.
 */
import { kindleHere } from "./draw/kindle";
import { TooOld, load } from "./load/index";
import { start, type Listing, type Scene, type Spot } from "./scene/index";

export interface State {
  /** `failed`: something didn't load, so trying again may help. `unable`: this browser can't draw the film. */
  status: "loading" | "ready" | "failed" | "unable";
  /** How much of what the first picture needs has arrived, from 0 to 1. */
  share: number;
  playing: boolean;
  /** The camera is still high above the shore, where the film begins. */
  above: boolean;
  spot: Spot | null;
  /** What the camera stays with. */
  follow: string;
  things: Listing[];
}

declare global {
  interface Window {
    bayFilm?: Film;
  }
}

/** How often the film may start again after the browser took the graphics away. */
const ROUNDS = 3;
/** What screen readers say about the picture, after its name. */
const HELP =
  "Arrow keys look around, plus and minus move closer and farther, space pauses, Escape goes back to the Baja.";

export class Film {
  state: State = {
    status: "loading",
    share: 0,
    playing: true,
    above: true,
    spot: null,
    follow: "baja",
    things: [],
  };
  /** Null until the film runs. */
  scene: Scene | null = null;
  /** Called after every change of the state. */
  readonly told = new Set<() => void>();
  private waits = true;
  private over = new AbortController();

  /** With `asked`, someone has pressed play. */
  constructor(
    readonly bay: HTMLElement,
    private readonly asked: boolean,
  ) {
    void this.run(ROUNDS);
  }

  /** While true, the camera stays high above the shore. It does until someone says otherwise, because the menu into which the links fold needs React. */
  wait(on: boolean) {
    this.waits = on;
    this.scene?.wait(on);
  }

  stop() {
    this.over.abort();
  }

  private set(news: Partial<State>) {
    this.state = { ...this.state, ...news };
    // Until React is here, nobody else does this.
    const bar = this.bay.querySelector<HTMLElement>(".bay-loading i");
    if (bar) bar.style.transform = `scaleX(${this.state.share})`;
    this.bay.dataset.status = this.state.status;
    for (const f of this.told) f();
  }

  private async run(rounds: number) {
    const over = (this.over = new AbortController()),
      { signal } = over,
      { bay } = this,
      picture = bay.querySelector<HTMLImageElement>(".bay-sharp")!;
    // The page's first scripts may have begun with the shaders already.
    let lit = window.bayKindled,
      canvas: HTMLCanvasElement | undefined;
    window.bayKindled = undefined;
    signal.addEventListener("abort", () => {
      this.scene?.dispose();
      this.scene = null;
      lit?.snuff();
      canvas?.remove();
    });
    let here = false,
      built = false;
    /** Fetches the rest of the page once all the film needs has arrived, so that it never holds the film up, and runs it once the film is built. */
    const rest = () => {
      if (here) window.bayPage?.(built);
    };
    try {
      const parts = load(window.bayStill!, signal, (share) => {
        this.set({ share });
        if (share < 1) return;
        here = true;
        rest();
      });
      const shown = painted(picture);
      lit ??= kindleHere(window.bayShaders!);
      const gl = lit.open(),
        seed = new URLSearchParams(location.search).get("seed");
      if (!gl) throw new TooOld("no WebGL 2");
      canvas = gl.canvas as HTMLCanvasElement;
      canvas.tabIndex = 0;
      canvas.setAttribute("role", "img");
      canvas.setAttribute(
        "aria-label",
        `${bay.getAttribute("aria-label")}. ${HELP}`,
      );
      const scene = await start({
        gl,
        kindled: lit,
        shaders: window.bayShaders!,
        shown,
        canvas,
        room: bay.querySelector<HTMLElement>(".bay-room")!,
        label: bay.querySelector<HTMLElement>(".bay-label")!,
        parts,
        beginning: window.bayStill!.n,
        seed: seed
          ? Number(seed)
          : crypto.getRandomValues(new Uint32Array(1))[0],
        signal,
        onBuilt: () => {
          built = true;
          rest();
        },
        onPlaying: (playing) => this.set({ playing }),
        onSpot: (spot) => this.set({ spot }),
        onFollow: (follow) => this.set({ follow }),
        onSky: (color) => {
          // Safari remembers the color of each thing it has seen there, so only a new one changes the top of the screen.
          const strip = document.querySelector(".home-sky"),
            next = strip?.cloneNode() as HTMLElement | undefined;
          if (!next) return;
          next.style.backgroundColor = color;
          strip!.replaceWith(next);
        },
        onDive: () => this.set({ above: false }),
        onReady: (things) => {
          this.set({ things, status: "ready" });
          if (this.asked) canvas?.focus({ preventScroll: true });
        },
        onLost: () => {
          if (signal.aborted) return;
          over.abort();
          this.set({
            status: rounds ? "loading" : "failed",
            above: true,
            spot: null,
            follow: "baja",
          });
          if (rounds) void this.run(rounds - 1);
        },
      });
      if (signal.aborted) {
        scene.dispose();
        return;
      }
      this.scene = scene;
      scene.wait(this.waits);
      if (import.meta.env.DEV) Object.assign(window, { bay: scene });
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.set({ status: error instanceof TooOld ? "unable" : "failed" });
      window.bayPage?.(true);
    }
  }
}

/** Starts the film, unless it runs already. */
export async function play(asked = false): Promise<Film> {
  if (document.readyState === "loading")
    await new Promise((done) =>
      document.addEventListener("DOMContentLoaded", done, { once: true }),
    );
  const bay = document.querySelector<HTMLElement>(".bay")!;
  // React writes the page anew if something else has changed it. The film then has to start again in there.
  if (window.bayFilm?.bay !== bay) {
    window.bayFilm?.stop();
    window.bayFilm = new Film(bay, asked);
  }
  return window.bayFilm;
}

/** Resolves once the still is on the screen, or if it takes too long. */
async function painted(still: HTMLImageElement) {
  await Promise.race([
    window.bayStill!.picture.then(() => still.decode()).catch(() => {}),
    new Promise((done) => setTimeout(done, 1500)),
  ]);
  if (!document.hidden)
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
}
