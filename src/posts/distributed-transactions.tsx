import { Button, Switch } from "~/pieces";
import { Bar, Check, Playhead, Screen } from "~/pieces/screen";
import {
  close,
  middle,
  Spots,
  Stage,
  Tile,
  useServer,
  type Box,
  type Live,
} from "~/pieces/server";
import { eventAt, Flows, System, wayOf } from "~/pieces/systems";
import { at, flight, payment, type Bank, type Transfer } from "./payment";

type Place = "lock" | "prepared" | "log" | "stop" | "A" | "B" | "both" | "next";
interface State extends Live<Place>, Transfer {}

function frame(transfer: Transfer) {
  const { ms, interrupted, resumed } = transfer;
  const { waiting, paid, stopped } = payment(transfer);
  function step(focus: Place | null, says: string) {
    return { ...transfer, focus, says };
  }
  if (paid)
    return step(
      "next",
      interrupted
        ? "A released the lock. The waiting payment went through."
        : "The second payment went through without waiting.",
    );
  if (ms >= at.recover)
    return step("A", "A commits the $50 debit and releases its lock.");
  if (resumed)
    return ms < at.recover - flight
      ? step("log", "On restart, the coordinator finds COMMIT in its log.")
      : step(null, "The coordinator sends A the missing decision.");
  if (waiting)
    return step(
      "lock",
      "A still holds the row lock. The next payment has to wait.",
    );
  if (stopped)
    return step(
      "stop",
      "The coordinator stops after B commits. A is still prepared.",
    );
  if (ms >= at.commit)
    return step("both", "Both databases commit and release their locks.");
  if (ms >= at.commit - flight)
    return step(
      null,
      interrupted
        ? "Only B receives the decision to commit."
        : "The coordinator tells both databases to commit.",
    );
  if (ms >= at.log)
    return step("log", "The coordinator saves its decision to commit.");
  if (ms >= at.yes - flight)
    return step(null, "Both databases vote yes. Their rows stay locked.");
  if (ms >= at.prepare) return step("prepared", "Both databases are prepared.");
  if (ms >= at.prepare - flight)
    return step(null, "The coordinator asks both databases to prepare.");
  if (ms >= at.update)
    return step("both", "Each database locks the row it changes.");
  return step(null, "Payment 9 moves $50 from A to B.");
}

function usePayment() {
  const first = { ms: 0, interrupted: true, resumed: false };
  const { state, run, set, stop } = useServer<Place, State>({
    ...frame({ ...first, ms: at.stop }),
    busy: false,
    lines: [],
    flights: [],
  });
  const advance = (interrupted: boolean, resumed = false) =>
    run(async ({ over }) => {
      const start = resumed ? at.stop : 0;
      const end = resumed ? at.next : at.stop;
      const show = (ms: number) => set(frame({ ms, interrupted, resumed }));
      show(start);
      await over(end - start, (t) => show(start + (end - start) * t));
    });
  const restart = payment(state).waiting;
  const on = state.interrupted && !state.resumed;
  return {
    state,
    stop,
    again: () => {
      stop();
      set(frame(first));
    },
    play: () => void advance(true),
    restart,
    on,
    change: (checked: boolean) =>
      void (!checked && restart ? advance(true, true) : advance(checked)),
    press: () => void (restart ? advance(true, true) : advance(on)),
  };
}

const narrow = { width: 342, height: 531, inset: 0, gap: 20 };
const wide = { ...narrow, width: 644, inset: 40, gap: 76 };
type Layout = typeof narrow;

function Padlock({ x, y, locked }: { x: number; y: number; locked: boolean }) {
  return (
    <g
      data-lock={locked || undefined}
      transform={`translate(${x} ${y})`}
      stroke="var(--pieces-ink)"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect
        x={-6}
        y={-2}
        width={12}
        height={10}
        rx={2}
        fill={locked ? "var(--pieces-follow)" : "var(--pieces-page)"}
      />
      <path
        d={
          locked ? "M-4 -2v-2a4 4 0 1 1 8 0v2M0 1v4" : "M-4 -2v-3a4 4 0 1 1 8 0"
        }
        fill="none"
      />
    </g>
  );
}

function Account({ state, bank, box }: { state: State; bank: Bank; box: Box }) {
  const data = payment(state);
  const { locked, balance, status, committed, message } = data.part(bank);
  const a = bank === "A";
  const cx = middle(box);
  const x = cx + (a ? -38 : 38);
  const tile = { x: box.x + 15, y: box.y + 47, w: box.w - 30, h: 27 };
  const row = { x: cx - 44, y: box.y + 108, w: 88, h: 20 };
  const reply = message?.at === at.yes;
  const progress = message
    ? eventAt(state.ms - message.at + flight, flight)
    : 0;
  const top = 77,
    bottom = box.y + 1;
  const start = reply ? bottom : top;
  const end = reply ? top : bottom;
  const offset = reply ? -18 : 18;
  const labelY = start + offset + (end - start - 2 * offset) * wayOf(progress);
  const labelX = x + (a ? 60 : -60);
  const missed = a && data.stopped;
  return (
    <g data-bank={bank}>
      {message && (
        <>
          <Flows
            lines={[
              {
                points: [
                  [x, start],
                  [x, end + (reply ? 2.5 : -2.5)],
                ],
                events: progress < 2 ? [progress] : [],
                lit: progress >= 1 ? 1 : 0,
                bare: true,
                trace: true,
                second: reply,
                off: missed,
              },
            ]}
          />
          <text className="etched" data-command x={labelX} y={labelY + 4}>
            {message.text}
          </text>
          {missed && (
            <text
              className="role"
              textAnchor="middle"
              x={labelX}
              y={bottom - 20}
            >
              Waiting
            </text>
          )}
        </>
      )}
      <System kind="database" name={`MySQL ${bank}`} box={box} />
      <Tile
        box={tile}
        large
        read={committed}
        second={a && data.paid}
      >{`$${balance}`}</Tile>
      <text className="etched" data-state x={cx} y={box.y + 94}>
        {status}
      </text>
      <Padlock x={cx - 33} y={row.y + 9} locked={locked} />
      <text
        className="role"
        data-leads={locked || undefined}
        x={cx + 8}
        y={row.y + 14}
        textAnchor="middle"
      >
        {locked ? "Locked" : "Unlocked"}
      </text>
      <Spots
        focus={state.focus}
        boxes={{
          [bank]: row,
          both: row,
          ...(a ? { lock: row } : {}),
          prepared: { ...row, y: box.y + 80, h: 17 },
        }}
      />
    </g>
  );
}
/** Lock bars end on receipt of the decision, even if its log entry was
 * written much earlier. The shaded length is elapsed playback time. */
function Locks({ width, state }: { width: number; state: State }) {
  const x = (ms: number) =>
    51 + ((width - 97) * (ms - at.update)) / (at.recover - at.update);
  const start = x(at.update);
  const now = Math.min(state.ms, state.interrupted ? at.recover : at.commit);
  const { part, paid } = payment(state);
  const marks: [number, string][] = [
    [at.update, "Update"],
    [at.prepare, "Prepare"],
    [at.commit, state.interrupted ? "B commits" : "Commit"],
  ];
  if (state.interrupted && state.resumed) marks.push([at.recover, "A commits"]);
  const next = { x: 10, y: 493, w: width - 20, h: 29 };
  return (
    <>
      <Screen
        box={{ x: 0, y: 334, w: width, h: 145 }}
        title="Row locks for payment 9"
        note="Time →"
      />
      {marks.map(([ms, label]) => (
        <g key={ms}>
          <path className="rule" d={`M${x(ms)} 398v66`} />
          <text className="tick" textAnchor="middle" x={x(ms)} y={389}>
            {label}
          </text>
        </g>
      ))}
      {(["A", "B"] as const).map((bank, i) => {
        const { committed, release } = part(bank);
        const y = 403 + 34 * i;
        const length = x(Math.min(now, release)) - start;
        return (
          <g key={bank} data-history={bank}>
            <text className="title" x={19} y={y + 17}>
              {bank}
            </text>
            {length > 0 && (
              <Bar hot box={{ x: start, y, w: length, h: 24 }}>
                {length > 56 && (
                  <text x={start + 8} y={y + 16}>
                    Locked
                  </text>
                )}
              </Bar>
            )}
            {committed && <Check x={x(release) + 14} y={y + 12} />}
          </g>
        );
      })}
      {now >= at.update &&
        now < (state.interrupted ? at.recover : at.commit) && (
          <Playhead x={x(now)} y={398} h={now > at.commit ? 34 : 68} />
        )}
      <text className="role" data-leads x={16} y={513}>
        Payment 10
      </text>
      <text className="role" x={width / 2 - 4} y={513} textAnchor="middle">
        $20 from A
      </text>
      <text
        className="role"
        data-next
        textAnchor="end"
        x={width - (paid ? 37 : 16)}
        y={513}
      >
        {paid
          ? "Paid"
          : state.ms < at.stop
            ? "Pending"
            : state.ms < at.recover
              ? "Waiting for A"
              : "Paying"}
      </text>
      {paid && <Check x={width - 20} y={508} />}
      <Spots focus={state.focus} boxes={{ next }} />
    </>
  );
}

function TransferView({ l, state }: { l: Layout; state: State }) {
  const { width, inset, gap } = l;
  const { stopped, recorded } = payment(state);
  const box = { x: inset + 24, y: 8, w: width - 2 * (inset + 24), h: 69 };
  const log = { x: width / 2 - 71, y: 39, w: 142, h: 26 };
  const bankWidth = width / 2 - inset - gap / 2 - 1;
  return (
    <g data-busy={state.busy || undefined}>
      <System box={box} name="Coordinator" kind="service" down={stopped} />
      <text
        className="role"
        data-server
        x={width - box.x - 14}
        textAnchor="end"
        y={29}
      >
        {stopped ? "stopped" : state.resumed ? "restarted" : "running"}
      </text>
      <Bar box={log} hot={recorded}>
        <text textAnchor="middle" x={width / 2} y={log.y + 17}>
          {recorded ? "Log · COMMIT" : "Decision log"}
        </text>
      </Bar>
      {(["A", "B"] as const).map((bank) => (
        <Account
          key={bank}
          bank={bank}
          state={state}
          box={{
            x: bank === "A" ? inset + 1 : width - inset - 1 - bankWidth,
            y: 177,
            w: bankWidth,
            h: 139,
          }}
        />
      ))}
      <Spots focus={state.focus} boxes={{ log: close(log), stop: box }} />
      <Locks state={state} width={width} />
    </g>
  );
}

export function TwoPhases() {
  const { press, change, restart, on, ...live } = usePayment();
  return (
    <Stage<Place, State, Layout>
      label="A coordinator records a $50 transfer. Each row stays locked from update to commit. If the coordinator stops after notifying B, the payment waiting on A can only proceed after a restart."
      live={live}
      layouts={{ wide, narrow }}
      draw={(l) => <TransferView l={l} state={live.state} />}
    >
      <Button
        room="Move $50"
        working={live.state.busy && !restart}
        onClick={press}
      >
        {restart ? "Restart" : "Move $50"}
      </Button>
      <Switch label="Stop after B" on={on} onChange={change} />
    </Stage>
  );
}
