import { BackSide, Color, DataTexture, MeshBasicMaterial, MeshToonMaterial, NearestFilter, RedFormat, type ColorRepresentation, type Material, type Mesh, type Object3D } from 'three';

// The cartoon look: three-step cel shading and warm ink outlines.

export const INK = '#2a1a14';

let ramp3: DataTexture | null = null;
export function toonRamp(): DataTexture {
  if (ramp3) return ramp3;
  ramp3 = new DataTexture(new Uint8Array([105, 190, 255]), 3, 1, RedFormat);
  ramp3.minFilter = NearestFilter;
  ramp3.magFilter = NearestFilter;
  ramp3.generateMipmaps = false;
  ramp3.needsUpdate = true;
  return ramp3;
}

const cache = new Map<string, MeshToonMaterial>();

/** A shared cel-shaded material. Emissive colours glow through bloom when intensity > 1. */
export function toon(color: ColorRepresentation, opts: { emissive?: ColorRepresentation; glow?: number; key?: string } = {}): MeshToonMaterial {
  const key = `${new Color(color).getHexString()}|${opts.emissive ?? ''}|${opts.glow ?? 0}|${opts.key ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new MeshToonMaterial({ color, gradientMap: toonRamp() });
    if (opts.emissive) {
      m.emissive = new Color(opts.emissive);
      m.emissiveIntensity = opts.glow ?? 1;
    }
    cache.set(key, m);
  }
  return m;
}

const inks = new Map<number, MeshBasicMaterial>();

/** Ink outline: a back-face shell pushed out along the normals (works for instanced meshes too). */
export function inkMaterial(thickness = 0.03): MeshBasicMaterial {
  let m = inks.get(thickness);
  if (m) return m;
  m = new MeshBasicMaterial({ color: INK, side: BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uInk = { value: thickness };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uInk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uInk;');
  };
  m.customProgramCacheKey = () => `ink${thickness}`;
  inks.set(thickness, m);
  return m;
}

/** Give every mesh under `root` an ink outline (skips glowing and transparent parts). */
export function outline(root: Object3D, thickness = 0.03): Object3D {
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as Mesh & { isInstancedMesh?: boolean };
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.userData.noInk || mesh.userData.isInk) return;
    const mat = mesh.material as Material & { transparent?: boolean; toneMapped?: boolean };
    if (Array.isArray(mat) || mat.transparent || mat.toneMapped === false) return;
    meshes.push(mesh);
  });
  for (const mesh of meshes) {
    const shell = new (mesh.constructor as typeof Mesh)(mesh.geometry, inkMaterial(thickness));
    shell.userData.isInk = true;
    shell.castShadow = false;
    shell.receiveShadow = false;
    mesh.add(shell);
  }
  return root;
}
