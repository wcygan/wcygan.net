/**
 * The shader of everything solid: land, houses, piers, boats, people, cloth and birds, on the screen and in the lake's mirror. The first picture has a simpler
 * version, which phones prepare in half the time: without shadows, varnish and the light off the water, and nobody bends an arm or beats a wing. From high above
 * nobody can tell. The one with everything, where FINE is defined, follows a moment later.
 */
import { MADE, PART, WORN, ZONE } from "./codes";
import {
  AIR,
  AROUND,
  DISTANT,
  GRAIN,
  HEAD,
  KEPT,
  SHADE,
  SHADOW,
  SKYAT,
} from "./light";

/** Each copy: three rows that place it, the joints of people or a gull's wings, and what people wear. The color of a thing is in iSkin. */
const COPY = /* glsl */ `
  layout(location = 4) in vec4 iX; layout(location = 5) in vec4 iY; layout(location = 6) in vec4 iZ; layout(location = 7) in vec4 iA; layout(location = 8) in vec4 iB; layout(location = 9) in vec4 iC;
  layout(location = 10) in vec4 iSkin; layout(location = 11) in vec4 iTop; layout(location = 12) in vec4 iBottom; layout(location = 13) in vec4 iHair;`;
/** Dresses people and bends them at their joints. Their paint holds what may cover a corner (ZONE), what carries it along (PART), how much of the sky it sees, and how much of its joint's turn it follows. */
export const POSED = /* glsl */ `
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aFacing; layout(location = 2) in vec4 aPaint; layout(location = 3) in vec2 aMore;${COPY}
  // A matrix would read better in the next two, but Safari takes much longer to prepare a shader that has any.
  vec2 turned(vec2 p, float a) { return p * cos(a) + vec2(-p.y, p.x) * sin(a); }
  /** Turns a point and a direction forward or back at a joint this high. */
  void bend(inout vec3 at, inout vec3 facing, float high, float a) { vec2 o = vec2(high, 0.0); at.yz = turned(at.yz - o, a) + o; facing.yz = turned(facing.yz, a); }
  /** Returns all that the person has on. */
  int posed(inout vec3 at, inout vec3 facing) {
    ivec4 k = ivec4(vec4(iSkin.a, iTop.a, iBottom.a, iHair.a) * 255.0 + .5); int worn = k.x | k.y << 8 | k.z << 16 | k.w << 24, part = int(aPaint.g * 255.0 + .5);
    if (part >= ${PART.skirt} && (worn >> (part + ${WORN.part}) & 1) == 0) { at = vec3(0.0, -99.0, 0.0); return worn; }
    #ifdef FINE
    // Cloth stands off the skin, and a woman's body has other measurements.
    at += facing * ((worn < 0 ? aMore.x : 0.0) + ((worn >> int(aPaint.r * 255.0 + .5) & 1) == 1 ? aMore.y : 0.0));
    float w = aPaint.a; bool arm = part == ${PART.armL} || part == ${PART.armR}, leg = part == ${PART.legL} || part == ${PART.legR}, skirt = part == ${PART.skirt}, left = (part & 1) == 0, head = part == ${PART.head} || part >= ${PART.hair};
    vec4 j = left ? iA : iB; vec2 l = left ? iC.xy : iC.zw; float side = left ? -1.0 : 1.0;
    if (skirt) at.xz *= 1.0 - vec2(.2, .4) * w * max(sin((iC.x + iC.z) * .5), 0.0); // it lies down on the legs of whoever sits
    if (arm || leg) bend(at, facing, arm ? 1.14 : .48, (arm ? j.z : -l.y) * w); // elbows and knees
    if (arm) { vec2 o = vec2(side * .19, 1.42); at.xy = turned(at.xy - o, side * j.y) + o; facing.xy = turned(facing.xy, side * j.y); }
    if (head) { at.xz = turned(at.xz, -iB.w * w); facing.xz = turned(facing.xz, -iB.w * w); }
    if (arm || leg || skirt) bend(at, facing, arm ? 1.42 : skirt ? .95 : .92, arm ? j.x : skirt ? (iC.x + iC.z) * .5 * w : l.x);
    if (!leg && !skirt) bend(at, facing, .95, -iA.w * (arm || head ? 1.0 : w));
    #endif
    return worn;
  }`;

export const vertex = /* glsl */ `${HEAD}
  ${POSED}
  uniform vec4 uClip[4], uSunward[3], uBox; uniform float uPass, uEdge;
  out vec3 vWorld, vFacing, vMore, vShade; out vec4 vPaint;
  /** The color of a corner of a person, and how much it shines: skin and hair a little, cloth hardly, and glasses like glass. vMore tells how much of the sky it sees, and 1 for skin, or the place among the stripes of a shirt. */
  void dressed(int worn) {
    int zone = int(aPaint.r * 255.0 + .5), hat = worn >> ${WORN.hat} & 3, vest = worn >> ${WORN.vest} & 3; bool on = (worn >> zone & 1) == 1;
    vPaint = vec4(iSkin.rgb, .26); vMore.xy = vec2(aPaint.b, zone < ${ZONE.hair} && !on || zone == ${ZONE.lips} ? 1.0 : zone < ${ZONE.hip} && (worn >> ${WORN.stripes} & 1) == 1 ? 2.0 + aAt.y * 15.0 : 0.0);
    if (zone < ${ZONE.hair}) { if (on) vPaint = vec4(zone < ${ZONE.hip} ? iTop.rgb : zone < ${ZONE.foot} ? iBottom.rgb : vec3(.86, .85, .82), .0); }
    else if (zone == ${ZONE.hat} || zone == ${ZONE.crown} && on) vPaint = vec4(hat < 1 ? vec3(.96) : hat < 2 ? vec3(.13, .2, .33) : hat < 3 ? vec3(.87, .77, .53) : vec3(.8, .2, .18), .0);
    else if (zone < ${ZONE.hat}) vPaint = vec4(iHair.rgb, .2);
    else if (zone == ${ZONE.vest}) vPaint = vec4(vest < 1 ? vec3(.86, .17, .13) : vest < 2 ? vec3(.12, .36, .78) : vest < 3 ? vec3(.72, .88, .16) : vec3(.98, .5, .1), .08);
    else if (zone == ${ZONE.dark}) vPaint = vec4(vec3(.05), .9); else vPaint = vec4(iSkin.rgb * vec3(.9, .62, .6), .4);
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
    if (made == ${MADE.person}.0) dressed(posed(at, facing));
    #ifdef FINE
    else if (made == ${MADE.gull}.0) gull(at);
    #endif
    else if (made == ${MADE.gloss}.0) { if (aPaint.a > .501) vPaint.rgb *= iSkin.rgb; vPaint.a = fract(aPaint.a * 255.0 / 128.0) * 1.0079; } // the high bit marks parts that take the copy's color, the rest is gloss
    vec4 p = vec4(at, 1.0); vWorld = vec3(dot(iX, p), dot(iY, p), dot(iZ, p));
    facing /= iX.xyz * iX.xyz + iY.xyz * iY.xyz + iZ.xyz * iZ.xyz; vFacing = normalize(vec3(dot(iX.xyz, facing), dot(iY.xyz, facing), dot(iZ.xyz, facing)));
    if (made == ${MADE.lawn}.0 || made == ${MADE.hills}.0) vMore.xy = vec2(0.0, 1.0) + vec2(1.0, -1.0) * (vWorld.xz - uBox.xy) / uBox.zw;
    if (uPass > .5 && vWorld.y < 0.0) vWorld.y *= .01; // the lake doesn't mirror what is in it
    vec4 w = vec4(vWorld, 1.0), s = vec4(vWorld + vFacing * uEdge, 1.0); vShade = vec3(dot(uSunward[0], s), dot(uSunward[1], s), dot(uSunward[2], s));
    gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w));
    if (made == ${MADE.cloth}.0 && aPaint.a < .01 && uPass > .5) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); // ropes are too thin for the small picture of what the lake mirrors
  }`;

/** A clear coat over any color. `round` is the light from all around. */
export const COAT = /* glsl */ `
  /** What polished things mirror: the sky with its clouds, and below the horizon the lake, which mirrors the sky in turn the flatter one looks at it. */
  vec3 mirrored(vec3 r, float rough) {
    float wide = .015 + .55 * rough, low = 1.0 - min(abs(r.y), 1.0), once = low * low; vec3 sky = skyAt(normalize(vec3(r.x, abs(r.y) + .02, r.z)), min(rough * 9.0, 6.0));
    return mix(mix(vec3(.022, .072, .080), sky, .05 + .60 * once * once * low), sky, smoothstep(-wide, wide, r.y));
  }
  /** Varnish, paint and glass: a matte color under a clear coat that mirrors the sun and the sky, as in physically based rendering (GGX). */
  vec3 coated(vec3 base, vec3 round, vec3 n, vec3 see, float sun, float rough, float mirror) {
    vec3 turn = max(abs(dFdx(n)), abs(dFdy(n))), h = normalize(SUN - see); rough = min(max(rough, .0525) + max(max(turn.x, turn.y), turn.z), 1.0);
    float nv = clamp(-dot(n, see), 0.0, 1.0), nl = clamp(dot(n, SUN), 0.0, 1.0), nh = clamp(dot(n, h), 0.0, 1.0), vh = clamp(-dot(see, h), 0.0, 1.0), a = rough * rough; a *= a;
    vec4 k = rough * vec4(-1.0, -.0275, -.572, .022) + vec4(1.0, .0425, 1.04, -.04); vec2 f = vec2(-1.04, 1.04) * (min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y) + k.zw;
    float lost = 1.0 - f.x - f.y, once = .04 * f.x + f.y, often = once * .0857 / (1.0 - lost * .0857) * lost, d = nh * nh * (a - 1.0) + 1.0, graze = exp2((-5.55473 * vh - 6.98316) * vh), F = .04 + .96 * graze;
    float spark = F * a / (d * d) * .5 / max(nl * sqrt(a + (1.0 - a) * nv * nv) + nv * sqrt(a + (1.0 - a) * nl * nl), 1e-6) * (1.0 + .04 * (1.0 / (f.x + f.y) - 1.0));
    vec3 all = round * mirror, r = normalize(mix(reflect(see, n), n, rough * rough * rough * rough));
    return base * (SUNLIGHT * nl * sun * (1.0 - F) + (round + all) * (1.0 - once - often)) + SUNLIGHT * nl * sun * spark + mirrored(r, rough) * mirror * once + all * often;
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${SHADOW} ${KEPT} ${GRAIN} ${DISTANT} ${SKYAT} ${AROUND} ${COAT}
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
  /** The lake throws the low sun back up onto hulls, in a web of light that never rests. */
  float web(vec3 at) { vec2 p = (at.xz + SUNWAY * at.y * 2.6) * .3; float a = textureLod(uNoise, p + uTime * vec2(.031, .017), 3.0).r, b = textureLod(uNoise, p.yx * 1.37 - uTime * vec2(.023, .029), 3.0).r, w = 1.0 - min(abs(a - b) * 3.0, 1.0); w *= w; return w * w * .7 + w * .12; }
  void main() {
    int made = int(vMore.z + .5); vec3 n = normalize(vFacing), at = vWorld, see = at - uEye, base = pow(vPaint.rgb, vec3(2.2)); float away = length(see), upright = 0.0, pane = 0.0, chance = 0.0; see /= away; if (!gl_FrontFacing) n = -n;
    if (made == ${MADE.boards}) base = boards(base);
    else if (made == ${MADE.wall}) { base = wall(base, pane, chance); at += n * vec3(3.5, 0.0, 3.5) + vec3(0.0, .8, 0.0); } // a step out from the wall, or the house would stand in its own shadow
    else if (made == ${MADE.baja}) base *= .92;
    else if (made >= ${MADE.cloth}) {
      vec2 uv = vMore.xy; if (made == ${MADE.cloth} && !gl_FrontFacing && uv.y < .75) { float k = uv.x * 8.0; uv.x = (floor(k) + 1.0 - fract(k)) / 8.0; } // numbers read the right way round from either side of a sail
      vec3 seen = texture(uPicture, uv).rgb; seen *= seen * (seen * .3053 + .6822) + .0125; // from the colors of a photo to amounts of light
      if (made == ${MADE.cloth}) base *= seen; else if (made == ${MADE.lawn}) base = lawn(seen, away, upright); else if (made == ${MADE.sign}) base = seen;
      else { upright = 1.2; base = seen * vec3(1.15, 1.45, .80) * (.85 + .3 * texture(uNoise, vWorld.xz * .017).r); }
    }
    float lit = sunAt(at), sun = lit; vec3 c, round = around(n);
    #ifdef FINE
    if (made != ${MADE.wall} && made != ${MADE.hills}) sun *= shadowAt(vShade);
    // Light off the water on low faces keeps hulls from going black underneath.
    bool person = made == ${MADE.person}; float open = person ? vMore.x : made == ${MADE.gloss} ? 1.0 - vMore.x : 1.0; round *= open; // how much of the sky it sees
    if (person && vMore.y > 1.5) { float f = abs(fract(vMore.y) - .5), w = fwidth(vMore.y); base = mix(base, base.g > .4 ? vec3(.02, .05, .14) : vec3(.86), smoothstep(.33 - w, .33 + w, f) * smoothstep(1.2, .5, w)); }
    if (person || made == ${MADE.gloss} || made == ${MADE.baja}) c = coated(base, round, n, see, sun, made == ${MADE.baja} ? .3 : mix(.92, .1, sqrt(vPaint.a)), .75 * open) + base * open * (vec3(.10, .10, .10) * smoothstep(1.4, .0, vWorld.y) + SUNLIGHT * (.06 + 1.5 * web(vWorld)) * max(dot(n, vec3(SUN.x, -SUN.y, SUN.z)), 0.0) * exp(-max(vWorld.y, 0.0) * 1.4) * lit * .55);
    else
    #endif
    c = base * (SUNLIGHT * max(dot(n, SUN), 0.0) * sun + round);
    #ifdef FINE
    if (person && vMore.y == 1.0) { float l = dot(n, SUN); c += base * SUNLIGHT * vec3(.30, .10, .06) * lit * smoothstep(-.45, .05, l) * smoothstep(.6, .0, l); } // light goes a little way through skin, so its shade begins softly
    #endif
    if (made == ${MADE.gull}) c += base * (SKYLIGHT * .45 + SUNLIGHT * .07 * lit);
    else if (made == ${MADE.cloth}) c += base * SUNLIGHT * lit * .42 * vPaint.a * max(0.0, -dot(n, SUN)); // thin cloth glows when the sun is behind it
    c += base * SUNLIGHT * lit * upright * .34; // blades of grass stand upright, so they catch a low sun that the flat ground hardly feels
    if (pane > 0.0) { // Windows mirror the evening sky, each tilted a little differently, so some of them catch the sun. A few have a lamp on.
      vec3 tilted = normalize(n + vec3(chance - .67, fract(chance * 7.3) - .5, fract(chance * 13.7) - .5) * .05), back = reflect(see, tilted); back.y = abs(back.y);
      c = mix(c, skyAt(back, 1.0) * (.12 + .88 * pow(1.0 - abs(dot(see, tilted)), 3.0)) + vec3(1.0, .62, .24) * pow(max(dot(back, SUN), 0.0), 260.0) * lit * 5.0 + vec3(.95, .58, .22) * step(.93, chance) * .55, pane * .9);
    }
    c = hazed(c, vWorld); color = vec4(kept(c) + grain(), uPass > .5 ? distant(vWorld) : 1.0);
  }`;
