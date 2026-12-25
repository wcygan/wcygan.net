/** The shader of spray, which flies in front of everything. */
import { AIR, HEAD, KEPT, SHADE } from "./light";

export const vertex = /* glsl */ `${HEAD}
  // A puff as it was thrown: its place, the way it flies; the time, how long it lives, its size and what makes it look unlike others. The rest follows from that.
  layout(location = 0) in vec3 aA; layout(location = 1) in vec3 aB; layout(location = 2) in vec4 aC;
  uniform vec4 uClip[4], uScreen; uniform vec3 uEye; uniform float uTime; out vec3 vMore; out vec4 vA; out float vB;
  vec4 seen(vec3 at) { vec4 w = vec4(at, 1.0); return vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w)); }
  void main() {
    const float FALL = 6.5, LOW = .03; float age = uTime - aC.x, lands = (aB.y + sqrt(aB.y * aB.y + 2.0 * FALL * max(aA.y - LOW, 0.0))) / FALL, left = aC.y - 1.15 * age - 7.0 * max(age - lands, 0.0); // gone soon after it falls back in
    if (left <= 0.0) { gl_Position = vec4(0.0); return; }
    vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1); vec3 place = aA + aB * age, fly = vec3(aB.x, aB.y - FALL * age, aB.z); place.y = max(place.y - FALL * .5 * age * age, LOW); vMore = place; vA = vec4(corner, left, aC.z); vB = aC.w;
    vec3 at = uEye + (place - uEye) * (1.0 - min(.5, .45 / distance(place, uEye))); vec4 to = seen(at + fly * .05); gl_Position = seen(at); // a little nearer than it is, so hulls do not slice it
    // Drawn out along the way it flies across the screen.
    vec2 wide = vec2(uScreen.z, 1.0), flies = (to.xy / max(to.w, .1) - gl_Position.xy / max(gl_Position.w, .1)) * wide * gl_Position.w / uScreen.w, way = flies / max(length(flies), .001);
    vec2 size = max(aC.z * (1.30 - left * .80) * uScreen.w * vec2(1.0 + min(length(flies) * 1.6, 1.0), 1.0), 2.4 * uScreen.y * gl_Position.w), k = (corner - .5) * size; gl_Position.xy += (way * k.x + vec2(-way.y, way.x) * k.y) / wide;
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${KEPT} in vec3 vMore; in vec4 vA; in float vB; out vec4 color;
  /** A puff of spray: mist that opens into drops as it flies. With the sun behind it, it lights up. */
  void main() {
    vec2 p = vA.xy - .5; float left = vA.z, far = length(p), n = texture(uNoise, vA.xy * vec2(.55, .9) + vB).r, fine = texture(uNoise, vA.xy * vec2(1.7, 2.9) + vB * 3.0).b, body = smoothstep(.5, .06, far + (n - .5) * .34);
    float drops = smoothstep(.72 - left * .34, .86 - left * .24, fine * .62 + n * .38 + .12), toward = max(dot(normalize(vMore - uEye), SUN), 0.0); toward *= toward * toward;
    vec3 light = SKYLIGHT * 1.15 + SUNLIGHT * (.42 + 1.1 * toward) * sunAt(vMore); color = vec4(kept(vec3(.90, .93, .95) * light), 1.0) * (body * smoothstep(0.0, .3, left) * (drops * .62 + .13 * left));
  }`;
