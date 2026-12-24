import { CustomToneMapping, MeshPhysicalMaterial, ShaderChunk, type WebGLRenderer } from 'three';

// The two lowest settings, for weak devices. They are cheap without anybody having to know about it: pictures on
// surfaces are read the quick way, and the room's soft light and reflections are a few numbers (bar/surround.ts)
// instead of a blurred picture of it. On the lowest, surfaces also do without their second layers (varnish, nap,
// shimmer, grain), and the film look that the other settings get from a pass over the finished picture is worked out
// as each point is drawn.

export const plain = { on: false };

for (const layer of ['clearcoat', 'sheen', 'iridescence', 'anisotropy'] as const) {
  const own = Object.getOwnPropertyDescriptor(MeshPhysicalMaterial.prototype, layer);
  if (!own?.get) continue;
  const read = own.get;
  Object.defineProperty(MeshPhysicalMaterial.prototype, layer, {
    ...own,
    get(this: MeshPhysicalMaterial) {
      return plain.on ? 0 : read.call(this);
    },
  });
}

/**
 * The curve of film.ts: contrast round a low pivot, cool shadows, warm lights. It is worked out for every point, so
 * three's AgX is written out here without two of its costly powers: it leaves by a curve of 2.2 which the grade takes
 * off again. A square before the last matrix and a root after it stand in for them: the same for greys, only nearly
 * the same in strong colours (a few steps of 255).
 */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
  const mat3 inset = mat3( vec3( 0.856627, 0.137319, 0.111898 ), vec3( 0.095121, 0.761242, 0.076799 ), vec3( 0.048252, 0.101439, 0.811302 ) );
  const mat3 outset = mat3( vec3( 1.127101, -0.141330, -0.141330 ), vec3( -0.110607, 1.157824, -0.110607 ), vec3( -0.016494, -0.016494, 1.251936 ) );
  vec3 x = inset * ( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ) );
  x = clamp( ( log2( max( x, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
  x = max( outset * agxDefaultContrastApprox( x ), 0.0 );
  vec3 c = sqrt( clamp( LINEAR_REC2020_TO_LINEAR_SRGB * ( x * x ), 0.0, 1.0 ) );
  c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.16 );
  c = clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.40 ), 0.0, 1.0 );
  c *= mix( vec3( 0.93, 0.99, 1.05 ), vec3( 1.01, 1.0, 0.985 ), smoothstep( 0.02, 0.62, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
  return pow( c, vec3( 2.2 ) );
}`,
);

// Where there is soft light by numbers and no picture to reflect (only the two lowest settings draw like that: the
// shaders ask for themselves, so no other setting's are touched), the same numbers are the reflection and the sums
// behind a physical surface are cut short. Metals keep their colour.
const FEW_NUMBERS = 'defined( USE_LIGHT_PROBES ) && ! defined( USE_ENVMAP )';

/** Rewrites one piece of three's lighting. */
function shorten(chunk: 'lights_fragment_begin' | 'lights_physical_pars_fragment', at: RegExp, to: (found: string) => string) {
  if (!at.test(ShaderChunk[chunk])) throw new Error('three.js changed its lighting model: update plain.ts');
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(at, to);
}

ShaderChunk.lights_fragment_maps += `
#if defined( RE_IndirectSpecular ) && ${FEW_NUMBERS}
  radiance += getLightProbeIrradiance( lightProbe, reflect( - geometryViewDir, geometryNormal ) ) * RECIPROCAL_PI;
#endif
`;
// How much a surface of a given gloss throws back is not looked up in a table.
shorten('lights_fragment_begin', /material\.dfg = texture2D\( dfgLUT,[^;]*;/, (line) => `
#if ${FEW_NUMBERS}
  material.dfg = vec2( 0.95, 0.05 );
#else
  ${line}
#endif`);
// The room's soft light. Nap catches it in its own way, which is left as it was; everything else takes it simply.
shorten('lights_physical_pars_fragment', /void RE_IndirectDiffuse_Physical\([^{]*\{/, (head) => `${head}
#if ${FEW_NUMBERS} && ! defined( USE_SHEEN )
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * 0.96;
  return;
#endif`);
shorten('lights_physical_pars_fragment', /void RE_IndirectSpecular_Physical\([^{]*\{/, (head) => `${head}
#if ${FEW_NUMBERS}
  reflectedLight.indirectSpecular += radiance * material.specularColorBlended;
  return;
#endif`);

/**
 * Reads this canvas's pictures from one size of each, and straight on: several times less work a point. Only what asks
 * for the sharpest filtering there is (lettering read at a slant: the board and its wheel) keeps it.
 */
export function quickly(gl: WebGLRenderer) {
  const sharpest = gl.capabilities.getMaxAnisotropy();
  const c = gl.getContext();
  const whole = c.texParameteri.bind(c);
  c.texParameteri = (target, name, value) => whole(target, name, name === c.TEXTURE_MIN_FILTER && value === c.LINEAR_MIPMAP_LINEAR ? c.LINEAR_MIPMAP_NEAREST : value);
  const part = c.texParameterf.bind(c);
  // 0x84fe: TEXTURE_MAX_ANISOTROPY_EXT.
  c.texParameterf = (target, name, value) => part(target, name, name === 0x84fe && value < sharpest ? 1 : value);
}

/** For a canvas without passes of its own. */
export function printed(gl: WebGLRenderer) {
  gl.toneMapping = CustomToneMapping;
}
