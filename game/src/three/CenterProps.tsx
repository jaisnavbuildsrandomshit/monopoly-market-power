import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { inked } from './ink/inked';
import { C, Deco, disposeModel } from './kit';
import { BANK_SPOT, DECK_AT, FUND_SPOT, SURFACE_Y } from './layout';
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

const INK = '#150c1e';

/** The back of a card: a burst in the deck's colour, a sticker and one loud word. */
function cardBack(word: string, color: string, light: string, icon: string, ink: string) {
  return canvasTex(384, 544, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 384, 544);
    c.fillStyle = light;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      c.beginPath();
      c.moveTo(192, 220);
      c.lineTo(192 + Math.cos(a) * 600, 220 + Math.sin(a) * 600);
      c.lineTo(192 + Math.cos(a + Math.PI / 12) * 600, 220 + Math.sin(a + Math.PI / 12) * 600);
      c.fill();
    }
    const spikes = (r0: number, r1: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const r = k % 2 ? r0 : r1 * (0.9 + 0.1 * Math.sin(k * 3.1));
        c.lineTo(192 + Math.cos(a) * r, 220 + Math.sin(a) * r);
      }
      c.fill();
    };
    spikes(112, 168, INK);
    spikes(100, 148, '#fff6df');
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      drawIcon(c, icon, 192 + Math.cos(a) * 7, 220 + Math.sin(a) * 7, 2, INK, INK);
    }
    drawIcon(c, icon, 192, 220, 2, ink, '#fff6df');
    c.font = '400 104px "Anton", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.save();
    c.translate(192, 442);
    c.rotate(-0.06);
    c.strokeStyle = INK;
    c.lineWidth = 22;
    c.strokeText(word, 0, 0);
    c.strokeText(word, 5, 8);
    c.fillStyle = '#ffd23f';
    c.fillText(word, 0, 0);
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 26;
    c.strokeRect(0, 0, 384, 544);
  });
}

/** A stack of cards. */
function Deck({ word, color, light, icon, ink, position, rotation }: { word: string; color: string; light: string; icon: string; ink: string; position: [number, number, number]; rotation: number }) {
  const ready = useFontsReady();
  const face = useMemo(() => (ready ? cardBack(word, color, light, icon, ink) : null), [ready, word, color, light, icon, ink]);
  useEffect(() => () => face?.dispose(), [face]);
  const geo = useMemo(() => new RoundedBoxGeometry(2.2, 0.07, 3.1, 1, 0.02), []);
  const mat = useMemo(() => inked(new MeshStandardMaterial({ roughness: 1 }), 0.7), []);
  const cards = useRef<InstancedMesh>(null);
  const count = 10;
  useLayoutEffect(() => {
    const m = cards.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    for (let k = 0; k < count; k++) {
      o.position.set(Math.sin(k * 2.3) * 0.05, 0.035 + k * 0.072, Math.cos(k * 1.7) * 0.05);
      o.rotation.set(0, Math.sin(k * 3.1) * 0.045, 0);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.set(k % 2 ? '#fff6df' : color));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [color]);
  return (
    <group position={position} rotation-y={rotation}>
      <instancedMesh ref={cards} args={[geo, mat, count]} castShadow receiveShadow />
      {face ? (
        <mesh rotation-x={-Math.PI / 2} position={[Math.sin((count - 1) * 2.3) * 0.05, count * 0.072 + 0.004, 0]} receiveShadow>
          <planeGeometry args={[2.16, 3.06]} />
          <meshStandardMaterial map={face} emissive="#ffffff" emissiveMap={face} emissiveIntensity={0.2} roughness={1} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The Public Fund: an open pot whose pile of gold grows with every tax, and what it holds painted at its foot. */
function Fund() {
  const fund = useGame((s) => s.visual.fund);
  const ref = useRef<InstancedMesh>(null);
  const pile = useRef(0);
  const coinGeo = useMemo(() => new CylinderGeometry(0.34, 0.34, 0.12, 12), []);
  const coinMat = useMemo(() => inked(new MeshStandardMaterial({ color: '#ffc531', metalness: 1, roughness: 0.6 }), 0.7), []);
  const dummy = useMemo(() => new Object3D(), []);
  const pot = useMemo(() => {
    const d = new Deco();
    d.cyl('matte', '#20122c', 1.24, 1.3, 0.12, 0, 0, 0, 24);
    d.lathe('matte', '#2f8a3a', [[1.02, 0], [1.2, 0.3], [1.22, 0.62], [1.08, 0.92], [0.94, 0.92], [0.94, 0.2], [0, 0.2]], 0, 0.1, 0, 28);
    d.ring('metal', C.gold, 1.08, 0.09, 0, 1.02, 0, { rx: Math.PI / 2 }, Math.PI * 2, 32);
    d.ring('metal', C.gold, 1.21, 0.06, 0, 0.5, 0, { rx: Math.PI / 2 }, Math.PI * 2, 32);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      d.ring('metal', C.brass, 0.2, 0.05, Math.sin(a) * 1.3, 0.66, Math.cos(a) * 1.3, { ry: a }, Math.PI * 2, 14);
    }
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(pot), [pot]);
  const ready = useFontsReady();
  const label = useMemo(
    () =>
      ready
        ? canvasTex(384, 144, (c) => {
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.lineJoin = 'round';
            c.strokeStyle = INK;
            for (const [text, y, size, col] of [['PUBLIC FUND', 34, 42, '#ffffff'], [`$${fund.toLocaleString('en-US')}`, 98, 68, '#ffd23f']] as const) {
              c.font = `400 ${size}px "Anton", sans-serif`;
              c.lineWidth = 14;
              c.strokeText(text, 192, y);
              c.fillStyle = col;
              c.fillText(text, 192, y);
            }
          })
        : null,
    [ready, fund],
  );
  useEffect(() => () => label?.dispose(), [label]);

  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const target = Math.min(48, Math.ceil(fund / 25));
    if (Math.abs(target - pile.current) < 0.01 && m.count === Math.round(pile.current)) return;
    pile.current += (target - pile.current) * Math.min(1, dt * 3);
    const n = Math.round(pile.current);
    for (let k = 0; k < n; k++) {
      const layer = Math.floor(k / 6);
      const a = k * 1.05 + layer * 0.5;
      const r = k % 6 === 0 ? 0.08 : 0.55 - layer * 0.045;
      dummy.position.set(Math.cos(a) * r, 0.38 + layer * 0.14, Math.sin(a) * r);
      dummy.rotation.set(Math.sin(k * 2.1) * 0.3, k, Math.cos(k * 1.3) * 0.3);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[FUND_SPOT.x, SURFACE_Y, FUND_SPOT.z]}>
      <primitive object={pot} />
      <instancedMesh ref={ref} args={[coinGeo, coinMat, 48]} castShadow frustumCulled={false} />
      {label ? (
        <mesh position={[0.1, 0.03, 1.6]} rotation-x={-Math.PI / 2} renderOrder={3}>
          <planeGeometry args={[2.5, 0.94]} />
          <meshBasicMaterial map={label} transparent depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The bank: a pyramid of fat gold bars, where purchases are paid. */
function Bank() {
  const model = useMemo(() => {
    const d = new Deco();
    d.prism('matte', '#20122c', 2.9, 2.0, 0.14, 0.3, 0, 0, 0);
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 3 - layer; k++) {
        const x = (k - (2 - layer) / 2) * 0.84;
        d.at(x, 0.14 + layer * 0.36, 0, 1, () => {
          d.cut('metal', layer % 2 ? '#ffd25a' : C.gold, [[-0.4, 0], [0.4, 0], [0.31, 0.34], [-0.31, 0.34]], 1.4, 0, 0, 0);
          d.box('metal', C.brass, 0.3, 0.02, 0.6, 0, 0.335, 0);
        }, { ry: layer * 0.05 });
      }
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(model), [model]);
  return <primitive object={model} position={[BANK_SPOT.x, SURFACE_Y, BANK_SPOT.z]} rotation-y={-0.6} />;
}

export function CenterProps() {
  return (
    <group>
      <Deck word="SHOCK!" color="#e0142f" light="#ff3d4f" icon="bolt" ink="#e0142f" position={[DECK_AT[0][0], SURFACE_Y, DECK_AT[0][1]]} rotation={0.3} />
      <Deck word="POLICY" color="#2f62f0" light="#5684ff" icon="columns" ink="#2447b0" position={[DECK_AT[1][0], SURFACE_Y, DECK_AT[1][1]]} rotation={-0.3} />
      <Fund />
      <Bank />
    </group>
  );
}
