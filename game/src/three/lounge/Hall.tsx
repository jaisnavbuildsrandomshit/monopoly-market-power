import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  type Material,
  type Mesh,
  type MeshPhysicalMaterial,
  type MeshStandardMaterial,
  type Object3D,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import hallUrl from '../../assets/casino/hall.glb?url';
import lmAUrl from '../../assets/casino/lightmap_A.webp?url';
import lmBUrl from '../../assets/casino/lightmap_B.webp?url';
import lmInfo from '../../assets/casino/lightmaps.json';
import { lightState } from '../lighting';
import { lmUniforms, useBakedLight } from './lightmap';

// The hall, modelled in Blender (tools/casino) and lit by baked light. Here it is loaded, given its
// lightmaps, animated (neon, slot reels, lamps, the roulette rotor) and rendered once into the room's
// reflection environment.

const WARM_REF = new Color('#ffc98a');
const SCALE = 50;
/** Overall brightness of the baked light (the maps are normalised, this is the exposure). */
const GAIN = 0.75;
const info = lmInfo as { A: { scale: number }; B?: { scale: number } };

type Anim = { mat: MeshStandardMaterial; base: number; kind: string; i: number; offset?: number };

export function Hall() {
  const gltf = useGLTF(hallUrl, false, false, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const [texA, texB] = useLoader(TextureLoader, [lmAUrl, lmBUrl]);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const rotor = useRef<Object3D | null>(null);
  const reels = useRef<{ at: number; from: number; to: number; t0: number }[]>([]);

  const anims = useMemo<Anim[]>(() => [], []);

  useLayoutEffect(() => {
    for (const t of [texA, texB]) {
      t.flipY = false;
      t.colorSpace = SRGBColorSpace;
      t.channel = 1;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    lmUniforms.uLmNeonMap.value = texB;
    anims.length = 0;
    const seen = new Set<Material>();
    gltf.scene.traverse((o) => {
      if (o.name === 'rotor') rotor.current = o;
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = mesh.name === 'carpet';
      mesh.frustumCulled = true;
      if (mesh.name !== 'rotor') {
        mesh.updateMatrix();
        mesh.matrixAutoUpdate = false;
      }
      const m = mesh.material as MeshStandardMaterial;
      if (seen.has(m)) return;
      seen.add(m);
      const name = m.name;
      const hasLm = !!mesh.geometry.getAttribute('uv1');
      if (hasLm) useBakedLight(m, texA);
      if (name === 'glass' || name === 'crystal') {
        m.transparent = true;
        m.depthWrite = false;
        m.side = DoubleSide;
        m.envMapIntensity = 1.5;
      }
      if (name === 'crystal') {
        // a faint glint so the chandeliers sparkle
        m.emissive = new Color('#fff3dc');
        m.emissiveIntensity = 0.18;
        const i = anims.length;
        anims.push({ mat: m, base: 0.18, kind: 'crystal', i });
      }
      if (name === 'mirror') m.envMapIntensity = 2.2;
      // Cloth seen edge-on picks up a white sheen that washes the print out.
      if (name === 'baize' || name === 'felt') {
        (m as MeshPhysicalMaterial).sheen = 0;
        m.envMapIntensity = 0.15;
        m.roughness = 1;
      }
      // Lamps behind the bar glow like brandy: any brighter and they burn out to white tubes.
      if (name === 'shelf_light') {
        m.color.set('#1a0d04');
        m.emissive.set('#ff9436');
        m.emissiveIntensity = 2.1;
      }
      if (name === 'bulb_warm') {
        m.emissive.set('#ffb25e');
        m.emissiveIntensity = 3.4;
      }
      // Reel strips glow amber rather than paper white.
      if (name.startsWith('screen_')) {
        m.color.setScalar(0.1);
        m.emissive.set('#a07c4c');
      }
      if (m.emissive && m.emissiveIntensity > 0 && (name.startsWith('neon_') || name.startsWith('screen_') || name.startsWith('topper_') || name.startsWith('button') || name === 'bulb_warm' || name === 'shade_warm' || name === 'shelf_light' || name === 'dome_glow')) {
        const i = anims.length;
        anims.push({ mat: m, base: m.emissiveIntensity, kind: name.replace(/_.*/, '') + (name.startsWith('topper') ? name.slice(-2) : ''), i });
        if (name.startsWith('screen_') && m.emissiveMap) {
          m.emissiveMap.wrapT = RepeatWrapping;
          anims[i].offset = m.emissiveMap.offset.y;
          reels.current[i] = { at: 2 + i * 1.7, from: 0, to: 0, t0: -1 };
        }
      }
    });
  }, [gltf, texA, texB, anims]);

  // Render the finished hall into a reflection environment, once: glasses, gold and dice then reflect the real room.
  useEffect(() => {
    const root = gltf.scene.clone(true);
    root.scale.setScalar(SCALE);
    const envScene = new Scene();
    envScene.add(root);
    const prev = [lmUniforms.uLmWarm.value.clone(), lmUniforms.uLmNeon.value.clone()];
    applyLight(1, 1);
    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(envScene, 0, 0.5, 1200, { size: 128, position: new Vector3(0, 24, 0) });
    scene.environment = target.texture;

    scene.environmentIntensity = 0.55;
    lmUniforms.uLmWarm.value.copy(prev[0]);
    lmUniforms.uLmNeon.value.copy(prev[1]);
    pmrem.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gltf, gl, scene, texA, texB]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const warm = lightState.glowPower;
    const neon = lightState.neonPower;
    applyLight(warm, neon);
    for (const a of anims) {
      const m = a.mat;
      const k = a.kind;
      let f = 1;
      if (k.startsWith('neon')) f = neon * (0.94 + 0.06 * Math.sin(t * 29 + a.i * 3.1));
      else if (k.startsWith('topper')) f = (0.35 + 0.65 * (Math.sin(t * 3.2 + a.i * 1.3) > 0 ? 1 : 0.25)) * Math.min(1.2, neon + 0.1);
      else if (k === 'button') f = 0.3 + 0.7 * (Math.sin(t * 5 + a.i) > 0.2 ? 1 : 0);
      else if (k === 'screen') f = 0.85 + 0.15 * neon;
      else if (k === 'crystal') f = warm * (0.55 + 0.45 * Math.sin(t * 2.3) * Math.sin(t * 1.7 + 1.3));
      else f = warm;
      m.emissiveIntensity = a.base * f;
      if (k === 'screen' && m.emissiveMap) {
        const r = reels.current[a.i];
        if (r) {
          if (t > r.at && r.t0 < 0) {
            r.t0 = t;
            r.from = m.emissiveMap.offset.y;
            r.to = r.from - 0.125 * (6 + Math.floor((a.i * 7 + t) % 8));
          }
          if (r.t0 >= 0) {
            const u = Math.min(1, (t - r.t0) / 2.2);
            const e = 1 - (1 - u) ** 3;
            m.emissiveMap.offset.y = r.from + (r.to - r.from) * e;
            if (u >= 1) {
              r.t0 = -1;
              r.at = t + 5 + ((a.i * 3.7 + t) % 9);
            }
          }
        }
      }
    }
    if (rotor.current) rotor.current.rotation.y -= dt * 1.1;
  });

  return (
    <group>
      <primitive object={gltf.scene} scale={SCALE} />
      <CityWindows />
    </group>
  );
}

/** Two tall arched windows between the curtains on the south wall: the city at night (our own drawing). */
function CityWindows() {
  const { geo, map } = useMemo(() => {
    const w = 25;
    const h = 95;
    const r = w / 2;
    const shape = new Shape();
    shape.moveTo(-r, -h / 2);
    shape.lineTo(r, -h / 2);
    shape.lineTo(r, h / 2 - r);
    shape.absarc(0, h / 2 - r, r, 0, Math.PI, false);
    shape.lineTo(-r, -h / 2);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 512;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#070b1c');
    sky.addColorStop(0.55, '#1b2350');
    sky.addColorStop(0.8, '#5a3358');
    g.fillStyle = sky;
    g.fillRect(0, 0, 128, 512);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#cfd8ff';
    for (let i = 0; i < 50; i++) g.fillRect(rand() * 128, rand() * 200, 1, 1);
    g.beginPath();
    g.arc(88, 92, 13, 0, Math.PI * 2);
    g.fill();
    // two rows of towers, the far one paler, each with lit windows
    for (const [top, body, lit] of [
      [250, '#151a38', 0.22],
      [330, '#070914', 0.35],
    ] as const) {
      for (let x = -4; x < 128; ) {
        const bw = 16 + rand() * 24;
        const y = top + rand() * 80;
        g.fillStyle = body;
        g.fillRect(x, y, bw, 512 - y);
        for (let wy = y + 5; wy < 505; wy += 9) {
          for (let wx = x + 3; wx < x + bw - 4; wx += 6) {
            if (rand() < lit) {
              g.fillStyle = rand() < 0.8 ? '#f2b866' : '#8fd0ff';
              g.fillRect(wx, wy, 3, 4);
            }
          }
        }
        x += bw + 1;
      }
    }
    // brass glazing bars
    g.fillStyle = '#8a6a30';
    g.fillRect(62, 0, 4, 512);
    for (const y of [64, 176, 288, 400]) g.fillRect(0, y, 128, 4);
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    map.repeat.set(1 / w, 1 / h);
    map.offset.set(0.5, 0.5);
    return { geo: new ShapeGeometry(shape, 24), map };
  }, []);
  return (
    <group>
      {[-186.25, 186.25].map((x) => (
        <mesh key={x} geometry={geo} position={[x, 75, 236.9]} rotation-y={Math.PI}>
          <meshBasicMaterial map={map} />
        </mesh>
      ))}
    </group>
  );
}

/** Colours of the two lightmaps: warm follows the market mood, neon its flicker. Scale factors and pi are included. */
function applyLight(warm: number, neon: number) {
  const c = lightState.pendantColor;
  lmUniforms.uLmWarm.value.setRGB((c.r / WARM_REF.r) * warm, (c.g / WARM_REF.g) * warm, (c.b / WARM_REF.b) * warm).multiplyScalar(info.A.scale * Math.PI * GAIN);
  const n = neon * (info.B?.scale ?? 1) * Math.PI * GAIN;
  lmUniforms.uLmNeon.value.setRGB(n, n, n);
}

/** Fetches the hall ahead of time. */
export const preloadHall = () => useGLTF.preload(hallUrl, false, false, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
