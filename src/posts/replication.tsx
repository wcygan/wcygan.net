import { useState } from "react";
import { Choice, note, over, Picture, tracks, type Scene } from "~/pieces";

type Slow = "nothing" | "network" | "applying";
const last = 6;
const cases: Readonly<
  Record<Slow, { arrived: number; applied: number; says: string }>
> = {
  nothing: { arrived: last, applied: last, says: "The replica has everything" },
  network: { arrived: 3, applied: 3, says: "3 writes are still traveling" },
  applying: {
    arrived: last,
    applied: 3,
    says: "3 writes are waiting to be applied",
  },
};
const race =
  (slow: Slow): Scene =>
  () => {
    const { arrived, applied, says } = cases[slow];
    const writes = tracks(
      [
        { name: "Written", at: last },
        { name: "Arrived", at: arrived },
        { name: "Applied", at: applied },
      ],
      { of: last },
    );
    return over(writes, note(says), 16);
  };
const scenes = {
  nothing: race("nothing"),
  network: race("network"),
  applying: race("applying"),
};
const labels: Readonly<Record<Slow, string>> = {
  nothing:
    "All six writes have arrived at the replica, and it has applied them all.",
  network:
    "Three of six writes are still traveling, so the replica has applied only the first three.",
  applying:
    "All six writes have arrived at the replica, but three of them are waiting to be applied.",
};

export function Lag() {
  const [slow, setSlow] = useState<Slow>("applying");
  return (
    <Picture
      scene={scenes[slow]}
      room={Object.values(scenes)}
      view="tilted"
      label={labels[slow]}
    >
      <Choice
        label="What is slow?"
        value={slow}
        options={[
          { value: "nothing", label: "Nothing" },
          { value: "network", label: "The network" },
          { value: "applying", label: "Applying writes" },
        ]}
        onChange={setSlow}
      />
    </Picture>
  );
}
