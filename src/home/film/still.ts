/**
 * Still pictures of the first live frame. They are small, so one fills the screen soon after the page has arrived, and the scene later comes alive in exactly the
 * same place. Until then there is a blurred one, which is a part of the page itself. The README says how to make them again.
 */

/** How this visit begins, and its still, which is already on its way. */
export interface Chosen {
  /** The number of the beginning. */
  n: number;
  /** An address for the still, once it has arrived. */
  picture: Promise<string>;
  /** It has the tall shape. */
  tall: boolean;
}
declare global {
  interface Window {
    bayStill?: Chosen;
  }
}

// The source of the functions below is also written into the page's HTML, to run before any other script has arrived, so they must not use anything from outside.

/** Picks how this visit begins, out of so many ways, and asks for the still of it in that folder. With ?seed=7 in the address, every visit is the same. */
export function choose(folder: string, many: number): Chosen {
  const key = "bay-view-openings",
    places = many / 2,
    seed = new URLSearchParams(location.search).get("seed");
  // Whatever the address says, this has to be the number of a still.
  let n = Math.abs(Math.trunc(Number(seed) % many)) || 0;
  if (!seed) {
    // The places this tab saw last don't come again until half of them have been seen, so reloading always shows something else.
    let seen: number[] = [];
    try {
      const old = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(old)) seen = old;
    } catch {
      /* storage is blocked, so chance alone decides */
    }
    do n = Math.floor(Math.random() * many);
    while (seen.includes(n % places));
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify([n % places, ...seen].slice(0, places >> 1)),
      );
    } catch {
      /* as above */
    }
  }
  n %= many;
  const tall = innerWidth / innerHeight <= 0.8,
    file = `${folder}${String(n).padStart(2, "0")}-${tall ? "tall" : "wide"}.avif`;
  return {
    n,
    // Safari would let the film's code go before a picture, whatever its priority, but not before this.
    picture: fetch(file, { priority: "high" })
      .then((answer) => answer.blob())
      .then(
        (still) => URL.createObjectURL(still),
        () => file,
      ),
    tall,
  };
}

/**
 * Puts the still, and the blurred one until that is there, exactly where the live picture will be. `box` is for both of them, `sky` is where the horizon is, from 0 in the
 * middle to 1 at the top, and `tops` has the color at the upper edge for each opening.
 */
export function place(
  box: HTMLElement,
  { n, picture, tall }: Chosen,
  sky: number,
  tops: string[],
) {
  const { clientWidth, clientHeight } = box.parentElement!,
    // Half the height of what the live camera sees, as a tangent, and of the still, which has some room to spare. `openingHeight` and `SHAPES` say the same.
    u = Math.min(
      1,
      Math.max(0, (1.45 - (clientWidth / clientHeight || 1.6)) / 0.95),
    ),
    up = Math.tan(((44 + 13 * u * u * (3 - 2 * u)) * Math.PI) / 360),
    whole = tall ? 0.543 : 0.5085,
    // Because it sees more, the still looks down a little more to have its horizon in the same place. Turning it around the eye makes up for that.
    eye = clientHeight / 2 / up,
    turn = Math.atan(sky * whole) - Math.atan(sky * up),
    // On an iPhone this strip colors the top of the screen. `onSky` in play.ts goes on with it.
    strip = document.querySelector<HTMLElement>(".home-sky"),
    { style } = box;
  style.height = `${(whole / up) * 100}%`;
  style.aspectRatio = String(tall ? 0.75 : 1.83);
  style.transform = `translate(-50%, -50%) perspective(${eye}px) translateZ(${eye}px) rotateX(${turn}rad) translateZ(${-eye}px)`;
  style.setProperty("--across", String(n % 16));
  style.setProperty("--down", String(tall ? 0 : 1));
  if (strip) strip.style.backgroundColor = tops[n % 16];
  void picture.then(async (still) => {
    const img = box.querySelector<HTMLImageElement>(".bay-sharp")!;
    img.src = still;
    try {
      await img.decode();
      img.style.opacity = "1";
      performance.mark("bay still");
    } catch {
      img.removeAttribute("src");
    }
  });
}

/** Whether to load nothing more until someone presses play: for people who prefer less motion, save data, or have a very slow connection. */
export function calm() {
  const line = (
    navigator as { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    line?.saveData === true ||
    /2g/.test(line?.effectiveType ?? "")
  );
}
