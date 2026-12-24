// The shared material library. Materials are cached by name, so every wearable of a kind shares them and none is disposed with an item.
import { AdditiveBlending, Color, DoubleSide, type MeshPhysicalMaterial } from 'three';
import { mat } from './kit';
import { foilNormal, fuzzBump, hammerNormal, knitNormal, strawNormal, twillNormal } from './tex';

const lighter = (c: string, k: number) => new Color(c).offsetHSL(0, 0, k);

/** Papier-mâché: torn strips laid over one another, painted by hand, varnished long ago and chipped since. */
function papier(): MeshPhysicalMaterial {
  const m = mat('papier', { color: '#ffffff', vertexColors: true, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.32 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPm = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec3 vPm;
vec3 ph3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
float pn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ph3(i).x, ph3(i + vec3(1, 0, 0)).x, f.x), mix(ph3(i + vec3(0, 1, 0)).x, ph3(i + vec3(1, 1, 0)).x, f.x), f.y), mix(mix(ph3(i + vec3(0, 0, 1)).x, ph3(i + vec3(1, 0, 1)).x, f.x), mix(ph3(i + vec3(0, 1, 1)).x, ph3(i + vec3(1, 1, 1)).x, f.x), f.y), f.z); }
// Which strip lies on top here (its own number), and how near its edge is.
vec2 strips(vec3 p) {
  p += (vec3(pn3(p * 1.7), pn3(p * 1.7 + 9.0), pn3(p * 1.7 + 21.0)) - 0.5) * 0.45;
  vec3 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z), h = ph3(i + g), d = (g + h - f) * vec3(1.0, 1.7, 1.0);
    float k = dot(d, d);
    if (k < a) { b = a; a = k; id = h.x; } else if (k < b) b = k;
  }
  return vec2(id, sqrt(b) - sqrt(a));
}
vec2 pmS;
float pmChip;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
pmS = strips(vPm * 0.62);
float pmBrush = pn3(vPm * vec3(2.0, 9.0, 2.0));
pmChip = smoothstep(0.735, 0.76, pn3(vPm * 1.9 + 4.0) * 0.72 + pn3(vPm * 7.0) * 0.28 + 0.05 * (1.0 - smoothstep(0.0, 0.12, pmS.y)));
diffuseColor.rgb *= (0.90 + 0.14 * pmS.x) * (0.90 + 0.18 * pmBrush) * mix(0.80, 1.0, smoothstep(0.0, 0.07, pmS.y));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.38, 0.27) * (0.8 + 0.4 * pmBrush), pmChip);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (0.85 + 0.3 * pmBrush), 0.95, pmChip);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
{
  float h = pmS.x * 0.030 + smoothstep(0.0, 0.10, pmS.y) * 0.022 - pmChip * 0.035 + pmBrush * 0.010;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`,
      );
  };
  m.customProgramCacheKey = () => 'papier';
  return m;
}

export const M = {
  felt: (c: string): MeshPhysicalMaterial => mat(`felt${c}`, { color: c, roughness: 0.93, sheen: 1, sheenColor: lighter(c, 0.18), sheenRoughness: 0.5, bumpMap: fuzzBump(), bumpScale: 0.9 }),
  straw: (c: string): MeshPhysicalMaterial => mat(`straw${c}`, { color: c, roughness: 0.78, sheen: 0.6, sheenColor: lighter(c, 0.2), normalMap: strawNormal(), normalScale: { x: 0.9, y: 0.9 } as never }),
  gold: (): MeshPhysicalMaterial => mat('gold', { color: '#f2c14e', metalness: 1, roughness: 0.2, clearcoat: 0.25, clearcoatRoughness: 0.2, envMapIntensity: 1.2 }),
  brass: (): MeshPhysicalMaterial => mat('brass', { color: '#c79a3c', metalness: 1, roughness: 0.32, envMapIntensity: 1.1 }),
  steel: (): MeshPhysicalMaterial => mat('steel', { color: '#aeb6c0', metalness: 1, roughness: 0.34, normalMap: hammerNormal(), normalScale: { x: 0.55, y: 0.55 } as never, envMapIntensity: 1.1 }),
  polished: (c = '#d8dde4'): MeshPhysicalMaterial => mat(`polished${c}`, { color: c, metalness: 1, roughness: 0.12, envMapIntensity: 1.3 }),
  velvet: (c: string): MeshPhysicalMaterial => mat(`velvet${c}`, { color: c, roughness: 0.96, sheen: 1, sheenColor: lighter(c, 0.12), sheenRoughness: 0.35, bumpMap: fuzzBump(), bumpScale: 0.5 }),
  satin: (c: string): MeshPhysicalMaterial => mat(`satin${c}`, { color: c, roughness: 0.38, sheen: 1, sheenColor: lighter(c, 0.3), sheenRoughness: 0.25, clearcoat: 0.15 }),
  satinTwo: (c: string): MeshPhysicalMaterial => mat(`satin2${c}`, { color: c, roughness: 0.38, sheen: 1, sheenColor: lighter(c, 0.3), sheenRoughness: 0.25, side: DoubleSide }),
  knit: (c: string): MeshPhysicalMaterial => mat(`knit${c}`, { color: c, roughness: 1, sheen: 1, sheenColor: lighter(c, 0.25), sheenRoughness: 0.6, normalMap: knitNormal(), normalScale: { x: 1.1, y: 1.1 } as never }),
  cotton: (c = '#f4f0e8'): MeshPhysicalMaterial => mat(`cotton${c}`, { color: c, roughness: 0.9, sheen: 1, sheenColor: new Color('#ffffff'), sheenRoughness: 0.5, bumpMap: fuzzBump(), bumpScale: 0.4 }),
  lacquer: (c: string): MeshPhysicalMaterial => mat(`lacquer${c}`, { color: c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }),
  acetate: (c: string): MeshPhysicalMaterial => mat(`acetate${c}`, { color: c, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.6 }),
  rubber: (c: string): MeshPhysicalMaterial => mat(`rubber${c}`, { color: c, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
  plastic: (c: string): MeshPhysicalMaterial => mat(`plastic${c}`, { color: c, roughness: 0.42, clearcoat: 0.35 }),
  foil: (): MeshPhysicalMaterial => mat('foil', { color: '#ffffff', vertexColors: true, metalness: 0.9, roughness: 0.26, normalMap: foilNormal(), normalScale: { x: 0.7, y: 0.7 } as never, envMapIntensity: 1.2 }),
  leather: (c: string): MeshPhysicalMaterial => mat(`leather${c}`, { color: c, roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.4, normalMap: twillNormal(), normalScale: { x: 0.25, y: 0.25 } as never }),
  rope: (c: string): MeshPhysicalMaterial => mat(`rope${c}`, { color: c, roughness: 0.95, sheen: 0.8, sheenColor: lighter(c, 0.2), normalMap: twillNormal(), normalScale: { x: 1.4, y: 1.4 } as never }),
  papier,
  skin: (): MeshPhysicalMaterial => mat('skin', { color: '#ffffff', vertexColors: true, roughness: 0.55, sheen: 0.6, sheenColor: new Color('#ffb8a0'), clearcoat: 0.12, clearcoatRoughness: 0.5 }),
  wet: (c: string): MeshPhysicalMaterial => mat(`wet${c}`, { color: c, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }),
  feather: (): MeshPhysicalMaterial => mat('feather', { color: '#ffffff', vertexColors: true, roughness: 0.7, sheen: 1, sheenColor: new Color('#ffffff'), sheenRoughness: 0.4, side: DoubleSide }),
  fuzzy: (c: string): MeshPhysicalMaterial => mat(`fuzzy${c}`, { color: '#ffffff', vertexColors: true, roughness: 1, sheen: 1, sheenColor: lighter(c, 0.25), sheenRoughness: 0.6 }),
  glowSoft: (c: string): MeshPhysicalMaterial => mat(`glowsoft${c}`, { color: c, emissive: new Color(c), emissiveIntensity: 1, transparent: true, opacity: 0.18, depthWrite: false, blending: AdditiveBlending }),
  reflect: (): MeshPhysicalMaterial => mat('reflect', { color: '#f2f2ee', roughness: 0.25, clearcoat: 1, emissive: new Color('#9a9a90'), emissiveIntensity: 0.35 }),
  cloth: (): MeshPhysicalMaterial => mat('cloth', { color: '#ffffff', vertexColors: true, roughness: 0.92, sheen: 0.8, sheenColor: new Color('#ffffff'), sheenRoughness: 0.5, bumpMap: fuzzBump(), bumpScale: 0.5 }),
  vcol: (): MeshPhysicalMaterial => mat('vcol', { color: '#ffffff', vertexColors: true, roughness: 0.45, clearcoat: 0.4 }),
  bone: (): MeshPhysicalMaterial => mat('bone', { color: '#efe2c4', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, vertexColors: true }),
  glass: (c: string, op = 0.5): MeshPhysicalMaterial => mat(`glass${c}${op}`, { color: c, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: op, depthWrite: false, side: DoubleSide, envMapIntensity: 1.4 }),
  mirror: (c = '#9fc2d8'): MeshPhysicalMaterial => mat(`mirror${c}`, { color: c, metalness: 1, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6 }),
  glow: (c: string, k = 1.4): MeshPhysicalMaterial => mat(`glow${c}${k}`, { color: c, emissive: new Color(c), emissiveIntensity: k, roughness: 0.3, metalness: 0.2 }),
};
