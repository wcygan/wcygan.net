/** The shader of the shadow picture, which only keeps how far everything solid is from the sun. */
import { MADE } from "./codes";
import { HEAD } from "./light";
import { POSED } from "./solid";

export const vertex = /* glsl */ `${HEAD}
  #define FINE
  ${POSED} uniform vec4 uClip[4];
  void main() {
    vec3 at = aAt, facing = aFacing.xyz; if (floor(aFacing.w * 127.0 + .5) == ${MADE.person}.0) posed(at, facing);
    vec4 p = vec4(at, 1.0); p = vec4(dot(iX, p), dot(iY, p), dot(iZ, p), 1.0); gl_Position = vec4(dot(uClip[0], p), dot(uClip[1], p), dot(uClip[2], p), dot(uClip[3], p));
  }`;

export const fragment = /* glsl */ `${HEAD} void main() {}`;
