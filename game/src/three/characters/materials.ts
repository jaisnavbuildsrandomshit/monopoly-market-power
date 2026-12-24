import { Color, DoubleSide, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, type Object3D, ShaderChunk, type Texture, Vector3, Vector4 } from 'three';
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
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBind = position * uUnpack.w + uUnpack.xyz;\n${p.vertex ?? ''}`);
    let f = s.fragmentShader.replace('#include <common>', `${p.cover ? '#define MP_COVER\n' : ''}#include <common>\n${PARS}\n${p.pars ?? ''}`);
    f = f.replace('#include <alphahash_fragment>', FADE);
    // Shade is baked into the vertex colours together with a tint: its strongest channel is the shade alone.
    f = f.replace('#include <color_fragment>', `#ifdef USE_COLOR\nmpAO = clamp(max(vColor.r, max(vColor.g, vColor.b)), 0.0, 1.0);\n#endif\n${p.color ?? '#include <color_fragment>'}`);
    if (p.packed) f = f.replace('#include <normal_fragment_maps>', PACKED_NORMAL + (p.normal ?? '')).replace('#include <roughnessmap_fragment>', PACKED_ROUGH + (p.rough ?? ''));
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
  m.customProgramCacheKey = () => `mp-${p.key}-${p.cover ? 1 : 0}`;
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
  return patch(m, shared, {
    key: 'skin',
    cover: true,
    packed: true,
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

export function hairMaterial(color: Color, shared: Shared) {
  const m = surface({ color, vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.55, side: DoubleSide });
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
  return patch(m, shared, {
    key: 'hair',
    cover: true,
    uniforms: { uGloss: { value: 1.0 - 0.3 * Math.min(1, light * 2.5) } },
    vertexPars: 'attribute vec4 tangent;\nvarying vec3 vStrand;\nvarying vec2 vHairUv;',
    vertex: 'vStrand = tangent.xyz;\nvHairUv = uv;',
    pars: /* glsl */ `uniform float uGloss;
varying vec3 vStrand;
varying vec2 vHairUv;
vec3 mpT;
float mpStrand;
float hh(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float strands(vec2 uv, float n) { float x = uv.x * n, i = floor(x), f = fract(x); return mix(hh(i), hh(i + 1.0), f * f * (3.0 - 2.0 * f)); }`,
    color: /* glsl */ `
    mpStrand = strands(vHairUv, 90.0) * 0.55 + strands(vHairUv + 0.37, 210.0) * 0.45 - 0.5;
    #ifdef USE_COLOR
      diffuseColor.rgb *= pow(vec3(max(vColor.r, 0.02)), vec3(0.95, 1.08, 1.15)) * (1.0 + mpStrand * 0.75);
    #endif`,
    normal: /* glsl */ `
    mpT = normalize((viewMatrix * vec4(vStrand, 0.0)).xyz);
    normal = normalize(normal + cross(normal, mpT) * mpStrand * 0.55);`,
    diffuse: /* glsl */ `{
      float ndl = dot(geometryNormal, directLight.direction);
      float soft = clamp((ndl + 0.35) / 1.82, 0.0, 1.0);
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF;
    }`,
    specular: /* glsl */ `{
      vec3 h = normalize(directLight.direction + geometryViewDir);
      vec3 t1 = normalize(mpT + geometryNormal * (0.10 + mpStrand * 0.34));
      vec3 t2 = normalize(mpT + geometryNormal * (-0.16 + mpStrand * 0.34));
      float a = dot(t1, h), b = dot(t2, h);
      float s1 = pow(sqrt(max(0.0, 1.0 - a * a)), 130.0), s2 = pow(sqrt(max(0.0, 1.0 - b * b)), 26.0);
      float seen = smoothstep(-0.15, 0.5, dot(geometryNormal, directLight.direction));
      vec3 tinted = sqrt(max(material.diffuseColor, vec3(0.0)));
      reflectedLight.directSpecular += directLight.color * seen * uGloss * (s1 * 0.10 * mix(vec3(1.0), tinted, 0.4) + s2 * 0.12 * tinted);
    }`,
    end: 'reflectedLight.indirectSpecular *= 0.6;',
  });
}

export interface ClothSpec {
  /** Which scanned cloth, how deep its weave reads, and how much bigger than life it is laid on. */
  scan?: Scan;
  depth?: number;
  scale?: number;
  rough?: number;
  metal?: number;
  /** A pale glow at grazing angles (velvet, wool). */
  sheen?: number;
  sheenTint?: string;
  coat?: number;
  /** Chalk stripes: spacing and width in decimetres, colour. */
  stripes?: { gap: number; width: number; color: string };
  /** Tiny set stones: spacing in decimetres, colour. */
  stars?: { gap: number; color: string };
}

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
  const k = 10 / (SCANS[scan].cm * (c.scale ?? 1));
  m.normalScale.setScalar(c.depth ?? 1);
  wear(m, scan, [k, k]);
  return patch(m, shared, {
    key: `cloth${c.stripes ? '-s' : ''}${c.stars ? '-t' : ''}`,
    cover,
    packed: true,
    uniforms: {
      ...(c.stripes ? { uStripe: { value: new Vector4(...new Color(c.stripes.color).toArray(), c.stripes.width / c.stripes.gap) }, uStripeGap: { value: c.stripes.gap } } : {}),
      ...(c.stars ? { uStar: { value: new Vector4(...new Color(c.stars.color).toArray(), 1 / c.stars.gap) } } : {}),
    },
    vertexPars: 'varying vec2 vClothUv;',
    vertex: 'vClothUv = uv;',
    pars: `varying vec2 vClothUv;\nfloat mpGem = 0.0;\nvec2 mpCut;\n${c.stripes ? 'uniform vec4 uStripe;\nuniform float uStripeGap;\n' : ''}${c.stars ? 'uniform vec4 uStar;\n' : ''}`,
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
    normal: c.stars
      ? /* glsl */ `
    if (mpGem > 0.0) { vec3 gt = normalize(cross(nonPerturbedNormal, vec3(0.13, 0.98, 0.17))); normal = normalize(mix(normal, normalize(nonPerturbedNormal + gt * mpCut.x + cross(nonPerturbedNormal, gt) * mpCut.y), mpGem)); }`
      : '',
  });
}

/** Jewellery, buttons, teeth, brows: the colour is in the vertices. */
export function trinketMaterial(kind: 'metal' | 'gem' | 'gloss' | 'pearl' | 'teeth' | 'fuzz' | 'dyed', shared: Shared) {
  const P: Record<typeof kind, MeshPhysicalMaterialParameters> = {
    metal: { metalness: 1, roughness: 0.24, envMapIntensity: 1.2 },
    gem: { metalness: 0.1, roughness: 0.03, envMapIntensity: 2.4, clearcoat: 1, ior: 2.0, iridescence: 0.25 },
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
  const m = surface({ color, transparent: true, opacity: 0.34, roughness: 0.03, metalness: 0, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: DoubleSide });
  const p = patch(m, shared, { key: 'glass' });
  const base = p.onBeforeCompile;
  p.onBeforeCompile = (s, r) => {
    base.call(p, s, r);
    // Clear in the middle, bright where the light grazes it.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = clamp(opacity + pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0) * 0.6 + dot(outgoingLight, vec3(0.12)), 0.0, 0.95) * uFade;');
  };
  return p;
}
