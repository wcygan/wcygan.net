/** The shader of the sky and the lake: ripples, reflections, the sun's path, shadows, shallows, gusts, wakes, foam and spray. */
import { KIND } from "./codes";
import { AIR, GUST, HEAD, SCREEN, SHADE, SHADOW, WIND } from "./light";

export const vertex = /* glsl */ `${HEAD}
  // Wakes: the middle of the wake and the side this corner is on; the way across and the time of birth; strength, half width, spread, and seconds of life with the whiteness as a fraction.
  // Foam: the place; metres across the hull, metres back from where it starts and half the hull's width; the length of the run, metres outward for each metre back, and strength.
  // Spray: the place of a drop; what is left of its life, and its size.
  layout(location = 0) in vec3 aA; layout(location = 1) in vec3 aB; layout(location = 2) in vec4 aC;
  uniform int uKind; uniform vec4 uClip[4], uSunward[3], uFarBox, uScreen; uniform vec3 uEye, uAhead, uSide, uUp; uniform float uTime, uEdge;
  out vec3 vWorld, vMore; out vec4 vA, vB;
  void main() {
    vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1); vA = vB = vec4(0.0); vMore = vWorld = vec3(0.0);
    if (uKind == ${KIND.sky}) { corner = corner * 2.0 - 1.0; gl_Position = vec4(corner, 1.0, 1.0); vWorld = uAhead + uSide * corner.x + uUp * corner.y; return; }
    float turned = 0.0;
    if (uKind == ${KIND.water}) { vWorld = vec3(uFarBox.x + corner.x * uFarBox.z, 0.0, uFarBox.y + corner.y * uFarBox.w); vec4 s = vec4(vWorld + vec3(0.0, uEdge, 0.0), 1.0); vMore = vec3(dot(uSunward[0], s), dot(uSunward[1], s), dot(uSunward[2], s)); }
    else if (uKind == ${KIND.wake}) {
      float age = max(uTime - aB.z, 0.0), wide = aC.y + aC.z * age; vWorld = vec3(aA.x + aB.x * aA.y * wide, .045, aA.z + aB.y * aA.y * wide);
      // The third number of vB is a place along the way the boat went, so the foam stays where it was made.
      vA = vec4(aA.y * wide, wide, age / floor(aC.w), aC.x); vB = vec4(aC.y, fract(aC.w) * 1.02, aB.z * 9.0, 0.0); vMore.xy = aB.xy;
    } else if (uKind == ${KIND.foam}) { vWorld = aA; vA = vec4(aB, aC.x); vB.xy = aC.yz; }
    else { vWorld = uEye + (aA - uEye) * (1.0 - min(.5, .45 / distance(aA, uEye))); vMore = aA; vA = vec4(corner, aB.xy); } // puffs are drawn a little nearer than they are, so hulls do not slice them
    vec4 w = vec4(vWorld, 1.0); gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w));
    if (uKind == ${KIND.spray}) gl_Position.xy += (corner - .5) * max(aB.y * (1.35 - aB.x * .85) * uScreen.w, 2.4 * uScreen.y * gl_Position.w) / vec2(uScreen.z, 1.0);
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${SHADOW} ${SCREEN} ${GUST}
  const vec2 WIND = vec2(${WIND.map((n) => n.toFixed(5)).join(", ")}), ACROSS = vec2(-WIND.y, WIND.x);
  uniform int uKind; uniform sampler2D uClouds, uNear, uFar, uMirror; uniform vec4 uNearBox, uFarBox; uniform float uTurn, uMirrorOn;
  in vec3 vWorld, vMore; in vec4 vA, vB; out vec4 color;
  float puffs(vec2 p) { return texture(uNoise, p).r; }
  /** The painted clouds. The second number softens them, for reflections in moving water. Must match the script that paints them. */
  vec4 cloudAt(vec3 d, float blur) {
    vec2 uv = vec2((atan(d.x, -d.z) - uTime * .00006 + uTurn) / 6.2831853 + .5, pow(clamp(asin(clamp(d.y, -1.0, 1.0)) / .5934119, 0.0, 1.0), 1.0 / 1.35)), dx = dFdx(uv), dy = dFdy(uv);
    dx.x = fract(dx.x + .5) - .5; dy.x = fract(dy.x + .5) - .5; // no seam where the two ends of the picture meet
    vec4 k = textureGrad(uClouds, uv, dx * blur, dy * blur); float open = smoothstep(1.0, .9, uv.y), toward = .5 + .5 * dot(d.xz / max(length(d.xz), .0001), SUNWAY); toward *= toward;
    vec3 solid = mix(mix(vec3(.66, .53, .51), vec3(.84, .57, .42), toward), mix(vec3(1.22, .86, .56), vec3(1.55, .98, .46), toward), smoothstep(.06, .82, k.r)), thin = mix(vec3(1.02, .74, .58), vec3(1.42, .92, .48), toward);
    float a = k.g * open, b = k.b * .42 * open * (1.0 - a); return vec4((solid * a + thin * b) / max(a + b, .001), a + b);
  }
  vec4 sky(vec3 d) { vec3 c = clearSky(d); vec4 k = cloudAt(d, 1.0); return vec4(mix(c, mix(k.rgb, c, exp(-max(d.y, 0.0) * 13.0) * .6), k.a) + vec3(1.0, .86, .6) * smoothstep(.99984, .99995, dot(d, SUN)) * 7.0, 1.0); }
  vec2 ripple(vec2 p, float s) { return texture(uNoise, p * s).gb - .502; }
  /** Distance to the shore as it is stored: fine up to 16 metres, coarse beyond. */
  float metres(float v) { v = v * 255.0 - 128.0; return abs(v) < 64.0 ? v * .25 : sign(v) * (abs(v) * 2.0 - 112.0); }
  vec4 mirrorAt(vec2 uv) { return texture(uMirror, clamp(uv, .002, .998)); }
  vec4 water(vec3 v, float dist) {
    // Waves run with the wind, so stretch the pattern along their crests.
    vec2 p = vWorld.xz, q = vec2(dot(p, WIND), dot(p, ACROSS) * .55); float t = uTime; vec3 gust = gustAt(p); float blow = min(gust.z, 1.0);
    float breeze = smoothstep(.34, .72, puffs(q * vec2(.0011, .0019) - vec2(t * .0011, 0.0))), ruffle = .46 + .5 * breeze + 1.5 * min(gust.z, 1.2), close = 1.0 / (1.0 + dist * .0032), fine = 1.0 / (1.0 + dist * .02);
    vec2 s = ripple(q - vec2(t * 1.15, 0.0), .019) * .42 + ripple(q.yx * vec2(1.0, 1.1) - vec2(t * .22, t * .95), .046).yx * .52
      + ripple(q - vec2(t * .85, t * .12), .121) * .46 * close + ripple(q.yx - vec2(-t * .2, t * .6), .33).yx * .4 * fine;
    s *= .5 * ruffle; s = s.x * WIND + s.y * ACROSS;
    vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float sigma = .05 + .07 * ruffle; // how steep the waves are, for the ones too small to draw

    vec2 nuv = (p - uNearBox.xy) / uNearBox.zw, fuv = (p - uFarBox.xy) / uFarBox.zw; float inside = 1.0 - smoothstep(.485, .499, max(abs(nuv.x - .5), abs(nuv.y - .5)));
    float wide = metres(texture(uFar, fuv).r), near = metres(texture(uNear, nuv).r), shore = mix(wide, near, inside), lit = shadowAt(vMore) * sunAt(vWorld);

    float facing = max(dot(normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(60.0, 900.0, dist) * .6)), v), 0.0), calm = sigma * .55, fresnel = .02 + .98 * pow(1.0 - facing, 5.0 * exp(-2.69 * calm)) / (1.0 + 22.7 * pow(calm, 1.5));
    vec3 r = reflect(-v, n); r.y = abs(r.y) + sigma * .7; r = normalize(r); vec3 mirror = clearSky(r); vec4 k = cloudAt(r, 64.0); mirror = mix(mirror, k.rgb, k.a * .5);
    if (uMirrorOn > .5) {
      vec2 uv = gl_FragCoord.xy * uScreen.xy; uv.y = 1.0 - uv.y; uv += s * vec2(.12, .16) * (.22 + 16.0 / (dist + 16.0)); vec2 smear = vec2(0.0, sigma * .16 * (.35 + 26.0 / (dist + 26.0)));
      vec4 m = mirrorAt(uv) * .5 + mirrorAt(uv - smear) * .3 + mirrorAt(uv - smear * 2.4) * .2; mirror = mix(mirror, m.rgb / max(m.a, .001), m.a * mix(.92, .5, smoothstep(150.0, 1500.0, dist)));
    }

    vec3 body = mix(vec3(.018, .068, .080), vec3(.115, .160, .105), .62 * exp(-max(shore, 0.0) * .06) + .38 * exp(-max(shore, 0.0) * .012));
    // Light shines through the fronts of the waves, most of all with the sun behind them.
    body += vec3(.020, .046, .030) * clamp(dot(s, -WIND) * 2.6 + .35, 0.0, 1.0) * close * (.5 + 1.8 * max(dot(-v, SUN), 0.0) * lit);
    body *= mix(.62, 1.0, lit) * (1.0 - .22 * blow) * (.84 + .4 * breeze); vec3 c = mix(body, mirror, clamp(fresnel, 0.0, 1.0));

    // The sun's path: every wave that leans the right way mirrors the sun.
    vec3 h = normalize(v + SUN); vec2 lean = -h.xz / max(h.y, .04) - s * 1.25; float loose = mix(.028, sigma, smoothstep(10.0, 620.0, dist)); loose *= loose;
    float sparkle = texture(uNoise, p * .83 + t * vec2(.21, -.13)).a * texture(uNoise, p * .57 - t * vec2(.11, .19)).a * 4.0, off = dot(lean, lean), spread = .8 * exp(-off / (2.0 * loose)) / loose + .2 * exp(-off / (9.0 * loose)) / (4.5 * loose);
    float glint = spread / 6.2832 / (4.0 * max(v.y, .06) * h.y * h.y * h.y * h.y) * (.02 + .98 * pow(1.0 - max(dot(h, v), 0.0), 5.0));
    c += SUNLIGHT * 1.9 * (1.0 - exp(-glint * mix(1.0, sparkle * sparkle, .9 * close) * .3)) * lit; // bright, but never flat white

    // Small waves lapping at the shore, and the odd whitecap in a gust.
    float grain = puffs(p * .19 + t * .015), reach = near - .5 - .45 * sin(t * .8 + grain * 7.0), lap = (1.0 - smoothstep(.0, 1.1, abs(reach))) * smoothstep(.46, .74, grain) * inside;
    float cap = smoothstep(.79, .9, puffs(q * .031 - vec2(t * .035, 0.0)) * (.82 + .24 * blow)) * smoothstep(.5, .8, grain) * (.12 + blow);
    c = mix(c, .82 * (SKYLIGHT + SUNLIGHT * .45 * lit), clamp(lap * .5 + cap * .55, 0.0, 1.0));
    float film = max(mix(.42, 1.0, smoothstep(.0, 9.0, shore)) * mix(1.0, smoothstep(-.4, 1.1, reach), inside), lap * .5); // thins out to nothing
    return vec4(c, film * mix(1.0, smoothstep(-30.0, -8.0, wide), 1.0 - inside));
  }
  vec4 over(vec3 c, float white, vec4 under) { float a = white + under.a * (1.0 - white); return vec4((c * white + under.rgb * under.a * (1.0 - white)) / max(a, .001), a); }
  vec4 wake(vec3 v, float dist) {
    float x = abs(vA.x), age = vA.z, k = vA.w; if (k < .01 || age > 1.0) return vec4(0.0);
    // Foam is drawn out along the wake, in streaks.
    vec2 run = vec2(vA.x, vB.z); float lit = sunAt(vWorld), n = mix(puffs(run * vec2(.13, .034)) * .38 + puffs(run * vec2(.41, .15) + .37) * .36 + puffs(vWorld.xz * .83) * .26, .5, smoothstep(250.0, 1400.0, dist) * .7);
    float core = vB.x * (.8 + age * 1.9), wash = exp(-pow(x / core, 2.0)) * (1.0 - smoothstep(.03, .6, age)) * vB.y, start = smoothstep(-.02, .03, age);
    // No swell is a perfect line: its height and place wander along the way.
    float wander = puffs(vec2(vB.z * .011, sign(vA.x) * .25)) - .5, thick = .3 + age * vA.y * .15, u = (x - vA.y + thick * (2.3 + wander * 1.5)) / thick;
    float foam = max(wash, exp(-u * u * 1.5) * (1.0 - smoothstep(.02, .24, age)) * start * .86) * k;
    float white = smoothstep(.68 - foam * .62, .94 - foam * .44, n) * min(1.0, foam * 1.7), milk = exp(-pow(x / (core * 1.2), 2.0)) * (1.0 - smoothstep(0.0, .72, age)) * vB.y * k * .4;
    // The arms are low swells, a crest with a smaller one on each side. They mirror the sky as the rest of the lake does.
    float hill = exp(-u * u * .4) * clamp(.8 + wander * 1.7, .25, 1.2), steep = hill * (.8 * u * cos(2.3 * u) + 2.3 * sin(2.3 * u)) * .16 * (1.0 - age) * k * start + (n - .5) * .12;
    vec3 up = normalize(vec3(vMore.xy * sign(vA.x) * steep, 1.0).xzy), r = reflect(-v, up); float shine = pow(max(dot(r, SUN), 0.0), 120.0) * lit; r.y = abs(r.y) + .05;
    vec3 body = vec3(.018, .068, .080) * mix(.62, 1.0, lit), foamy = vec3(.86) * (SKYLIGHT + SUNLIGHT * .46 * lit), c = mix(body, clearSky(normalize(r)), .02 + .8 * pow(1.0 - max(dot(up, v), 0.0), 4.2)) + SUNLIGHT * shine * .9;
    // Over that the pale water full of bubbles, and over that the foam.
    return over(foamy, white * .9, over(mix(body * 2.6, foamy, .34), milk, vec4(c, hill * (1.0 - age) * min(1.0, k * 1.4) * start * .85)));
  }
  /** White water along a moving hull: bright where it peels off, thinner out along the edge of the fan. */
  vec4 foam() {
    float x = abs(vA.x), aft = vA.y, run = vA.w, share = clamp(aft / run, 0.0, 1.0), edge = vA.z * .84 * smoothstep(-.1, .5, share), d = (x - edge) / (.16 + vB.x * aft);
    float clinging = exp(-pow(max(x - edge, 0.0) / (.13 + .05 * aft), 2.0)) * (1.0 - .35 * share), sheet = smoothstep(-.1, .7, d) * (1.0 - smoothstep(.72, 1.0, d)) * (1.0 - .45 * share);
    float white = max(clinging, sheet * .85) * smoothstep(0.0, .35, aft) * (1.0 - smoothstep(run, run + .5, aft)) * vB.y, n = puffs(vWorld.xz * .37) * .5 + puffs(vWorld.xz * 1.1 + uTime * .05) * .5;
    white = smoothstep(.7 - white * .62, .9 - white * .42, n) * min(1.0, white * 1.8); return vec4(vec3(.86) * (SKYLIGHT + SUNLIGHT * .46 * sunAt(vWorld)), white < .01 ? 0.0 : white * .92);
  }
  vec4 spray() { float n = puffs(vA.xy * .35 + fract(vMore.xz)); return vec4(vec3(.92) * (SKYLIGHT + SUNLIGHT * .55 * sunAt(vMore)), smoothstep(.5, .1, length(vA.xy - .5)) * smoothstep(.35, .75, n) * smoothstep(0.0, .4, vA.z) * .56); }
  void main() {
    vec4 c; vec3 v = uEye - vWorld; float dist = length(v); v /= dist;
    if (uKind == ${KIND.sky}) c = sky(normalize(vWorld)); else if (uKind == ${KIND.water}) c = water(v, dist); else if (uKind == ${KIND.wake}) c = wake(v, dist); else if (uKind == ${KIND.foam}) c = foam(); else c = spray();
    if (uKind == ${KIND.water} || uKind == ${KIND.wake} || uKind == ${KIND.foam}) c.rgb = hazed(c.rgb, vWorld);
    color = vec4(onScreen(c.rgb), c.a);
  }`;
