/**
 * The shader of trees: their pictures on upright cards, the few that are drawn whole, and the painting of those pictures at the start. What it leaves see-through
 * covers only some of the samples of a pixel. The lake mirrors only cards, and a moment after the start it gets a smaller shader for them, where MIRRORED is defined.
 */
import { AS, CELL, FRAME, KINDS, SIDES, STRIP } from "./codes";
import { AIR, AROUND, DISTANT, GUST, HEAD, KEPT } from "./light";

const { half: HALF, low: LOW, tall: TALL, tilt: TILT } = FRAME,
  WHAT = /* glsl */ `
  #ifdef MIRRORED
    const float uPass = 1.0; const int uAs = ${AS.card};
  #else
    uniform float uPass; uniform int uAs;
  #endif`;

export const vertex = /* glsl */ `${HEAD}
  // A corner: its place from -0.5 to 0.5 of the crown's width and 0 to 1 of its height, its place in the picture of leaves, and sunlight, skylight, tone, and 1 for leaves.
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec2 aUv; layout(location = 2) in vec4 aLight;
  // A tree: x, height of the ground, z, height; width, kind, tint, how much of it shows (2 and more: drawn whole); and the height at which the sun clears what stands sunward.
  layout(location = 3) in vec4 iPlace; layout(location = 4) in vec4 iShape; layout(location = 5) in float iClear;
  uniform vec4 uClip[4]; uniform vec3 uEye, uFrom; uniform float uTime; ${WHAT}
  ${GUST} ${AROUND}
  out vec3 vWorld, vSides, vTint, vSky; out vec2 vUv; out vec4 vLight;
  void main() {
    vUv = aUv; vLight = aLight; vSides = vTint = vWorld = vSky = vec3(0.0);
    if (uAs == ${AS.painting}) {
      float side = float(gl_InstanceID), a = (uFrom.x + side) / ${SIDES}.0 * 6.2831853; vec2 from = vec2(sin(a), cos(a)); float x = dot(aAt.xz, vec2(from.y, -from.x)), z = dot(aAt.xz, from) * uFrom.y;
      gl_Position = vec4((x / ${HALF} + side * 2.0 + 1.0) / ${STRIP}.0 - 1.0, (aAt.y * ${Math.cos(TILT).toFixed(4)} - z * ${Math.sin(TILT).toFixed(4)} - ${(LOW + TALL / 2).toFixed(3)}) / ${(TALL / 2).toFixed(3)}, -z * .8 - aAt.y * .1, 1.0); return;
    }
    vec3 k = aAt * vec3(iShape.x, iPlace.w, iShape.x), g = gustAt(iPlace.xz); float up = aAt.y, beat = uTime * 1.25 + iPlace.x * .13 + iPlace.z * .07;
    if (uAs == ${AS.card}) {
      vec2 to = normalize(uEye.xz - iPlace.xz); float turn = atan(to.x, to.y) / 6.2831853 * ${SIDES}.0, one = floor(turn + .5), off = turn - one; up = aAt.y * ${TALL.toFixed(2)} + ${LOW.toFixed(2)};
      k = vec3(to.y * aAt.x * ${HALF} * iShape.x, up * iPlace.w, -to.x * aAt.x * ${HALF} * iShape.x); vUv = vec2(aAt.x * .5 + .5, aAt.y + iShape.y);
      vSides = vec3(mod(one, ${SIDES}.0), mod(one + sign(off), ${SIDES}.0), uPass > .5 ? 0.0 : smoothstep(.34, .66, abs(off))); // the lake mirrors only the nearer one
    } else k += aLight.a * (.03 + .12 * min(g.z, 1.0)) * sin(vec3(5.1, 4.3, 4.7) * uTime * .8 + floor(aAt.yzx * 14.0) * 2.4 + iPlace.xzx);
    up = max(up, 0.0); k.xz += (vec2(.10, -.04) * (.6 + .5 * sin(beat)) + g.xy * (.8 + .3 * sin(beat * 2.7))) * up * up;
    vWorld = iPlace.xyz + k; vSky = around(normalize(vec3(uEye.x - iPlace.x, 0.0, uEye.z - iPlace.z)) * .9 + vec3(0.0, .43, 0.0)); vTint = vec3(iShape.z, mod(iShape.w, 2.0), iClear); vec4 w = vec4(vWorld, 1.0); gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w));
    if (uAs == ${AS.card} && uPass < .5 && iShape.w > 1.99) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); // drawn whole instead
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${KEPT} ${DISTANT} uniform sampler2D uPicture, uLeaves, uNoise; ${WHAT}
  in vec3 vWorld, vSides, vTint, vSky; in vec2 vUv; in vec4 vLight; out vec4 color;
  /** Coverage of a pixel at the edge of a leaf. */
  float edge(float a) { return clamp((a - .45) / max(fwidth(a), .02) + .5, 0.0, 1.0); }
  /** Color from sunlight, skylight and how light the leaf is; bark has none. The tint runs from bluish to golden green. */
  vec3 leafy(vec3 f, float lit) {
    vec3 leaf = mix(vec3(.020, .050, .013), vec3(.063, .140, .020), clamp((f.b - .22) / .78, 0.0, 1.0)) * mix(vec3(.72, .92, 1.10), vec3(1.42, 1.10, .74), vTint.x) * mix(.84, 1.16, fract(vTint.x * 7.3));
    // Among other trees little of the sky reaches the lower leaves. Those with the sun behind them glow, greener and brighter than any lit from the front.
    float deep = smoothstep(vTint.z + 4.0, vTint.z - 9.0, vWorld.y), toward = max(dot(normalize(vWorld - uEye), SUN), 0.0); vec3 sun = SUNLIGHT * f.r * lit, sky = vSky * (1.2 + 1.8 * f.g) * (1.0 - .24 * deep);
    return mix(vec3(.100, .082, .066), leaf, smoothstep(.06, .2, f.b)) * (sun * 2.3 + sky) + leaf * vec3(1.05, 1.40, .5) * sun * (.60 + 3.4 * toward * toward * toward);
  }
  void main() {
    vec3 f; float a;
    if (uAs == ${AS.card}) {
      vec2 at = vUv, px = fwidth(vUv) * ${CELL}.0, size = vec2(${SIDES}.0, ${KINDS}.0); float away = length(vWorld - uEye);
      // Leaves stir: the picture is pushed about by less than the size of a leaf.
      if (away < 500.0 && uPass < .5) at += (textureLod(uNoise, vWorld.xy * .21 + vWorld.z * .13 + uTime * vec2(.11, .07), max(log2(away * .037), 0.0)).rb - .5) * .026 * (1.0 - smoothstep(150.0, 500.0, away));
      vec2 gx = dFdx(at) / size, gy = dFdy(at) / size; vec4 seen = textureGrad(uPicture, vec2(vSides.x + at.x, at.y) / size, gx, gy);
      if (vSides.z > 0.0) seen = mix(seen, textureGrad(uPicture, vec2(vSides.y + at.x, at.y) / size, gx, gy), vSides.z); // most trees need only the nearer side
      a = seen.a * (1.0 + max(0.0, log2(max(px.x, px.y))) * .22); if (uPass < .5) a = edge(a) * vTint.y; else a = step(.45, a);
      f = seen.rgb / max(seen.a, .02); f.rg *= f.rg;
    } else {
      vec2 l = texture(uLeaves, vUv).rg, px = fwidth(vUv) * 1024.0; bool bark = vLight.a < .5; if (bark) l = vec2(1.0);
      float bright = .5 + .5 * l.r; f = vec3(vLight.rg * bright, bark ? 0.0 : .25 + .75 * clamp(vLight.b * .8 + l.r * .55 - .22, 0.0, 1.0));
      a = bark ? 1.0 : edge(l.g * (1.0 + max(0.0, log2(max(px.x, px.y))) * .3)); if (uAs == ${AS.whole}) a *= vTint.y;
    }
    if (a < .06) discard;
    if (uAs == ${AS.painting}) { a = sqrt(a); color = vec4(sqrt(f.rg), f.b, 1.0) * a; return; } // as much of it is left where it covers all of a pixel, so together they make up what it covers
    vec3 c = hazed(leafy(f, smoothstep(-1.5, 2.5, vWorld.y - vTint.z)), vWorld); color = vec4(kept(c), uPass < .5 ? a : distant(vWorld));
  }`;
