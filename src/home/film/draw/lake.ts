/** The shader of the lake, with its waves, what they mirror, the sun's path, shallows and foam, and of the evening sky, with the disc from which everything shiny mirrors it. */
import { GAP, STEEPEST } from "./codes";
import { AIR, FARTHER, GRAIN, HEAD, KEPT, SKYAT } from "./light";
import { WIND } from "./sun";
import { RUFFLED } from "./surface";

const wind = Math.atan2(WIND[1], WIND[0]),
  way = (turn: number) =>
    `vec2(${[Math.cos(wind + turn), Math.sin(wind + turn)].map((n) => n.toFixed(5)).join(", ")})`;

export const vertex = /* glsl */ `${HEAD}
  uniform vec4 uClip[4], uFarBox; uniform vec3 uAhead, uSide, uUp; uniform float uPass; out vec3 vWorld;
  void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    if (uPass < .5) { vWorld = vec3(uFarBox.x + corner.x * uFarBox.z, 0.0, uFarBox.y + corner.y * uFarBox.w); vec4 w = vec4(vWorld, 1.0); gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w)); }
    else { corner = corner * 2.0 - 1.0; gl_Position = vec4(corner, 1.0, 1.0); vWorld = uPass > 1.5 ? vec3(corner / .992, 0.0) : uAhead + uSide * corner.x + uUp * corner.y; } // the way each corner looks, or its place on the disc
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${KEPT} ${GRAIN} ${SKYAT} ${FARTHER}
  uniform sampler2D uNoise, uWaves, uMirror, uTrail, uBreeze, uClouds; uniform vec4 uScreen, uMirrored[4], uFollow; uniform float uMirrorOn, uPass, uTurn, uStirred; in vec3 vWorld; out vec4 color;
  /** The painted clouds. On the screen they are always larger than they were painted, so noise breaks up their edges. Must match the script that paints them. */
  vec4 cloudAt(vec3 d, float soft) {
    vec2 uv = vec2((atan(d.x, -d.z) - uTime * .00006 + uTurn) / 6.2831853 + .5, pow(clamp(asin(clamp(d.y, -1.0, 1.0)) / .5934119, 0.0, 1.0), 1.0 / 1.35)); vec4 k = textureLod(uClouds, uv - vec2(${GAP.toFixed(6)}, 0.0), soft);
    float fine = textureLod(uNoise, uv * vec2(38.0, 6.0), soft).r * .6 + textureLod(uNoise, uv * vec2(97.0, 15.0), soft).r * .4 - .5, rim = 4.0 * k.g * (1.0 - k.g), body = smoothstep(.06, .94, k.g + fine * rim * .9);
    float open = smoothstep(1.0, .9, uv.y), toward = .5 + .5 * dot(d.xz / max(length(d.xz), .0001), SUNWAY), sun = smoothstep(.10, .80, k.r + fine * .34); toward *= toward;
    vec3 solid = mix(mix(vec3(.43, .37, .46), vec3(.98, .62, .50), toward), mix(vec3(1.62, 1.00, .66), vec3(3.60, 1.90, .74), toward), sun), thin = mix(vec3(1.10, .74, .64), vec3(2.05, 1.02, .40), toward);
    float a = body * open, b = k.b * .46 * open * (1.0 - a); return vec4((solid * a + thin * b) / max(a + b, .001), a + b);
  }
  void sky() {
    vec3 d; float soft = 0.0;
    if (uPass > 1.5) { vec2 q = vWorld.xy; float l = dot(q, q); if (l > 1.0) { q /= sqrt(l); l = 1.0; } d = vec3(2.0 * q.x, 1.0 - l, 2.0 * q.y) / (1.0 + l); soft = 3.0; } else d = normalize(vWorld);
    vec3 c = clearSky(d); vec4 k = cloudAt(d, soft); c = mix(c, mix(k.rgb, c, exp(-max(d.y, 0.0) * 13.0) * .55), k.a);
    if (uPass < 1.5) c += vec3(1.0, .86, .6) * smoothstep(.99984, .99995, dot(d, SUN)) * 22.0;
    color = vec4(kept(c) + grain(), 1.0);
  }
  /** Adds waves that run one way: \`s\` is how the water leans, and \`rest\` how much steeper it is than that, from waves too small to draw. A repeat of the pattern takes \`tile\` metres. */
  void waves(inout vec2 s, inout float rest, vec2 way, float tile, float speed, float steep) {
    vec2 p = vWorld.xz, side = vec2(-way.y, way.x); vec4 w = texture(uWaves, vec2(dot(p, way) - speed * uTime, dot(p, side)) / tile); vec2 l = (w.xy * 2.0 - 1.0) * ${STEEPEST.toFixed(1)};
    s += (l.x * way + l.y * side) * steep; rest += max((w.z + w.w) * ${(STEEPEST * STEEPEST).toFixed(2)} - dot(l, l), 0.0) * steep * steep;
  }
  /** Where the picture taken from below the lake shows a place. It may be one picture old. Since then the boat that the camera follows has moved, and hardly anything else. */
  vec2 below(vec3 p) { vec2 d = p.xz - uFollow.xy; vec4 at = vec4(p, 1.0); at.xz -= uFollow.zw * step(dot(d, d), 64.0); return vec2(dot(uMirrored[0], at), dot(uMirrored[1], at)) / dot(uMirrored[3], at) * .5 + .5; }
  /** Adds what a ray that leaves the water meets after \`far\` metres, in the picture taken from below the lake. That one also shows things between this place and the camera, which a wave here can't mirror: \`none\` says how much is still missing then. */
  void look(inout vec4 all, inout float none, vec3 r, float far, float soft, float share) {
    vec3 at = vWorld + r * far, ray = at - vec3(uEye.x, -uEye.y, uEye.z); vec4 m = textureLod(uMirror, clamp(below(at), .002, .998), soft);
    float thing = (uEye.y / ray.y + farther(m.a) / length(ray)) * length(ray.xz); share *= smoothstep(.88, .98, thing / length(vWorld.xz - uEye.xz)); all += m * share; none -= share;
  }
  void lake() {
    vec3 v = uEye - vWorld; float dist = length(v); v /= dist; vec2 here = gl_FragCoord.xy * uScreen.xy;
    // In the first moments the lake lies in the same light breeze everywhere. Then come the wind, the shallows and the wakes.
    vec4 trail = mix(vec4(.5, .5, 0.0, 0.0), texture(uTrail, here), uStirred), breeze = mix(vec4(.17, 1.0, 0.0, 1.0), texture(uBreeze, here), uStirred); float ruffle = breeze.r * ${RUFFLED}.0, lit = breeze.g, rest = .0001; vec2 stirred = trail.xy * 2.0 - 1.0, s = stirred;
    waves(s, rest, ${way(0.22)}, 47.0, 2.7, .009); waves(s, rest, ${way(-0.52)}, 15.7, 1.6, .040 * ruffle); waves(s, rest, ${way(0.41)}, 6.1, .95, .050 * ruffle); waves(s, rest, ${way(-0.12)}, 2.3, .5, .056 * ruffle);

    // Seen from low down, the sides of waves that face away are hidden behind the others, so the lake leans toward the camera.
    vec2 back = v.xz / max(length(v.xz), .001); float sigma = sqrt(rest * .5); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float facing = max(dot(n, v), .02);
    float fresnel = .02 + .98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
    vec3 r = reflect(-v, n), up = vec3(0.0, sigma, 0.0); r.y = sqrt(r.y * r.y + rest * .5 + dot(stirred, stirred) * .09); // rays that would go down meet another wave, and that one sends them up
    vec3 mirror = skyAt(normalize(r + up * 1.6), clamp(log2(sigma * 150.0), 0.0, 6.0));
    if (uMirrorOn > .5) {
      // How far away the mirrored thing is, as smooth water would show it. The farther, the more the waves throw it about.
      vec2 straight = below(vWorld); vec4 calm = textureLod(uMirror, straight, 0.0), m = vec4(0.0); float none = 1.0, far = clamp(farther(calm.a), .3, 200.0), blur = sigma * far / (dist + far) * uScreen.w;
      float soft = clamp(log2(blur * 210.0) - 1.2, 0.0, 2.6); // waves smear what they mirror mostly upward
      // Out in the open there is only sky, and then one look at two small copies of the picture is enough.
      if (calm.a + textureLod(uMirror, straight, 5.0).a + textureLod(uMirror, below(vWorld + (r + up * 2.6) * far), 5.0).a > .002) { look(m, none, r, far, soft, .32); look(m, none, r + up * .6, far, soft, .28); look(m, none, r + up * 1.4, far, soft, .24); look(m, none, r + up * 2.6, far, soft, .16); m += calm * none; m.a = min(m.a * 1.15, 1.0); }
      mirror = mix(mirror, opened(m.rgb / max(m.a, .05) * step(.01, m.a)), m.a * mix(.94, .6, smoothstep(300.0, 2200.0, dist)));
    }

    vec3 body = mix(vec3(.018, .080, .088), vec3(.120, .180, .115), breeze.b) * (.70 + .30 * lit); // the lake is clear, so a shadow on it hardly shows
    // Light shines through the fronts of the waves, most of all with the sun behind them.
    body += vec3(.020, .085, .060) * clamp(dot(s, back) * 3.2 + .10, 0.0, 1.0) * (.25 + 2.2 * pow(max(dot(-v, SUN), 0.0), 2.0) * (.45 + .55 * lit)); vec3 c = mix(body, mirror, fresnel);

    // The sun's path: every wave that leans the right way mirrors the sun. It is so bright that ripples too low to disturb anything else break it up.
    vec3 h = normalize(v + SUN); vec2 off = -h.xz / h.y - s * 4.5; float loose = rest * 4.0 + .0002, glint = exp(-dot(off, off) / loose) / loose / (4.0 * max(v.y, .06) * h.y * h.y * h.y * h.y) * (.02 + .98 * pow(1.0 - dot(h, v), 5.0));
    c += SUNLIGHT * vec3(1.0, .94, .80) * min(glint * .55, 9.0) * lit;

    // Foam is a lace that opens as it thins.
    float white = trail.z;
    if (white > .01) {
      vec2 drift = vWorld.xz + s * .5; float lace = texture(uNoise, drift * .27).g * .46 + texture(uNoise, drift.yx * .83 + .3).g * .28 + texture(uNoise, drift * 2.7).b * .16 + texture(uNoise, drift.yx * 7.9).b * .10;
      // From afar only the average shows.
      float solid = mix(smoothstep(.96 - white * .96, 1.24 - white * .80, lace), white * white * .85, smoothstep(90.0, 420.0, dist)); vec3 foamy = vec3(.80, .84, .86) * (SKYLIGHT * 1.15 + SUNLIGHT * .42 * lit * (.8 + .9 * clamp(dot(n, SUN), 0.0, 1.0)));
      c = mix(mix(c, foamy * vec3(.34, .52, .54), min(white * .75, .55)), foamy, solid); // around the foam the water is pale with bubbles
    }
    color = vec4(kept(dist < 50.0 ? c : hazed(c, vWorld)) + grain(), 1.0) * breeze.a; // nearby, there is no haze to see
  }
  void main() { if (uPass > .5) sky(); else lake(); }`;
