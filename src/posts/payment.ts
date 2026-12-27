/** One illustrative XA transfer. Time here is playback time in milliseconds.
 * The two row locks start at UPDATE, not at XA PREPARE. Only receiving
 * XA COMMIT releases a prepared row in this example. */
export const at = {
  update: 1850,
  prepare: 4650,
  yes: 6700,
  log: 7750,
  commit: 9960,
  stop: 11400,
  recover: 14000,
  next: 15850,
} as const;
export const flight = 1440;
export type Bank = "A" | "B";
export interface Transfer {
  ms: number;
  interrupted: boolean;
  resumed: boolean;
}

export function payment({ ms, interrupted, resumed }: Transfer) {
  const stopped = interrupted && !resumed && ms >= at.commit;
  const waiting = stopped && ms >= at.stop;
  const recorded = ms >= at.log;
  const paid = ms >= (interrupted ? at.next : at.stop);
  const part = (bank: Bank) => {
    const a = bank === "A";
    const late = a && interrupted;
    const release = late ? at.recover : at.commit;
    const committed = ms >= release;
    const locked = ms >= at.update && !committed;
    const balance =
      (a ? 800 : 300) + (committed ? (a ? -50 : 50) : 0) - (a && paid ? 20 : 0);
    const status = committed
      ? "COMMITTED"
      : ms >= at.prepare
        ? "PREPARED"
        : locked
          ? "ACTIVE"
          : "Ready";
    // XA START, END, branch IDs and final acknowledgements are omitted.
    const commands = [
      { at: at.update, text: a ? "−$50" : "+$50" },
      { at: at.prepare, text: "XA PREPARE" },
      { at: at.yes, text: "Query OK" },
      { at: release, text: "XA COMMIT" },
    ];
    const message = commands.findLast((item) => ms >= item.at - flight);
    return { locked, committed, release, balance, status, message };
  };
  return { stopped, waiting, recorded, paid, part };
}
