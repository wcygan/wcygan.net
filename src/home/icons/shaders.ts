/**
 * One small shader draws all five icons. It lights them the way a studio would: four bright panels around them, seen again as reflections in a coat
 * of lacquer, and a lamp from the upper left.
 */

/** Tangent of half the camera's opening, and how far from the middle of an icon the picture of it reaches, where 1 is the edge of its box. */
const HALF = Math.tan(Math.PI / 18);
export const ROOM = 1.9;

export const vertex = `#version 300 es
precision highp float;
layout(location = 0) in vec3 at;
layout(location = 1) in vec3 facing;
layout(location = 2) in float material;
uniform mat3 turn;
uniform vec3 place; // across, up, and how large
out vec3 normal;
out vec3 view;
flat out int kind;
void main() {
  vec3 p = turn * at * place.z + vec3(place.xy, 0);
  normal = turn * facing;
  view = vec3(0, 0, ${(ROOM / HALF).toFixed(4)}) - p;
  kind = int(material + .5);
  gl_Position = vec4(p.xy * ${(1 / HALF).toFixed(4)}, view.z * .9 - 8., view.z);
}`;

/** Color as in a style sheet, roughness, how strong the lacquer is and how rough, and how much of a metal it is. */
type Material = readonly [
  color: string,
  rough: number,
  coat: number,
  coatRough: number,
  metal: number,
];
/** The numbers in icons.bin count through this list. */
const MATERIALS: readonly Material[] = [
  ["#0b111b", 0.34, 1, 0.12, 0],
  ["#fdfcf9", 0.45, 0.5, 0.12, 0],
  ["#0a66c2", 0.42, 0.8, 0.12, 0],
  ["#ff7a45", 0.3, 0.8, 0.12, 0],
  ["#5aa9ff", 0.3, 0.8, 0.12, 0],
  ["#ffc93c", 0.3, 0.8, 0.12, 0],
  ["#3ecf8e", 0.3, 0.8, 0.12, 0],
  ["#ff8cc6", 0.3, 0.8, 0.12, 0],
  ["#a673ff", 0.3, 0.8, 0.12, 0],
  // The quill: both sides of the vane, the shaft, the ring and the nib.
  ["#10687a", 0.42, 0.3, 0.03, 0],
  ["#093e4c", 0.42, 0.3, 0.03, 0],
  ["#faf0da", 0.4, 0.3, 0.03, 0],
  ["#d6a046", 0.25, 0.3, 0.03, 0.9],
  ["#161a22", 0.25, 0.3, 0.03, 0.5],
  // The page: paper, print, portrait and folded corner.
  ["#fcf9f2", 0.5, 0.3, 0.03, 0],
  ["#26303c", 0.5, 0.3, 0.03, 0],
  ["#0a66c2", 0.4, 0.3, 0.03, 0],
  ["#ced6de", 0.5, 0.3, 0.03, 0],
];

const number = (n: number) => n.toFixed(4);
/** From the numbers of a style sheet to amounts of light. */
const light = (color: string, times = 1) =>
  `vec3(${[1, 3, 5]
    .map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16) / 255;
      const amount = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      return number(amount * times);
    })
    .join()})`;

type Panel = readonly [
  color: string,
  power: number,
  width: number,
  height: number,
  place: readonly [x: number, y: number, z: number],
];
const PANELS: readonly Panel[] = [
  ["#fffaf2", 2.6, 6, 4, [-5, 8, 5]],
  ["#e6eeff", 1.4, 3, 9, [10, 1, 3]],
  ["#eef2ff", 0.7, 7, 3, [1, 3, 11]],
  ["#fff0dc", 1.4, 9, 2.5, [0, -9, 4]],
];
const vector = (v: readonly number[]) => `vec3(${v.map(number).join()})`;
const list = (type: string, all: readonly string[]) =>
  `${type}[${all.length}](${all.join()})`;
/** Each panel faces the icon. Its sides run level. */
const panels = PANELS.map(([color, power, width, height, place]) => {
  const far = Math.hypot(...place);
  const to = place.map((n) => n / far) as [number, number, number];
  const level = Math.hypot(to[0], to[2]);
  const side = [-to[2] / level, 0, to[0] / level];
  const up = [(-to[0] * to[1]) / level, level, (-to[2] * to[1]) / level];
  return {
    color: light(color, power),
    to: vector(to),
    side: vector(side),
    up: vector(up),
    // Half the size, and the share of the whole view it takes, as if it were one unit away.
    size: `vec3(${[width / 2 / far, height / 2 / far, (width * height) / far ** 2 / Math.PI].map(number).join()})`,
  };
});

export const fragment = `#version 300 es
precision highp float;
in vec3 normal;
in vec3 view;
flat in int kind;
out vec4 result;
const vec3 COLOR[${MATERIALS.length}] = ${list(
  "vec3",
  MATERIALS.map(([color]) => light(color)),
)};
const vec4 FINISH[${MATERIALS.length}] = ${list(
  "vec4",
  MATERIALS.map((m) => `vec4(${m.slice(1).map((n) => number(+n))})`),
)};
const vec3 POWER[4] = ${list(
  "vec3",
  panels.map((p) => p.color),
)};
const vec3 TO[4] = ${list(
  "vec3",
  panels.map((p) => p.to),
)};
const vec3 SIDE[4] = ${list(
  "vec3",
  panels.map((p) => p.side),
)};
const vec3 UP[4] = ${list(
  "vec3",
  panels.map((p) => p.up),
)};
const vec3 SIZE[4] = ${list(
  "vec3",
  panels.map((p) => p.size),
)};
const vec3 ROOM = ${light("#f4ece2", 0.5)};
const vec3 LAMP = ${light("#fff3e0", 2.1)};
const vec3 LAMP_AT = ${vector([-2.6, 4.2, 5.4].map((n) => n / Math.hypot(2.6, 4.2, 5.4)))};

/** The panels as something this rough reflects them. */
vec3 studio(vec3 d, float rough) {
  vec3 sum = ROOM;
  float soft = .03 + 1.6 * rough * rough;
  for (int i = 0; i < 4; i++) {
    float ahead = dot(d, TO[i]);
    if (ahead < .05) continue;
    vec2 p = vec2(dot(d, SIDE[i]), dot(d, UP[i])) / ahead, s = SIZE[i].xy;
    vec2 seen = .5 * (tanh((p + s) / soft) - tanh((p - s) / soft));
    sum += (POWER[i] - ROOM) * seen.x * seen.y * smoothstep(.05, .3, ahead);
  }
  return sum;
}
/** How much of it comes back, by the angle. */
vec3 mirror(vec3 base, float rough, float nv) {
  vec4 r = rough * vec4(-1, -.0275, -.572, .022) + vec4(1, .0425, 1.04, -.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 k = vec2(-1.04, 1.04) * a + r.zw;
  return base * k.x + k.y;
}
/** The highlight of the lamp. */
float shine(float rough, float nl, float nv, float nh) {
  float a = max(rough, .0525); a *= a; float b = a * a, d = nh * nh * (b - 1.) + 1.;
  return .5 * b / (3.1416 * d * d) / (nl * sqrt(nv * nv * (1. - b) + b) + nv * sqrt(nl * nl * (1. - b) + b) + 1e-4);
}
void main() {
  vec3 n = normalize(gl_FrontFacing ? normal : -normal), v = normalize(view), h = normalize(v + LAMP_AT), r = reflect(-v, n), color = COLOR[kind];
  vec4 finish = FINISH[kind];
  float nv = max(dot(n, v), .001), nl = max(dot(n, LAMP_AT), 0.), nh = max(dot(n, h), 0.), grazing = pow(1. - max(dot(v, h), 0.), 5.);
  vec3 around = ROOM + .0796;
  for (int i = 0; i < 4; i++) around += POWER[i] * SIZE[i].z * max(dot(n, TO[i]), 0.);
  vec3 base = mix(vec3(.04), color, finish.w), sum = color * (1. - finish.w) * (around + LAMP * nl * .3183);
  sum += studio(r, finish.x) * mirror(base, finish.x, nv) + LAMP * nl * shine(finish.x, nl, nv, nh) * mix(base, vec3(1), grazing);
  sum *= 1. - finish.y * (.04 + .96 * pow(1. - nv, 5.));
  sum += finish.y * (studio(r, finish.z) * mirror(vec3(.04), finish.z, nv) + LAMP * nl * shine(finish.z, nl, nv, nh) * mix(.04, 1., grazing));
  // Bright light rolls off without changing its hue.
  float least = min(sum.r, min(sum.g, sum.b)); sum -= least < .08 ? least - 6.25 * least * least : .04;
  float most = max(sum.r, max(sum.g, sum.b));
  if (most > .76) { float now = 1. - .0576 / (most - .52); sum = mix(vec3(now), sum * now / most, 1. / (.15 * (most - now) + 1.)); }
  result = vec4(mix(sum * 12.92, 1.055 * pow(max(sum, 0.), vec3(1. / 2.4)) - .055, step(.0031308, sum)), 1);
}`;
