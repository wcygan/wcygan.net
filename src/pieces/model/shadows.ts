import { ShaderChunk, type Material } from "three";

/**
 * Shadows as a large lamp casts them: sharp where a part touches what it stands
 * on, and softer the further it is above. For `BasicShadowMap`, because the iOS
 * Simulator can't compare depths while it reads them.
 *
 * `light.shadow.radius` is how much wider a shadow gets on its way, as a part of
 * the shadow map for each part of the light's depth.
 */
const LAMP = /* glsl */ `
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  #define NEAR_BY(i, of, reach) textureLod(shadowMap, shadowCoord.xy + (reach) * sqrt((float(i) + 0.5) / float(of)) * vec2(cos(float(i) * 2.39996323 + turn), sin(float(i) * 2.39996323 + turn)), 0.0).r

  // How far above is what stands in the light?
  float above = 0.0;
  float found = 0.0;
  for (int i = 0; i < SHADOW_PROBES; i++) {
    float depth = NEAR_BY(i, SHADOW_PROBES, SHADOW_WIDEST);
    if (depth < shadowCoord.z) {
      above += shadowCoord.z - depth;
      found += 1.0;
    }
  }
  if (found > 0.0) {
    float reach = clamp(above / found * shadowRadius, 1.2 / shadowMapSize.x, SHADOW_WIDEST);
    float lit = 0.0;
    for (int i = 0; i < SHADOW_SAMPLES; i++)
      lit += step(shadowCoord.z, NEAR_BY(i, SHADOW_SAMPLES, reach));
    shadow = lit / float(SHADOW_SAMPLES);
  }`;
const CHUNK = ShaderChunk.shadowmap_pars_fragment.replace(
  /float depth = texture2D\( shadowMap, shadowCoord\.xy \)\.r;[\s\S]*?#endif/,
  LAMP,
);

type Shader = Parameters<Material["onBeforeCompile"]>[0];

/** Softens the shadows on a material. `widest` is a part of the shadow map. */
export function soften(
  shader: Shader,
  how: { widest: number; probes: number; samples: number },
) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <shadowmap_pars_fragment>",
    `#define SHADOW_WIDEST ${how.widest.toFixed(4)}
#define SHADOW_PROBES ${how.probes}
#define SHADOW_SAMPLES ${how.samples}
${CHUNK}`,
  );
}

/** Glass is clear where the reader looks straight through it, and not at its edges. */
export function seeThrough(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
outgoingLight = mix(outgoingLight, vec3(0.42, 0.41, 0.38), 0.55 * edge);
diffuseColor.a = mix(0.1, 0.62, edge);
#include <opaque_fragment>`,
  );
}

/** Lets the shadow on the page end before the canvas does. */
export function fadeAtEdge(shader: Shader, canvas: { value: unknown }) {
  shader.uniforms.canvas = canvas;
  shader.fragmentShader = shader.fragmentShader
    .replace("void main() {", "uniform vec3 canvas;\nvoid main() {")
    .replace(
      /}\s*$/,
      `  vec2 edge = min(gl_FragCoord.xy, canvas.xy - gl_FragCoord.xy) / canvas.z;
  gl_FragColor.a *= smoothstep(0.0, 28.0, min(edge.x, edge.y));
}`,
    );
}
