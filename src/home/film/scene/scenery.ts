/** Everything that stands still around the bay, as triangles: ground, houses, the observatory, piers and what is on them. Making them takes a while, so it is done away from the page. */
import { MADE } from "../draw/codes";
import type { Ground, Land } from "../pack/land";
import { harbor } from "./harbor";
import { HeightMap, type Heights } from "./heights";
import { Shape, gloss, join, mulberry, type Mesh, type V3 } from "./kit";
import { Lake } from "./lake";
import { Relief } from "./land";
import { Shore } from "./shore";

const WALLS = [
  0xdedbd0, 0xb0bac1, 0xcbbb98, 0x80909a, 0xeeece4, 0x937762, 0xbdc4ba,
];

/** The hills all around, the ground by the bay, the houses by the water with the observatory, those farther inland, and piers with all that stands on them. */
export interface Scenery {
  far: Mesh;
  near: Mesh;
  lakeside: Mesh;
  inland: Mesh;
  piers: Mesh;
}

export function makeScenery(land: Land, heights: Heights): Scenery {
  const lake = new Lake(land.shoreNear, land.shoreFar),
    { lakeside, inland } = houses(land, lake),
    wood = new Shape(),
    things = new Shape();
  // Piers come with people, boats and flags, which the page adds by going through the same steps. Here nobody takes them.
  const nobody = { add: () => ({}) } as never;
  harbor(land, nobody, [1, 1, 1], things);
  new Shore({
    land,
    lake,
    ground: new Relief(land, new HeightMap(heights)).ground,
    cloth: nobody,
    copies: nobody,
    crowd: nobody,
    spray: nobody,
    wind: nobody,
    wood,
    things,
  });
  return {
    far: terrain(land.far, MADE.hills),
    near: terrain(land.near, MADE.lawn),
    lakeside: join(lakeside, observatory(land.yerkes)),
    inland,
    piers: join(wood.mesh(MADE.boards), things.mesh()),
  };
}

/** Gabled boxes with drawn-on windows; the ones by the water also get trim, chimneys and porches. */
function houses({ houses }: Land, lake: Lake) {
  const random = mulberry(12),
    near = new Shape(),
    lakeside = new Shape(),
    inland = new Shape();
  let to = inland;
  for (let i = 0; i < houses.length; i += 12) {
    const [x, z, a, l, w, base, eave, ridge, red, green, blue, wall] =
        houses.slice(i, i + 12),
      roof = (red << 16) | (green << 8) | blue,
      side = WALLS[wall % WALLS.length],
      c = Math.cos(a),
      s = Math.sin(a),
      flat = ridge <= eave + 0.2;
    const shore = lake.shore(x, z);
    to = shore > -110 ? lakeside : inland;
    const put = (u: number, y: number, v: number): V3 => [
      x + u * c + v * s,
      base + y,
      z - u * s + v * c,
    ];
    // The last byte of the paint is 255 on walls, which have windows, and 0 elsewhere. The two extra numbers are a place on the wall, in metres.
    const quad = (
      p: V3,
      q: V3,
      r: V3,
      t: V3,
      hex: number,
      isWall: boolean,
      length: number,
      low: number,
      high: number,
    ) =>
      to.quad(p, q, r, t, { hex, gloss: isWall ? 1 : 0, tint: isWall }, [
        0,
        low,
        length,
        low,
        length,
        high,
        0,
        high,
      ]);
    const wallOf = (u0: number, v0: number, u1: number, v1: number) =>
      quad(
        put(u0, -1.6, v0),
        put(u1, -1.6, v1),
        put(u1, eave, v1),
        put(u0, eave, v0),
        side,
        true,
        Math.hypot(u1 - u0, v1 - v0),
        -1.6,
        eave,
      );
    wallOf(-l, w, l, w);
    wallOf(l, w, l, -w);
    wallOf(l, -w, -l, -w);
    wallOf(-l, -w, -l, w);
    if (flat) {
      quad(
        put(-l, eave, w),
        put(l, eave, w),
        put(l, eave, -w),
        put(-l, eave, -w),
        roof,
        false,
        1,
        0,
        1,
      );
      continue;
    }
    const o = 0.45,
      drop = eave - (ridge - eave) * (o / w),
      L = l + o,
      W = w + o;
    for (const e of [-1, 1])
      to.tri(
        put(e * l, eave, e * w),
        put(e * l, eave, -e * w),
        put(e * l, ridge - 0.05, 0),
        { hex: side, gloss: 0 },
        [0, 0, 1, 0, 0.5, 0],
      );
    quad(
      put(-L, drop, W),
      put(L, drop, W),
      put(L, ridge, 0),
      put(-L, ridge, 0),
      roof,
      false,
      1,
      0,
      1,
    );
    quad(
      put(L, drop, -W),
      put(-L, drop, -W),
      put(-L, ridge, 0),
      put(L, ridge, 0),
      roof,
      false,
      1,
      0,
      1,
    );
    if (shore < -75 || Math.abs(x) > 740 || Math.abs(z) > 740) continue;
    const pale = 0xf3f1ea,
      top = (roof & 0xfefefe) >> 1;
    // Porches and dormers face the water: turn the house around if its other side is nearer to it.
    const turned =
      lake.shore(x - s * (w + 12), z - c * (w + 12)) >=
      lake.shore(x + s * (w + 12), z + c * (w + 12));
    near.at({ x, y: base, z, yaw: turned ? a : a + Math.PI }, () => {
      for (const e of [-1, 1]) {
        near.tube(
          [
            [e * L, drop + 0.05, W],
            [e * L, ridge + 0.05, 0],
            [e * L, drop + 0.05, -W],
          ],
          0.09,
          pale,
          4,
          false,
        );
        near.box([0, drop, e * W], [2 * L, 0.16, 0.08], pale);
      }
      near.box([0, ridge + 0.03, 0], [2 * L, 0.1, 0.22], top);
      if (random() < 0.75)
        near.box(
          [
            l * (random() * 1.2 - 0.6),
            ridge + 0.25,
            w * 0.35 * (random() < 0.5 ? 1 : -1),
          ],
          [0.75, 1.9, 0.75],
          0x8c5a48,
          0x5b4a44,
        );
      if (l > 5 && ridge - eave > 2)
        for (let k = -1; k <= 1; k += l > 8 ? 1 : 2) {
          // dormers toward the lake
          const y = (eave + ridge) / 2 - 0.25,
            v = -w * 0.52;
          near
            .box([k * l * 0.55, y, v], [1.5, 1.3, 1.7], pale)
            .box(
              [k * l * 0.55, y + 0.05, v - 0.87],
              [0.8, 0.8, 0.03],
              gloss(0x2f4350, 0.9),
            );
          near
            .quad(
              [k * l * 0.55 - 0.95, y + 0.55, v - 1.0],
              [k * l * 0.55, y + 1.2, v - 1.0],
              [k * l * 0.55, y + 1.2, v + 1.3],
              [k * l * 0.55 - 0.95, y + 0.55, v + 1.3],
              top,
            )
            .quad(
              [k * l * 0.55, y + 1.2, v - 1.0],
              [k * l * 0.55 + 0.95, y + 0.55, v - 1.0],
              [k * l * 0.55 + 0.95, y + 0.55, v + 1.3],
              [k * l * 0.55, y + 1.2, v + 1.3],
              top,
            );
        }
      // A porch on the lake side.
      if (l > 4.5) {
        near
          .box([0, 0.3, -w - 1.5], [l * 1.7, 0.18, 3], 0xb9b2a4)
          .box([0, 2.75, -w - 1.45], [l * 1.76, 0.14, 3.1], roof);
        for (let k = -2; k <= 2; k++)
          near.box([k * l * 0.41, 1.5, -w - 2.85], [0.14, 2.5, 0.14], pale);
      }
    });
  }
  return {
    lakeside: lakeside.mesh(MADE.wall, 1),
    inland: join(inland.mesh(MADE.wall, 1), near.mesh()),
  };
}

/** Land as triangles, bent smoothly from one to the next. */
function terrain({ pos, index }: Ground, made: number): Mesh {
  const n = pos.length / 3,
    way = new Float32Array(pos.length),
    corners = new ArrayBuffer(32 * n),
    F = new Float32Array(corners),
    S = new Int16Array(corners);
  let reach = 0;
  for (let t = 0; t < index.length; t += 3) {
    const a = 3 * index[t],
      b = 3 * index[t + 1],
      c = 3 * index[t + 2],
      ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1],
      vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      way[k] += x;
      way[k + 1] += y;
      way[k + 2] += z;
    } // larger ones count for more
  }
  for (let i = 0; i < n; i++) {
    const o = 3 * i,
      k = 32767 / (Math.hypot(way[o], way[o + 1], way[o + 2]) || 1);
    for (let j = 0; j < 3; j++) {
      F[8 * i + j] = pos[o + j];
      S[16 * i + 6 + j] = way[o + j] * k;
    }
    S[16 * i + 9] = made * 258;
    reach = Math.max(reach, Math.hypot(pos[o], pos[o + 1], pos[o + 2]));
  }
  return { corners, index, reach };
}

/** Yerkes Observatory on its hill: a simplified stand-in with one great dome and two small ones. */
function observatory([x, y, z]: V3) {
  const s = new Shape(),
    brick = 0xb8906a,
    stone = 0xcdb697,
    dome = gloss(0xc9cdca, 0.4);
  s.at({ x, y, z }, () => {
    s.box([18, 6, 0], [80, 16, 15], brick, 0x8d8478).box(
      [18, 14.4, 0],
      [82, 1, 17],
      stone,
    );
    const tower = (x: number, r: number, h: number) => {
      s.tube(
        [
          [x, -4, 0],
          [x, h, 0],
        ],
        r,
        brick,
        20,
      )
        .tube(
          [
            [x, h, 0],
            [x, h + 1.4, 0],
          ],
          r * 1.06,
          stone,
          20,
        )
        .ball([x, h + 1.4, 0], [r, r, r], dome, 20, 6, 0, Math.PI / 2);
    };
    tower(-28, 14, 17);
    tower(52, 6.5, 14);
    tower(20, 5, 16);
    for (let i = -2; i <= 6; i++)
      s.mirrored((k) => s.box([i * 8, 5, k * 7.6], [2.2, 5, 0.3], 0x4a3b30));
  });
  return s.mesh();
}
