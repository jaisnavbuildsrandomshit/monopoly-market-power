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

/** Gold the way a comic prints it: its own colour, a dark band underneath and a white one where the light sits. */
const METAL = /* glsl */ `
#ifdef STANDARD
if ( metalnessFactor > 0.4 ) {
  vec3 mpN = inverseTransformDirection( normal, viewMatrix );
  vec3 mpV = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
  float mpY = reflect( - mpV, mpN ).y;
  float mpLo = 1.0 - smoothstep( -0.30, -0.24, mpY );
  float mpHi = smoothstep( 0.62, 0.68, mpY ) * ( 1.0 - smoothstep( 0.86, 0.92, mpY ) );
  reflectedLight.directDiffuse *= mix( vec3( 1.0 ), vec3( 0.55, 0.42, 0.46 ), mpLo );
  reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, vec3( 0.9, 0.86, 0.72 ), mpHi * 0.6 );
}
#endif
`;

function swap(chunk: 'lights_physical_pars_fragment' | 'lights_physical_fragment', from: string, to: string) {
  const src = ShaderChunk[chunk];
  if (!src.includes(from)) throw new Error('three.js changed its lighting model: update ink/cel.ts');
  ShaderChunk[chunk] = src.replace(from, to);
}

if (!ShaderChunk.lights_physical_pars_fragment.includes('MP_CEL')) {
  swap('lights_physical_pars_fragment', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = mpCel( dot( geometryNormal, directLight.direction ) );');
  swap('lights_physical_pars_fragment', 'clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );', 'clearcoatSpecularDirect += ccIrradiance * mpGlint( BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ) );');
  swap('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;', 'reflectedLight.directSpecular += irradiance * mpGlint( specularBRDF );');
  // There is nothing round the table for metal to mirror, so it keeps its paint.
  swap('lights_physical_fragment', 'material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );', 'material.diffuseContribution = diffuseColor.rgb;');
  ShaderChunk.lights_fragment_end += METAL;
  ShaderChunk.lights_physical_pars_fragment = CEL + ShaderChunk.lights_physical_pars_fragment;
}
