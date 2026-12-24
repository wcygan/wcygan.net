import { useMemo, useState } from "react";
import {
  Button,
  cloud,
  gone,
  home,
  line,
  link,
  machine,
  note,
  onPhone,
  over,
  Picture,
  place,
  Problem,
  px,
  screen,
  sidesAt,
  touch,
  union,
  type LinkOptions,
  type Scene,
} from "~/pieces";
import { size } from "~/pieces/tokens";

const address = "https://echo.wcygan.net/";

/** Asks the cluster for real, and says how many milliseconds the answer took. */
async function send(): Promise<number> {
  const url = new URL(address);
  url.searchParams.set("probe", Date.now().toString());
  const options: RequestInit = { cache: "no-store", credentials: "omit" };
  const began = performance.now();
  try {
    const answer = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(8000),
    });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  } catch (problem) {
    // The answer may be there, and only its text kept from this page.
    if (!(problem instanceof TypeError)) throw problem;
    await fetch(url, {
      ...options,
      mode: "no-cors",
      signal: AbortSignal.timeout(8000),
    });
  }
  return Math.round(performance.now() - began);
}

type Trip = "ready" | "sent" | "answered" | "lost";
const trip =
  (state: Trip, says: string): Scene =>
  () => {
    const phone = onPhone();
    const moving = state === "sent" || state === "answered";
    const way: LinkOptions = {
      dashed: state === "lost",
      ...(moving ? { paint: "follow" } : {}),
    };
    const step = px(phone ? 118 : 220);
    // Everything stands on one floor, so the roof is higher than the rest.
    const browser = screen("", { id: "browser" });
    const edge = place(cloud("", { id: "edge" }), step, 0);
    const wide = phone ? 2.2 : 2.1;
    const tall = (wide * size.home.d) / size.home.w;
    const house = place(
      home({ id: "house", w: wide }),
      step * 2,
      browser.box[3] - tall / 2,
    );
    const server = place(
      machine("", {
        id: "server",
        w: 0.9,
        z: size.home.h,
        ...(state === "lost" ? gone : {}),
        ...(moving ? { paint: "follow" } : {}),
      }),
      step * 2,
      0.24,
    );
    const wall = sidesAt(house, 0)[0] - touch();
    const low = browser.box[3] + px(18);
    const names = ["Your browser", "Cloudflare", "My basement"];
    return over(
      union(
        browser,
        edge,
        house,
        server,
        link("browser", "edge", { exit: "right", enter: "left", ...way }),
        line(
          [
            [sidesAt(edge, 0)[1] + touch(), 0],
            [wall, 0],
          ],
          { arrow: true, ...way },
        ),
        ...names.map((name, i) =>
          place(note(name, { quiet: true, align: "middle" }), step * i, low),
        ),
      ),
      note(says),
      16,
    );
  };
const ready = trip("ready", "echo.wcygan.net runs in my basement");
const sent = trip("sent", "Your request is on its way");
const lost = trip("lost", "No answer");
const answered = (took: number) =>
  trip("answered", `The basement answered in ${took} ms`);
const room = [ready, sent, lost, answered(1234)];

export function Request() {
  const [state, setState] = useState<Trip>("ready");
  const [took, setTook] = useState(0);
  const press = async () => {
    setState("sent");
    try {
      setTook(await send());
      setState("answered");
    } catch {
      setState("lost");
    }
  };
  const scene = useMemo(
    () =>
      state === "answered" ? answered(took) : { ready, sent, lost }[state],
    [state, took],
  );
  const says: Readonly<Record<Trip, string>> = {
    ready:
      "A request goes from your browser to Cloudflare, and from there to a machine in my basement.",
    sent: "Your request is on its way to my basement.",
    answered: `The machine in my basement answered in ${took} milliseconds.`,
    lost: "The machine in my basement did not answer.",
  };
  return (
    <Picture scene={scene} room={room} label={says[state]}>
      <Button onClick={press} working={state === "sent"}>
        {state === "sent"
          ? "Waiting for an answer…"
          : state === "ready"
            ? "Send a request"
            : "Send another"}
      </Button>
      {state === "lost" && (
        <Problem>My basement didn’t answer. Try again in a minute.</Problem>
      )}
    </Picture>
  );
}
