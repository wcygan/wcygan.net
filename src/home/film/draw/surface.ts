/**
 * The shader of everything about the lake that changes slowly from place to place: how much wind there is, how much sun, how deep it is, the foam at the shore,
 * and what boats stir up. It draws small pictures of all that, at half size, from which the shader of the lake learns how its waves lean and how much foam
 * there is. So wakes mirror the evening just as the rest of the lake does.
 */
import { KIND } from "./codes";
import { AIR, GUST, HEAD, SHADE, SHADOW } from "./light";
import { WIND } from "./sun";

export const RUFFLED = 3;

export const vertex = /* glsl */ `${HEAD}
  // Wakes: the middle of the wake and the side this corner is on; the way across and the time of birth; strength, half width, spread, and seconds of life with the whiteness as a fraction.
  // Foam: the place; metres across the hull, metres back from where it starts and half the hull's width; the length of the run, metres outward for each metre back, and strength.
  layout(location = 0) in vec3 aA; layout(location = 1) in vec3 aB; layout(location = 2) in vec4 aC;
  uniform int uKind; uniform vec4 uClip[4], uSunward[3], uFarBox; uniform float uEdge, uTime; out vec3 vMore; out vec4 vA, vB;
  void main() {
    vec4 at = vec4(aA.x, 0.0, aA.z, 1.0); vA = vec4(aB, aC.x); vB = vec4(aC.yz, 0.0, 0.0); vMore = vec3(0.0);
    if (uKind == ${KIND.breeze}) {
      at.xz = uFarBox.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * uFarBox.zw; vMore = at.xyz; vec4 s = at + vec4(0.0, uEdge, 0.0, 0.0); vA.xyz = vec3(dot(uSunward[0], s), dot(uSunward[1], s), dot(uSunward[2], s)); // the place, and where it is in the picture of shadows
    } else if (uKind == ${KIND.wake}) {
      float age = max(uTime - aB.z, 0.0), wide = aC.y + aC.z * age; at.xz += aB.xy * aA.y * wide;
      // The last number of vMore is a place along the way the boat went, so the foam stays where it was made.
      vA = vec4(aA.y * wide, wide, age / floor(aC.w), aC.x); vB = vec4(aC.y, fract(aC.w) * 1.02, age, 0.0); vMore = vec3(aB.xy, aB.z * 9.0);
    }
    gl_Position = vec4(dot(uClip[0], at), dot(uClip[1], at), dot(uClip[2], at), dot(uClip[3], at));
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${SHADOW} ${GUST}
  const vec2 WIND = vec2(${WIND.map((n) => n.toFixed(5)).join(", ")}), ACROSS = vec2(-WIND.y, WIND.x);
  uniform sampler2D uNear, uFar; uniform vec4 uNearBox, uFarBox; uniform int uKind; in vec3 vMore; in vec4 vA, vB; layout(location = 0) out vec4 trail; layout(location = 1) out vec4 breeze;
  /** Distance to the shore as it is stored: fine up to 16 metres, coarse beyond. */
  float metres(float v) { v = v * 255.0 - 128.0; return abs(v) < 64.0 ? v * .25 : sign(v) * (abs(v) * 2.0 - 112.0); }
  void blown() {
    float t = uTime; vec2 p = vMore.xz, q = vec2(dot(p, WIND), dot(p, ACROSS)), nuv = (p - uNearBox.xy) / uNearBox.zw, fuv = (p - uFarBox.xy) / uFarBox.zw;
    // The breeze comes in patches, drawn out along the way it blows. Between them the lake is nearly smooth. Close to the shore the trees keep it away.
    float blow = min(gustAt(p).z, 1.2), wind = smoothstep(.44, .72, texture(uNoise, q * vec2(.0009, .0021) - vec2(t * .0008, 0.0)).r * .72 + texture(uNoise, q * vec2(.0052, .0113) - vec2(t * .004, 0.0)).r * .28);
    float inside = 1.0 - smoothstep(.485, .499, max(abs(nuv.x - .5), abs(nuv.y - .5))), wide = metres(texture(uFar, fuv).r), near = metres(texture(uNear, nuv).r), shore = mix(wide, near, inside), off = max(shore, 0.0);
    float ruffled = mix(.05, .85, wind) * mix(.20, 1.0, smoothstep(0.0, 420.0, shore)) + 1.5 * blow, shallow = .62 * exp(-off * .06) + .38 * exp(-off * .012);
    // Small waves lapping at the shore, and the odd whitecap in a gust.
    float grain = texture(uNoise, p * .19 + t * .015).r, reach = near - .5 - .45 * sin(t * .8 + grain * 7.0), lap = (1.0 - smoothstep(.0, 1.1, abs(reach))) * smoothstep(.46, .74, grain) * inside;
    float cap = smoothstep(.79, .9, texture(uNoise, q * vec2(.031, .017) - vec2(t * .035, 0.0)).r * (.82 + .24 * blow)) * (.10 + blow);
    float film = max(mix(.42, 1.0, smoothstep(.0, 9.0, shore)) * mix(1.0, smoothstep(-.4, 1.1, reach), inside), lap * .5) * mix(1.0, smoothstep(-30.0, -8.0, wide), 1.0 - inside); // thins out to nothing
    trail = vec4(.5, .5, max(lap * .55, cap * .5), 1.0); breeze = vec4(ruffled / ${RUFFLED}.0, shadowAt(vA.xyz) * sunAt(vMore), shallow, film);
  }
  float puffs(vec2 p) { return texture(uNoise, p).r; }
  /** How the water leans, how much foam lies on it, and how much of both replaces what is there. */
  vec4 wake() {
    float x = abs(vA.x), age = vA.z, k = vA.w, since = vB.z; if (k < .01 || age > 1.0) return vec4(0.0);
    // No swell is a perfect line: its height and place wander along the way.
    float wander = puffs(vec2(vMore.z * .011, sign(vA.x) * .25)) - .5, broken = puffs(vec2(vMore.z * .043, x * .021 + sign(vA.x) * .4)), thick = .42 + since * .11, u = (x - vA.y + thick * (2.4 + wander * 1.6)) / thick, start = smoothstep(0.0, .5, since), old = 1.0 - age;
    // Each arm is a train of swells, highest in front. Those behind it fill the V with lower ones.
    float front = exp(-u * u * .45), inner = smoothstep(1.2, -1.5, u) * exp(min(u, 0.0) * .16), beat = sin(2.5 * u + (broken - .5) * 2.2), lean = (front * cos(2.5 * u) * .9 + inner * beat * .34 * (.5 + broken)) * .42 * pow(old, 1.4) * k * start;
    float slant = inner * cos(1.9 * u + vMore.z * .33) * .10 * old * k * start; vec2 across = vMore.xy * sign(vA.x);
    float core = vB.x * (.8 + age * 1.9), wash = exp(-pow(x / core, 2.0)) * vB.y * mix(1.25, 0.0, smoothstep(0.0, .85, sqrt(age))), churn = puffs(vec2(vA.x * .13, vMore.z * .034)) * .6 + puffs(vec2(vA.x * .43, vMore.z * .13)) * .4;
    float crest = front * smoothstep(-.6, .7, u) * (1.0 - smoothstep(.02, .30, age)) * start * (.45 + .75 * broken), foam = max(wash * (.55 + .9 * churn), crest) * k; lean += (churn - .5) * .5 * wash * k;
    // From far away the swells are finer than a pixel. All that is left of them are two pale lines.
    float blurred = smoothstep(.35, 1.5, max(fwidth(vA.x), fwidth(vMore.z) * .4) / thick); lean *= 1.0 - blurred; slant *= 1.0 - blurred; foam = clamp(mix(foam, max(foam * .8, (front * .50 + inner * .10) * k * start * old * sqrt(old)), blurred), 0.0, 1.0);
    return vec4((across * lean + vec2(-across.y, across.x) * slant) * .5 + .5, foam, smoothstep(0.0, .45, (vA.y - x) / thick) * min(1.0, k * 1.5) * smoothstep(1.0, .8, age));
  }
  /** White water along a moving hull: bright where it peels off, thinner out along the edge of the fan. */
  vec4 foam() {
    float x = abs(vA.x), aft = vA.y, run = vA.w, share = clamp(aft / run, 0.0, 1.0), edge = vA.z * .84 * smoothstep(-.1, .5, share), d = (x - edge) / (.16 + vB.x * aft);
    float clinging = exp(-pow(max(x - edge, 0.0) / (.13 + .05 * aft), 2.0)) * (1.0 - .35 * share), sheet = smoothstep(-.1, .7, d) * (1.0 - smoothstep(.72, 1.0, d)) * (1.0 - .45 * share);
    float white = max(clinging, sheet * .85) * smoothstep(0.0, .35, aft) * (1.0 - smoothstep(run, run + .5, aft)) * vB.y; return vec4(.5, .5, clamp(white * 1.1, 0.0, 1.0), min(white * 1.6, 1.0));
  }
  void main() {
    if (uKind == ${KIND.breeze}) { blown(); return; }
    vec4 k = uKind == ${KIND.wake} ? wake() : foam(); trail = vec4(k.rgb * k.a, k.a); breeze = vec4(0.0);
  }`;
