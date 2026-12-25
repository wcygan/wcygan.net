import { ShaderChunk, type Material } from "three";

/**
 * Soft shadows that work on every graphics chip, for `BasicShadowMap`.
 *
 * Three.js softens shadows with a depth-comparing texture lookup. Where that is
 * unsupported, as in the iOS Simulator, everything comes out in shadow. This
 * reads the depths plainly and compares them itself. It is patched into each
 * material rather than `ShaderChunk`, which the article scenes share.
 */
const SOFT_COMPARISON = /* glsl */ `
  vec2 reach = SHADOW_REACH / shadowMapSize;
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float lit = 0.0;
  for (int i = 15; i >= 0; i--) {
    float angle = float(i) * 2.39996323 + turn;
    vec2 at = shadowCoord.xy + vec2(cos(angle), sin(angle)) * sqrt((float(i) + 0.5) / 16.0) * reach;
    lit += step(shadowCoord.z, textureLod(shadowMap, at, 0.0).r);
    // The four outermost agree nearly everywhere. Only edges need the rest.
    if (i == 12 && (lit == 0.0 || lit == 4.0)) {
      lit *= 4.0;
      break;
    }
  }
  shadow = lit / 16.0;`;

export const SOFT_SHADOW_CHUNK = ShaderChunk.shadowmap_pars_fragment.replace(
  /float depth = texture2D\( shadowMap, shadowCoord\.xy \)\.r;[\s\S]*?#endif/,
  SOFT_COMPARISON,
);

type Shader = Parameters<Material["onBeforeCompile"]>[0];

/** Blurs the shadows a material receives. `reach` is in shadow-map pixels. */
export function softenShadows(shader: Shader, reach: number) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <shadowmap_pars_fragment>",
    `#define SHADOW_REACH ${reach.toFixed(1)}\n${SOFT_SHADOW_CHUNK}`,
  );
}
