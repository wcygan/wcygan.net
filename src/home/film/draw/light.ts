/**
 * The evening light: where the sun stands, the color of the air in each direction, and how far the shore's shadow reaches. Plain numbers and shader
 * code without three.js, so the shaders can be on their way before anything else has loaded.
 */
import { GUSTS } from "./codes";

type RGB = readonly [number, number, number];

/** Compass direction and height of the sun in degrees, at about 7:25 p.m. on July 15 in Williams Bay. The files in src/files were made for it. */
export const SUN_AT: readonly [azimuth: number, height: number] = [290, 10];
/** The way to the sun: east, up and south. */
export const SUN: RGB = (() => {
  const [azimuth, up] = SUN_AT.map((a) => (a * Math.PI) / 180);
  return [
    Math.sin(azimuth) * Math.cos(up),
    Math.sin(up),
    -Math.cos(azimuth) * Math.cos(up),
  ];
})();
/** Sunlight on a surface that faces it, as a multiple of the surface's own color. */
export const SUNLIGHT: RGB = [1.95, 1.14, 0.46];
/** Light from the whole sky, averaged, for shapes that are lit in a simple way. */
export const SKYLIGHT: RGB = [0.5, 0.43, 0.46];
/** The way the breeze blows, as x and z. It comes from the west-southwest, as it often does here in summer. */
export const WIND: readonly [x: number, z: number] = (() => {
  const from = (250 * Math.PI) / 180;
  return [-Math.sin(from), Math.cos(from)];
})();
/** The clear sky, in linear light: straight up, a hand's width above the horizon, and at the horizon, on the sun's side, to its left and right, and opposite it. */
const SKY = {
  zenith: [0.13, 0.27, 0.52],
  midToward: [1.1, 0.78, 0.4],
  midAway: [0.78, 0.64, 0.52],
  toward: [1.32, 0.79, 0.32],
  beside: [1.2, 0.79, 0.42],
  away: [1.04, 0.73, 0.48],
  glow: [1, 0.54, 0.17],
} satisfies Record<string, RGB>;

const flat = Math.hypot(SUN[0], SUN[2]),
  side = [SUN[0] / flat, SUN[2] / flat],
  num = (n: number) => n.toFixed(5),
  vec3 = (c: readonly number[]) => `vec3(${c.map(num).join(", ")})`;
/** What every shader begins with. */
export const HEAD =
  "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n";

/** For shaders with a `uEye`, the place of the camera. */
export const AIR = /* glsl */ `
  const vec3 SUN = ${vec3(SUN)}, SUNLIGHT = ${vec3(SUNLIGHT)}, SKYLIGHT = ${vec3(SKYLIGHT)}; const vec2 SUNWAY = vec2(${side.map(num).join(", ")});
  uniform vec3 uEye; uniform float uTime;
  /** Color of the low air toward a compass direction. */
  vec3 horizon(vec2 way) { float k = .5 + .5 * dot(way, SUNWAY); return mix(mix(${vec3(SKY.away)}, ${vec3(SKY.beside)}, smoothstep(0.0, .55, k)), ${vec3(SKY.toward)}, smoothstep(.5, 1.0, k)); }
  vec3 clearSky(vec3 d) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0); vec2 way = d.xz / max(length(d.xz), .0001); float k = .5 + .5 * dot(way, SUNWAY);
    vec3 c = mix(${vec3(SKY.zenith)}, mix(${vec3(SKY.midAway)}, ${vec3(SKY.midToward)}, k * k * k), exp(-h * 3.6));
    c = mix(c, horizon(way), exp(-h * 9.5));
    return c + ${vec3(SKY.glow)} * (pow(s, 9.0) * .26 + pow(s, 70.0) * .5) + vec3(1.0, .82, .52) * pow(s, 1100.0) * 1.4;
  }
  /** Distance melts into the color of the air behind it, sooner toward the sun. The haze lies low over the lake, so from high up most of the way is through clear air. */
  vec3 hazed(vec3 c, vec3 at) {
    vec3 d = at - uEye; float rise = max(abs(d.y) / 70.0, .001), l = length(d) * exp(-max(min(uEye.y, at.y), 0.0) / 70.0) * (1.0 - exp(-rise)) / rise; vec2 way = d.xz / max(length(d.xz), .0001); float k = .5 + .5 * dot(way, SUNWAY); k *= k * k;
    return mix(c, horizon(way) * .9 + ${vec3(SKY.glow)} * k * k * .22, 1.0 - exp(-pow(l * mix(.00023, .00042, k), 1.25)));
  }`;

/** The map of evening shadows: for each place, the height below which the sun is hidden by the land, trees and houses around the bay. */
export const SHADE = /* glsl */ `
  uniform sampler2D uShade, uNoise;
  float shadeTop(vec2 p) { vec2 uv = p / 1524.003 + .5; return textureLod(uShade, vec2(uv.x, 1.0 - uv.y), 0.0).r * 91.8 - 12.0; }
  /** How much of the sun reaches a place: 0 in the shore's shadow, 1 in the open. Between the trees, long bands of light get through. */
  float sunAt(vec3 at) {
    vec2 q = abs(at.xz); float under = shadeTop(at.xz) - at.y; if (under < -1.2 || max(q.x, q.y) > 755.0) return 1.0;
    // The pattern stays the same along every ray of the sun.
    float gap = textureLod(uNoise, vec2(dot(at.xz, vec2(-SUNWAY.y, SUNWAY.x)) * .031, (at.y - dot(at.xz, SUNWAY) * ${num(SUN[1] / flat)}) * .045), 0.0).r;
    return max(max(smoothstep(1.0, -1.2, under), smoothstep(.55, .72, gap) * .8 * smoothstep(19.0, 6.0, under)), smoothstep(715.0, 755.0, max(q.x, q.y)));
  }`;

/** The shadow picture that the sun's own camera takes, looked up at five places on a small disc that turns from pixel to pixel. */
export const SHADOW = /* glsl */ `
  uniform sampler2DShadow uShadow; uniform float uTexel;
  float shadowAt(vec3 p) {
    p.z -= .0008; if (min(p.x, p.y) < 0.0 || max(max(p.x, p.y), p.z) > 1.0) return 1.0;
    float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853; vec2 c = vec2(cos(a), sin(a)) * uTexel, s = vec2(-c.y, c.x);
    return (texture(uShadow, vec3(p.xy + c * .3162, p.z)) + texture(uShadow, vec3(p.xy - c * .4039 + s * .3700, p.z)) + texture(uShadow, vec3(p.xy + c * .0618 - s * .7044, p.z))
      + texture(uShadow, vec3(p.xy + c * .5091 + s * .6640, p.z)) + texture(uShadow, vec3(p.xy - c * .9342 - s * .1654, p.z))) * .2;
  }`;

/** The pointer's gusts: x, z, radius and strength of each, and the way it blows. */
export const GUST = /* glsl */ `
  uniform vec4 uGust[${GUSTS}]; uniform vec2 uGustWay[${GUSTS}];
  /** Pointer wind at a place: xy is its push, z its strength. */
  vec3 gustAt(vec2 p) {
    vec3 g = vec3(0.0);
    for (int i = 0; i < ${GUSTS}; i++) { vec4 q = uGust[i]; if (q.w <= 0.0) continue; vec2 d = (p - q.xy) / q.z; float k = q.w * exp(-dot(d, d) * 1.6); g += vec3(uGustWay[i] * k, k); }
    return g;
  }`;

/** From light to what a screen shows. Khronos' neutral tone mapping keeps colors true until close to white. */
export const SCREEN = /* glsl */ `
  uniform vec4 uScreen; uniform vec3 uGlare; // uScreen: one pixel's share of the width and of the height, width by height, and how much the lens magnifies
  /** What a low sun spreads across an eye or a lens, over everything in the picture. */
  vec3 glare() {
    vec2 d = ((gl_FragCoord.xy * uScreen.xy * 2.0 - 1.0) - uGlare.xy) * vec2(uScreen.z, 1.0); float r = length(d), a = atan(d.y, d.x), rays = .5 + .5 * sin(a * 7.0 + 1.3) * sin(a * 11.0);
    return (vec3(1.0, .82, .52) * exp(-r * 14.0) * .32 + vec3(1.0, .66, .32) * exp(-r * 3.4) * (.13 + .03 * rays) + vec3(1.0, .56, .26) * exp(-r * .9) * .04) * uGlare.z;
  }
  vec3 onScreen(vec3 c) {
    float x = min(c.r, min(c.g, c.b)); c -= x < .08 ? x - 6.25 * x * x : .04;
    float peak = max(c.r, max(c.g, c.b)); if (peak >= .76) { float top = 1.0 - .0576 / (peak - .52); c = mix(c * top / peak, vec3(top), 1.0 - 1.0 / (.15 * (peak - top) + 1.0)); }
    c = mix(pow(max(c, 0.0), vec3(.41666)) * 1.055 - .055, c * 12.92, step(c, vec3(.0031308))); return uGlare.z > .004 ? c + clamp(glare(), 0.0, 1.0) * (1.0 - c) : c;
  }`;

const mix = (a: RGB, b: RGB, t: number): RGB => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ],
  smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

/** The same clear sky as in the shaders. */
function clearSky([x, y, z]: RGB): RGB {
  const h = Math.max(y, 0),
    s = Math.max(x * SUN[0] + y * SUN[1] + z * SUN[2], 0),
    k = 0.5 + (0.5 * (x * side[0] + z * side[1])) / (Math.hypot(x, z) || 1);
  const low = mix(
      mix(SKY.away, SKY.beside, smooth(0, 0.55, k)),
      SKY.toward,
      smooth(0.5, 1, k),
    ),
    c = mix(
      mix(
        SKY.zenith,
        mix(SKY.midAway, SKY.midToward, k ** 3),
        Math.exp(-h * 3.6),
      ),
      low,
      Math.exp(-h * 9.5),
    ),
    g = s ** 9 * 0.26 + s ** 70 * 0.5;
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

/** Light from the sky and off the lake on a surface that faces some way, so shaded sides are warm toward the sun and blue away from it. */
export const AROUND = (() => {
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
          : mix([0.2, 0.17, 0.14], clearSky([d[0], -y, d[2]]), 0.28);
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
    ],
    [k0, k1, k2, k3, k4, k5, k6, k7, k8] = sum.map((c, j) =>
      vec3(c.map((v) => (v * gathered[j]) / Math.PI)),
    );
  return /* glsl */ `vec3 around(vec3 n) { return ${k0} + ${k1} * n.y + ${k2} * n.z + ${k3} * n.x + ${k4} * n.x * n.y + ${k5} * n.y * n.z + ${k6} * (3.0 * n.z * n.z - 1.0) + ${k7} * n.x * n.z + ${k8} * (n.x * n.x - n.y * n.y); }`;
})();
