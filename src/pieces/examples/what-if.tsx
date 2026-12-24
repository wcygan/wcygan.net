/**
 * Pictures with a control. Each one answers a "what if", shows an answer before
 * anything is pressed, and keeps its size whatever the reader chooses. Copy the
 * closest: `Choice` for a few situations, `Switch` for one thing that is there
 * or not, `Slider` for an amount, `Button` for something that takes time.
 */
import { useMemo, useState } from "react";
import { Button, Choice, Problem, Slider, Switch } from "../controls";
import { axis, bracket, captioned, cut, scale, tree } from "../patterns";
import { Picture } from "../Picture";
import {
  column,
  database,
  follow,
  gone,
  grid,
  heart,
  home,
  link,
  list,
  machine,
  move,
  note,
  onPhone,
  over,
  px,
  record,
  screen,
  union,
  type Scene,
} from "../scene";

// ---- Consensus: how many machines can be down before a write is unsafe?

const machines = ["A", "B", "C"] as const;
const withDown =
  (down: number): Scene =>
  () => {
    const up = machines.length - down;
    const lists = grid(
      machines.map((name, i) =>
        i < up
          ? [
              machine(name, { id: name }),
              list([1, 2, 3, follow(4, { id: `${name}4` })]),
              note("stored"),
            ]
          : [
              machine(name, { ...gone, id: name }),
              list([1, 2, 3, null]),
              note("down", { quiet: true }),
            ],
      ),
    );
    const said = `${up} of 3 stored it, so the write ${up > 1 ? "is safe" : "has to wait"}`;
    return column([note(said), lists], { gap: 0.36 });
  };
export const machinesDown: readonly Scene[] = [0, 1, 2].map(withDown);

export function MachinesDown() {
  const [down, setDown] = useState(1);
  return (
    <Picture
      scene={machinesDown[down]!}
      room={machinesDown}
      label={`With ${down} of three machines down, ${3 - down} stored record 4. ${down < 2 ? "That is a majority, so the write is safe." : "That is not a majority, so the write has to wait."}`}
    >
      <Choice
        label="Machines down"
        value={down}
        options={[0, 1, 2]}
        onChange={setDown}
      />
    </Picture>
  );
}

// ---- Failure Detectors: how long should you wait before you call it dead?

/** Heartbeats, in milliseconds. The third is late, and none follow the last. */
const beats = [0, 100, 300, 400] as const;
/** When a machine that waits this long gives up, and whether it was wrong. */
export function givesUp(limit: number) {
  const late = beats.findIndex((t, i) => i > 0 && t - beats[i - 1]! > limit);
  const heard = late < 0 ? beats[beats.length - 1]! : beats[late - 1]!;
  return { heard, at: heard + limit, wrong: late > 0 };
}
const waiting =
  (limit: number): Scene =>
  () => {
    const phone = onPhone();
    const at = scale(0, 800, px(phone ? 296 : 580));
    const w = px(phone ? 28 : 40);
    const edge = w / 2 + 0.24;
    const end = givesUp(limit);
    // Where a heartbeat should have been.
    const empty = [200, 500, 600, 700].filter((t) => t < end.at - 30);
    return column(
      [
        note(
          end.wrong
            ? "A false alarm: the next heartbeat was only late"
            : `Noticed ${limit} ms after the last heartbeat`,
        ),
        union(
          ...beats.map((t) => move(heart({ w }), at(t), 0)),
          ...empty.map((t) => move(heart({ ...gone, w }), at(t), 0)),
          bracket(at(end.heard), at(end.at), -edge, `${limit} ms`, {
            above: true,
            id: "wait",
          }),
          cut(at(end.at), -edge, edge, undefined, { id: "end" }),
          move(
            axis(at, [0, 200, 400, 600, 800], (t) =>
              t === 800 ? "800 ms" : String(t),
            ),
            0,
            edge,
          ),
        ),
      ],
      { gap: 0.3 },
    );
  };
const limits = [150, 200, 250, 300, 350, 400];
export const timeouts: readonly Scene[] = limits.map(waiting);

export function Timeout() {
  const [limit, setLimit] = useState(300);
  const { wrong } = givesUp(limit);
  return (
    <Picture
      scene={timeouts[limits.indexOf(limit)]!}
      room={timeouts}
      label={
        wrong
          ? `Waiting ${limit} milliseconds raises a false alarm: one heartbeat was only late.`
          : `Waiting ${limit} milliseconds notices the crash ${limit} milliseconds after the last heartbeat.`
      }
    >
      <Slider
        label="Wait before suspecting it"
        value={limit}
        min={limits[0]!}
        max={limits[limits.length - 1]!}
        step={50}
        write={(v) => `${v} ms`}
        onChange={setLimit}
      />
    </Picture>
  );
}

// ---- Sharding vs. Partitioning: which shards does a query have to read?

const asks =
  (keyed: boolean): Scene =>
  () => {
    const shards = [1, 2, 3].map((n) => {
      const read = !keyed || n === 2;
      return {
        node: database(String(n), {
          id: `shard${n}`,
          paint: read ? "follow" : "machine",
        }),
        followed: read,
      };
    });
    const router = machine("", { id: "router", w: 1.36 });
    const all = tree(
      { node: router, children: shards },
      { across: 0.9, down: 0.9 },
    );
    const query = note(keyed ? "account_id = 42" : "state = 'WA'", {
      mono: true,
      id: "query",
    });
    return column(
      [
        union(all, move(query, all.mid[0] + 0.68 + px(12), all.mid[1])),
        note(keyed ? "reads 1 of 3 shards" : "reads 3 of 3 shards"),
      ],
      { gap: 0.3 },
    );
  };
export const shardKey: readonly Scene[] = [asks(false), asks(true)];

export function ShardKey() {
  const [keyed, setKeyed] = useState(true);
  return (
    <Picture
      scene={shardKey[Number(keyed)]!}
      room={shardKey}
      label={
        keyed
          ? "The query names the shard key, so it reads one shard of three."
          : "The query does not name the shard key, so it reads all three shards."
      }
    >
      <Switch
        label="The query names the shard key"
        on={keyed}
        onChange={setKeyed}
      />
    </Picture>
  );
}

// ---- Kubernetes in the Basement: is it up right now?

type Trip = "ready" | "sent" | "answered" | "lost";
const trip =
  (state: Trip): Scene =>
  () => {
    const server = machine("", {
      id: "server",
      ...(state === "lost" ? gone : {}),
    });
    return union(
      captioned(
        [
          [screen("", { id: "browser" }), "Your browser"],
          [home(server), "My basement"],
        ],
        { gap: onPhone() ? 2.1 : 3 },
      ),
      link("browser", "server", {
        exit: "right",
        enter: "left",
        paint: state === "ready" || state === "lost" ? undefined : "follow",
        dashed: state === "ready" || state === "lost",
      }),
    );
  };
const trips: Readonly<Record<Trip, Scene>> = {
  ready: trip("ready"),
  sent: trip("sent"),
  answered: trip("answered"),
  lost: trip("lost"),
};
export const requestTrips: readonly Scene[] = Object.values(trips);

/** `send` makes the real request and says how many milliseconds it took. */
export function SendRequest({ send }: { send: () => Promise<number> }) {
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
  const scene = useMemo(() => trips[state], [state]);
  const says: Readonly<Record<Trip, string>> = {
    ready: "Nothing has been sent yet.",
    sent: "The request is on its way.",
    answered: `The server answered in ${took} milliseconds.`,
    lost: "The server did not answer.",
  };
  return (
    <Picture scene={scene} room={requestTrips} label={says[state]}>
      <Button onClick={press} working={state === "sent"}>
        {state === "sent"
          ? "Waiting for an answer…"
          : state === "ready"
            ? "Send a request"
            : "Send another"}
      </Button>
      {state === "answered" && (
        <p className="pieces-answer">Answered in {took} ms</p>
      )}
      {state === "lost" && (
        <Problem>No answer from my basement. Try again in a minute.</Problem>
      )}
    </Picture>
  );
}
