/** Works out how much light a surface gets from the whole sky and off the lake, which the shaders know as nine colors. */
import { expect, test } from "vitest";
import { FADE, GATHERED, GLOWS, SKY } from "../draw/light";
import { SUN } from "../draw/sun";

type RGB = readonly [number, number, number];
const flat = Math.hypot(SUN[0], SUN[2]);

const mix = (a: RGB, b: RGB, t: number): RGB => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ],
  smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

const between = ([away, beside, toward]: readonly RGB[], k: number) =>
  mix(mix(away, beside, smooth(0, 0.6, k)), toward, smooth(0.5, 1, k));
/** The same clear sky as in the shaders, without the sun's tightest glow. */
function clearSky([x, y, z]: RGB): RGB {
  const h = Math.max(y, 0),
    s = Math.max(x * SUN[0] + y * SUN[1] + z * SUN[2], 0),
    k =
      0.5 +
      (0.5 * (x * (SUN[0] / flat) + z * (SUN[2] / flat))) /
        (Math.hypot(x, z) || 1),
    [high, low, horizon] = FADE.map((f) => Math.exp(-h * f)),
    c = mix(
      mix(
        mix(SKY.zenith, between(SKY.high, k), high),
        between(SKY.low, k),
        low,
      ),
      between(SKY.horizon, k),
      horizon,
    ),
    g = GLOWS.slice(0, 2).reduce(
      (sum, [t, strong]) => sum + s ** t * strong,
      0,
    );
  return [
    c[0] + SKY.glow[0] * g,
    c[1] + SKY.glow[1] * g,
    c[2] + SKY.glow[2] * g,
  ];
}

/** The nine shapes that light from all around is made of, for a direction. */
const shapes = ([x, y, z]: RGB) => [
  0.282095,
  0.488603 * y,
  0.488603 * z,
  0.488603 * x,
  1.092548 * x * y,
  1.092548 * y * z,
  0.315392 * (3 * z * z - 1),
  1.092548 * x * z,
  0.546274 * (x * x - y * y),
];

test("the light from all around is that of the sky and the lake", () => {
  const sum = Array.from({ length: 9 }, () => [0, 0, 0]),
    n = 1500;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963,
      d: RGB = [Math.cos(a) * r, y, Math.sin(a) * r],
      c =
        y > 0
          ? clearSky(d)
          : mix([0.11, 0.13, 0.12], clearSky([d[0], -y, d[2]]), 0.24);
    shapes(d).forEach((s, j) =>
      c.forEach((v, k) => {
        sum[j][k] += (v * s * 4 * Math.PI) / n;
      }),
    );
  }
  // Each shape's share in the light that a matte surface gathers from half the sky, over pi.
  const gathered = [
    0.886227, 1.023328, 1.023328, 1.023328, 0.858086, 0.858086, 0.247708,
    0.858086, 0.429043,
  ];
  sum.forEach((c, j) =>
    c.forEach((v, k) =>
      expect(GATHERED[j][k]).toBeCloseTo((v * gathered[j]) / Math.PI, 4),
    ),
  );
});
