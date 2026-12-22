import {
  Color,
  DataTexture,
  DoubleSide,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  SRGBColorSpace,
  type Texture,
  Vector3,
  Vector4,
} from 'three';

// Surfaces for the people at the table. Everything is a standard physical material with small additions:
//   skin    light wraps softly past the terminator, reddest first, and creases darken warm, not grey;
//   hair    two highlight bands that run across the strands (a sharp white one and a soft tinted one);
//   sequins a disc grid whose every disc is tilted its own way, so a gown glitters as anyone moves;
//   cloth   weave, leather and knit normal maps made here, sheen for velvet, stripes for suits.
// All of them share a dithered fade and a clipping plane (a hat hides the hair above its brim).

/** Values shared by every material of one character. */
export interface Shared {
  /** 0 invisible … 1 solid (screen-door dither, so no sorting is needed). */
  uFade: { value: number };
  /** A plane in the bind pose; hair on its positive side is hidden. A zero normal is off. */
  uCover: { value: Vector4 };
  /** Turns stored vertex positions back into bind-pose positions: xyz offset, w scale. */
  uUnpack: { value: Vector4 };
  /** The portrait key: a soft light at a world position (xyz) with a strength (w), and its colour. */
  uKeyAt: { value: Vector4 };
  uKeyColor: { value: Color };
  /** The edge light from behind the chair: colour (rgb) and strength (a). */
  uRim: { value: Vector4 };
}

export const newShared = (): Shared => ({ uFade: { value: 1 }, uCover: { value: new Vector4(0, 0, 0, 0) }, uUnpack: { value: new Vector4(0, 0, 0, 1) }, uKeyAt: { value: new Vector4(0, 14, 0, 0) }, uKeyColor: { value: new Color('#ffdcb4') }, uRim: { value: new Vector4(1, 1, 1, 0) } });

/** Light the way a photographer would light a face at a card table, whatever the room is doing. */
const PORTRAIT_PARS = /* glsl */ `
uniform vec4 uKeyAt;
uniform vec3 uKeyColor;
uniform vec4 uRim;
`;
const PORTRAIT = /* glsl */ `if (uKeyAt.w + uRim.w > 0.0) {
  vec3 kn = normalize(normal), kv = normalize(vViewPosition);
  vec3 kl = (viewMatrix * vec4(uKeyAt.xyz, 1.0)).xyz + vViewPosition;
  vec3 kup = viewMatrix[1].xyz;
  vec3 back = normalize(-kl - kup * dot(-kl, kup) + kup * 14.0);
  kl = normalize(kl);
  float soft = dot(kn, kl) * 0.5 + 0.5;
  float shade = mix(0.35, 1.0, mpAO);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - metalnessFactor) * uKeyColor * (soft * soft * uKeyAt.w * shade);
  float edge = pow(1.0 - clamp(dot(kn, kv), 0.0, 1.0), 2.6) * smoothstep(-0.05, 0.75, dot(kn, back));
  totalEmissiveRadiance += uRim.rgb * (edge * uRim.w * shade) * (0.12 + diffuseColor.rgb);
}
`;

const ANISO = 8;

function tiled(size: number, texel: (x: number, y: number) => [number, number, number], srgb = false): DataTexture {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const c = texel(x, y);
      const i = (y * size + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  const t = new DataTexture(d, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = ANISO;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A normal map from a height function on the unit torus (heights in texels). */
function bumps(size: number, height: (u: number, v: number) => number, strength: number): DataTexture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  return tiled(size, (x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [127.5 - (dx / l) * 127.5, 127.5 - (dy / l) * 127.5, 127.5 + 127.5 / l];
  });
}

const made = new Map<string, DataTexture>();
const once = (k: string, f: () => DataTexture) => {
  let t = made.get(k);
  if (!t) made.set(k, (t = f()));
  return t;
};
const tau = Math.PI * 2;
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646);

const WEAVES = {
  /** Diagonal suiting twill. */
  twill: () => once('twill', () => bumps(128, (u, v) => Math.sin((u * 8 + v * 8) * tau) * 0.5 + Math.sin(u * 32 * tau) * 0.22 + Math.sin(v * 32 * tau) * 0.22, 1.6)),
  /** Over-under shirt cloth. */
  plain: () => once('plain', () => bumps(128, (u, v) => (Math.sin(u * 16 * tau) * Math.sign(Math.sin(v * 8 * tau)) + Math.sin(v * 16 * tau) * Math.sign(Math.sin(u * 8 * tau))) * 0.35, 1.3)),
  /** Pebbled leather: cells with soft creases between them. */
  leather: () =>
    once('leather', () => {
      seed = 77;
      const n = 11;
      const pts = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.15 + rnd() * 0.7) / n, (Math.floor(i / n) + 0.15 + rnd() * 0.7) / n]);
      return bumps(
        256,
        (u, v) => {
          let a = 9;
          let b = 9;
          for (const [px, py] of pts) {
            const dx = Math.abs(u - px);
            const dy = Math.abs(v - py);
            const d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy));
            if (d < a) {
              b = a;
              a = d;
            } else if (d < b) b = d;
          }
          return Math.min(1, (b - a) * n * 1.5) * 2.4;
        },
        0.9,
      );
    }),
  /** Short pile: fine directional noise, so velvet never looks like plastic. */
  pile: () =>
    once('pile', () => {
      seed = 9;
      const a = Array.from({ length: 14 }, () => [Math.floor(3 + rnd() * 34), Math.floor(rnd() * 12), rnd() * tau, 0.3 + rnd()]);
      return bumps(128, (u, v) => a.reduce((s, [fx, fy, p, k]) => s + Math.sin((u * fx + v * fy) * tau + p) * k * 0.09, 0), 2.2);
    }),
};
export type Weave = keyof typeof WEAVES;

const FADE_PARS = /* glsl */ `
uniform float uFade;
uniform vec4 uCover;
varying vec3 vBind;
float mpDither(vec2 p) {
  // Interleaved gradient noise: an even screen-door pattern.
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
`;
const FADE_MAIN = /* glsl */ `
if (uFade < 0.995 && mpDither(gl_FragCoord.xy) >= uFade) discard;
#ifdef MP_COVER
  if (dot(vBind, uCover.xyz) + uCover.w > 0.0) discard;
#endif
`;

interface Patch {
  /** Clip against the cover plane. */
  cover?: boolean;
  /** Hand the raw texture coordinates to the fragment shader as vMpUv. */
  uv?: boolean;
  /** Extra uniforms and globals. */
  uniforms?: Record<string, { value: unknown }>;
  pars?: string;
  /** Replaces how vertex colours (baked shade × tint) reach the surface colour. */
  color?: string;
  /** Runs after the normal map. */
  normal?: string;
  /** Replaces the direct diffuse and direct specular lines of the lighting model. */
  diffuse?: string;
  specular?: string;
  /** Runs just before the output colour is put together. */
  end?: string;
  key: string;
}

const DIFFUSE_LINE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
const SPECULAR_LINE = 'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;';

function patch<M extends MeshStandardMaterial>(m: M, shared: Shared, p: Patch): M {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, p.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uUnpack;\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position * uUnpack.w + uUnpack.xyz;');
    if (p.uv) s.vertexShader = s.vertexShader.replace('varying vec3 vBind;', 'varying vec3 vBind;\nvarying vec2 vMpUv;').replace('vBind = position', 'vMpUv = uv;\nvBind = position');
    let f = s.fragmentShader.replace('#include <common>', `${p.cover ? '#define MP_COVER\n' : ''}#include <common>\n${FADE_PARS}\n${PORTRAIT_PARS}\n${p.uv ? 'varying vec2 vMpUv;\n' : ''}float mpAO = 1.0;\n${p.pars ?? ''}`);
    f = f.replace('#include <alphahash_fragment>', FADE_MAIN);
    f = f.replace('#include <color_fragment>', `#ifdef USE_COLOR\nmpAO = clamp(max(vColor.r, max(vColor.g, vColor.b)), 0.0, 1.0);\n#endif\n${p.color ?? '#include <color_fragment>\nmpAO = 1.0;'}`);
    if (p.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal}`);
    let lit = ShaderChunk.lights_physical_pars_fragment;
    if (p.diffuse) lit = swap(lit, DIFFUSE_LINE, p.diffuse);
    if (p.specular) lit = swap(lit, SPECULAR_LINE, p.specular);
    if (p.diffuse || p.specular) f = f.replace('#include <lights_physical_pars_fragment>', lit);
    // Creases lose their reflections too.
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.indirectSpecular *= mpAO;\nreflectedLight.directSpecular *= mix(0.35, 1.0, mpAO);\n${PORTRAIT}${p.end ?? ''}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `mp-${p.key}-${p.cover ? 1 : 0}`;
  return m;
}

function swap(src: string, line: string, by: string): string {
  if (!src.includes(line)) throw new Error('three.js changed its lighting model: update characters/materials.ts');
  return src.replace(line, by);
}

/** Greyscale shade × a tint: the shade itself is what darkens reflections. */
const SHADED = '#include <color_fragment>\n';

/** Uses the richer physical model, or the plain one on low settings. */
const surface = (lite: boolean, p: MeshPhysicalMaterialParameters): MeshStandardMaterial => {
  if (!lite) return new MeshPhysicalMaterial(p);
  const { color, map, normalMap, roughnessMap, normalScale, roughness, metalness, envMapIntensity, side, vertexColors, emissive, emissiveIntensity } = p;
  const q = { color, map, normalMap, roughnessMap, normalScale, roughness, metalness, envMapIntensity, side, vertexColors, emissive, emissiveIntensity };
  return new MeshStandardMaterial(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)));
};

export interface SkinMaps {
  color: Texture;
  normal: Texture;
  rough: Texture;
}

export function skinMaterial(maps: SkinMaps, tint: Color, shared: Shared, lite: boolean) {
  const m = surface(lite, { map: maps.color, normalMap: maps.normal, roughnessMap: maps.rough, color: tint, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.85, specularIntensity: 0.8, sheen: 0.22, sheenRoughness: 0.45, sheenColor: new Color('#ffb9a0') });
  m.normalScale.set(0.9, 0.9);
  return patch(m, shared, {
    key: 'skin',
    cover: true,
    // Blood shows in the creases: shade turns red before it turns dark.
    color: '#ifdef USE_COLOR\ndiffuseColor.rgb *= pow(vec3(max(vColor.r, 0.02)), vec3(0.62, 1.12, 1.28));\n#endif',
    pars: 'vec3 mpSoftN;',
    normal: 'mpSoftN = normalize(mix(normal, nonPerturbedNormal, 0.6));',
    diffuse: /* glsl */ `{
      float ndl = dot(mpSoftN, directLight.direction);
      vec3 w = vec3(0.46, 0.17, 0.10);
      vec3 soft = clamp((vec3(ndl) + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0);
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * (1.0 - F);
    }`,
  });
}

export function eyeMaterial(map: Texture, shared: Shared, lite: boolean) {
  const m = surface(lite, { map, vertexColors: true, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 });
  return patch(m, shared, {
    key: 'eye',
    cover: true,
    color: '#ifdef USE_COLOR\ndiffuseColor.rgb *= mix(vec3(0.30, 0.22, 0.20), vec3(1.0), smoothstep(0.05, 0.75, vColor.r));\n#endif',
    // A catchlight that is always there: eyes without one look dead.
    end: /* glsl */ `{
      vec3 r = reflect(-geometryViewDir, geometryNormal);
      float g = pow(max(dot(r, normalize(vec3(-0.34, 0.52, 0.78))), 0.0), 260.0) * 1.5 + pow(max(dot(r, normalize(vec3(0.45, -0.35, 0.82))), 0.0), 60.0) * 0.12;
      totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * g * smoothstep(0.1, 0.6, mpAO);
    }`,
  });
}

export function hairMaterial(maps: { color: Texture; normal: Texture }, color: Color, shared: Shared, lite: boolean) {
  const m = surface(lite, { map: maps.color, normalMap: maps.normal, color, vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.6 });
  m.normalScale.set(0.7, 0.7);
  const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
  return patch(m, shared, {
    key: 'hair',
    cover: true,
    uniforms: { uGloss: { value: 0.85 + 0.15 * Math.min(1, light * 2.5) } },
    pars: 'uniform float uGloss;\nvec3 mpT;\nfloat mpStrand;',
    color: '#ifdef USE_COLOR\nfloat sh = max(vColor.r, 0.02);\ndiffuseColor.rgb *= pow(vec3(sh), vec3(0.9, 1.08, 1.18));\n#endif',
    // The strand direction is baked into the locks as their bitangent.
    normal: /* glsl */ `
    #ifdef USE_TANGENT
      mpT = normalize(vBitangent);
    #else
      mpT = normalize(cross(normal, vec3(1.0, 0.05, 0.0)));
    #endif
      mpStrand = texture2D(map, vMapUv).g - 0.8;`,
    diffuse: /* glsl */ `{
      float ndl = dot(geometryNormal, directLight.direction);
      float soft = clamp((ndl + 0.4) / 1.96, 0.0, 1.0);
      reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF;
    }`,
    specular: /* glsl */ `{
      vec3 h = normalize(directLight.direction + geometryViewDir);
      vec3 t1 = normalize(mpT + geometryNormal * (0.10 + mpStrand * 0.9));
      vec3 t2 = normalize(mpT + geometryNormal * (-0.16 + mpStrand * 0.9));
      float a = dot(t1, h), b = dot(t2, h);
      float s1 = pow(sqrt(max(0.0, 1.0 - a * a)), 110.0), s2 = pow(sqrt(max(0.0, 1.0 - b * b)), 28.0);
      float seen = smoothstep(-0.2, 0.55, dot(geometryNormal, directLight.direction));
      vec3 tinted = sqrt(max(material.diffuseColor, vec3(0.0)));
      reflectedLight.directSpecular += directLight.color * seen * uGloss * (s1 * 0.13 * mix(vec3(1.0), tinted, 0.45) + s2 * 0.17 * tinted);
    }`,
  });
}

export interface ClothSpec {
  roughness?: number;
  metalness?: number;
  weave?: Weave;
  /** Tiles per texture unit (a unit is 10 cm of cloth) and depth of the weave. */
  repeat?: number;
  depth?: number;
  /** Velvet and wool glow at grazing angles, in a lighter shade of their colour. */
  sheen?: number;
  sheenRoughness?: number;
  clearcoat?: number;
  anisotropy?: number;
  envMapIntensity?: number;
  /** Chalk stripes: spacing and width in texture units, and strength. */
  stripes?: { gap: number; width: number; strength: number };
  sequins?: { size: number };
  iridescence?: number;
  double?: boolean;
}

const SEQUINS = /* glsl */ `{
  vec2 p = vNormalMapUv * uSequin;
  float px = max(length(dFdx(p)), length(dFdy(p)));
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 cell = floor(p), q = fract(p) - 0.5;
  float near = 1.0 - smoothstep(0.35, 1.1, px);
  vec3 r = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
  vec3 t = normalize(cross(normal, vec3(0.13, 0.98, 0.17)));
  vec3 b = cross(normal, t);
  vec2 tilt = (r.xy - 0.5) * 0.95 + q * 0.55;
  normal = normalize(normal + (t * tilt.x + b * tilt.y) * mix(0.35, 1.0, near));
  float gap = smoothstep(0.52, 0.44, length(q));
  diffuseColor.rgb *= mix(1.0, 0.28 + 0.72 * gap, near) * mix(0.75, 1.3, r.z);
}`;

export function clothMaterial(color: Color, c: ClothSpec, shared: Shared, lite: boolean, cover = false) {
  const m = surface(lite, {
    color,
    vertexColors: true,
    roughness: c.roughness ?? 0.8,
    metalness: c.metalness ?? 0,
    envMapIntensity: c.envMapIntensity ?? 1,
    ...(c.double ? { side: DoubleSide } : {}),
    ...(c.sheen ? { sheen: c.sheen, sheenRoughness: c.sheenRoughness ?? 0.4, sheenColor: color.clone().lerp(new Color('#fff2e6'), 0.35) } : {}),
    ...(c.clearcoat ? { clearcoat: c.clearcoat, clearcoatRoughness: 0.25 } : {}),
    ...(c.anisotropy ? { anisotropy: c.anisotropy } : {}),
    ...(c.iridescence ? { iridescence: c.iridescence, iridescenceIOR: 1.6 } : {}),
  });
  const weave = c.sequins ? 'plain' : c.weave;
  if (weave) {
    const t = WEAVES[weave]().clone();
    t.repeat.setScalar(c.sequins ? 1 : (c.repeat ?? 3));
    t.needsUpdate = true;
    m.normalMap = t;
    m.normalScale.setScalar(c.sequins ? 0 : (c.depth ?? 0.5));
  }
  const stripes = c.stripes;
  return patch(m, shared, {
    key: `cloth-${stripes ? 's' : ''}${c.sequins ? 'q' : ''}`,
    cover,
    uniforms: { ...(stripes ? { uStripe: { value: new Vector3(stripes.gap, stripes.width, stripes.strength) } } : {}), ...(c.sequins ? { uSequin: { value: 1 / c.sequins.size } } : {}) },
    pars: `${stripes ? 'uniform vec3 uStripe;' : ''}${c.sequins ? 'uniform float uSequin;' : ''}`,
    color: `${SHADED}${
      stripes
        ? /* glsl */ `{
      float u = vNormalMapUv.x / ${(c.repeat ?? 3).toFixed(1)};
      float d = abs(fract(u / uStripe.x + 0.5) - 0.5) * uStripe.x, aa = fwidth(u);
      float line = 1.0 - smoothstep(uStripe.y * 0.5 - aa * 0.5, uStripe.y * 0.5 + aa, d);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.80, 0.86) * mpAO, line * uStripe.z);
    }`
        : ''
    }`,
    normal: c.sequins ? SEQUINS : undefined,
  });
}

/** Jewellery, buttons, teeth: the colour is in the vertices. */
export function trinketMaterial(kind: 'metal' | 'gem' | 'gloss' | 'pearl' | 'teeth' | 'fuzz', shared: Shared, lite: boolean) {
  const P: Record<typeof kind, MeshPhysicalMaterialParameters> = {
    metal: { metalness: 1, roughness: 0.2, envMapIntensity: 1.5 },
    gem: { metalness: 0.15, roughness: 0.04, envMapIntensity: 2.8, clearcoat: 1, iridescence: 0.35, emissive: '#ffffff', emissiveIntensity: 0.0 },
    gloss: { roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12 },
    pearl: { roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.55, iridescenceIOR: 1.45, sheen: 0.4, sheenColor: '#ffe3ef' },
    teeth: { roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.8 },
    fuzz: { roughness: 0.62, side: DoubleSide },
  };
  const m = surface(lite, { vertexColors: true, ...P[kind] });
  return patch(m, shared, { key: 'trinket', cover: kind === 'teeth' || kind === 'fuzz', color: SHADED });
}

/**
 * Plush fur drawn as nested shells: every shell keeps only the parts that are inside a strand, and strands
 * thin out and end at different heights. The vertex colour holds shade, height above the skin and shade again.
 */
export function furMaterial(color: Color, shared: Shared, lite: boolean) {
  const m = surface(lite, { color, vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.9, sheen: 0.7, sheenRoughness: 0.4, sheenColor: color.clone().lerp(new Color('#ffffff'), 0.5) });
  return patch(m, shared, {
    key: 'fur',
    uv: true,
    pars: 'vec2 mpTuft;',
    color: /* glsl */ `{
      float shade = max(vColor.b, 1e-3), h = vColor.g / shade;
      vec2 g = vMpUv * 58.0;
      g += h * h * vec2(1.1 * sin(vMpUv.y * 23.0 + vMpUv.x * 25.13274), 0.7 * sin(vMpUv.y * 9.0 + vMpUv.x * 18.84956));
      vec2 id = floor(g);
      id.x = mod(id.x, 58.0);
      vec3 r = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
      vec2 q = fract(g) - 0.5 + (r.xy - 0.5) * 0.4;
      float clump = 0.78 + 0.22 * sin(vMpUv.y * 34.0 + 2.5 * sin(vMpUv.x * 31.41593));
      float len = (0.45 + 0.55 * r.z) * clump;
      float rad = 0.74 * (1.0 - h / len);
      if (h > 0.03 && (rad <= 0.0 || dot(q, q) > rad * rad)) discard;
      diffuseColor.rgb *= shade * mix(0.50, 1.05, smoothstep(0.0, 0.75, h)) * mix(0.92, 1.05, r.x);
      mpAO = shade;
      mpTuft = q;
    }`,
    normal: /* glsl */ `{
      vec3 t = normalize(cross(normal, vec3(0.13, 0.98, 0.17)));
      normal = normalize(normal + (t * mpTuft.x + cross(normal, t) * mpTuft.y) * 0.9);
    }`,
    diffuse: /* glsl */ `{
      float ndl = dot(geometryNormal, directLight.direction);
      reflectedLight.directDiffuse += clamp((ndl + 0.45) / 2.1, 0.0, 1.0) * directLight.color * diffuseBRDF;
    }`,
  });
}
