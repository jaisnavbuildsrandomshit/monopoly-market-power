import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, CylinderGeometry, InstancedMesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { C, Deco, disposeModel } from './kit';
import { BANK_SPOT, FUND_SPOT, SURFACE_Y } from './layout';
import { surfaces } from './surfaces';
import { drawIcon } from './tileAtlas';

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

/** A stack of cards. */
function Deck({ name, color, icon, position, rotation }: { name: string; color: string; icon: string; position: [number, number, number]; rotation: number }) {
  const ready = useFontsReady();
  const face = useMemo(
    () =>
      ready
        ? canvasTex(512, 720, (c) => {
            c.fillStyle = '#140e16';
            c.fillRect(0, 0, 512, 720);
            c.strokeStyle = '#e0b358';
            c.lineWidth = 20;
            c.strokeRect(22, 22, 468, 676);
            c.lineWidth = 4;
            c.strokeRect(48, 48, 416, 624);
            // A deco sunburst behind the icon, which sits on a disc of the deck's colour.
            c.lineWidth = 6;
            for (let i = 0; i < 24; i++) {
              const a = (i / 24) * Math.PI * 2;
              c.beginPath();
              c.moveTo(256 + Math.cos(a) * 150, 300 + Math.sin(a) * 150);
              c.lineTo(256 + Math.cos(a) * (i % 2 ? 176 : 198), 300 + Math.sin(a) * (i % 2 ? 176 : 198));
              c.stroke();
            }
            c.fillStyle = color;
            c.beginPath();
            c.arc(256, 300, 136, 0, Math.PI * 2);
            c.fill();
            c.stroke();
            drawIcon(c, icon, 256, 300, 2.2, '#ffe9ad');
            c.fillStyle = '#ffdf8e';
            c.font = '800 56px "Bricolage Grotesque", system-ui, sans-serif';
            c.textAlign = 'center';
            c.fillText(name, 256, 590);
          })
        : null,
    [ready, name, color, icon],
  );
  // Forty cards, each a touch askew, gilt-edged with a few in the deck's colour.
  const geo = useMemo(() => new RoundedBoxGeometry(2.2, 0.016, 3.1, 2, 0.006), []);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.55 }), []);
  const cards = useRef<InstancedMesh>(null);
  const count = 40;
  useLayoutEffect(() => {
    const m = cards.current;
    if (!m) return;
    let seed = name.length * 131 + 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const o = new Object3D();
    const c = new Color();
    for (let k = 0; k < count; k++) {
      o.position.set((rnd() - 0.5) * 0.06, 0.01 + k * 0.017, (rnd() - 0.5) * 0.06);
      o.rotation.set(0, (rnd() - 0.5) * 0.05, 0);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.set(k % 7 === 0 ? color : k % 2 ? '#c99a46' : '#24161f'));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [name, color]);
  const top = count * 0.017;
  return (
    <group position={position} rotation-y={rotation}>
      <instancedMesh ref={cards} args={[geo, mat, count]} castShadow receiveShadow />
      {face ? (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.01 + top + 0.002, 0]}>
          <planeGeometry args={[2.08, 2.98]} />
          <meshPhysicalMaterial map={face} emissive="#ffffff" emissiveMap={face} emissiveIntensity={0.12} roughness={0.4} clearcoat={0.6} clearcoatRoughness={0.18} />
        </mesh>
      ) : null}
    </group>
  );
}

/** A golden drum whose pile of gold grows with the Public Fund. */
function Vault() {
  const fund = useGame((s) => s.visual.fund);
  const ref = useRef<InstancedMesh>(null);
  const pile = useRef(0);
  const coinGeo = useMemo(() => new CylinderGeometry(0.22, 0.22, 0.06, 20), []);
  const coinMat = useMemo(() => new MeshPhysicalMaterial({ color: '#f3c04f', metalness: 1, roughness: 0.3, roughnessMap: surfaces.wear(1) }), []);
  const dummy = useMemo(() => new Object3D(), []);
  // An open golden drum: lacquer foot, brass bars and a domed lid, so the coins show inside.
  const drum = useMemo(() => {
    const d = new Deco();
    d.cyl('enamel', C.lacquer, 1.14, 1.24, 0.12, 0, 0, 0, 40);
    d.ring('metal', C.gold, 1.08, 0.05, 0, 0.12, 0, { rx: Math.PI / 2 }, Math.PI * 2, 48);
    d.cyl('matte', '#3a0d18', 1.02, 1.02, 0.02, 0, 0.11, 0, 40);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      d.cyl('metal', C.gold, 0.035, 0.035, 1.72, Math.cos(a), 0.12, Math.sin(a), 8);
    }
    for (const y of [0.7, 1.3]) d.ring('metal', C.brass, 1.0, 0.035, 0, y, 0, { rx: Math.PI / 2 }, Math.PI * 2, 48);
    d.cyl('metal', C.gold, 1.08, 1.08, 0.12, 0, 1.84, 0, 40);
    d.cyl('enamel', C.lacquer, 0.55, 0.92, 0.2, 0, 1.96, 0, 40);
    d.ring('metal', C.gold, 0.56, 0.04, 0, 2.16, 0, { rx: Math.PI / 2 });
    d.ball('metal', C.gold, 0.18, 0, 2.28, 0);
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(drum), [drum]);
  const ready = useFontsReady();
  const label = useMemo(
    () =>
      ready
        ? canvasTex(512, 160, (c) => {
            c.fillStyle = '#f2d18a';
            c.font = '700 52px "Bricolage Grotesque", system-ui, sans-serif';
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
      <primitive object={drum} />
      <instancedMesh ref={ref} args={[coinGeo, coinMat, 120]} castShadow />
      {label ? (
        <mesh position={[0, 0.02, 1.65]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.6, 0.81]} />
          <meshStandardMaterial map={label} transparent roughness={0.45} metalness={0.35} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The bank: a neat stack of gold bars on a lacquer plinth, where purchases are paid. */
function Bank() {
  const geo = useMemo(() => new RoundedBoxGeometry(0.56, 0.24, 1.1, 2, 0.04), []);
  // Fingerprints and handling marks: real gold is never evenly glossy.
  const mat = useMemo(() => new MeshPhysicalMaterial({ color: '#ffc648', metalness: 1, roughness: 0.3, roughnessMap: surfaces.wear(1), envMapIntensity: 1.8, emissive: '#3a2400', emissiveIntensity: 0.5 }), []);
  const bars = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = bars.current;
    if (!m) return;
    const o = new Object3D();
    let n = 0;
    for (let layer = 0; layer < 4; layer++)
      for (let k = 0; k < 4 - layer; k++) {
        o.position.set((k - (3 - layer) / 2) * 0.62, 0.3 + layer * 0.26, layer % 2 ? 0.1 : -0.1);
        o.rotation.set(0, layer * 0.08, 0);
        o.updateMatrix();
        m.setMatrixAt(n++, o.matrix);
      }
    m.instanceMatrix.needsUpdate = true;
  }, []);
  const plinth = useMemo(() => {
    const d = new Deco();
    d.prism('enamel', C.lacquer, 2.9, 1.7, 0.14, 0.3, 0, 0, 0);
    d.prism('metal', C.brass, 2.8, 1.6, 0.035, 0.28, 0, 0.14, 0);
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(plinth), [plinth]);
  return (
    <group position={[BANK_SPOT.x, SURFACE_Y, BANK_SPOT.z]} rotation-y={-0.6}>
      <primitive object={plinth} />
      <instancedMesh ref={bars} args={[geo, mat, 10]} castShadow receiveShadow />
    </group>
  );
}

export function CenterProps() {
  return (
    <group>
      <Deck name="Market Shock" color="#e2513a" icon="chart" position={[-7.7, SURFACE_Y, -7.5]} rotation={0.3} />
      <Deck name="Policy Desk" color="#3157c9" icon="columns" position={[7.7, SURFACE_Y, -7.5]} rotation={-0.3} />
      <Vault />
      <Bank />
    </group>
  );
}
