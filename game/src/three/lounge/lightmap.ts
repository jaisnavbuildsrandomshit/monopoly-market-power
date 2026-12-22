import { Color, ShaderChunk, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';

// Baked light for the hall. Two lightmaps share one second UV set: A holds the warm lights (chandeliers,
// sconces, bar, lamps, dome) and B the coloured ones (neon signs, slot screens). Both are lighting only,
// without surface colour. One small patch combines them every frame as `A × warm + B × neon`, and leaves
// the environment map's diffuse part out (its reflections stay), so the room's own light is not counted twice.

/** Shared by every lightmapped material: set once per frame by the hall. Colours already include the scale factor and pi. */
export const lmUniforms = {
  uLmWarm: { value: new Color(1, 1, 1) },
  uLmNeon: { value: new Color(1, 1, 1) },
  uLmNeonMap: { value: null as Texture | null },
};

const MAPS = ShaderChunk.lights_fragment_maps;
const SPLIT = '#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )';
const [, specularPart] = MAPS.split(SPLIT);
const LIGHTS_MAPS = `
#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		irradiance += texture2D( lightMap, vLightMapUv ).rgb * uLmWarm + texture2D( uLmNeonMap, vLightMapUv ).rgb * uLmNeon;
	#endif
#endif
${SPLIT}${specularPart}`;

// The hemisphere light would add a flat glow on top of the bake: leave it out for lightmapped surfaces.
const LIGHTS_BEGIN = ShaderChunk.lights_fragment_begin.replace(/irradiance \+= getHemisphereLightIrradiance\([^;]*\);/, '');

function patch(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.uLmWarm = lmUniforms.uLmWarm;
  shader.uniforms.uLmNeon = lmUniforms.uLmNeon;
  shader.uniforms.uLmNeonMap = lmUniforms.uLmNeonMap;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uLmWarm;\nuniform vec3 uLmNeon;\nuniform sampler2D uLmNeonMap;')
    .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
    .replace('#include <lights_fragment_maps>', LIGHTS_MAPS);
}

/** Make a material take the baked light: warm map as its lightMap (second UV set), neon map through the shared uniform. */
export function useBakedLight(m: Material & { lightMap?: Texture | null; lightMapIntensity?: number }, warm: Texture) {
  m.lightMap = warm;
  m.lightMapIntensity = 1;
  m.onBeforeCompile = patch;
  m.customProgramCacheKey = () => 'baked-light-v1';
  m.needsUpdate = true;
}
