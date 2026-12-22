import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import tableUrl from '../assets/casino/table.glb?url';
import { faceoffOf } from '../store/faceoff';
import { useGame } from '../store/gameStore';
import { useFontsReady } from './CenterProps';
import { foliageMaterial, frondGeometry } from './foliage';
import { Kit } from './kit';
import { FRAME_WORLD } from './layout';
import { FLOOR_Y, lightState, PENDANTS, TABLE_HALF, TABLE_TOP } from './lighting';
import { Skyline } from './lounge/Skyline';
import { Hall } from './lounge/Hall';

// The high-roller lounge at night. The hall itself (walls, bar, slots, roulette, booths, chandeliers) is a
// Blender model with baked light (see lounge/Hall.tsx and tools/casino). What is built here: the card table
// with its printed felt, the two low pendants over it, and the palms (they sway).

export { FLOOR_Y, TABLE_HALF, TABLE_TOP };

/** The felt is a little smaller than the table: the wooden racetrack with its cup holders runs round it. */
const FELT = 49.2;

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rng(seed: number) {
  let s = seed % 2147483647 || 7;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** The card table's felt: deep green with fibres, gold lines round the board and a suit in each corner. */
function felt(): CanvasTexture {
  const S = 2048;
  const k = S / FELT;
  return canvas(S, S, (g) => {
    const grad = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.75);
    grad.addColorStop(0, '#13553b');
    grad.addColorStop(1, '#0b3a28');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    const r = rng(17);
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(0,20,10,${0.18 * r()})` : `rgba(80,160,120,${0.08 * r()})`;
      const x = r() * S;
      const y = r() * S;
      g.fillRect(x, y, 1 + r() * 2, 1);
    }
    g.strokeStyle = '#c9a24e';
    g.lineWidth = 6;
    const ring = (half: number) => g.strokeRect(S / 2 - half * k, S / 2 - half * k, half * 2 * k, half * 2 * k);
    ring(FRAME_WORLD + 0.55);
    g.lineWidth = 2.5;
    ring(FRAME_WORLD + 1);
    ring(24.2);
    // A suit in a gold ring at each corner, between the players.
    const at = (FRAME_WORLD + 1 + 24.2) / 2;
    g.fillStyle = '#c9a24e';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['\u2660', '\u2665', '\u2666', '\u2663'].forEach((suit, s) => {
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((s * Math.PI) / 2);
      g.translate(at * k, at * k);
      g.rotate(-Math.PI / 4);
      g.beginPath();
      g.arc(0, 0, 1.25 * k, 0, Math.PI * 2);
      g.lineWidth = 4;
      g.stroke();
      g.font = `${Math.round(1.7 * k)}px "DejaVu Sans", "Segoe UI Symbol", "Apple Symbols", system-ui, sans-serif`;
      g.fillText(`${suit}\ufe0e`, 0, 0.06 * k);
      g.restore();
    });
  });
}

// ---------------------------------------------------------------------------
// The card table under the pendants: modelled in Blender (padded stitched rail, racetrack with brass cup
// holders, carved pedestal), with the printed felt laid on top.
// ---------------------------------------------------------------------------

function CasinoTable() {
  const ready = useFontsReady();
  const feltMap = useMemo(() => (ready ? felt() : null), [ready]);
  const gltf = useGLTF(tableUrl, false, false, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  useMemo(() => {
    gltf.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
  }, [gltf]);
  return (
    <group>
      <primitive object={gltf.scene} scale={50} />
      {feltMap ? (
        <mesh rotation-x={-Math.PI / 2} position={[0, TABLE_TOP + 0.01, 0]} receiveShadow>
          <planeGeometry args={[FELT, FELT]} />
          <meshPhysicalMaterial map={feltMap} roughness={0.95} sheen={1} sheenColor="#4fb88a" sheenRoughness={0.6} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The two low pendants: green enamel shades, brass rods to the ceiling and a glowing bulb inside. */
/** Where the pendants' rods meet the dome. */
const ROD_TOP = 190;

function Pendants() {
  const geo = useMemo(() => {
    const pts = [
      [0.6, 3.2],
      [1.4, 3.0],
      [2.6, 2.2],
      [4.2, 0.8],
      [5.4, 0],
      [5.5, -0.15],
    ].map(([r, y]) => new Vector2(r, y));
    return new LatheGeometry(pts, 48);
  }, []);
  const mats = useMemo(
    () => ({
      shade: new MeshPhysicalMaterial({ color: '#0f3d2c', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, side: DoubleSide }),
      inner: new MeshBasicMaterial({ color: new Color('#fff1d6').multiplyScalar(0.75), side: DoubleSide, toneMapped: false }),
      brass: new MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.3 }),
      bulb: new MeshBasicMaterial({ color: new Color('#fff4e0').multiplyScalar(2.6), toneMapped: false }),
    }),
    [],
  );
  const bulbs = useRef<Mesh[]>([]);
  const hung = useRef<Group>(null);
  useFrame(({ size }, dt) => {
    // They hang where they look best, and go up when they would hide a face or the board: a phone looks
    // over them from far back, the map view from above.
    const st = useGame.getState();
    const show = st.playing?.event.t;
    const face = show === 'gameOver' || show === 'finale' || st.game?.phase === 'gameOver' || (!show && !!st.game && !!faceoffOf(st.game));
    const goal = st.screen !== 'game' ? 0 : st.settings.view === 'top' ? 90 : face || size.width < size.height * 1.25 ? 48 : 2.6;
    if (hung.current) hung.current.position.y += (goal - hung.current.position.y) * (1 - Math.exp(-Math.min(0.05, dt) * (face ? 4 : 2.2)));
    const p = lightState.pendantPower;
    for (const b of bulbs.current) if (b) (b.material as MeshBasicMaterial).color.copy(lightState.pendantColor).multiplyScalar(2.6 * p);
  });
  return (
    <group ref={hung}>
      {PENDANTS.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          <mesh geometry={geo} material={mats.shade} castShadow={false} />
          <mesh geometry={geo} material={mats.inner} scale={[0.97, 0.97, 0.97]} position-y={-0.08} />
          <mesh
            ref={(m) => {
              if (m) bulbs.current[i] = m;
            }}
            position-y={1.2}
            material={mats.bulb}
          >
            <sphereGeometry args={[0.9, 16, 12]} />
          </mesh>
          <mesh position-y={3.6} material={mats.brass}>
            <cylinderGeometry args={[0.7, 0.9, 1.2, 16]} />
          </mesh>
          <mesh position-y={(ROD_TOP - p.y) / 2 + 3.6} material={mats.brass}>
            <cylinderGeometry args={[0.16, 0.16, ROD_TOP - p.y - 4, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const PALM_SPOTS: [number, number][] = [
  [-195, -195],
  [195, -195],
  [-195, 195],
  [195, 195],
  [-177, -160],
  [177, -160],
];

function Palms() {
  const built = useMemo(() => {
    const bark = new MeshStandardMaterial({ color: '#5a4030', roughness: 0.95 });
    const frond = foliageMaterial({ kind: 'frond', color: '#3d7a3a', sway: 0.012, translucency: 0.5, base: 0 });
    const kit = new Kit();
    PALM_SPOTS.forEach(([x, z], i) => {
      const base = FLOOR_Y + 25;
      const h = 82 + (i % 3) * 14;
      for (let k = 0; k < 9; k++) kit.cyl(2.3 - k * 0.12, 2.5 - k * 0.12, h / 9, bark, x + Math.sin(k * 0.7) * 0.6, base + (k * h) / 9, z, 10);
      // Fronds stay separate meshes: their sway pivots on the mesh origin, the top of the trunk.
      const fan = new Mesh(frondGeometry(14, i + 3, 40, 10), frond);
      fan.position.set(x, base + h, z);
      fan.rotation.y = i * 0.9;
      fan.castShadow = true;
      kit.extras.push(fan);
    });
    return kit.build();
  }, []);
  return <primitive object={built} />;
}

/** The lounge, the table and every set piece around it. */
export function Lounge() {
  const small = useGame(s => s.settings.quality === 'low');
  return (
    <group>
      {small ? <Skyline /> : <Hall />}
      <CasinoTable />
      <Pendants />
      {!small && <Palms />}
    </group>
  );
}
