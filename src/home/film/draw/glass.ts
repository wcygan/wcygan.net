/** The shader of windshields and cabin windows, which are drawn over everything behind them. */
import { AIR, AROUND, HEAD, KEPT, SHADE, SKYAT } from "./light";
import { COAT } from "./solid";

export const vertex = /* glsl */ `${HEAD}
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aFacing; layout(location = 4) in vec4 iX; layout(location = 5) in vec4 iY; layout(location = 6) in vec4 iZ;
  uniform vec4 uClip[4]; out vec3 vWorld, vFacing;
  void main() {
    vec4 p = vec4(aAt, 1.0); vWorld = vec3(dot(iX, p), dot(iY, p), dot(iZ, p)); vec4 w = vec4(vWorld, 1.0); gl_Position = vec4(dot(uClip[0], w), dot(uClip[1], w), dot(uClip[2], w), dot(uClip[3], w));
    vec3 facing = aFacing.xyz / (iX.xyz * iX.xyz + iY.xyz * iY.xyz + iZ.xyz * iZ.xyz); vFacing = vec3(dot(iX.xyz, facing), dot(iY.xyz, facing), dot(iZ.xyz, facing));
  }`;

export const fragment = /* glsl */ `${HEAD}
  ${AIR} ${SHADE} ${KEPT} ${SKYAT} ${AROUND} ${COAT} in vec3 vWorld, vFacing; out vec4 color;
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vFacing : -vFacing);
    color = vec4(kept(hazed(coated(vec3(.0203, .0529, .0723), around(n), n, normalize(vWorld - uEye), sunAt(vWorld), .06, 1.1), vWorld)), 1.0) * .34;
  }`;
