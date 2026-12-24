import { ShaderChunk } from 'three';

// The drawing style. Everything in the game is lit like a printed comic: light falls in a few flat tones, and
// where two tones meet the darker one breaks up into the dots of a printer's screen. This file changes that in
// one place, in the engine's own lighting code, so every ordinary material on the table follows without knowing.
//
// Import it before anything is drawn (every scene does).

const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
/** Distance between two dots of the printer's screen, in pixels. */
export const DOT = 4.4 * Math.max(1, dpr * 0.9);

export const CEL = /* glsl */ `
#ifndef MP_CEL
#define MP_CEL
/** The printer's screen, turned 45 degrees: 1 in the middle of a dot, 0 between them. */
float mpScreen() {
  vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy * ${((Math.PI * 2) / DOT).toFixed(4)};
  return 0.5 + 0.25 * (cos(p.x) + cos(p.y));
}
/** 0 below \`at\`, 1 above it. Across \`band\` the lighter tone starts as dots that grow until they join. */
float mpTone(float x, float at, float band) {
  float soft = 0.5 * fwidth(x) + band * 0.22 + 0.002;
  return smoothstep(-soft, soft, x - at + (mpScreen() - 0.5) * band);
}
/** Three flat tones of light. */
float mpCel(float ndl) {
  return 0.58 * mpTone(ndl, 0.07, 0.12) + 0.42 * mpTone(ndl, 0.50, 0.16);
}
/** A highlight is a shape with an edge, not a glow. */
vec3 mpGlint(vec3 s) {
  float m = max(s.r, max(s.g, s.b));
  if (m < 1e-4) return vec3(0.0);
  float soft = fwidth(m) * 0.7 + 0.015;
  float k = 0.10 * smoothstep(0.09 - soft, 0.09 + soft, m) + 0.42 * smoothstep(0.42 - soft, 0.42 + soft, m);
  return s / m * k;
}
#endif
`;

function swap(chunk: 'lights_physical_pars_fragment', from: string, to: string) {
  const src = ShaderChunk[chunk];
  if (!src.includes(from)) throw new Error('three.js changed its lighting model: update ink/cel.ts');
  ShaderChunk[chunk] = src.replace(from, to);
}

if (!ShaderChunk.lights_physical_pars_fragment.includes('MP_CEL')) {
  swap('lights_physical_pars_fragment', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = mpCel( dot( geometryNormal, directLight.direction ) );');
  swap('lights_physical_pars_fragment', 'clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );', 'clearcoatSpecularDirect += ccIrradiance * mpGlint( BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ) );');
  swap('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;', 'reflectedLight.directSpecular += irradiance * mpGlint( specularBRDF );');
  ShaderChunk.lights_physical_pars_fragment = CEL + ShaderChunk.lights_physical_pars_fragment;
}
