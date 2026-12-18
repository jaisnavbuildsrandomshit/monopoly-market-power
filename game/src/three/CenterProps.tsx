import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, CanvasTexture, CylinderGeometry, FrontSide, InstancedMesh, MeshPhysicalMaterial, Object3D, SRGBColorSpace, type Side } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { BANK_SPOT, FUND_SPOT, SURFACE_Y } from './layout';
import { surfaces } from './surfaces';
import { drawIcon } from './tileAtlas';

/**
 * Clear glass without the cost of transmission: nearly invisible face-on, mirror-bright at grazing
 * angles (Fresnel), so the jar reads by its edges and reflections the way real glass does.
 */
function glassMaterial(side: Side) {
  const m = new MeshPhysicalMaterial({
    color: '#eef8ff',
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMapIntensity: 2.4,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
    side,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
      gl_FragColor.a = clamp(opacity + fres * 0.8, 0.0, 0.92);`,
    );
  };
  return m;
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  draw(c);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    FONTS_READY.then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

/** The title inlaid in brass across the middle of the board. */
function TitlePlate() {
  const ready = useFontsReady();
  const tex = useMemo(
    () =>
      ready
        ? canvasTex(2048, 512, (c) => {
            const g = c.createLinearGradient(0, 80, 0, 420);
            g.addColorStop(0, '#fff0c2');
            g.addColorStop(0.45, '#f0c060');
            g.addColorStop(1, '#a8701e');
            c.fillStyle = g;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            let size = 232;
            c.font = `800 ${size}px "Unbounded", system-ui, sans-serif`;
            while (c.measureText('MARKET POWER').width > 1900 && size > 80) {
              size -= 8;
              c.font = `800 ${size}px "Unbounded", system-ui, sans-serif`;
            }
            c.fillText('MARKET POWER', 1024, 220);
            c.font = '600 64px "Inter Variable", system-ui, sans-serif';
            c.fillStyle = '#e8c27a';
            c.fillText('Own the market. Mind the regulator.', 1024, 420);
          })
        : null,
    [ready],
  );
  if (!tex) return null;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, SURFACE_Y - 0.035, -1.4]} receiveShadow>
      <planeGeometry args={[15.5, 3.875]} />
      <meshPhysicalMaterial map={tex} transparent metalness={0.95} roughness={0.24} clearcoat={0.6} clearcoatRoughness={0.2} depthWrite={false} />
    </mesh>
  );
}

function Deck({ name, color, icon, position, rotation }: { name: string; color: string; icon: string; position: [number, number, number]; rotation: number }) {
  const ready = useFontsReady();
  const top = useMemo(
    () =>
      ready
        ? canvasTex(512, 720, (c) => {
            c.fillStyle = '#f7f1e3';
            c.fillRect(0, 0, 512, 720);
            c.strokeStyle = color;
            c.lineWidth = 18;
            c.strokeRect(24, 24, 464, 672);
            drawIcon(c, icon, 256, 300, 2.4, color);
            c.fillStyle = '#1d2a26';
            c.font = '800 54px "Unbounded", system-ui, sans-serif';
            c.textAlign = 'center';
            c.fillText(name, 256, 560);
          })
        : null,
    [ready, name, color, icon],
  );
  const geo = useMemo(() => new RoundedBoxGeometry(2.2, 0.06, 3.1, 2, 0.02), []);
  return (
    <group position={position} rotation-y={rotation}>
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <mesh key={k} geometry={geo} position={[Math.sin(k * 1.7) * 0.04, 0.03 + k * 0.065, Math.cos(k * 1.3) * 0.04]} castShadow receiveShadow>
          <meshPhysicalMaterial color={k === 5 ? '#f7f1e3' : '#e7dcc4'} roughness={0.5} clearcoat={0.3} clearcoatRoughness={0.25} />
        </mesh>
      ))}
      {top ? (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03 + 5 * 0.065 + 0.032, 0]}>
          <planeGeometry args={[2.08, 2.98]} />
          <meshPhysicalMaterial map={top} roughness={0.45} clearcoat={0.5} clearcoatRoughness={0.22} />
        </mesh>
      ) : null}
    </group>
  );
}

/** A glass vault whose pile of gold grows with the Public Fund. */
function Vault() {
  const fund = useGame((s) => s.visual.fund);
  const ref = useRef<InstancedMesh>(null);
  const pile = useRef(0);
  const coinGeo = useMemo(() => new CylinderGeometry(0.22, 0.22, 0.06, 20), []);
  const coinMat = useMemo(() => new MeshPhysicalMaterial({ color: '#f3c04f', metalness: 1, roughness: 0.3, roughnessMap: surfaces.wear(1) }), []);
  const glassBack = useMemo(() => glassMaterial(BackSide), []);
  const glassFront = useMemo(() => glassMaterial(FrontSide), []);
  const brassRough = useMemo(() => surfaces.wear(1), []);
  const dummy = useMemo(() => new Object3D(), []);
  const ready = useFontsReady();
  const label = useMemo(
    () =>
      ready
        ? canvasTex(512, 160, (c) => {
            c.fillStyle = '#f2d18a';
            c.font = '700 52px "Unbounded", system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('Public Fund', 256, 56);
            c.font = '700 54px "Inter Variable", system-ui, sans-serif';
            c.fillStyle = '#fff6df';
            c.fillText(`$${fund.toLocaleString('en-US')}`, 256, 122);
          })
        : null,
    [ready, fund],
  );

  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const target = Math.min(120, Math.round(fund / 15));
    pile.current += (target - pile.current) * Math.min(1, dt * 3);
    const n = Math.round(pile.current);
    for (let k = 0; k < n; k++) {
      const layer = Math.floor(k / 7);
      const a = (k % 7) * 0.9 + layer * 0.5;
      const r = (k % 7) === 0 ? 0 : 0.42;
      dummy.position.set(Math.cos(a) * r, 0.08 + layer * 0.065, Math.sin(a) * r);
      dummy.rotation.set(Math.sin(k) * 0.08, k, Math.cos(k) * 0.08);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[FUND_SPOT.x, SURFACE_Y, FUND_SPOT.z]}>
      <mesh position={[0, 0.06, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[1.12, 1.2, 0.12, 48]} />
        <meshPhysicalMaterial color="#c99a46" metalness={1} roughness={0.42} roughnessMap={brassRough} />
      </mesh>
      <instancedMesh ref={ref} args={[coinGeo, coinMat, 120]} castShadow />
      {/* Thick glass: the far wall first, then the near wall, each brightening at its edges. */}
      <mesh position={[0, 1.0, 0]} material={glassBack} renderOrder={1}>
        <cylinderGeometry args={[1.0, 1.0, 1.8, 64, 1, true]} />
      </mesh>
      <mesh position={[0, 1.0, 0]} material={glassFront} renderOrder={2}>
        <cylinderGeometry args={[1.0, 1.0, 1.8, 64, 1, true]} />
      </mesh>
      <mesh position={[0, 1.95, 0]} castShadow>
        <cylinderGeometry args={[1.08, 1.08, 0.12, 48]} />
        <meshPhysicalMaterial color="#c99a46" metalness={1} roughness={0.42} roughnessMap={brassRough} />
      </mesh>
      <mesh position={[0, 2.1, 0]} castShadow>
        <sphereGeometry args={[0.16, 24, 16]} />
        <meshPhysicalMaterial color="#c99a46" metalness={1} roughness={0.3} />
      </mesh>
      {label ? (
        <mesh position={[0, 0.02, 1.65]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.6, 0.81]} />
          <meshStandardMaterial map={label} transparent roughness={0.45} metalness={0.35} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The bank: a neat stack of gold bars where purchases are paid. */
function Bank() {
  const bars = useMemo(() => {
    const out: [number, number, number, number][] = [];
    for (let layer = 0; layer < 4; layer++)
      for (let k = 0; k < 4 - layer; k++) out.push([(k - (3 - layer) / 2) * 0.62, 0.13 + layer * 0.26, layer % 2 ? 0.1 : -0.1, layer * 0.08]);
    return out;
  }, []);
  const geo = useMemo(() => new RoundedBoxGeometry(0.56, 0.24, 1.1, 2, 0.04), []);
  // Fingerprints and handling marks: real gold is never evenly glossy.
  const barRough = useMemo(() => surfaces.wear(1), []);
  return (
    <group position={[BANK_SPOT.x, SURFACE_Y, BANK_SPOT.z]} rotation-y={-0.6}>
      {bars.map(([x, y, z, r], k) => (
        <mesh key={k} geometry={geo} position={[x, y, z]} rotation-y={r} castShadow receiveShadow>
          <meshPhysicalMaterial color="#f3c04f" metalness={1} roughness={0.34} roughnessMap={barRough} />
        </mesh>
      ))}
    </group>
  );
}

export function CenterProps() {
  return (
    <group>
      <TitlePlate />
      <Deck name="Market Shock" color="#e2513a" icon="chart" position={[-7.7, SURFACE_Y, -7.5]} rotation={0.3} />
      <Deck name="Policy Desk" color="#3157c9" icon="columns" position={[7.7, SURFACE_Y, -7.5]} rotation={-0.3} />
      <Vault />
      <Bank />
    </group>
  );
}
