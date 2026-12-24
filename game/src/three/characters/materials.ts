import { Color, DoubleSide, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, type Object3D, ShaderChunk, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { plain } from '../plain';
import { PACKED_NORMAL, PACKED_ROUGH, type Scan, SCANS, wear } from '../bar/scan';

// Surfaces for the people at the table: physically based, lit by the lamp over the table and by the room's own
// traced light, with what each needs on top.
//
//   skin    light goes a little way in and comes back red; pores and oil from the scan-based maps
//   hair    two highlights that run across the strands, one white and sharp, one tinted and soft
//   eyes    a wet, clear dome over an iris that sits deeper than the white
//   cloth   scanned weaves, dyed; velvet glows at its edges, satin and leather carry the room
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
/** The soft light and the neon edge, added to what the scene's own lights do. */
const PORTRAIT = /* glsl */ `
{
  vec3 kn = normalize(normal), kv = normalize(vViewPosition);
  vec3 kl = (viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vViewPosition;
  vec3 kup = viewMatrix[1].xyz;
  vec3 back = normalize(-kl - kup * dot(-kl, kup) + kup * 10.0);
  kl = normalize(kl);
  float soft = clamp(dot(kn, kl) * 0.6 + 0.4, 0.0, 1.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - metalnessFactor) * uKeyColor * (soft * soft * uKeyAt.w * mix(0.35, 1.0, mpAO));
  float edge = pow(1.0 - clamp(dot(kn, kv), 0.0, 1.0), 3.0) * smoothstep(-0.05, 0.7, dot(kn, back)) * mpAO;
  totalEmissiveRadiance += uRim.rgb * (edge * uRim.w) * (0.06 + diffuseColor.rgb);
}
`;

interface Patch {
  key: string;
  /** Clip against the cover plane. */
  cover?: boolean;
  /** The normal map also holds roughness (see bar/scan). */
  packed?: boolean;
  uniforms?: Record<string, { value: unknown }>;
  vertexPars?: string;
  vertex?: string;
  /** Runs once the face shapes have moved the point (`transformed`), before the bones do. */
  morphed?: string;
  pars?: string;
  /** Replaces how vertex colours (baked shade × tint) reach the surface colour. */
  color?: string;
  /** Runs after the normal map. */
  normal?: string;
  /** Runs after the roughness is known. */
  rough?: string;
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

function patch(m: MeshPhysicalMaterial, shared: Shared, p: Patch): MeshPhysicalMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, p.uniforms ?? {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uUnpack;\nvarying vec3 vBind;\n${p.vertexPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBind = position * uUnpack.w + uUnpack.xyz;\n${p.vertex ?? ''}`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\n${p.morphed ?? ''}`);
    let f = s.fragmentShader.replace('#include <common>', `${p.cover ? '#define MP_COVER\n' : ''}${plain.on ? '#define MP_FEW\n' : ''}#include <common>\n${PARS}\n${p.pars ?? ''}`);
    f = f.replace('#include <alphahash_fragment>', FADE);
    // Shade is baked into the vertex colours together with a tint: its strongest channel is the shade alone.
    f = f.replace('#include <color_fragment>', `#ifdef USE_COLOR\nmpAO = clamp(max(vColor.r, max(vColor.g, vColor.b)), 0.0, 1.0);\n#endif\n${p.color ?? '#include <color_fragment>'}`);
    if (p.packed) f = f.replace('#include <normal_fragment_maps>', PACKED_NORMAL + '\n' + (p.normal ?? '')).replace('#include <roughnessmap_fragment>', PACKED_ROUGH + '\n' + (p.rough ?? ''));
    else {
      if (p.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal}`);
      if (p.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rough}`);
    }
    let lit = ShaderChunk.lights_physical_pars_fragment;
    if (p.diffuse) lit = swap(lit, DIFFUSE_LINE, p.diffuse);
    if (p.specular) lit = swap(lit, SPECULAR_LINE, p.specular);
    if (p.diffuse || p.specular) f = f.replace('#include <lights_physical_pars_fragment>', lit);
    // Creases get less of the room, in light and in reflections.
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectSpecular *= mpAO * mpAO;\nreflectedLight.indirectDiffuse *= mix(0.55, 1.0, mpAO);\nreflectedLight.directSpecular *= mix(0.25, 1.0, mpAO);\n${PORTRAIT}${p.end ?? ''}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `mp-${p.key}-${p.cover ? 1 : 0}-${plain.on ? 1 : 0}`;
  return m;
}

const surface = (p: MeshPhysicalMaterialParameters) => new MeshPhysicalMaterial(p);

export interface SkinMaps {
  color: Texture;
  /** Normal x, y and roughness. */
  normal: Texture;
}

export function skinMaterial(maps: SkinMaps, tint: Color, shared: Shared) {
  const m = surface({ map: maps.color, normalMap: maps.normal, color: tint, roughness: 1, metalness: 0, vertexColors: true, specularIntensity: 0.62, clearcoat: 0.1, clearcoatRoughness: 0.3, envMapIntensity: 1 });
  m.normalScale.set(1.25, 1.25);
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
    pars: 'vec3 mpSoftN;\n',
    // Blood shows in the creases: shade turns red before it turns dark.
    color: /* glsl */ `#ifdef USE_COLOR
      diffuseColor.rgb *= pow(vec3(max(vColor.r, 0.03)), vec3(0.42, 0.80, 0.95));
    #endif`,
    normal: '\nmpSoftN = normalize(mix(normal, nonPerturbedNormal, 0.72));',
    // The light that leaves again a little further on: past the edge of the shadow, reddest first.
    diffuse: /* glsl */ `{
      float ndl = dot(mpSoftN, directLight.direction), fine = dot(geometryNormal, directLight.direction);
      vec3 w = vec3(0.36, 0.12, 0.06);
      vec3 soft = clamp((vec3(ndl) + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0);
      soft = mix(soft, vec3(clamp(fine, 0.0, 1.0)), vec3(0.18, 0.42, 0.55));
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * (1.0 - F);
    }`,
  });
}

export function eyeMaterial(map: Texture, shared: Shared) {
  const m = surface({ map, vertexColors: true, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1, specularIntensity: 0.4 });
  return patch(m, shared, {
    key: 'eye',
    cover: true,
    // The lids keep the lamp off the upper white.
    color: '#ifdef USE_COLOR\ndiffuseColor.rgb *= mix(vec3(0.16, 0.10, 0.09), vec3(0.92, 0.90, 0.88), smoothstep(0.02, 0.85, vColor.r));\n#endif',
    end: /* glsl */ `{
      float lid = smoothstep(0.05, 0.75, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz == vec3(0.0) ? 0.0 : dot(normalize(vNormal), normalize(viewMatrix[1].xyz)));
      reflectedLight.directDiffuse *= 1.0 - 0.55 * lid;
      reflectedLight.indirectDiffuse *= 1.0 - 0.35 * lid;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= smoothstep(0.05, 0.5, mpAO) * (1.0 - 0.6 * lid);
      #endif
    }`,
  });
}

/** Hair comes as strips; which strands a strip is made of is worked out here (see tools/characters/hair.py). */
/** 1 when the picture is drawn with several samples a pixel: then strands may cover part of one. */
export const SOFT_EDGES = { value: 0 };
const STRANDS = /* glsl */ `uniform float uGloss, uSoftEdges;
varying vec3 vStrand;
varying vec2 vHairUv;
vec3 mpT;
float mpTone = 0.0, mpRound = 0.0;
float hh(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hn(float x, float s) { float i = floor(x), f = fract(x); return mix(hh(i + s), hh(i + 1.0 + s), f * f * (3.0 - 2.0 * f)); }
// One sheaf of n strands across the strip: how much of the pixel they cover, their tone and which way they round.
vec3 sheaf(vec2 uv, float n, float seed) {
  float s = uv.x * n + (hn(uv.y * 3.1, seed * 91.0) - 0.5) * 1.5 * smoothstep(0.0, 0.3, uv.y);
  float aa = max(fwidth(s), 1e-4), i = floor(s), f = fract(s) - 0.5;
  float a = hh(i + seed * 57.0), b = hh(i * 1.7 + seed * 23.0);
  float w = mix(0.24, 0.50, b) * (1.0 - 0.8 * smoothstep(mix(0.60, 0.85, a), mix(0.85, 1.02, a), uv.y));
  float d = f - (a - 0.5) * (1.0 - 2.0 * w) * 0.8;
  float cover = 1.0 - smoothstep(w - aa * 0.5, w + aa * 0.5, abs(d));
  // Too far away to tell strands apart: only how dense they are.
  float far = smoothstep(0.55, 1.3, aa);
  return vec3(mix(cover, 0.80, far), mix(b, 0.5, far), mix(clamp(d / max(w, 0.05), -1.0, 1.0), 0.0, far));
}
// Strands stick together in wisps of uneven length, each running out to a point: this is what one sees from afar.
float wisps(vec2 uv, float n, float seed, out float tone) {
  float s = uv.x * n + (hn(uv.y * 2.3, seed * 37.0) - 0.5) * 0.9 * smoothstep(0.1, 0.6, uv.y);
  float aa = max(fwidth(s), 1e-4), i = floor(s), f = abs(fract(s) - 0.5);
  float a = hh(i + seed * 11.0);
  float end = mix(0.70, 1.0, a), w = 0.56 * (1.0 - pow(smoothstep(end - 0.46, end, uv.y), 1.6)) - 0.02;
  tone = hh(i * 3.1 + seed * 5.0);
  return mix(1.0 - smoothstep(w - aa * 0.5, w + aa * 0.5, f), clamp(w * 2.0, 0.0, 1.0), smoothstep(0.7, 1.6, aa));
}
`;

export function hairMaterial(color: Color, shared: Shared, gloss = 1) {
  const m = surface({ color, vertexColors: true, roughness: 0.55, metalness: 0, envMapIntensity: 0.5, side: DoubleSide, alphaToCoverage: true });
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
  return patch(m, shared, {
    key: 'hair',
    cover: true,
    uniforms: { uGloss: { value: gloss * (1.0 - 0.3 * Math.min(1, light * 2.5)) }, uSoftEdges: SOFT_EDGES },
    vertexPars: 'attribute vec4 tangent;\nvarying vec3 vStrand;\nvarying vec2 vHairUv;',
    vertex: /* glsl */ `{
      vec3 along = cross(normal, tangent.xyz) * tangent.w;
      #ifdef USE_SKINNING
        along = (skinMatrix * vec4(along, 0.0)).xyz;
      #endif
      vStrand = (modelViewMatrix * vec4(along, 0.0)).xyz;
    }
    vHairUv = vec2(uv.x, 1.0 - uv.y); // 0 at the root
    `,
    pars: STRANDS,
    color: /* glsl */ `{
      mpAO = clamp(vColor.r, 0.0, 1.0);
      float seed = vColor.g * 255.0, n = floor(vColor.b * 64.0 + 0.5);
      if (n < 1.0) { // a single hair: thinner than a pixel, it covers part of it
        mpTone = hh(seed) - 0.5;
        diffuseColor.a = clamp(0.4 / max(fwidth(vHairUv.x), 1e-4), 0.16, 1.0);
      }
      else {
        #ifdef MP_FEW // one layer of strands instead of three
          vec3 top = sheaf(vHairUv, n * 0.85, seed);
          float cover = mix(0.35, 1.0, top.x);
        #else
          vec3 a = sheaf(vHairUv, n * 0.62, seed), b = sheaf(vHairUv, n, seed + 7.0), c = sheaf(vHairUv, n * 1.55, seed + 19.0);
          float cover = 1.0 - (1.0 - a.x) * (1.0 - b.x) * (1.0 - c.x * 0.9);
          vec3 top = a.x > 0.5 ? a : b.x > 0.5 ? b : c;
        #endif
        // Rooted together, parted toward the tips, and never a straight side.
        float side = min(vHairUv.x, 1.0 - vHairUv.x) + (hn(vHairUv.y * 9.0, seed) - 0.5) * 0.10;
        float shade, group = wisps(vHairUv, clamp(n * 0.22, 2.0, 7.0), seed, shade);
        cover = max(cover, 0.92 * (1.0 - smoothstep(0.05, 0.30, vHairUv.y))) * smoothstep(-0.02, 0.07, side) * group;
        diffuseColor.a *= cover;
        mpTone = (top.y - 0.5) * 0.8 + (shade - 0.5) * 0.45;
        mpRound = top.z;
      }
      if (uSoftEdges > 0.5) { if (diffuseColor.a < 0.03) discard; }
      else { if (diffuseColor.a < mix(0.5, mpDither(gl_FragCoord.xy), 0.55)) discard; diffuseColor.a = 1.0; }
      diffuseColor.rgb *= pow(vec3(max(mpAO, 0.02)), vec3(1.15, 1.32, 1.42)) * (1.0 + mpTone * 0.75);
    }`,
    normal: /* glsl */ `
    mpT = normalize(vStrand);
    // A strip lit from its back still belongs to the outside of the head.
    normal = normalize(nonPerturbedNormal * faceDirection);
    normal = normalize(normal + normalize(cross(mpT, normal)) * (mpRound * 0.55 + mpTone * 0.25));`,
    diffuse: /* glsl */ `{
      float ndl = dot(geometryNormal, directLight.direction);
      float soft = clamp((ndl + 0.30) / 1.69, 0.0, 1.0);
      // Light goes round a strand: brightest where it falls across it.
      float across = sqrt(max(0.0, 1.0 - pow2(dot(mpT, directLight.direction))));
      reflectedLight.directDiffuse += soft * mix(0.45, 1.0, across) * directLight.color * diffuseBRDF;
    }`,
    specular: /* glsl */ `{
      vec3 h = normalize(directLight.direction + geometryViewDir);
      vec3 t1 = normalize(mpT + geometryNormal * (0.10 + mpTone * 0.34));
      vec3 t2 = normalize(mpT + geometryNormal * (-0.16 + mpTone * 0.34));
      float a = dot(t1, h), b = dot(t2, h);
      float s1 = pow(sqrt(max(0.0, 1.0 - a * a)), 120.0), s2 = pow(sqrt(max(0.0, 1.0 - b * b)), 22.0);
      float seen = smoothstep(-0.10, 0.55, dot(geometryNormal, directLight.direction));
      vec3 tinted = sqrt(max(material.diffuseColor, vec3(0.0)));
      reflectedLight.directSpecular += directLight.color * seen * uGloss * mpAO * (s1 * 0.075 * mix(vec3(1.0), tinted, 0.4) + s2 * 0.055 * tinted);
    }`,
    end: 'reflectedLight.indirectSpecular *= 0.55 * mpAO;',
  });
}

export interface ClothSpec {
  /** Which scanned cloth, how deep its weave reads, and how much bigger than life it is laid on. */
  scan?: Scan;
  depth?: number;
  scale?: number;
  rough?: number;
  metal?: number;
  /** How much it creases where it bends: 0 pressed … 1 slept in. */
  folds?: number;
  /** A pale glow at grazing angles (velvet, wool). */
  sheen?: number;
  sheenTint?: string;
  coat?: number;
  /** Chalk stripes: spacing and width in decimetres, colour. */
  stripes?: { gap: number; width: number; color: string };
  /** Tiny set stones: spacing in decimetres, colour. */
  stars?: { gap: number; color: string };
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

/** Cloth. A texture unit is ten centimetres of it. */
export function clothMaterial(color: Color, c: ClothSpec, shared: Shared, cover = false) {
  const m = surface({
    vertexColors: true,
    roughness: c.rough ?? 1,
    metalness: c.metal ?? 0,
    ...(c.sheen ? { sheen: c.sheen, sheenRoughness: 0.42, sheenColor: c.sheenTint ? new Color(c.sheenTint) : color.clone().lerp(new Color('#fff2e6'), 0.3) } : {}),
    ...(c.coat ? { clearcoat: c.coat, clearcoatRoughness: 0.28 } : {}),
  });
  m.color.copy(color);
  const scan = c.scan ?? 'cotton';
  if (SCANS[scan].dye) m.color.multiplyScalar(2);
  const { cm, long = cm } = SCANS[scan];
  const k = 10 / (c.scale ?? 1);
  m.normalScale.setScalar(c.depth ?? 1);
  wear(m, scan, [k / cm, k / long]);
  const folds = c.folds ?? 0.35;
  return patch(m, shared, {
    key: `cloth${c.stripes ? '-s' : ''}${c.stars ? '-t' : ''}${folds ? '-f' : ''}`,
    cover,
    packed: true,
    uniforms: {
      uFolds: { value: folds },
      ...(c.stripes ? { uStripe: { value: new Vector4(...new Color(c.stripes.color).toArray(), c.stripes.width / c.stripes.gap) }, uStripeGap: { value: c.stripes.gap } } : {}),
      ...(c.stars ? { uStar: { value: new Vector4(...new Color(c.stars.color).toArray(), 1 / c.stars.gap) } } : {}),
    },
    vertexPars: 'varying vec2 vClothUv;',
    vertex: 'vClothUv = uv;',
    pars: `varying vec2 vClothUv;\nfloat mpGem = 0.0;\nvec2 mpCut;\n${folds ? FOLDS : ''}${c.stripes ? 'uniform vec4 uStripe;\nuniform float uStripeGap;\n' : ''}${c.stars ? 'uniform vec4 uStar;\n' : ''}`,
    color: `#include <color_fragment>\n${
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
      vec2 p = vClothUv * uStar.w, cell = floor(p);
      vec3 r = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
      vec2 q = fract(p) - (0.25 + 0.5 * r.xy);
      float d = length(q) / (0.05 + 0.055 * r.z), aa = fwidth(d);
      mpGem = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) * step(0.22, r.z);
      mpCut = (r.xy - 0.5) * 1.1 + q * 9.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, uStar.rgb * 0.7, mpGem);
    }`
        : ''
    }`,
    rough: c.stars ? '\nroughnessFactor = mix(roughnessFactor, 0.06, mpGem);' : '',
    normal: `${folds ? 'normal = creased(normal, vClothUv);' : ''}${
      c.stars
        ? /* glsl */ `
    if (mpGem > 0.0) { vec3 gt = normalize(cross(nonPerturbedNormal, vec3(0.13, 0.98, 0.17))); normal = normalize(mix(normal, normalize(nonPerturbedNormal + gt * mpCut.x + cross(nonPerturbedNormal, gt) * mpCut.y), mpGem)); }`
        : ''
    }`,
  });
}

/** Jewellery, buttons, teeth, brows: the colour is in the vertices. */
export function trinketMaterial(kind: 'metal' | 'gem' | 'gloss' | 'pearl' | 'teeth' | 'fuzz' | 'dyed', shared: Shared) {
  const P: Record<typeof kind, MeshPhysicalMaterialParameters> = {
    metal: { metalness: 1, roughness: 0.24, envMapIntensity: 1.2 },
    gem: { metalness: 0.1, roughness: 0.14, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.12, ior: 2.0, iridescence: 0.25 },
    gloss: { roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.1 },
    pearl: { roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.4, iridescenceIOR: 1.4 },
    teeth: { roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.14, envMapIntensity: 0.6 },
    fuzz: { roughness: 0.75, side: DoubleSide, envMapIntensity: 0.4 },
    dyed: { roughness: 0.8 },
  };
  const m = surface({ vertexColors: true, ...P[kind] });
  return patch(m, shared, {
    key: `trinket-${kind === 'teeth' ? 'teeth' : kind === 'metal' ? 'metal' : 'any'}`,
    cover: kind === 'fuzz' || kind === 'teeth',
    ...(kind === 'teeth' ? { color: '#include <color_fragment>\ndiffuseColor.rgb *= vec3(0.86, 0.80, 0.72);', end: 'float wet = smoothstep(0.5, 0.9, mpAO);\nreflectedLight.directSpecular *= wet;\nreflectedLight.indirectSpecular *= wet;\nreflectedLight.directDiffuse *= smoothstep(0.1, 0.8, mpAO);' } : {}),
  });
}

/** Tinted spectacles: they reflect the room more than they colour it. */
export function glassMaterial(color: Color, shared: Shared) {
  const m = surface({ color, transparent: true, opacity: 0.30, roughness: 0.04, metalness: 0, envMapIntensity: 1.3, specularIntensity: 1, depthWrite: false });
  const p = patch(m, shared, { key: 'glass' });
  const base = p.onBeforeCompile;
  p.onBeforeCompile = (s, r) => {
    base.call(p, s, r);
    // Clear in the middle, bright where the light grazes it.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = clamp(opacity + pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0) * 0.5 + dot(totalSpecular, vec3(0.30)), 0.0, 0.95) * uFade;');
  };
  return p;
}
