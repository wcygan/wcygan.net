/**
 * Which boats stay together, and where on the lake there is room for them. The lake is far too large to fill, so the same few groups are always around whoever
 * watches: when one has fallen far behind and nobody sees it, it turns up somewhere ahead.
 */
import type { P, Waters } from "./places";

export interface GroupKind {
  id: string;
  /** Metres around its middle that it needs for itself. */
  wide: number;
  /** The least and the most room for a fast boat that there may be in its middle, as `Waters` counts it: 0 is a decent distance from the shore. */
  room: readonly [least: number, most: number];
  /** Metres around its middle that fast boats stay out of. They go through the other groups, and look where everybody will be by then. */
  closed?: number;
}
export const GROUPS = [
  // On a rope behind a boat
  { id: "ski", wide: 118, room: [86, 170] },
  { id: "family", wide: 118, room: [86, 170] },
  { id: "skier", wide: 112, room: [80, 170] },
  { id: "cousins", wide: 116, room: [84, 170] },
  // Out for a ride
  { id: "jets", wide: 100, room: [48, 170], closed: 82 },
  { id: "jets-2", wide: 72, room: [36, 170], closed: 66 },
  { id: "woodie", wide: 128, room: [94, 190] },
  { id: "launch", wide: 94, room: [58, 170] },
  { id: "pontoon", wide: 106, room: [76, 170] },
  { id: "cruise", wide: 88, room: [54, 170] },
  { id: "runabout", wide: 118, room: [90, 190] },
  { id: "sails", wide: 110, room: [80, 190] },
  { id: "sails-2", wide: 82, room: [52, 170] },
  // Quiet things near the shore
  { id: "paddlers", wide: 42, room: [10, 60], closed: 52 },
  { id: "kayaks", wide: 36, room: [6, 60], closed: 46 },
  { id: "boards", wide: 28, room: [4, 60], closed: 40 },
  { id: "anglers", wide: 44, room: [14, 60], closed: 56 },
  { id: "anglers-2", wide: 42, room: [14, 60], closed: 56 },
  { id: "alone-1", wide: 18, room: [0, 60], closed: 36 },
  { id: "alone-2", wide: 18, room: [0, 60], closed: 36 },
  { id: "alone-3", wide: 18, room: [0, 90], closed: 36 },
  // Races
  { id: "inner", wide: 164, room: [130, 200], closed: 182 },
  { id: "outer", wide: 218, room: [186, 250], closed: 234 },
  { id: "little", wide: 112, room: [80, 200], closed: 124 },
  { id: "second", wide: 186, room: [154, 230], closed: 202 },
  // Boats tied side by side, and others that drift
  { id: "cove", wide: 56, room: [18, 120], closed: 34 },
  { id: "east", wide: 54, room: [18, 120], closed: 32 },
  { id: "west", wide: 54, room: [18, 120], closed: 32 },
  { id: "lone", wide: 54, room: [18, 170], closed: 32 },
  { id: "north", wide: 54, room: [18, 120], closed: 32 },
  { id: "corner", wide: 54, room: [18, 120], closed: 32 },
  { id: "south", wide: 56, room: [18, 120], closed: 34 },
  { id: "point", wide: 54, room: [18, 120], closed: 32 },
  { id: "drift-1", wide: 20, room: [10, 170], closed: 38 },
  { id: "drift-2", wide: 20, room: [10, 170], closed: 38 },
  { id: "drift-3", wide: 20, room: [10, 170], closed: 38 },
  { id: "drift-4", wide: 20, room: [10, 170], closed: 38 },
] as const satisfies readonly GroupKind[];
export type GroupId = (typeof GROUPS)[number]["id"];

/** The middle of something that can be moved, with everything around it. */
export interface Home {
  x: number;
  z: number;
}

/** The chart of the lake tells no more room than this. */
const FAR = 150;

/** Whether a group can be at a place: with enough room, not too far out, and clear of the way of the mail boat and of all others, which are x, z and metres to keep away. */
export function fits(
  { wide, room: [least, most] }: GroupKind,
  x: number,
  z: number,
  waters: Waters,
  way: { near(x: number, z: number, within: number): boolean },
  others: Iterable<readonly [x: number, z: number, away: number]>,
) {
  const room = waters.open(x, z),
    more = least - FAR;
  if (room < Math.min(least, FAR) || room > most) return false;
  for (let i = 0; more > 0 && i < 8; i++)
    if (
      waters.open(
        x + more * Math.cos(i * 0.785),
        z + more * Math.sin(i * 0.785),
      ) < FAR
    )
      return false;
  for (const [u, v, away] of others)
    if (Math.hypot(u - x, v - z) < away + wide) return false;
  return !way.near(x, z, wide + 12);
}

/** Metres from whoever watches within which groups turn up, and how close their edge is at most. */
export const REACH = 1000,
  LEAST = 420;
/** Farther away than this, a group has fallen behind. */
export const BEHIND = 1200;

/** A place for something that has fallen behind: somewhere around `focus`, and rather ahead than behind. Whatever fast boats stay out of begins far enough away that they are not shut in. */
export function somewhere(
  { closed = 0 }: GroupKind,
  focus: Home,
  yaw: number,
  random: () => number,
): P {
  const least = LEAST + closed,
    away = least + (REACH - least) * Math.sqrt(random()),
    // Most of them within a quarter turn of the way ahead.
    turn = yaw + (random() + random() - 1) * 2.4;
  return [focus.x - Math.sin(turn) * away, focus.z - Math.cos(turn) * away];
}
