/** The shader of windshields and cabin windows, which are drawn over everything behind them. */
import { AIR, AROUND, CLIP, HEAD, KEPT, SHADE, SKYAT } from "./light";
import { COAT } from "./solid";

export const vertex = /* glsl */ `${HEAD}
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aFacing; layout(location = 4) in vec4 iX; layout(location = 5) in vec4 iY; layout(location = 6) in vec4 iZ;
  ${CLIP} out vec3 vWorld, vFacing;
  void main() {
    vec3 from = vec3(dot(iX.xyz, aAt) + (iX.w - uEye.x), dot(iY.xyz, aAt) + (iY.w - uEye.y), dot(iZ.xyz, aAt) + (iZ.w - uEye.z)); vWorld = from + uEye; gl_Position = clip(from);
    vec3 facing = aFacing.xyz / (iX.xyz * iX.xyz + iY.xyz * iY.xyz + iZ.xyz * iZ.xyz); vFacing = vec3(dot(iX.xyz, facing), dot(iY.xyz, facing), dot(iZ.xyz, facing));
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${KEPT} ${SKYAT} ${AROUND} ${COAT} in vec3 vWorld, vFacing; out vec4 color;
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vFacing : -vFacing);
    color = vec4(kept(hazed(coated(vec3(.0203, .0529, .0723), around(n), n, normalize(vWorld - uEye), sunAt(vWorld), .06, 1.1), vWorld)), 1.0) * .34;
  }`;
