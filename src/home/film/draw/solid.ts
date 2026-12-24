/** The shader of everything solid: land, houses, piers, boats, people, cloth and birds, on the screen, in the lake's mirror and in the shadow picture. */
import { MADE } from "./codes";
import { AIR, AROUND, HEAD, SCREEN, SHADE, SHADOW } from "./light";

export const vertex = /* glsl */ `${HEAD}
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aFacing; layout(location = 2) in vec4 aPaint; layout(location = 3) in vec2 aMore;
  // Each copy: three rows that place it, the joints of people or a gull's wings, and what people wear. The color of a thing is in iSkin.
  layout(location = 4) in vec4 iX; layout(location = 5) in vec4 iY; layout(location = 6) in vec4 iZ; layout(location = 7) in vec4 iA; layout(location = 8) in vec4 iB; layout(location = 9) in vec4 iC;
  layout(location = 10) in vec4 iSkin; layout(location = 11) in vec4 iTop; layout(location = 12) in vec4 iBottom; layout(location = 13) in vec4 iHair;
  uniform vec4 uClip[4], uSunward[3], uBox; uniform float uPass, uEdge;
  out vec3 vWorld, vFacing, vMore, vShade; out vec4 vPaint;
  vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
  vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
  vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
  /** Bend a point (o = 1) or a direction (o = 0) at the joints. */
  vec3 posed(vec3 p, float o, float part) {
    bool upper = part < 5.5 || part > 9.5;
    if (part > 1.5 && part < 5.5) {
      bool left = part < 3.5; vec4 j = left ? iA : iB; float side = left ? -1.0 : 1.0;
      if (part == 3.0 || part == 5.0) { vec3 e = vec3(side * .225, 1.14, 0.0) * o; p = turnX(p - e, j.z) + e; }
      vec3 s = vec3(side * .19, 1.42, 0.0) * o; p = turnX(turnZ(p - s, side * j.y), j.x) + s;
    } else if (!upper) {
      bool left = part < 7.5; vec2 j = left ? iC.xy : iC.zw; float side = left ? -1.0 : 1.0;
      if (part == 7.0 || part == 9.0) { vec3 k = vec3(side * .09, .48, 0.0) * o; p = turnX(p - k, -j.y) + k; }
      vec3 h = vec3(side * .085, .92, 0.0) * o; p = turnX(p - h, j.x) + h;
    } else if (part == 12.0) { vec3 h = vec3(0.0, .95, 0.0) * o; p = turnX(p - h, (iC.x + iC.z) * .5) + h; }
    else if (part == 1.0 || part == 11.0) { vec3 n = vec3(0.0, 1.5, 0.0) * o; p = turnY(p - n, iB.w) + n; }
    if (upper && part != 12.0) { vec3 h = vec3(0.0, .95, 0.0) * o; p = turnX(p - h, -iA.w) + h; }
    return p;
  }
  /** The paint holds a person's part, and the color it takes: skin, top, bottom, hair, shoe, vest or hat. */
  void person(inout vec3 at, inout vec3 facing) {
    float slot = floor(aPaint.r * 255.0 + .5), part = floor(aPaint.g * 255.0 + .5), flag; facing = posed(facing, 0.0, part); at = posed(at, 1.0, part);
    if ((part == 10.0 && iTop.a < .002) || (part == 11.0 && iHair.a < .002) || (part == 12.0 && iBottom.a < .002)) at = vec3(0.0, -99.0, 0.0);
    if (slot < .5) vPaint = iSkin; else if (slot < 1.5) vPaint = iTop; else if (slot < 2.5) vPaint = iBottom; else if (slot < 3.5) vPaint = iHair;
    else if (slot < 4.5) vPaint.rgb = iSkin.a > .002 ? iSkin.rgb : vec3(.86, .85, .82);
    else if (slot < 5.5) { flag = floor(iTop.a * 255.0 + .5); vPaint.rgb = flag < 1.5 ? vec3(.86, .17, .13) : flag < 2.5 ? vec3(.12, .36, .78) : flag < 3.5 ? vec3(.72, .88, .16) : vec3(.98, .5, .1); }
    else { flag = floor(iHair.a * 255.0 + .5); vPaint.rgb = flag < 1.5 ? vec3(.96) : flag < 2.5 ? vec3(.13, .2, .33) : flag < 3.5 ? vec3(.87, .77, .53) : vec3(.8, .2, .18); }
  }
  /** Beats a gull's wings: iA holds the place in the beat, how wide it is, and 1 when they are folded. */
  void gull(inout vec3 at) {
    vec3 p = at; float side = sign(p.x), w = abs(p.x), inner = min(w, .3), outer = max(w - .3, 0.0), wing = step(.029, p.y) * step(.029, w), a = .16 + iA.y * sin(iA.x), b = a - .22 + iA.y * 1.15 * sin(iA.x - .95);
    vec3 open = vec3(side * (inner * cos(a) + outer * cos(b)), p.y + inner * sin(a) + outer * sin(b), p.z + outer * .12), shut = vec3(side * (.03 + w * .05), .045 - w * .05, p.z * .5 + w * .42 - .06);
    at = mix(p, mix(open, shut, iA.z), wing); if (p.y < -.045) at.y = mix(-.03, p.y, iA.z);
    if (p.z < -.1) at.yz += vec2(.08, .055) * iA.z; // a resting gull holds its head up
  }
  void main() {
    float made = floor(aFacing.w * 127.0 + .5); vec3 at = aAt, facing = aFacing.xyz; vPaint = aPaint; vMore = vec3(aMore, made);
    if (made == ${MADE.person}.0) person(at, facing);
    else if (made == ${MADE.gull}.0) gull(at);
    else if (made == ${MADE.gloss}.0) { if (aPaint.a > .501) vPaint.rgb *= iSkin.rgb; vPaint.a = fract(aPaint.a * 255.0 / 128.0) * 1.0079; } // the high bit marks parts that take the copy's color, the rest is gloss
    vec4 p = vec4(at, 1.0); vWorld = vec3(dot(iX, p), dot(iY, p), dot(iZ, p));
    facing /= iX.xyz * iX.xyz + iY.xyz * iY.xyz + iZ.xyz * iZ.xyz; vFacing = normalize(vec3(dot(iX.xyz, facing), dot(iY.xyz, facing), dot(iZ.xyz, facing)));
    if (made == ${MADE.lawn}.0 || made == ${MADE.hills}.0) vMore.xy = vec2(0.0, 1.0) + vec2(1.0, -1.0) * (vWorld.xz - uBox.xy) / uBox.zw;
    vec4 w = vec4(vWorld, 1.0), s = vec4(vWorld + vFacing * uEdge, 1.0); vShade = vec3(dot(uSunward[0], s), dot(uSunward[1], s), dot(uSunward[2], s));
    gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w));
    if (made == ${MADE.cloth}.0 && aPaint.a < .01 && uPass == 1.0) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); // ropes are too thin for the small picture of what the lake mirrors
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${SHADOW} ${SCREEN} ${AROUND}
  uniform sampler2D uPicture; uniform float uPass; in vec3 vWorld, vFacing, vMore, vShade; in vec4 vPaint; out vec4 color;
  /** Boards laid across each pier. The paint's last number holds the way the pier runs, as a share of half a turn. */
  vec3 boards(vec3 c) {
    float a = vPaint.a * 255.0 / 127.0 * 3.14159265, b = dot(vWorld.xz, vec2(sin(a), cos(a))) / .15, w = fwidth(b), f = fract(b), seam = 1.0 - smoothstep(.04, .1 + w, min(f, 1.0 - f)), tone = fract(sin(floor(b) * 78.23) * 43758.5), near = 1.0 - smoothstep(.12, .6, w);
    return vFacing.y > .8 ? c * mix(.9, (.84 + .2 * tone) * (1.0 - .5 * seam), near) * (.88 + .2 * texture(uNoise, vWorld.xz * .21).r) : c;
  }
  /** Siding and rows of windows. pane tells how much of a pixel is glass, and chance is each window's own. */
  vec3 wall(vec3 c, out float pane, out float chance) {
    vec2 g = vec2(vMore.x / 2.6, (vMore.y - .15) / 2.75), f = fract(g), aa = fwidth(g) * .8 + .004; float far = 1.0 - smoothstep(.25, .9, max(aa.x, aa.y) * 2.0); pane = chance = 0.0;
    if (vPaint.a < .5) return c * (.9 + .2 * texture(uNoise, vWorld.xz * .4 + vWorld.y * .6).r);
    vec2 fr = smoothstep(vec2(.22, .28) - aa, vec2(.22, .28) + aa, f) * (1.0 - smoothstep(vec2(.78, .82) - aa, vec2(.78, .82) + aa, f)), gl = smoothstep(vec2(.28, .33) - aa, vec2(.28, .33) + aa, f) * (1.0 - smoothstep(vec2(.72, .77) - aa, vec2(.72, .77) + aa, f));
    chance = fract(sin(dot(floor(g) + floor(vPaint.rg * 40.0), vec2(12.99, 78.23))) * 43758.5); float up = step(.0, vMore.y) * step(.34, chance);
    c = mix(c * (.93 + .07 * smoothstep(.0, .2, fract(vMore.y * 4.5))), vec3(.82), fr.x * fr.y * far * up * .8);
    pane = gl.x * gl.y * far * up; return mix(c, vec3(.045, .075, .10), pane * .85);
  }
  /** The aerial photo, with crisp edges between lawn and pavement however close the camera comes, and grass and gravel near it. */
  vec3 lawn(vec3 seen, float away, out float upright) {
    vec2 p = vWorld.xz; float rough = texture(uNoise, p * .031).r * .55 + texture(uNoise, p.yx * vec2(.17, -.17)).r * .45;
    float blade = texture(uNoise, vec2(dot(p, vec2(.8, .6)), dot(p, vec2(-.6, .8))) * 1.3).r * .5 + texture(uNoise, vec2(dot(p, vec2(.6, -.8)), dot(p, vec2(.8, .6))) * 4.7).r * .5;
    // How much of this spot is grass: between the photo's pixels, lean to one side or the other instead of mixing them.
    const vec3 LAWN = vec3(.184, .287, .072); float grass = clamp((seen.g - max(seen.r, seen.b)) / .095, 0.0, 1.0), nearby = 1.0 - smoothstep(12.0, 95.0, away);
    float lean = grass + (rough - .5) * .5 + (blade - .5) * .5 * nearby, edge = max(fwidth(grass) * .8, .05) + smoothstep(150.0, 700.0, away) * .5, green = smoothstep(.5 - edge, .5 + edge, lean);
    vec3 bare = max(seen - grass * LAWN, 0.0) / max(1.0 - grass, .4), turf = LAWN * clamp(dot(seen, vec3(.3, .59, .11)) / .232, .6, 1.05) * vec3(.97, 1.08, .79);
    bare *= 1.0 + (rough - .5) * .34 + (blade - .5) * .3 * nearby; turf *= 1.0 + (rough - .5) * .26 + (blade - .5) * .62 * nearby;
    turf *= 1.0 + (smoothstep(-.35, .35, sin(dot(p, vec2(.94, .34)) * 2.6 + rough * .5)) - .5) * .085 * (1.0 - smoothstep(60.0, 260.0, away)); // mown stripes
    upright = .55 + .45 * green; // The village beach is warm sand, raked and full of footprints.
    float beach = (1.0 - smoothstep(48.0, 56.0, abs(p.x - 205.0))) * (1.0 - smoothstep(-538.0, -530.0, p.y)) * smoothstep(-572.0, -566.0, p.y);
    bare = mix(bare, vec3(.90, .63, .33) * (.88 + .24 * rough + (blade - .5) * .30 * nearby), beach * .9);
    bare *= mix(mix(.62, .58, beach), 1.0, mix(smoothstep(.12, .42, vWorld.y), smoothstep(.02, .17, vWorld.y + (rough - .5) * .08), beach)); // the lake's edge is wet
    return mix(bare, turf, green);
  }
  /** The sky and the dark lake as a rough surface mirrors them, from all around at once to sharply. Fitted to blurred pictures of both. */
  vec3 soft(vec3 n) {
    return vec3(.2966, .2851, .3221) + vec3(.0538, .0960, .1791) * n.y - vec3(.0094, .0040, -.0020) * n.z - vec3(.0349, .0162, -.0040) * n.x - vec3(.0169, .0081, -.0017) * n.x * n.y - vec3(.0038, .0017, -.0010) * n.y * n.z
      + vec3(.0130, .0064, -.0012) * (3.0 * n.z * n.z - 1.0) + vec3(.0214, .0110, .0014) * n.x * n.z + vec3(.0556, .0283, -.0023) * (n.x * n.x - n.y * n.y);
  }
  vec3 mirrored(vec3 r, float rough) { float wide = .02 + .5965 * rough; return mix(mix(vec3(.17, .15, .14), clearSky(r) * 1.0525, smoothstep(-wide, wide, r.y - .1205 * rough)), soft(r), clamp(1.4943 * rough - .0995 * rough * rough - .3712, 0.0, 1.0)); }
  /** Varnish, paint and glass: a matte color under a clear coat that mirrors the sun and the sky, as in physically based rendering (GGX). */
  vec3 coated(vec3 base, vec3 n, vec3 see, float sun, float rough, float mirror) {
    vec3 turn = max(abs(dFdx(n)), abs(dFdy(n))), h = normalize(SUN - see); rough = min(max(rough, .0525) + max(max(turn.x, turn.y), turn.z), 1.0);
    float nv = clamp(-dot(n, see), 0.0, 1.0), nl = clamp(dot(n, SUN), 0.0, 1.0), nh = clamp(dot(n, h), 0.0, 1.0), vh = clamp(-dot(see, h), 0.0, 1.0), a = rough * rough; a *= a;
    vec4 k = rough * vec4(-1.0, -.0275, -.572, .022) + vec4(1.0, .0425, 1.04, -.04); vec2 f = vec2(-1.04, 1.04) * (min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y) + k.zw;
    float lost = 1.0 - f.x - f.y, once = .04 * f.x + f.y, often = once * .0857 / (1.0 - lost * .0857) * lost, d = nh * nh * (a - 1.0) + 1.0, graze = exp2((-5.55473 * vh - 6.98316) * vh), F = .04 + .96 * graze;
    float spark = F * a / (d * d) * .5 / max(nl * sqrt(a + (1.0 - a) * nv * nv) + nv * sqrt(a + (1.0 - a) * nl * nl), 1e-6) * (1.0 + .04 * (1.0 / (f.x + f.y) - 1.0));
    vec3 all = soft(n) * mirror, r = normalize(mix(reflect(see, n), n, rough * rough * rough * rough));
    return base * (SUNLIGHT * nl * sun * (1.0 - F) + (around(n) + all) * (1.0 - once - often)) + SUNLIGHT * nl * sun * spark + mirrored(r, rough) * mirror * once + all * often;
  }
  void main() {
    if (uPass > 1.5) { color = vec4(0.0); return; } // the shadow picture only keeps how far things are
    int made = int(vMore.z + .5); vec3 n = normalize(vFacing), at = vWorld, see = at - uEye, base = pow(vPaint.rgb, vec3(2.2)); float away = length(see), upright = 0.0, pane = 0.0, chance = 0.0; see /= away; if (!gl_FrontFacing) n = -n;
    if (made == ${MADE.boards}) base = boards(base);
    else if (made == ${MADE.wall}) { base = wall(base, pane, chance); at += n * vec3(3.5, 0.0, 3.5) + vec3(0.0, .8, 0.0); } // a step out from the wall, or the house would stand in its own shadow
    else if (made == ${MADE.baja}) base *= .92;
    else if (made == ${MADE.glass}) base = vec3(.0203, .0529, .0723);
    else if (made >= ${MADE.cloth}) {
      vec2 uv = vMore.xy; if (made == ${MADE.cloth} && !gl_FrontFacing && uv.y < .75) { float k = uv.x * 8.0; uv.x = (floor(k) + 1.0 - fract(k)) / 8.0; } // numbers read the right way round from either side of a sail
      vec3 seen = texture(uPicture, uv).rgb; seen *= seen * (seen * .3053 + .6822) + .0125; // from the colors of a photo to amounts of light
      if (made == ${MADE.cloth}) base *= seen; else if (made == ${MADE.lawn}) base = lawn(seen, away, upright); else if (made == ${MADE.sign}) base = seen;
      else { upright = .45; base = seen * vec3(.95, 1.05, .82) * (.85 + .3 * texture(uNoise, vWorld.xz * .017).r); }
    }
    float lit = sunAt(at), sun = made == ${MADE.wall} || made == ${MADE.hills} || made == ${MADE.glass} ? lit : lit * shadowAt(vShade); vec3 c;
    if (made >= ${MADE.gloss} && made <= ${MADE.glass}) c = coated(base, n, see, sun, made == ${MADE.gloss} ? mix(.92, .1, sqrt(vPaint.a)) : made == ${MADE.baja} ? .3 : .06, made == ${MADE.gloss} ? .75 : made == ${MADE.baja} ? .7 : 1.1);
    else c = base * (SUNLIGHT * max(dot(n, SUN), 0.0) * sun + around(n));
    // Light off the water on low faces keeps hulls from going black underneath.
    if (made == ${MADE.gloss}) c += base * vec3(.13, .11, .10) * smoothstep(1.4, .0, vWorld.y);
    else if (made == ${MADE.gull}) c += base * (SKYLIGHT * .45 + SUNLIGHT * .07 * lit);
    else if (made == ${MADE.cloth}) c += base * SUNLIGHT * lit * .42 * vPaint.a * max(0.0, -dot(n, SUN)); // thin cloth glows when the sun is behind it
    c += base * SUNLIGHT * lit * upright * .34; // blades of grass stand upright, so they catch a low sun that the flat ground hardly feels
    if (pane > 0.0) { // Windows mirror the evening sky, each tilted a little differently, so some of them catch the sun. A few have a lamp on.
      vec3 tilted = normalize(n + vec3(chance - .67, fract(chance * 7.3) - .5, fract(chance * 13.7) - .5) * .05), back = reflect(see, tilted); back.y = abs(back.y);
      c = mix(c, clearSky(back) * (.12 + .88 * pow(1.0 - abs(dot(see, tilted)), 3.0)) + vec3(1.0, .62, .24) * pow(max(dot(back, SUN), 0.0), 260.0) * lit * 5.0 + vec3(.95, .58, .22) * step(.93, chance) * .55, pane * .9);
    }
    c = hazed(c, vWorld); color = vec4(uPass < .5 ? onScreen(c) : c, made == ${MADE.glass} ? .34 : 1.0);
  }`;
