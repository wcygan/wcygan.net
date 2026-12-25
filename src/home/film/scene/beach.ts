/** A beach on a warm evening: umbrellas, towels and chairs on the sand, children at the water's edge, a lifeguard, and swimmers inside a rope with buoys. */
import { blockAt } from "../pack/lake";
import { WHO, frame, nobody, type Cast } from "./cast";
import { chair, lookout, pole, umbrella } from "./furniture";
import type { HeightMap } from "./heights";
import { lerp, mulberry, nothing, type Shape, type V3 } from "./kit";
import type { Beach } from "./places";
import { CELL } from "./prints";

const COLORS = [0xe4573d, 0x2f8fd0, 0xf2b632, 0x3b9c8f, 0xd9486a],
  WHITE = 0xf7f4ea,
  /** Metres from the shore to the rope. */ OUT = 36;

/** The part of beach number `i` that lies in block `n`. All of it is worked out for each of its blocks, and what belongs to another one is left out. */
export function beach(
  { from: [ax, az], to: [bx, bz], deep, big, alone }: Beach,
  n: number,
  i: number,
  ground: HeightMap,
  things: Shape,
  all: Cast,
) {
  if (blockAt(ax, az) !== n && blockAt(bx, bz) !== n) return;
  const random = mulberry(41 + i),
    other = nobody(),
    /** Who takes what stands at a place. */
    here = ([x, z]: readonly [number, number]) =>
      blockAt(x, z) === n
        ? { s: things, cast: all }
        : { s: nothing, cast: other },
    wide = Math.hypot(bx - ax, bz - az),
    // The lake lies to the left of the way from one end to the other.
    { at, yaw } = frame(
      (ax + bx) / 2,
      (az + bz) / 2,
      (bz - az) / wide,
      (ax - bx) / wide,
    ),
    half = wide / 2,
    /** How far behind the straight line the water ends, `u` metres to the right. */
    edge = (u: number) => {
      let v = -16;
      while (v < 16 && ground.at(...at(u, v)) < 0.02) v += 0.5;
      return v;
    },
    put = (
      who: number,
      place: readonly [number, number],
      y: number,
      turn = 0,
      more = 0,
    ) =>
      here(place).cast.people.push(
        who,
        place[0],
        y,
        place[1],
        yaw + turn,
        more,
      ),
    spots = Math.floor(wide / 4.6);
  for (let i = 0; i < spots; i++) {
    const u = (i + 0.5) * 4.6 - half + random() * 1.6,
      row = i % 2 && deep > 11 ? 8.2 : 3.4,
      place = at(u, edge(u) + row + random() * Math.min(2.6, deep - row - 2)),
      [x, z] = place,
      { s } = here(place),
      h = ground.at(x, z),
      color = COLORS[i % 5],
      kind = i % 4;
    if (big && Math.abs(u) < 4) continue;
    if (kind < 2) umbrella(s, x, h, z, color);
    for (const k of [-1, 1])
      if (kind === 2) {
        const [a, b] = at(u + k * 0.8, 0),
          [c, d] = at(u, 0),
          [px, pz] = [x + a - c, z + b - d];
        chair(s, px, h, pz, yaw - k * 0.12, color);
        if (random() < 0.85) put(WHO.sits, [px, pz], h + 0.36, -k * 0.12);
      } else {
        const [a, b] = at(k * 1.3, -0.4),
          [c, d] = at(0, 0),
          [px, pz] = [x + a - c, z + b - d],
          pose = random();
        s.at({ x: px, y: h + 0.03, z: pz, yaw }, () =>
          s.box([0, 0, 0], [0.85, 0.03, 1.8], k > 0 ? WHITE : color),
        );
        if (pose < 0.18) put(WHO.rests, [px, pz], h + 0.03);
        else if (pose < 0.3) put(WHO.sleeps, [px, pz], h + 0.03);
        else if (pose < 0.85)
          put(WHO.lounges, [px, pz], h + 0.05, (random() - 0.5) * 0.6);
      }
  }
  for (let i = 0; i < wide / 5.4; i++) {
    const u = (i + 0.5) * 5.4 - half + random() * 4,
      place = at(u, edge(u) + 0.8 - random() * 3);
    put(WHO.wades, place, ground.at(...place), random() * 6);
  }
  if (!big) {
    for (let i = 0; i < wide / 16; i++)
      put(WHO.swims, at((random() - 0.5) * wide, -5 - random() * 14), 0);
    return;
  }

  if (!alone) {
    const chairAt = at(0, edge(0) + 3.4),
      [cx, cz] = chairAt,
      high = ground.at(cx, cz);
    lookout(here(chairAt).s, cx, high, cz, yaw);
    put(WHO.guards, chairAt, high);
  }
  const mast = at(half - 4, edge(half - 4) + deep - 2),
    [fx, fz] = mast,
    foot = Math.max(0.3, ground.at(fx, fz));
  pole(here(mast).s, fx, foot, fz, 12);
  here(mast).cast.flags.push(fx, foot + 11.8, fz, CELL.usa, 3);

  // The rope begins and ends near the sand.
  const rope: V3[] = [at(-half - 3, -8), at(half + 3, -8)].map(([x, z]) => [
      x,
      0.02,
      z,
    ]),
    many = Math.max(3, Math.round(wide / 16));
  rope.splice(
    1,
    0,
    ...Array.from({ length: many + 1 }, (_, i): V3 => {
      const [x, z] = at(
        (i / many - 0.5) * (wide - 6),
        -OUT - 3 * Math.sin((i / many) * Math.PI),
      );
      return [x, 0.02, z];
    }),
  );
  rope.forEach(([x, , z], i) => {
    const next = rope[i + 1],
      { s, cast } = here([x, z]);
    cast.floats.push(1, x, z);
    if (next) s.tube([rope[i], next], 0.03, 0xe9e4d4, 4, false);
    for (let k = 1; next && k < 8; k++)
      s.box(
        [lerp(x, next[0], k / 8), 0.05, lerp(z, next[2], k / 8)],
        [0.3, 0.13, 0.13],
        k % 2 ? 0x2f6fb3 : 0xf4f1e8,
      );
  });
  for (const share of wide > 90 ? [-0.24, 0.24] : [0]) {
    const place = at(share * wide, -23),
      raft = (u: number, v: number) => at(share * wide + u, -23 + v);
    here(place).cast.floats.push(2, ...place);
    put(WHO.rests, raft(0.6, -0.2), 0.46, 0.3);
    put(WHO.dangles, raft(-0.9, -1.35), 0.44, 0.1);
    if (share < 0) put(WHO.dangles, raft(-0.1, -1.38), 0.44);
    for (let i = 0; i < 2; i++)
      put(
        WHO.swims,
        raft(
          Math.cos(i * 2.4 + 1) * (3.6 + random() * 2),
          Math.sin(i * 2.4 + 1) * (3.4 + random() * 2),
        ),
        0,
      );
  }
  for (let i = 0; i < wide / 13; i++)
    put(
      WHO.swims,
      at((random() - 0.5) * wide * 0.94, -6 - random() * (OUT - 11)),
      0,
    );
  put(WHO.laps, at(-half * 0.8, -OUT + 5), 0, 0, half * 1.5);
}
