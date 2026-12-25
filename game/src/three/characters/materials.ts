import { Color, DoubleSide, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, type Object3D, ShaderChunk, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { plain } from '../plain';
import { PACKED_NORMAL, PACKED_ROUGH } from '../bar/scan';
import { weave, type Weave } from './weave';

// Surfaces for the people at the table: physically based and lit by the lamp over the table and by the room's own
// traced light, but clean, the way an animated film does it: smooth tones, broad highlights, no scanned grime.
//
//   skin    light goes a little way in and comes back red; soft oil from the painted maps
//   hair    solid locks with shallow grooves and a highlight that runs across them
//   eyes    a wet, clear dome over a big iris, and a glint that never leaves it
//   cloth   weaves so fine they only soften the light, dyed; velvet glows at its edges, satin and leather carry the room
//
// All of them share a dithered fade and a clipping plane (a hat hides the hair above its brim).

/** Values shared by every material of one character. */
export interface Shared {
  /** 0 invisible … 1 solid (screen-door dither, so no sorting is needed). */
  uFade: { value: number };
  /** A plane in the bind pose; hair on its positive side is hidden. A zero normal is off. */
  uCover: { value: Vector4 };
  /** For the viewer's own arms: whatever lies this near (w) to either shoulder (xyz, x ≥ 0) is not drawn. */
  uCut: { value: Vector4 };
  /** The crease of the lap in the bind pose, and its size. */
  uHip: { value: Vector4 };
  /** Turns stored vertex positions back into bind-pose positions: xyz offset, w scale. */
  uUnpack: { value: Vector4 };
  /** A soft light that keeps a face readable: a world position (xyz) and how bright it is (w). */
  uKeyAt: { value: Vector4 };
  uKeyColor: { value: Color };
  /** Neon from the side: colour (rgb) and strength (a). */
  uRim: { value: Vector4 };
  /** The middle of the head in the bind pose (xyz) and where the neck begins (w). */
  uHead: { value: Vector4 };
  /** The eyes from there (up, forward) and their distance apart. */
  uHead2: { value: Vector3 };
  /** The eyeballs in the bind pose (centre, radius) and how far each is shut (left, right). */
  uEyeL: { value: Vector4 };
  uEyeR: { value: Vector4 };
  uShut: { value: Vector2 };
}

export const newShared = (): Shared => ({
  uFade: { value: 1 },
  uCover: { value: new Vector4(0, 0, 0, 0) },
  uCut: { value: new Vector4(0, 0, 0, 0) },
  uHip: { value: new Vector4(0, 0, 0, 0) },
  uUnpack: { value: new Vector4(0, 0, 0, 1) },
  uKeyAt: { value: new Vector4(-30, 90, 60, 0) },
  uKeyColor: { value: new Color('#ffd9ae') },
  uRim: { value: new Vector4(1, 0.2, 0.5, 0) },
  uHead: { value: new Vector4(0, 0, 0, 1e6) },
  uHead2: { value: new Vector3(0, 0, 1) },
  uEyeL: { value: new Vector4(1, 0, 0, 1) },
  uEyeR: { value: new Vector4(-1, 0, 0, 1) },
  uShut: { value: new Vector2(0, 0) },
});

/** Where a person's soft light stands, seen from their head: in front, a little to one side, just above the eyes. */
const KEY_FROM = new Vector3(-16, 12, -34);
const lampAt = new Vector3();
/** Aims it. `root` is what they sit in (they face its −z), `head` where their head is. */
export function lightPerson(shared: Shared, root: Object3D, head: Vector3, strength = 1) {
  lampAt.copy(KEY_FROM).transformDirection(root.matrixWorld).multiplyScalar(KEY_FROM.length()).add(head);
  shared.uKeyAt.value.set(lampAt.x, lampAt.y, lampAt.z, strength);
}

const PARS = /* glsl */ `
uniform float uFade;
uniform vec4 uCover, uCut, uKeyAt, uRim, uHead;
uniform vec3 uKeyColor, uHead2;
varying vec3 vBind;
float mpAO = 1.0;
vec3 mpShape; // the surface without its finest grain: what soft light falls on
float mpDither(vec2 p) {
  // Interleaved gradient noise: an even screen-door pattern.
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`;
const FADE = /* glsl */ `
if (uFade < 0.995 && mpDither(gl_FragCoord.xy) >= uFade) discard;
if (uCut.w > 0.0 && distance(vec3(abs(vBind.x), vBind.yz), uCut.xyz) < uCut.w) discard;
#ifdef MP_COVER
  if (dot(vBind, uCover.xyz) + uCover.w > 0.0) discard;
#endif
`;
/**
 * What a portrait photographer would add to the room: a soft warm key in front and above, that falls off across a face
 * and models it; a cool answer from the windows on the other side; the neon behind on every edge. MP_SHINE: the key is
 * also seen in what is polished, so satin, leather and gold have a highlight on every setting.
 */
const PORTRAIT = /* glsl */ `
{
  vec3 kn = normalize(mpShape), kv = normalize(vViewPosition);
  vec3 kl = (viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vViewPosition;
  vec3 kup = viewMatrix[1].xyz;
  vec3 back = normalize(-kl - kup * dot(-kl, kup) + kup * 10.0);
  kl = normalize(kl);
  float ndk = dot(kn, kl);
  float key = clamp((ndk + 0.22) / 1.22, 0.0, 1.0);
  key *= key * (3.0 - 2.0 * key);
  // The windows: opposite the key, a little from above.
  vec3 fl = normalize(cross(kup, kl) * -sign(dot(cross(kup, kl), vec3(kl.x, 0.0, 0.0)) + 1e-4) + kup * 0.35 + kv * 0.6);
  float fill = clamp(dot(kn, fl) * 0.5 + 0.5, 0.0, 1.0);
  float in_ = mix(0.22, 1.0, mpAO);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - metalnessFactor) * uKeyAt.w * in_ * (uKeyColor * key * 1.25 + vec3(0.34, 0.47, 0.78) * (fill * fill * 0.30));
  #ifdef MP_SHINE
  {
    float r = clamp(roughnessFactor, 0.12, 1.0), ndh = clamp(dot(kn, normalize(kl + kv)), 0.0, 1.0);
    float tight = 2.0 / (r * r * r * r) , wide = 6.0;
    float lit = clamp(ndk * 4.0, 0.0, 1.0) * mpAO * uKeyAt.w;
    vec3 f0 = mix(vec3(0.045), diffuseColor.rgb, metalnessFactor);
    #ifdef MP_SATIN
      // Long threads that all lie one way: the light runs along them in a band, narrow across and wide along, in the cloth's own colour.
      vec3 h = normalize(kl + kv);
      float th = dot(normalize(tbn[1] - kn * dot(tbn[1], kn)), h);
      float band = pow(max(1.0 - th * th, 0.0), 26.0) * pow(max(ndh, 0.0), 3.0);
      float haze = pow(max(1.0 - th * th, 0.0), 5.0) * ndh;
      reflectedLight.directSpecular += uKeyColor * sqrt(diffuseColor.rgb) * lit * (band * 0.30 + haze * 0.10);
    #else
      reflectedLight.directSpecular += uKeyColor * f0 * lit * (pow(ndh, tight) * min(0.35 / (r * r * r * r), 9.0));
    #endif
    // Metal shows the whole lit side of the room, not only the lamp.
    reflectedLight.indirectSpecular += f0 * metalnessFactor * uKeyAt.w * mpAO * (uKeyColor * (0.55 * pow(ndh, wide) + 0.22 * key) + vec3(0.34, 0.47, 0.78) * fill * 0.10);
    #ifdef MP_FEW
      // Without a picture of the room to mirror, metal would be black wherever the lamp does not reach.
      reflectedLight.indirectSpecular += diffuseColor.rgb * metalnessFactor * mpAO * (0.22 + 0.16 * dot(kn, kup));
    #endif
  }
  #endif
  float edge = pow(1.0 - clamp(dot(kn, kv), 0.0, 1.0), 3.0) * smoothstep(-0.05, 0.7, dot(kn, back)) * mpAO;
  totalEmissiveRadiance += uRim.rgb * (edge * uRim.w) * (0.06 + diffuseColor.rgb);
}
`;

interface Patch {
  key: string;
  /** Clip against the cover plane. */
  cover?: boolean;
  /** Polished things show the portrait light itself. */
  shine?: boolean;
  /** The normal map also holds roughness (see bar/scan). */
  packed?: boolean;
  uniforms?: Record<string, { value: unknown }>;
  vertexPars?: string;
  vertex?: string;
  /** Runs once the face shapes have moved the point (`transformed`), before the bones do. */
  morphed?: string;
  pars?: string;
  /** Replaces how the picture reaches the surface colour. */
  map?: string;
  /** Replaces how vertex colours (baked shade × tint) reach the surface colour. */
  color?: string;
  /** Runs after the normal map. */
  normal?: string;
  /** Runs after the roughness is known. */
  rough?: string;
  /** Runs after it is known how much of a metal the surface is. */
  metal?: string;
  /** Runs once the lighting model has its surface (`material`). */
  made?: string;
  /** Replaces the direct diffuse and direct specular lines of the lighting model. */
  diffuse?: string;
  specular?: string;
  /** Runs just before the output colour is put together. */
  end?: string;
}

const DIFFUSE_LINE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
const SPECULAR_LINE = 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;';
function swap(src: string, line: string, by: string): string {
  if (!src.includes(line)) throw new Error('three.js changed its lighting model: update characters/materials.ts');
  return src.replace(line, by);
}

/** The room's soft light falls on the shape; only its reflections see the grain. */
const LIT_BY_SHAPE = swap(ShaderChunk.lights_fragment_maps, 'getIBLIrradiance( geometryNormal )', 'getIBLIrradiance( mpShape )');

function patch(m: MeshPhysicalMaterial, shared: Shared, p: Patch): MeshPhysicalMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, p.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uUnpack;\nvarying vec3 vBind;\n${p.vertexPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBind = position * uUnpack.w + uUnpack.xyz;\n${p.vertex ?? ''}`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\n${p.morphed ?? ''}`);
    let f = s.fragmentShader.replace('#include <common>', `${p.shine ? '#define MP_SHINE\n' : ''}${p.cover ? '#define MP_COVER\n' : ''}${plain.on ? '#define MP_FEW\n' : ''}#include <common>\n${PARS}\n${p.pars ?? ''}`);
    f = f.replace('#include <alphahash_fragment>', FADE);
    if (p.map) f = f.replace('#include <map_fragment>', p.map);
    // Shade is baked into the vertex colours together with a tint: its strongest channel is the shade alone.
    f = f.replace('#include <color_fragment>', `#ifdef USE_COLOR\nmpAO = clamp(max(vColor.r, max(vColor.g, vColor.b)), 0.0, 1.0);\n#endif\n${p.color ?? '#include <color_fragment>'}`);
    const normal = `mpShape = vec3(0.0);\n${p.normal ?? ''}\nif (mpShape == vec3(0.0)) mpShape = normal;`;
    if (p.packed) f = f.replace('#include <normal_fragment_maps>', PACKED_NORMAL + '\n' + normal).replace('#include <roughnessmap_fragment>', PACKED_ROUGH + '\n' + (p.rough ?? ''));
    else {
      f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`);
      if (p.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rough}`);
    }
    if (p.metal) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.metal}`);
    f = f.replace('#include <lights_fragment_maps>', LIT_BY_SHAPE);
    if (p.made) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${p.made}`);
    let lit = ShaderChunk.lights_physical_pars_fragment;
    if (p.diffuse) lit = swap(lit, DIFFUSE_LINE, p.diffuse);
    if (p.specular) lit = swap(lit, SPECULAR_LINE, p.specular);
    if (p.diffuse || p.specular) f = f.replace('#include <lights_physical_pars_fragment>', lit);
    // Creases get less of the room, in light and in reflections.
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectSpecular *= mpAO * mpAO;\nreflectedLight.indirectDiffuse *= mix(0.55, 1.0, mpAO);\nreflectedLight.directSpecular *= mix(0.25, 1.0, mpAO);\n${PORTRAIT}${p.end ?? ''}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `mp-${p.key}-${p.shine ? 1 : 0}-${p.cover ? 1 : 0}-${plain.on ? 1 : 0}`;
  return m;
}

const surface = (p: MeshPhysicalMaterialParameters) => new MeshPhysicalMaterial(p);

export interface SkinMaps {
  color: Texture;
  /** Normal x, y and roughness. */
  normal: Texture;
}

/** Close by, skin has a grain: too fine to be seen as form, it only breaks the shine up (the diffuse light does not see it). */
const PORES = /* glsl */ `vec3 mpSoftN;
#ifndef MP_FEW
float ph(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pn(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ph(i), ph(i + vec3(1, 0, 0)), f.x), mix(ph(i + vec3(0, 1, 0)), ph(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(ph(i + vec3(0, 0, 1)), ph(i + vec3(1, 0, 1)), f.x), mix(ph(i + vec3(0, 1, 1)), ph(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 pored(vec3 n, vec3 at) {
  vec3 p = at * 13.0;
  float aa = length(fwidth(p));
  float much = 1.0 - smoothstep(0.25, 0.75, aa);
  if (much <= 0.0) return n;
  float h = pn(p) * 0.65 + pn(p * 2.1 + 9.0) * 0.35;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g * 0.010 * much);
}
#endif
`;

export function skinMaterial(maps: SkinMaps, tint: Color, shared: Shared) {
  const m = surface({ map: maps.color, normalMap: maps.normal, color: tint, roughness: 1, metalness: 0, vertexColors: true, specularIntensity: 0.55, envMapIntensity: 0.9 });
  m.normalScale.set(1, 1);
  return patch(m, shared, {
    key: 'skin',
    cover: true,
    packed: true,
    vertexPars: 'uniform vec4 uEyeL, uEyeR;\nuniform vec2 uShut;',
    // A lid that comes down unrolls from its fold: it faces wherever the eyeball under it does.
    morphed: /* glsl */ `#if defined(USE_MORPHTARGETS) && defined(USE_SKINNING)
    {
      vec3 at = transformed * uUnpack.w + uUnpack.xyz;
      bool left = at.x * uEyeL.x > 0.0;
      vec4 eye = left ? uEyeL : uEyeR;
      vec3 away = at - eye.xyz;
      float lid = smoothstep(0.0, 0.6, left ? uShut.x : uShut.y) * smoothstep(0.08, 0.42, distance(at, vBind) / eye.w) * smoothstep(1.75, 1.40, length(away) / eye.w);
      if (lid > 0.0) vNormal = normalize(mix(vNormal, normalize(normalMatrix * (skinMatrix * vec4(normalize(away * vec3(0.8, 0.8, 1.0)), 0.0)).xyz), lid));
    }
    #endif`,
    pars: PORES,
    // Blood shows in the creases: shade turns warm a little before it turns dark.
    color: /* glsl */ `#ifdef USE_COLOR
      diffuseColor.rgb *= mix(vec3(1.0), pow(vec3(max(vColor.r, 0.03)), vec3(0.66, 0.86, 0.94)), 0.88);
    #endif`,
    normal: /* glsl */ `
    mpSoftN = normalize(mix(normal, nonPerturbedNormal, 0.72));
    mpShape = normal;
    #ifndef MP_FEW
      normal = pored(normal, vBind);
    #endif`,
    // The light that leaves again a little further on: just past the edge of the shadow, reddest first, never a stripe.
    diffuse: /* glsl */ `{
      float ndl = dot(mpSoftN, directLight.direction), fine = dot(mpShape, directLight.direction);
      vec3 w = vec3(0.24, 0.165, 0.135);
      vec3 soft = clamp((vec3(ndl) + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0);
      soft = mix(soft, vec3(clamp(fine, 0.0, 1.0)), vec3(0.22, 0.30, 0.34));
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * (1.0 - F);
    }`,
    // The down on a cheek: where the light grazes it, skin is a little paler and softer than anything smooth could be.
    end: /* glsl */ `{
      float graze = 1.0 - clamp(dot(mpSoftN, normalize(vViewPosition)), 0.0, 1.0);
      graze *= graze * graze;
      reflectedLight.indirectDiffuse += graze * mpAO * (reflectedLight.indirectDiffuse * 0.55 + reflectedLight.directDiffuse * 0.45);
    }`,
  });
}

export function eyeMaterial(map: Texture, shared: Shared) {
  const m = surface({ map, vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.22, specularIntensity: 0.3 });
  return patch(m, shared, {
    key: 'eye',
    cover: true,
    // The iris lies behind its clear dome: the line of sight is bent and followed inward to where it meets it.
    map: /* glsl */ `{
      vec2 at = vMapUv - 0.5;
      float rim = length(at) / 0.19340;
      if (rim < 1.0) {
        vec3 N = normalize(vNormal), V = normalize(vViewPosition), P = -vViewPosition;
        vec3 R = refract(-V, N, 0.75);
        float deep = 0.30 * (1.0 - rim * rim);
        vec3 O = R * (deep / max(0.35, -dot(R, N))) + N * deep;
        vec3 px = dFdx(P), py = dFdy(P);
        float xx = dot(px, px), xy = dot(px, py), yy = dot(py, py), ox = dot(O, px), oy = dot(O, py);
        float det = max(xx * yy - xy * xy, 1e-9);
        at += (dFdx(vMapUv) * (ox * yy - oy * xy) + dFdy(vMapUv) * (oy * xx - ox * xy)) / det;
      }
      diffuseColor *= texture2D(map, at + 0.5);
    }`,
    // The lids keep the lamp off the upper white.
    color: '#ifdef USE_COLOR\ndiffuseColor.rgb *= mix(vec3(0.16, 0.10, 0.09), vec3(0.92, 0.90, 0.88), smoothstep(0.02, 0.85, vColor.r));\n#endif',
    end: /* glsl */ `{
      float lid = smoothstep(0.05, 0.75, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz == vec3(0.0) ? 0.0 : dot(normalize(vNormal), normalize(viewMatrix[1].xyz)));
      reflectedLight.directDiffuse *= 1.0 - 0.55 * lid;
      reflectedLight.indirectDiffuse *= 1.0 - 0.35 * lid;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= smoothstep(0.05, 0.5, mpAO) * (1.0 - 0.6 * lid);
      #endif
      // A window of light on every eye: one clean glint from the person's own soft light, and its faint answer below.
      vec3 gv = normalize(vViewPosition), gl = normalize((viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vViewPosition);
      vec3 gn = normalize(vNormal);
      float glint = smoothstep(0.9860, 0.9905, dot(gn, normalize(gl + gv * 1.6)));
      float low = smoothstep(0.90, 1.0, dot(gn, normalize(vec3(-gl.xy * 0.55, 1.0) + gv)));
      totalEmissiveRadiance += vec3(1.0, 0.97, 0.92) * (glint * 1.35 + low * 0.05) * min(1.0, uKeyAt.w * 1.6) * smoothstep(0.15, 0.6, mpAO);
    }`,
  });
}

const GROOVES = /* glsl */ `uniform float uGloss, uPale;
uniform vec4 uRoot, uTip;
uniform vec3 uDeep;
varying vec3 vStrand;
varying vec2 vHairUv;
vec3 mpT;
float mpGroove = 0.5, mpSlope = 0.0;
float hh(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hn(float x, float s) { float i = floor(x), f = fract(x); return mix(hh(i + s), hh(i + 1.0 + s), f * f * (3.0 - 2.0 * f)); }
// How high the hair stands across a lock: a few broad ridges, and finer ones on them as long as they can be seen.
float ridge(float x, float seed, float aa) {
  float h = 0.5 + (hn(x, seed) - 0.5) * 0.60 * (1.0 - smoothstep(0.30, 0.95, aa));
  #ifndef MP_FEW
    h += (hn(x * 2.7 + 5.0, seed + 31.0) - 0.5) * 0.34 * (1.0 - smoothstep(0.25, 0.80, aa * 2.7));
    h += (hn(x * 7.3 + 1.0, seed + 77.0) - 0.5) * 0.24 * (1.0 - smoothstep(0.20, 0.70, aa * 7.3));
  #endif
  return h;
}
`;

/** Hair that is another colour where it grows out of the head, or at its tips: how much of a lock that is, from its end. */
export interface Dye {
  root?: { color: Color; reach: number };
  tip?: { color: Color; reach: number };
}

/** Hair: solid locks (tools/characters/locks.py) with grooves cut along them here. */
export function hairMaterial(color: Color, shared: Shared, gloss = 1, dye: Dye = {}) {
  const m = surface({ color, vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.38, side: DoubleSide });
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
  return patch(m, shared, {
    key: 'hair',
    cover: true,
    uniforms: {
      uGloss: { value: gloss * (1.0 - 0.45 * Math.min(1, light * 2)) },
      // Light goes from hair to pale hair until the gaps between are nearly as bright as the locks.
      uPale: { value: Math.min(1, light * 1.25) },
      // Between the locks warm hair turns warmer, silver hair cooler.
      uDeep: { value: color.b > color.r * 0.98 ? new Vector3(1.30, 1.16, 1.0) : new Vector3(1.05, 1.22, 1.30) },
      uRoot: { value: new Vector4(...(dye.root?.color ?? color).toArray(), dye.root?.reach ?? 0) },
      uTip: { value: new Vector4(...(dye.tip?.color ?? color).toArray(), dye.tip?.reach ?? 0) },
    },
    vertexPars: 'attribute vec4 tangent;\nuniform vec4 uCover, uHead;\nvarying vec3 vStrand;\nvarying vec2 vHairUv;',
    // Under a hat it lies close to the head from a hand's breadth below the brim, so that it comes out from under it.
    vertex: /* glsl */ `if (dot(uCover.xyz, uCover.xyz) > 0.0) {
      float under = smoothstep(-3.4, 0.0, dot(vBind, uCover.xyz) + uCover.w);
      transformed.xz -= (vBind.xz - uHead.xz) * under * 0.17 / uUnpack.w;
    }
    {
      vec3 along = cross(normal, tangent.xyz) * tangent.w;
      #ifdef USE_SKINNING
        along = (skinMatrix * vec4(along, 0.0)).xyz;
      #endif
      vStrand = (modelViewMatrix * vec4(along, 0.0)).xyz;
    }
    vHairUv = vec2(uv.x, 1.0 - uv.y); // 0 at the root
    `,
    pars: GROOVES,
    color: /* glsl */ `{
      mpAO = clamp(vColor.r, 0.0, 1.0);
      float seed = floor(vColor.g * 255.0 + 0.5), n = floor(vColor.b * 64.0 + 0.5);
      // They wander a little on their way to the tip, where they run together.
      float x = vHairUv.x * n * 2.0 + (hn(vHairUv.y * 2.6, seed * 0.7) - 0.5) * 0.9;
      float aa = max(fwidth(x), 1e-4), e = max(0.10, aa * 0.75);
      mpGroove = ridge(x, seed, aa);
      mpSlope = (ridge(x + e, seed, aa) - ridge(x - e, seed, aa)) * 0.12 / e;
      // Grown out or bleached: no two locks change at quite the same place.
      float at = vHairUv.y + (hh(seed + 3.0) - 0.5) * 0.12;
      if (uRoot.w > 0.0) diffuseColor.rgb = mix(uRoot.rgb, diffuseColor.rgb, smoothstep(uRoot.w * 0.35, uRoot.w, at));
      if (uTip.w > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uTip.rgb, smoothstep(1.0 - uTip.w, 1.0, at) * 0.85);
      float tone = mix(0.70, 1.16, smoothstep(0.12, 0.88, mpGroove)) * mix(0.80, 1.06, smoothstep(0.0, 0.55, vHairUv.y));
      diffuseColor.rgb *= pow(vec3(max(mpAO, 0.02)), uDeep * (1.0 - 0.35 * uPale)) * mix(tone, 1.04, 0.5 * uPale);
    }`,
    normal: /* glsl */ `
    mpT = normalize(vStrand);
    normal = normalize(nonPerturbedNormal * faceDirection);
    normal = normalize(normal - normalize(cross(mpT, normal)) * mpSlope * 1.5);`,
    diffuse: /* glsl */ `{
      float soft = clamp((dot(geometryNormal, directLight.direction) + 0.22) / 1.49, 0.0, 1.0);
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF;
    }`,
    specular: /* glsl */ `{
      vec3 h = normalize(directLight.direction + geometryViewDir);
      vec3 t1 = normalize(mpT + geometryNormal * (0.08 + (mpGroove - 0.5) * 0.22));
      vec3 t2 = normalize(mpT + geometryNormal * (-0.18 + (mpGroove - 0.5) * 0.22));
      float a = dot(t1, h), b = dot(t2, h);
      float s1 = pow(sqrt(max(0.0, 1.0 - a * a)), 110.0), s2 = pow(sqrt(max(0.0, 1.0 - b * b)), 22.0);
      float seen = smoothstep(-0.05, 0.55, dot(geometryNormal, directLight.direction));
      vec3 tinted = sqrt(max(material.diffuseColor, vec3(0.0)));
      reflectedLight.directSpecular += directLight.color * seen * uGloss * mpAO * smoothstep(0.1, 0.7, mpGroove) * (s1 * 0.16 * mix(vec3(1.0), tinted, 0.35) + s2 * 0.07 * tinted);
    }`,
    end: 'reflectedLight.indirectSpecular *= mpAO * mix(0.35, 1.0, mpGroove);',
  });
}

export interface ClothSpec {
  /** Which weave, how deep it reads, and how much bigger than drawn it is laid on. */
  weave?: Weave;
  depth?: number;
  scale?: number;
  rough?: number;
  metal?: number;
  /** How much it creases where it bends: 0 pressed … 1 slept in. */
  folds?: number;
  /** Threads that lie one way and carry the light along (satin, silk). */
  satin?: boolean;
  /** A pale glow at grazing angles (velvet, wool). */
  sheen?: number;
  sheenTint?: string;
  coat?: number;
  /** Chalk stripes: spacing and width in decimetres, colour. */
  stripes?: { gap: number; width: number; color: string };
  /** Sequins: how far apart (game units), colour. */
  stars?: { gap: number; color: string };
  /** Polka dots: how far apart and how big (game units), colour. */
  spots?: { gap: number; size: number; color: string };
}

/** The picture all clothes of a person lie flat on (tools/characters/bake.py), and how many game units it is wide for this cloth. */
export interface Sheet {
  map: Texture;
  units: number;
  /** The colour of embroidery (the picture's fourth channel says where it is). */
  thread: Color;
}

/** Soft creases, a few centimetres apart, bent into the surface normal by how their height changes across the screen. */
const FOLDS = /* glsl */ `uniform float uFolds;
float ch(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }
vec3 creased(vec3 n, vec2 uv) {
  vec2 p = uv * vec2(1.3, 2.1);
  p += (vec2(cn(p * 0.7 + 3.0), cn(p * 0.7 + 11.0)) - 0.5) * 1.8;
  float a = cn(p), b = cn(p * 2.1 + 7.0);
  a = 1.0 - smoothstep(0.0, 0.34, abs(a - 0.5));
  b = 1.0 - smoothstep(0.0, 0.40, abs(b - 0.5));
  float h = (a * 0.20 + b * 0.07) * uFolds * smoothstep(0.35, 0.75, cn(uv * 0.45 + 5.0));
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g * 1.1);
}
`;

/** Cloth. Without a sheet, a texture unit is ten centimetres of it. */
export function clothMaterial(color: Color, c: ClothSpec, shared: Shared, cover = false, sheet?: Sheet) {
  const m = surface({
    vertexColors: true,
    roughness: c.rough ?? 1,
    metalness: c.metal ?? 0,
    ...(c.sheen ? { sheen: c.sheen, sheenRoughness: 0.42, sheenColor: c.sheenTint ? new Color(c.sheenTint) : color.clone().lerp(new Color('#fff2e6'), 0.3) } : {}),
    ...(c.coat ? { clearcoat: c.coat, clearcoatRoughness: 0.28 } : {}),
  });
  m.color.copy(color);
  m.color.multiplyScalar(2); // a weave's picture is one half on average
  m.normalScale.setScalar(c.depth ?? 1);
  // A little of a thread's own colour is in what satin throws back.
  if (c.satin) m.specularColor.copy(color).lerp(new Color('#ffffff'), 0.30);
  weave(m, c.weave ?? 'twill', sheet ? sheet.units : 5, c.scale);
  const folds = c.folds ?? 0.35;
  return patch(m, shared, {
    key: `cloth${c.weave === 'shearling' ? '-w' : ''}${c.metal ? '-m' : ''}${c.stripes ? '-s' : ''}${c.stars ? '-t' : ''}${folds ? '-f' : ''}${sheet ? '-p' : ''}${c.spots ? '-d' : ''}${c.satin ? '-l' : ''}`,
    cover,
    packed: true,
    shine: true,
    uniforms: {
      uFolds: { value: folds },
      ...(c.stripes ? { uStripe: { value: new Vector4(...new Color(c.stripes.color).toArray(), c.stripes.width / c.stripes.gap) }, uStripeGap: { value: c.stripes.gap } } : {}),
      ...(sheet ? { uSheet: { value: sheet.map }, uThread: { value: sheet.thread } } : {}),
      ...(c.spots ? { uSpot: { value: new Vector4(...new Color(c.spots.color).toArray(), (c.spots.size / c.spots.gap)) }, uSpots: { value: sheet ? sheet.units / c.spots.gap : 5 / c.spots.gap } } : {}),
      ...(c.stars ? { uStar: { value: new Vector4(...new Color(c.stars.color).toArray(), 1 / c.stars.gap) } } : {}),
    },
    vertexPars: 'varying vec2 vClothUv;',
    vertex: 'vClothUv = uv;',
    pars: `${c.satin ? '#define MP_SATIN\n' : ''}${sheet ? 'uniform vec3 uThread;\nfloat mpThread = 0.0;\n' : ''}varying vec2 vClothUv;\nfloat mpGem = 0.0;\nvec2 mpCut;\n${folds ? FOLDS : ''}${c.stripes ? 'uniform vec4 uStripe;\nuniform float uStripeGap;\n' : ''}${c.stars ? 'uniform vec4 uStar;\n' : ''}${sheet ? 'uniform sampler2D uSheet;\nvec3 mpSheet;\n' : ''}${c.spots ? 'uniform vec4 uSpot;\nuniform float uSpots;\n' : ''}`,
    map: `${sheet ? 'vec4 page = texture2D(uSheet, vClothUv);\nmpSheet = page.xyz;\nmpThread = clamp((1.0 - page.a) * 2.0, 0.0, 1.0);\n#ifdef USE_COLOR\n// Cords have no place on the sheet: their shade is in their points, and so is a little blue.\nif (vColor.b > 0.002) { mpSheet = vec3(0.5, 0.5, vColor.r); mpThread = 0.0; }\n#endif\n' : ''}diffuseColor.rgb *= texture2D(map, vMapUv).rgb;${sheet ? '\n// Embroidery is metal thread: it has its own colour and shine.\ndiffuseColor.rgb = mix(diffuseColor.rgb, uThread, mpThread);' : ''}`,
    // Shade comes from the picture, finer than any point of the body could hold it.
    color: `${sheet ? 'mpAO = mpSheet.z;\ndiffuseColor.rgb *= mpAO;' : '#include <color_fragment>'}\n${
      c.spots
        ? /* glsl */ `{
      vec2 p = vClothUv * uSpots;
      p.x += 0.5 * mod(floor(p.y), 2.0);
      float d = length(fract(p) - 0.5), aa = length(fwidth(p)) * 0.7;
      diffuseColor.rgb = mix(diffuseColor.rgb, uSpot.rgb * mpAO, 1.0 - smoothstep(uSpot.w - aa, uSpot.w + aa, d));
    }`
        : ''
    }${
      c.stripes
        ? /* glsl */ `{
      float u = vClothUv.x / uStripeGap, aa = fwidth(u);
      float line = 1.0 - smoothstep(uStripe.w * 0.5 - aa * 0.5, uStripe.w * 0.5 + aa, abs(fract(u) - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, uStripe.rgb * mpAO, line * 0.7);
    }`
        : ''
    }${
      c.stars
        ? /* glsl */ `{
      // Sequins: discs where the cloth passes close to points scattered through space, so they never stretch.
      vec3 p = vBind * uStar.w, cell = floor(p);
      vec3 r = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(419.2, 371.9, 155.3)))) * 43758.5453);
      float size = 0.055 + 0.055 * r.y, d = length(fract(p) - (0.24 + 0.52 * r)) / size;
      float aa = length(fwidth(vBind)) * uStar.w * 0.6 / size; // from the cloth, not from d: that jumps where one cell ends
      mpGem = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) / max(1.0, aa);
      mpCut = (r.xy - 0.5) * 0.9;
      diffuseColor.rgb = mix(diffuseColor.rgb, uStar.rgb * 0.8, mpGem);
    }`
        : ''
    }`,
    rough: `${sheet ? '\nroughnessFactor = mix(roughnessFactor, 0.34, mpThread);' : ''}${c.stars ? '\nroughnessFactor = mix(roughnessFactor, 0.16, mpGem);' : ''}`,
    metal: sheet ? '\nmetalnessFactor = mix(metalnessFactor, 0.92, mpThread);' : undefined,
    ...(c.metal ? { end: CEILING } : {}),
    normal: `${c.weave === 'shearling' ? '// Wool has no outline: at its edge one looks through between the tufts.\nif (abs(dot(nonPerturbedNormal, normalize(vViewPosition))) < (0.50 - texture2D(map, vMapUv).g) * 1.2) discard;\n' : ''}${sheet ? 'vec2 bent = mpSheet.xy * 2.0 - 1.0;\nnormal = normalize(normal * sqrt(max(0.05, 1.0 - dot(bent, bent))) + tbn[0] * bent.x + tbn[1] * bent.y);' : ''}${folds ? 'normal = creased(normal, vClothUv);' : ''}${
      c.stars
        ? /* glsl */ `
    if (mpGem > 0.0) { vec3 gt = normalize(cross(nonPerturbedNormal, vec3(0.13, 0.98, 0.17))); normal = normalize(mix(normal, normalize(nonPerturbedNormal + gt * mpCut.x + cross(nonPerturbedNormal, gt) * mpCut.y), mpGem)); }`
        : ''
    }`,
  });
}

/** A thin cord or a small button that happens to mirror a neon tube would be one blazing point: the room's reflection has a ceiling. */
const CEILING = 'reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(1.3));\n';
/** A stone burns where the portrait light comes back out of it. */
const FIRE = 'vec3 gn = normalize(normal), gv = normalize(vViewPosition), gl = normalize((viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vViewPosition), gr = refract(-gv, gn, 0.55);\nfloat fire = pow(clamp(dot(gr, gl) * 0.5 + 0.5, 0.0, 1.0), 5.0);\n// Every cut throws the lamp back from another facet behind it.\nfloat c1 = abs(fract(dot(gr, vec3(4.6, 3.4, 5.8)) + dot(vBind, vec3(0.9, 1.3, 0.7))) * 2.0 - 1.0), c2 = abs(fract(dot(gr, vec3(-5.1, 4.3, 3.7)) + dot(vBind, vec3(1.7, -0.8, 1.1))) * 2.0 - 1.0);\ntotalEmissiveRadiance += mpStone * (fire * 1.2 + smoothstep(0.45, 0.60, c1) * 0.55 + smoothstep(0.72, 0.82, c2) * 1.9 + 0.10) * uKeyAt.w;';

/** Jewellery, buttons, teeth, brows: the colour is in the vertices. */
export function trinketMaterial(kind: 'metal' | 'gem' | 'gloss' | 'pearl' | 'teeth' | 'fuzz' | 'dyed', shared: Shared) {
  const P: Record<typeof kind, MeshPhysicalMaterialParameters> = {
    metal: { metalness: 1, roughness: 0.24, envMapIntensity: 1.2 },
    gem: { metalness: 0.35, roughness: 0.10, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.05, ior: 2.2 },
    gloss: { roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.1 },
    pearl: { roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.4, iridescenceIOR: 1.4 },
    teeth: { roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.14, envMapIntensity: 0.6 },
    fuzz: { roughness: 0.75, side: DoubleSide, envMapIntensity: 0.4 },
    dyed: { roughness: 0.8 },
  };
  const m = surface({ vertexColors: true, ...P[kind] });
  return patch(m, shared, {
    key: `trinket-${kind === 'teeth' || kind === 'metal' || kind === 'gem' ? kind : 'any'}`,
    // A stone is dark where you look into it and burns where light comes back out.
    ...(kind === 'gem' ? { color: '#include <color_fragment>\nvec3 mpStone = diffuseColor.rgb;\ndiffuseColor.rgb *= 0.30;', end: FIRE } : {}),
    shine: kind === 'metal' || kind === 'gem' || kind === 'gloss' || kind === 'pearl',
    ...(kind === 'metal' ? { end: CEILING } : {}),
    // Jewels pinned in the hair go under a hat with it.
    cover: kind === 'fuzz' || kind === 'teeth' || kind === 'gem' || kind === 'pearl',
    ...(kind === 'teeth' ? { color: '#include <color_fragment>\ndiffuseColor.rgb *= vec3(0.86, 0.80, 0.72);', end: 'float wet = smoothstep(0.5, 0.9, mpAO);\nreflectedLight.directSpecular *= wet;\nreflectedLight.indirectSpecular *= wet;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= wet;\nclearcoatSpecularIndirect *= wet;\n#endif\nreflectedLight.directDiffuse *= smoothstep(0.1, 0.8, mpAO);' } : {}),
  });
}

/** What a point of the joined-up small things is made of (`kind`). Cord takes the colour of the outfit's trimming. */
export const KINDS = { gloss: 0, metal: 1, gem: 2, pearl: 3, trim: 4 } as const;

/** Buttons, jewellery and gold cord of one person in a single draw: every point says what it is made of. */
export function trinketsMaterial(trim: Color, units: number, shared: Shared) {
  const m = surface({ vertexColors: true, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
  return patch(m, shared, {
    key: 'trinkets',
    shine: true,
    cover: true,
    uniforms: { uTrim: { value: trim }, uUnits: { value: units } },
    vertexPars: 'attribute float kind;\nvarying float vKind;\nvarying vec2 vCord;',
    vertex: 'vKind = kind;\nvCord = uv;',
    pars: 'uniform vec3 uTrim;\nuniform float uUnits;\nvarying float vKind;\nvarying vec2 vCord;\nfloat mpMetal, mpGem, mpPearl, mpCord;\nvec3 mpStone;',
    color: /* glsl */ `mpMetal = step(0.5, vKind) * step(vKind, 1.5);
    mpGem = step(1.5, vKind) * step(vKind, 2.5);
    mpPearl = step(2.5, vKind) * step(vKind, 3.5);
    mpCord = step(3.5, vKind);
    #ifdef USE_COLOR
      diffuseColor.rgb = mix(diffuseColor.rgb * vColor.rgb, uTrim * (0.35 + 0.65 * vColor.r), mpCord);
    #endif
    // Cord is twisted: slanting strands, as long as there is room to see them.
    float strand = vCord.x * 3.0 + vCord.y * uUnits * 2.6;
    float close = (1.0 - smoothstep(0.25, 0.7, fwidth(vCord.y) * uUnits * 2.6)) * mpCord;
    float groove = abs(fract(strand) * 2.0 - 1.0);
    diffuseColor.rgb *= mix(1.0, 0.62 + 0.46 * sqrt(max(0.0, 1.0 - groove * groove)), close);
    mpStone = diffuseColor.rgb;
    diffuseColor.rgb *= 1.0 - 0.70 * mpGem;`,
    rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.10, mpGem), 0.46, mpCord);',
    metal: 'metalnessFactor = mpMetal + 0.35 * mpGem + 0.92 * mpCord;',
    made: '#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - mpMetal - mpCord;\n#endif',
    end: `${CEILING}if (mpGem > 0.5) { ${FIRE} }`,
  });
}

/** Tinted spectacles: they reflect the room more than they colour it. */
export function glassMaterial(color: Color, shared: Shared) {
  const m = surface({ color, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, envMapIntensity: 1.0, specularIntensity: 1, depthWrite: false });
  const p = patch(m, shared, { key: 'glass' });
  const base = p.onBeforeCompile;
  p.onBeforeCompile = (s, r) => {
    base.call(p, s, r);
    // Clear in the middle, bright where the light grazes it.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = clamp(opacity + pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0) * 0.5 + dot(totalSpecular, vec3(0.30)), 0.0, 0.95) * uFade;');
  };
  return p;
}
