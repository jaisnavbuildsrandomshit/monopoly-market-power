import { type BufferGeometry, Group, Mesh, MeshPhysicalMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { M } from './air';
import { picture } from './load';
import { FLAT, unpack } from './scan';
import chairUrl from '../../assets/bar/chair.glb?url';
import hideUrl from '../../assets/bar/chair.d.webp?url';
import reliefUrl from '../../assets/bar/chair.n.webp?url';

// The buttoned leather chairs round the table (Poly Haven, CC0). One shape and one leather for all of them.

const SIZE = 1.16;
let shape: Promise<BufferGeometry> | null = null;
let leather: MeshPhysicalMaterial | null = null;

function hide(): MeshPhysicalMaterial {
  if (leather) return leather;
  const m = new MeshPhysicalMaterial({ color: '#c9b3a6', map: FLAT.grey, normalMap: FLAT.normal, roughness: 0.9, clearcoat: 0.18, clearcoatRoughness: 0.35 });
  m.normalScale.set(1.2, 1.2);
  m.onBeforeCompile = unpack;
  m.customProgramCacheKey = () => 'scan';
  void Promise.all([picture(hideUrl, { aniso: 4, flip: false }), picture(reliefUrl, { data: true, aniso: 4, flip: false })]).then(([d, n]) => {
    m.map = d;
    m.normalMap = n;
    m.needsUpdate = true;
  });
  return (leather = m);
}

function load(): Promise<BufferGeometry> {
  return (shape ??= (async () => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(chairUrl);
    let g: BufferGeometry | null = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && !g) g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    });
    return g!;
  })());
}

/** A chair whose sitter faces −z, with its feet on the floor. It appears as soon as it has arrived. */
export function buildChair(): Group {
  const root = new Group();
  void load().then((g) => {
    const m = new Mesh(g, hide());
    m.scale.setScalar(M * SIZE);
    m.position.set(0, -2.4, -4.5);
    m.rotation.y = Math.PI;
    m.castShadow = m.receiveShadow = true;
    m.geometry.userData.shared = true;
    root.add(m);
  });
  return root;
}
