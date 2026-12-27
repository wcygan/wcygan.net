/** The shader of the shadow picture, which only keeps how far everything solid is from the sun. */
import { MADE } from "./codes";
import { CLIP, HEAD } from "./light";
import { POSED } from "./solid";

export const vertex = /* glsl */ `${HEAD}
  #define FINE
  ${POSED} ${CLIP}
  void main() {
    vec3 at = aAt, facing = aFacing.xyz; if (floor(aFacing.w * 127.0 + .5) == ${MADE.person}.0) posed(at, facing);
    gl_Position = clip(vec3(dot(iX.xyz, at) + (iX.w - uEye.x), dot(iY.xyz, at) + (iY.w - uEye.y), dot(iZ.xyz, at) + (iZ.w - uEye.z)));
  }`;

export const fragment = /* glsl */ `${HEAD} void main() {}`;
