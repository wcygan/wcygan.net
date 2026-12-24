/** The shader that turns the finished picture into what a screen shows: a lens's soft glow around bright things, rays from a low sun, and the colors and contrast of film. */
import { GRAIN, HEAD, KEPT } from "./light";

export const vertex = /* glsl */ `${HEAD}
  out vec2 vAt; void main() { vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0); }`;

export const fragment = /* glsl */ `${HEAD}
  uniform float uTime; ${KEPT} ${GRAIN} uniform sampler2D uSeen, uGlow; uniform vec2 uDot, uGrade; uniform vec4 uGlare; uniform float uGlowing; in vec2 vAt; out vec4 color; // uGrade: width by height, and how much to sharpen. uGlare: where the sun is, how strong its glow is, and how bright to show everything
  /** What a low sun spreads across a lens, over everything in the picture. */
  vec3 glare() {
    vec2 d = (vAt * 2.0 - 1.0 - uGlare.xy) * vec2(uGrade.x, 1.0); float r = length(d), a = atan(d.y, d.x), rays = .5 + .5 * sin(a * 7.0 + 1.3) * sin(a * 11.0);
    return (vec3(1.0, .80, .48) * exp(-r * 13.0) * .9 + vec3(1.0, .60, .26) * exp(-r * 3.2) * (.26 + .06 * rays) + vec3(1.0, .50, .22) * exp(-r * .9) * .07) * uGlare.z;
  }
  vec3 seen(vec2 o) { return texture(uSeen, vAt + o * uDot).rgb; }
  /** From light to the colors of film: deep shade, a long soft shoulder, and highlights that turn from orange to yellow to white (Stephen Hill's fit of ACES). */
  vec3 film(vec3 c) {
    c = vec3(dot(c, vec3(.59719, .35458, .04823)), dot(c, vec3(.07600, .90834, .01566)), dot(c, vec3(.02840, .13383, .83777))); c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
    return clamp(vec3(dot(c, vec3(1.60475, -.53108, -.07367)), dot(c, vec3(-.10208, 1.10813, -.00605)), dot(c, vec3(-.00327, -.07276, 1.07602))), 0.0, 1.0);
  }
  void main() {
    vec3 k = seen(vec2(0.0));
    if (uGrade.y > 0.0) { // The picture has fewer dots than the screen, so its edges get back some of what that takes away.
      vec3 a = seen(vec2(0.0, -1.0)), b = seen(vec2(-1.0, 0.0)), d = seen(vec2(1.0, 0.0)), e = seen(vec2(0.0, 1.0)); k = clamp(k + (k * 4.0 - a - b - d - e) * uGrade.y, min(k, min(min(a, b), min(d, e))), max(k, max(max(a, b), max(d, e))));
    }
    vec3 c = mix(opened(k), opened(texture(uGlow, vAt).rgb), uGlowing); if (uGlare.z > .004) c += glare();
    vec2 q = vAt - .5; c = film(c * uGlare.w * (1.0 - .42 * dot(q, q))); c = mix(c * 12.92, pow(c, vec3(.41666)) * 1.055 - .055, step(.0031308, c));
    // Shade leans to blue and light to gold, as in prints of film.
    float l = dot(c, vec3(.2126, .7152, .0722)); c += vec3(-.012, .001, .020) * (1.0 - l) * (1.0 - l) * smoothstep(0.0, .12, l) + vec3(.016, .006, -.018) * l * l;
    color = vec4(c + grain(), 1.0);
  }`;
