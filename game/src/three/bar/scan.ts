import { Color, DataTexture, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, NoColorSpace, RepeatWrapping, RGBAFormat, ShaderChunk, SRGBColorSpace, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { picture } from './load';

// Scanned surfaces (all CC0). One picture holds the normal's x and y and the roughness; the other the colour, or for
// cloth that is dyed here a grey that only keeps the light and dark of the weave.

export type Scan = 'corduroy' | 'damask' | 'wool' | 'satin' | 'shearling' | 'herringbone' | 'linen' | 'velvet' | 'cotton' | 'leather' | 'walnut' | 'cherry' | 'ebony';
/** Centimetres across one repeat (and along it, where that differs), and whether it takes a dye. */
export const SCANS: Record<Scan, { cm: number; long?: number; dye: boolean }> = {
  corduroy: { cm: 27, dye: true },
  damask: { cm: 25, long: 38, dye: true },
  wool: { cm: 27, dye: true },
  satin: { cm: 26, dye: true },
  shearling: { cm: 34, dye: true },
  herringbone: { cm: 27, dye: true },
  linen: { cm: 27, dye: true },
  velvet: { cm: 28, dye: true },
  cotton: { cm: 27, dye: true },
  leather: { cm: 40, dye: true },
  walnut: { cm: 100, dye: false },
  cherry: { cm: 100, dye: false },
  ebony: { cm: 100, dye: false },
};
const FILES = import.meta.glob<string>('../../assets/scan/*.webp', { eager: true, query: '?url', import: 'default' });
const file = (name: string) => FILES[`../../assets/scan/${name}.webp`];

const dot = (r: number, g: number, b: number, srgb = false) => {
  const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
};
/** Stand-ins while the pictures load: they keep the shader the same, so nothing is compiled twice. */
export const FLAT = { normal: dot(128, 128, 200), grey: dot(188, 188, 188, true) };

/** `n` pictures: rebuild the normal's z, and read the roughness from blue. */
export const PACKED_NORMAL = ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 0.0 ); mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );');
export const PACKED_ROUGH = 'float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).b;';
export function unpack(s: WebGLProgramParametersWithUniforms) {
  s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', PACKED_NORMAL).replace('#include <roughnessmap_fragment>', PACKED_ROUGH);
}

/** Puts a scan's pictures on a material; `repeat` is repeats per texture unit. */
export function wear(m: MeshPhysicalMaterial, name: Scan, repeat: [number, number], turn = 0) {
  m.map = FLAT.grey;
  m.normalMap = FLAT.normal;
  const place = (t: Texture) => {
    const c = t.clone();
    c.repeat.set(...repeat);
    c.rotation = turn;
    c.needsUpdate = true;
    return c;
  };
  void Promise.all([picture(file(`${name}.d`), { repeat: true, aniso: 8 }), picture(file(`${name}.n`), { repeat: true, data: true, aniso: 8 })]).then(([d, n]) => {
    m.map = place(d);
    m.normalMap = place(n);
    m.needsUpdate = true;
  });
}

/** A scanned material. Dyeable ones take `color` as it is (their picture averages to a half). */
export function scanned(name: Scan, p: MeshPhysicalMaterialParameters & { repeat: [number, number]; turn?: number; depth?: number }): MeshPhysicalMaterial {
  const { repeat, turn, depth = 1, color = '#ffffff', ...rest } = p;
  const m = new MeshPhysicalMaterial({ roughness: 1, metalness: 0, ...rest });
  m.color.copy(new Color(color));
  if (SCANS[name].dye) m.color.multiplyScalar(2);
  m.normalScale.set(depth, depth);
  wear(m, name, repeat, turn);
  m.onBeforeCompile = unpack;
  m.customProgramCacheKey = () => 'scan';
  return m;
}
