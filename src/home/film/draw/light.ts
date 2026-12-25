/**
 * The evening light: where the sun stands, the color of the air in each direction, and how far the shore's shadow reaches. Plain numbers and shader
 * code, so the shaders can be on their way before anything else has loaded.
 */
import { ACROSS, BLOCK, DOWN, NORTH, WEST } from "../pack/lake";
import { GUSTS, TILES } from "./codes";
import { SUN } from "./sun";

type RGB = readonly [number, number, number];

/** Sunlight on a surface that faces it, as a multiple of the surface's own color. */
export const SUNLIGHT: RGB = [2.7, 1.4, 0.5];
/** Light from the whole sky, averaged, for shapes that are lit in a simple way. */
export const SKYLIGHT: RGB = [0.36, 0.38, 0.47];
/** The clear sky, in linear light: straight up, then in three bands that get lower and thinner, each opposite the sun, to its left and right, and on its side. */
export const SKY = {
  zenith: [0.085, 0.185, 0.43],
  high: [
    [0.24, 0.34, 0.56],
    [0.33, 0.39, 0.53],
    [0.6, 0.54, 0.55],
  ],
  low: [
    [0.62, 0.5, 0.54],
    [0.86, 0.6, 0.46],
    [1.75, 1.0, 0.47],
  ],
  horizon: [
    [1.0, 0.63, 0.49],
    [1.28, 0.74, 0.38],
    [2.6, 1.22, 0.36],
  ],
  glow: [1, 0.48, 0.13],
} as const;
/** How soon each band fades with height, and the three glows around the sun: how tight they are, and how strong. */
export const FADE = [2.6, 7.5, 24],
  GLOWS = [
    [7, 0.34],
    [48, 0.62],
    [420, 1.5],
  ];

const flat = Math.hypot(SUN[0], SUN[2]),
  side = [SUN[0] / flat, SUN[2] / flat],
  num = (n: number) => n.toFixed(5),
  vec3 = (c: readonly number[]) => `vec3(${c.map(num).join(", ")})`;
/** What every shader begins with. */
export const HEAD =
  "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n";

/** For vertex shaders: where a place is in the picture. Places are measured from the camera, because the numbers of those at the ends of the lake are too large to be fine enough for what is close to it. */
export const CLIP = /* glsl */ `
  uniform vec4 uClip[4]; uniform vec3 uEye;
  vec4 clip(vec3 from) { vec4 w = vec4(from, 1.0); return vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w)); }`;
/** The whole lake with the land around it: where it begins, and its width and depth. */
export const WORLD = /* glsl */ `
  const vec4 WORLD = vec4(${[WEST, NORTH, ACROSS * BLOCK, DOWN * BLOCK].map((n) => n.toFixed(1)).join(", ")});`;

const band = (c: readonly RGB[]) => `band(k, ${c.map(vec3).join(", ")})`;
/** For shaders with a `uEye`, the place of the camera. */
export const AIR = /* glsl */ `
  const vec3 SUN = ${vec3(SUN)}, SUNLIGHT = ${vec3(SUNLIGHT)}, SKYLIGHT = ${vec3(SKYLIGHT)}; const vec2 SUNWAY = vec2(${side.map(num).join(", ")});
  uniform vec3 uEye; uniform float uTime;
  /** A color between those opposite the sun, beside it and toward it. */
  vec3 band(float k, vec3 away, vec3 beside, vec3 toward) { return mix(mix(away, beside, smoothstep(0.0, .6, k)), toward, smoothstep(.5, 1.0, k)); }
  /** Color of the low air toward a compass direction. */
  vec3 horizon(vec2 way) { float k = .5 + .5 * dot(way, SUNWAY); return ${band(SKY.horizon)}; }
  vec3 clearSky(vec3 d) {
    float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0), k = .5 + .5 * dot(d.xz / max(length(d.xz), .0001), SUNWAY); vec3 f = exp(-h * ${vec3(FADE)}), g = pow(vec3(s), ${vec3(GLOWS.map(([tight]) => tight))}) * ${vec3(GLOWS.map(([, strong]) => strong))};
    return mix(mix(mix(${vec3(SKY.zenith)}, ${band(SKY.high)}, f.x), ${band(SKY.low)}, f.y), ${band(SKY.horizon)}, f.z) + ${vec3(SKY.glow)} * (g.x + g.y) + vec3(1.0, .80, .48) * g.z;
  }
  /** Distance melts into the color of the air behind it, sooner toward the sun. The haze lies low over the lake, so from high up most of the way is through clear air. */
  vec3 hazed(vec3 c, vec3 at) {
    vec3 d = at - uEye; float rise = max(abs(d.y) / 70.0, .001), l = length(d) * exp(-max(min(uEye.y, at.y), 0.0) / 70.0) * (1.0 - exp(-rise)) / rise; vec2 way = d.xz / max(length(d.xz), .0001); float k = .5 + .5 * dot(way, SUNWAY); k *= k * k;
    l = 1.0 - exp(-pow(l * mix(.00024, .00042, k), 1.45)); // a thin veil of it is paler than the whole depth of the air
    return mix(c, (horizon(way) * .9 + ${vec3(SKY.glow)} * k * k * .22) * mix(vec3(.56, .92, 1.6), vec3(1.0), sqrt(l)), l);
  }`;

/**
 * The map of evening shadows: for each place, the height below which the land, trees and houses around it hide the sun. It holds the blocks around the boat, and a place
 * always lies at the same spot in it, however far the boat goes. `uNearBox` is the middle of the part that counts, half its width, and how much it counts yet.
 */
export const SHADE = /* glsl */ `
  uniform sampler2D uShade, uNoise; uniform vec4 uNearBox;
  float shadeTop(vec2 p) { return textureLod(uShade, p / ${(TILES * BLOCK).toFixed(1)}, 0.0).r * 91.8 - 12.0; }
  /** How much of the sun reaches a place: 0 in the shore's shadow, 1 in the open. Between the trees, long bands of light get through. */
  float sunAt(vec3 at) {
    vec2 q = abs(at.xz - uNearBox.xy); float off = max(q.x, q.y) / uNearBox.z, under = shadeTop(at.xz) - at.y; if (under < -1.2 || off > 1.0) return 1.0;
    // The pattern stays the same along every ray of the sun.
    float gap = textureLod(uNoise, vec2(dot(at.xz, vec2(-SUNWAY.y, SUNWAY.x)) * .031, (at.y - dot(at.xz, SUNWAY) * ${num(SUN[1] / flat)}) * .045), 0.0).r;
    return max(max(smoothstep(1.0, -1.2, under), smoothstep(.55, .72, gap) * .8 * smoothstep(19.0, 6.0, under)), max(smoothstep(.85, 1.0, off), 1.0 - uNearBox.w));
  }`;

/** The shadow picture that the sun's own camera takes, looked up at five places on a small disc that turns from pixel to pixel. */
export const SHADOW = /* glsl */ `
  uniform sampler2DShadow uShadow; uniform float uTexel, uShaded; // the size of its dots, and how dark shadows are yet, from 0 to 1. Browsers take longer to prepare a shader for each other kind of picture that it uses.
  float shadowAt(vec3 p) {
    p.z -= .0008; if (uShaded <= 0.0 || min(p.x, p.y) < 0.0 || max(max(p.x, p.y), p.z) > 1.0) return 1.0;
    float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853; vec2 c = vec2(cos(a), sin(a)) * uTexel, s = vec2(-c.y, c.x);
    return 1.0 - uShaded + uShaded * (texture(uShadow, vec3(p.xy + c * .3162, p.z)) + texture(uShadow, vec3(p.xy - c * .4039 + s * .3700, p.z)) + texture(uShadow, vec3(p.xy + c * .0618 - s * .7044, p.z))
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

/** Every shader hands on light packed into the range from 0 to 1, so that few bits hold deep shade as well as the glare on the lake. `finish.ts` opens it again and turns it into what a screen shows. */
export const KEPT = /* glsl */ `
  vec3 kept(vec3 c) { c = max(c, 0.0); return sqrt(c / (1.0 + c)); }
  vec3 opened(vec3 k) { k *= k; return k / max(1.0 - k, .004); }`;
/** Eight bits for each color would show steps in the sky and on calm water. A little noise hides them. */
export const GRAIN = /* glsl */ `
  float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(.06711056, .00583715)))) - .5) / 255.0; }`;

/**
 * In the picture of what the lake mirrors, opacity says how far a thing is from the water: 1 where they touch, and closer to LEAST by half after every so many
 * metres. Nothing at all is 0. Until the trees have their own shader for this picture, opacity also says how many of a pixel's four samples a leaf covers. With
 * this much it is all of them, except on Apple's graphics cards, which leave some out below 0.97.
 */
const FAR_OFF = 24,
  LEAST = 0.88;
export const DISTANT = /* glsl */ `
  float distant(vec3 at) { return ${LEAST} + ${(1 - LEAST).toFixed(2)} * exp2(length(at - uEye) * max(at.y, 0.0) / max(at.y - uEye.y, .01) / -${FAR_OFF.toFixed(1)}); }`;
/** And back again: metres between the water and the thing it mirrors. */
export const FARTHER = /* glsl */ `
  float farther(float a) { return log2(max((a - ${LEAST}) / ${(1 - LEAST).toFixed(2)}, .003)) * -${FAR_OFF.toFixed(1)}; }`;

/** The whole sky with its clouds, painted onto a disc once at the start: straight up in the middle, the horizon at its rim. Softer copies of it serve for rough surfaces. */
export const SKYAT = /* glsl */ `
  uniform sampler2D uSky;
  vec3 skyAt(vec3 d, float soft) { d.y = max(d.y, .004); return opened(textureLod(uSky, d.xz / (1.0 + d.y) * .496 + .5, soft).rgb); }`;

/** Light from the sky and off the lake on a surface that faces some way, so shaded sides are warm toward the sun and blue away from it: the color of each of nine simple shapes, summed up over all directions. `test/light.test.ts` works them out. */
export const GATHERED: readonly RGB[] = [
  [0.26651, 0.26177, 0.33705],
  [0.03609, 0.05003, 0.12845],
  [-0.0442, -0.02054, -0.0002],
  [-0.11979, -0.05577, -0.00054],
  [-0.02998, -0.01478, -0.00087],
  [-0.01091, -0.00538, -0.00031],
  [0.00921, 0.00542, 0.00047],
  [0.03633, 0.01709, 0.00476],
  [0.06879, 0.03564, 0.0068],
];
const [G0, G1, G2, G3, G4, G5, G6, G7, G8] = GATHERED.map(vec3);
export const AROUND = /* glsl */ `vec3 around(vec3 n) { return ${G0} + ${G1} * n.y + ${G2} * n.z + ${G3} * n.x + ${G4} * n.x * n.y + ${G5} * n.y * n.z + ${G6} * (3.0 * n.z * n.z - 1.0) + ${G7} * n.x * n.z + ${G8} * (n.x * n.x - n.y * n.y); }`;
