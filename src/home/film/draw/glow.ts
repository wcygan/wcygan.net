/** The shader that spreads the light of bright things, as a lens does. */
import { STEP } from "./codes";
import { HEAD, KEPT } from "./light";

export { vertex } from "./finish";

export const fragment = /* glsl */ `${HEAD}
  ${KEPT} uniform int uStep; uniform sampler2D uSeen; uniform vec2 uDot; in vec2 vAt; out vec4 color;
  /** A single spark does not outshine what is around it, or the glow would flicker. */
  vec3 calm(vec2 o, inout float all) { vec3 c = opened(texture(uSeen, vAt + o * uDot).rgb); float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * .35); all += k; return c * k; }
  /** One of the smaller copies, without the squares that so few dots would show. */
  vec3 soft(float level) { vec2 d = uDot * exp2(level) * .5, e = vec2(d.x, -d.y); return opened(textureLod(uSeen, vAt + d, level).rgb) + opened(textureLod(uSeen, vAt - d, level).rgb) + opened(textureLod(uSeen, vAt + e, level).rgb) + opened(textureLod(uSeen, vAt - e, level).rgb); }
  void main() {
    float all = 0.0; vec3 c;
    if (uStep == ${STEP.shrink}) { c = calm(vec2(1.0), all) + calm(vec2(-1.0), all) + calm(vec2(1.0, -1.0), all) + calm(vec2(-1.0, 1.0), all); c /= all; }
    else c = (soft(0.0) * .9 + soft(1.0) + soft(2.0) + soft(3.0) * .9 + soft(4.0) * .7 + soft(5.0) * .5) * .05;
    color = vec4(kept(c), 1.0);
  }`;
