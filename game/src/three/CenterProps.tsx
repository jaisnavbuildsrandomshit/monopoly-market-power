import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { C, Deco, disposeModel, worn } from './kit';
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

/** The back of a card: a fine woven ground in the deck's colour, a double frame, a medallion and the deck's name. */
function cardBack(word: string, color: string, deep: string, icon: string) {
  const W = 512;
  const H = 726;
  const IVORY = '#e9dfc8';
  return canvasTex(W, H, (c) => {
    c.fillStyle = IVORY;
    c.fillRect(0, 0, W, H);
    c.fillStyle = color;
    c.fillRect(22, 22, W - 44, H - 44);
    // Engine turning: two families of fine curves that weave.
    c.save();
    c.beginPath();
    c.rect(40, 40, W - 80, H - 80);
    c.clip();
    c.lineWidth = 1.1;
    for (const [col, turn] of [[deep, 0], ['rgba(233,223,200,0.42)', Math.PI]] as const) {
      c.strokeStyle = col;
      for (let k = -40; k < 80; k++) {
        c.beginPath();
        for (let y = 0; y <= H; y += 8) {
          const x = k * 13 + Math.sin(y * 0.034 + k * 0.42 + turn) * 11 + y * 0.18 * (turn ? 1 : -1);
          if (y) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.stroke();
      }
    }
    c.restore();
    c.strokeStyle = IVORY;
    c.lineWidth = 3;
    c.strokeRect(38, 38, W - 76, H - 76);
    c.lineWidth = 1.4;
    c.strokeRect(47, 47, W - 94, H - 94);
    const disc = (r: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(W / 2, H * 0.44, r, 0, Math.PI * 2);
      c.fill();
    };
    disc(136, IVORY);
    disc(130, deep);
    c.strokeStyle = IVORY;
    c.lineWidth = 2;
    for (const r of [122, 116]) {
      c.beginPath();
      c.arc(W / 2, H * 0.44, r, 0, Math.PI * 2);
      c.stroke();
    }
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      c.beginPath();
      c.moveTo(W / 2 + Math.cos(a) * 105, H * 0.44 + Math.sin(a) * 105);
      c.lineTo(W / 2 + Math.cos(a) * 114, H * 0.44 + Math.sin(a) * 114);
      c.stroke();
    }
    drawIcon(c, icon, W / 2, H * 0.44, 1.75, IVORY, deep);
    c.fillStyle = deep;
    c.fillRect(70, H - 196, W - 140, 92);
    c.lineWidth = 2;
    c.strokeRect(70, H - 196, W - 140, 92);
    c.font = '600 56px "Barlow Condensed", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = IVORY;
    c.letterSpacing = '6px';
    c.fillText(word, W / 2 + 3, H - 147);
  });
}

/** A stack of cards. */
function Deck({ word, color, deep, icon, position, rotation }: { word: string; color: string; deep: string; icon: string; position: [number, number, number]; rotation: number }) {
  const ready = useFontsReady();
  const face = useMemo(() => (ready ? cardBack(word, color, deep, icon) : null), [ready, word, color, deep, icon]);
  useEffect(() => () => face?.dispose(), [face]);
  const geo = useMemo(() => new RoundedBoxGeometry(2.2, 0.026, 3.1, 1, 0.012), []);
  const mat = useMemo(() => new MeshStandardMaterial({ roughness: 0.7 }), []);
  const cards = useRef<InstancedMesh>(null);
  const count = 26;
  useLayoutEffect(() => {
    const m = cards.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    for (let k = 0; k < count; k++) {
      o.position.set(Math.sin(k * 2.3) * 0.03, 0.013 + k * 0.0265, Math.cos(k * 1.7) * 0.03);
      o.rotation.set(0, Math.sin(k * 3.1) * 0.022, 0);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, c.set(k % 3 ? '#d9cfb8' : '#c2b69c'));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [color]);
  return (
    <group position={position} rotation-y={rotation}>
      <instancedMesh ref={cards} args={[geo, mat, count]} castShadow receiveShadow />
      {face ? (
        <mesh rotation-x={-Math.PI / 2} position={[Math.sin((count - 1) * 2.3) * 0.03, count * 0.0265 + 0.003, Math.cos((count - 1) * 1.7) * 0.03]} rotation-z={Math.sin((count - 1) * 3.1) * 0.022} receiveShadow>
          <planeGeometry args={[2.19, 3.09]} />
          <meshPhysicalMaterial map={face} roughness={0.55} clearcoat={0.5} clearcoatRoughness={0.18} />
        </mesh>
      ) : null}
    </group>
  );
}

/** The Public Fund: a copper bowl whose pile of coins grows with every tax, and what it holds on a plate at its foot. */
function Fund() {
  const fund = useGame((s) => s.visual.fund);
  const ref = useRef<InstancedMesh>(null);
  const pile = useRef(0);
  const coinGeo = useMemo(() => new CylinderGeometry(0.30, 0.30, 0.055, 24), []);
  const coinMat = useMemo(() => worn(new MeshStandardMaterial({ color: C.gold, metalness: 1, roughness: 0.3 }), 1, 3), []);
  const dummy = useMemo(() => new Object3D(), []);
  const pot = useMemo(() => {
    const d = new Deco();
    // A beaten copper bowl on a foot.
    d.lathe('metal', '#a86a42', [[0, 0.02], [0.62, 0], [0.64, 0.05], [0.50, 0.12], [0.62, 0.19], [0.98, 0.34], [1.18, 0.60], [1.25, 0.88], [1.28, 0.92], [1.24, 0.95], [1.18, 0.88], [1.10, 0.62], [0.90, 0.40], [0.55, 0.28], [0, 0.25]], 0, 0, 0, 48);
    d.ring('metal', C.gold, 1.255, 0.028, 0, 0.93, 0, { rx: Math.PI / 2 }, Math.PI * 2, 56);
    for (const s of [-1, 1]) d.ring('metal', C.brass, 0.15, 0.028, s * 1.32, 0.74, 0, {}, Math.PI * 2, 18);
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(pot), [pot]);
  const ready = useFontsReady();
  const label = useMemo(
    () =>
      ready
        ? canvasTex(512, 160, (c) => {
            // A small engraved plate.
            c.fillStyle = '#c4954a';
            c.fillRect(0, 0, 512, 160);
            c.strokeStyle = '#2a1c0c';
            c.lineWidth = 4;
            c.strokeRect(12, 12, 488, 136);
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillStyle = '#1c120a';
            c.font = '600 40px "Barlow Condensed", sans-serif';
            c.letterSpacing = '6px';
            c.fillText('PUBLIC FUND', 259, 46);
            c.letterSpacing = '0px';
            c.font = '700 74px "Barlow Condensed", sans-serif';
            c.fillText(`$${fund.toLocaleString('en-US')}`, 256, 106);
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
      dummy.position.set(Math.cos(a) * r, 0.42 + layer * 0.075, Math.sin(a) * r);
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
        <mesh position={[0.1, 0.045, 1.62]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.05, 0.66]} />
          {[0, 1, 2, 3, 4, 5].map((k) => (k === 2 ? <meshStandardMaterial key={k} attach={`material-${k}`} map={label} metalness={0.85} roughness={0.34} /> : <meshStandardMaterial key={k} attach={`material-${k}`} color={C.brass} metalness={1} roughness={0.35} />))}
        </mesh>
      ) : null}
    </group>
  );
}

/** The bank: a pyramid of fat gold bars, where purchases are paid. */
function Bank() {
  const model = useMemo(() => {
    const d = new Deco();
    d.prism('enamel', '#151213', 2.7, 1.9, 0.10, 0.12, 0, 0, 0);
    d.prism('metal', C.brass, 2.76, 1.96, 0.035, 0.14, 0, 0, 0);
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 3 - layer; k++) {
        const x = (k - (2 - layer) / 2) * 0.84;
        d.at(x, 0.10 + layer * 0.345, 0, 1, () => {
          d.cut('metal', layer % 2 ? '#d9ab5c' : C.gold, [[-0.4, 0], [0.4, 0], [0.31, 0.34], [-0.31, 0.34]], 1.4, 0, 0, 0);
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
      <Deck word="MARKET SHOCK" color="#7d1119" deep="#3c070c" icon="bolt" position={[DECK_AT[0][0], SURFACE_Y, DECK_AT[0][1]]} rotation={0.3} />
      <Deck word="POLICY" color="#1d3a78" deep="#0c1a3c" icon="columns" position={[DECK_AT[1][0], SURFACE_Y, DECK_AT[1][1]]} rotation={-0.3} />
      <Fund />
      <Bank />
    </group>
  );
}
