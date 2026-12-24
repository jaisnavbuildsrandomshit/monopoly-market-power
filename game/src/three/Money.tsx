import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Party } from '../engine/types';
import { FONTS_READY } from '../fonts';
import { eventDuration, paceOf } from '../store/director';
import { onGameEvent, useGame } from '../store/gameStore';
import { inked } from './ink/inked';
import { TABLE_TOP } from './lighting';
import { FUND_SPOT, BANK_SPOT, toWorld } from './layout';

// Paper money of the game's own design: each player keeps a strapped stack on the table,
// and bills flutter from stack to stack whenever money changes hands.

const BILL_W = 4.2;
const BILL_D = 1.9;

export function banknoteCanvas(value = 100): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 232;
  const g = c.getContext('2d')!;
  const INK = '#150c1e';
  g.fillStyle = '#58c46a';
  g.fillRect(0, 0, 512, 232);
  g.fillStyle = '#7fdc8a';
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256, 116);
    g.lineTo(256 + Math.cos(a) * 400, 116 + Math.sin(a) * 400);
    g.lineTo(256 + Math.cos(a + Math.PI / 16) * 400, 116 + Math.sin(a + Math.PI / 16) * 400);
    g.fill();
  }
  // An airship where the president would be.
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(256, 116, 92, 92, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff6df';
  g.beginPath();
  g.ellipse(256, 116, 80, 80, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(256, 104, 66, 30, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(196, 78, 18, 52);
  g.fillStyle = '#e0142f';
  g.beginPath();
  g.ellipse(258, 104, 56, 21, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INK;
  g.fillRect(236, 134, 44, 16);
  g.font = '400 84px "Anton", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 16;
  for (const x of [86, 426]) {
    g.strokeText(`$${value}`, x, 122);
    g.fillStyle = '#ffffff';
    g.fillText(`$${value}`, x, 122);
  }
  g.lineWidth = 22;
  g.strokeRect(0, 0, 512, 232);
  return c;
}

let noteTexture: CanvasTexture | null = null;
async function getNoteTexture() {
  if (noteTexture) return noteTexture;
  await FONTS_READY;
  noteTexture = new CanvasTexture(banknoteCanvas(100));
  noteTexture.colorSpace = SRGBColorSpace;
  noteTexture.anisotropy = 8;
  return noteTexture;
}

/** Where each seat keeps its money: front, left, back, right of the board. */
export function stackSpot(seat: number): Vector3 {
  const spots = [new Vector3(-6.6, 0, 22.4), new Vector3(-22.4, 0, -6.6), new Vector3(6.6, 0, -22.4), new Vector3(22.4, 0, 6.6)];
  return spots[seat % 4].clone().setY(TABLE_TOP);
}
const stackRot = (seat: number) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][seat % 4];


export function Money() {
  const players = useGame((s) => s.game?.players);
  const cash = useGame((s) => s.visual.cash);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0, side: DoubleSide }), []);
  const edge = useMemo(() => inked(new MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), 0.55), []);
  useEffect(() => {
    let live = true;
    getNoteTexture().then((t) => {
      if (!live) return;
      mat.map = t;
      mat.needsUpdate = true;
    });
    return () => {
      live = false;
    };
  }, [mat]);
  if (!players) return null;
  return (
    <group>
      {players.map((p) => (
        <Stack key={p.id} seat={p.id} cash={p.bankrupt ? 0 : cash[p.id] ?? 0} color={p.color} top={mat} side={edge} />
      ))}
      <FlyingBills top={mat} />
    </group>
  );
}

const SHEET = 0.024;
const MAX_SHEETS = 200;
/** One banknote per $25: a $1,500 stack is sixty notes, about a unit and a half tall. */
const sheetsFor = (cash: number) => cash / 25;
/** A paper strap in the player's colour round every bundle of this many notes. */
const BUNDLE = 20;

function Stack({ seat, cash, color, top, side }: { seat: number; cash: number; color: string; top: MeshStandardMaterial; side: MeshStandardMaterial }) {
  const group = useRef<Object3D>(null);
  const sheets = useRef<InstancedMesh>(null);
  const cap = useRef<Object3D>(null);
  const straps = useRef<InstancedMesh>(null);
  const shown = useRef(sheetsFor(cash));
  const pos = stackSpot(seat);
  const strapMat = useMemo(() => new MeshStandardMaterial({ color, roughness: 0.6 }), [color]);
  const sheetGeo = useMemo(() => new BoxGeometry(BILL_W, SHEET * 0.92, BILL_D), []);
  const strapGeo = useMemo(() => new BoxGeometry(0.62, SHEET * BUNDLE * 0.62, BILL_D + 0.07), []);
  // Each note sits a little askew, and paper is never quite one colour.
  useLayoutEffect(() => {
    const m = sheets.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    let seed = seat * 977 + 13;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < MAX_SHEETS; i++) {
      // Each bundle was put down by hand, a little off the last one.
      const b = Math.floor(i / BUNDLE);
      o.position.set(Math.sin(b * 2.3 + seat) * 0.13 + (rnd() - 0.5) * 0.09, i * SHEET + SHEET / 2, Math.cos(b * 1.7 + seat) * 0.08 + (rnd() - 0.5) * 0.07);
      o.rotation.set(0, Math.sin(b * 1.9 + seat * 2) * 0.09 + (rnd() - 0.5) * 0.04, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(i % 4 === 3 ? '#3f9a50' : '#d9f0c8').offsetHSL(0, 0, (rnd() - 0.5) * 0.05));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    const s = straps.current;
    if (!s) return;
    for (let b = 0; b < MAX_SHEETS / BUNDLE; b++) {
      o.position.set(Math.sin(b * 2.3 + seat) * 0.13, (b + 0.5) * BUNDLE * SHEET, Math.cos(b * 1.7 + seat) * 0.08);
      o.rotation.set(0, Math.sin(b * 1.9 + seat * 2) * 0.09, 0);
      o.updateMatrix();
      s.setMatrixAt(b, o.matrix);
    }
    s.instanceMatrix.needsUpdate = true;
  }, [seat]);
  useFrame((_, dt) => {
    shown.current += (sheetsFor(cash) - shown.current) * Math.min(1, dt * 5);
    const n = Math.max(0, Math.min(MAX_SHEETS, Math.round(shown.current)));
    if (sheets.current) sheets.current.count = n;
    const y = n * SHEET;
    if (cap.current) cap.current.position.y = y + 0.001;
    if (cap.current) {
      const b = Math.floor(Math.max(0, n - 1) / BUNDLE);
      cap.current.position.x = Math.sin(b * 2.3 + seat) * 0.13;
      cap.current.position.z = Math.cos(b * 1.7 + seat) * 0.08;
      cap.current.rotation.z = Math.sin(b * 1.9 + seat * 2) * 0.09;
    }
    if (straps.current) straps.current.count = Math.ceil(n / BUNDLE);
    if (group.current) group.current.visible = cash > 0 && n > 0;
  });
  return (
    <group ref={group} position={pos} rotation-y={stackRot(seat)}>
      <instancedMesh ref={sheets} args={[sheetGeo, side, MAX_SHEETS]} castShadow receiveShadow frustumCulled={false} />
      <mesh ref={cap} material={top} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[BILL_W, BILL_D]} />
      </mesh>
      <instancedMesh ref={straps} args={[strapGeo, strapMat, MAX_SHEETS / BUNDLE]} castShadow frustumCulled={false} />
    </group>
  );
}

interface Bill {
  from: Vector3;
  to: Vector3;
  start: number;
  dur: number;
  spin: number;
  lift: number;
}

function partySpot(p: Party): Vector3 {
  if (typeof p === 'number') return stackSpot(p).add(new Vector3(0, 1.4, 0));
  if (p === 'fund') return toWorld(FUND_SPOT.clone().add(new Vector3(0, 1.8, 0)));
  return toWorld(BANK_SPOT.clone().add(new Vector3(0, 0.8, 0)));
}

function FlyingBills({ top }: { top: MeshStandardMaterial }) {
  const ref = useRef<InstancedMesh>(null);
  const bills = useRef<Bill[]>([]);
  const geo = useMemo(() => new PlaneGeometry(BILL_W * 0.8, BILL_D * 0.8), []);
  const dummy = useMemo(() => new Object3D(), []);
  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start' || e.t !== 'pay' || e.amount <= 0) return;
        const st = useGame.getState();
        const dur = eventDuration(e, paceOf(st, e)) * 1000;
        const n = Math.min(9, 1 + Math.round(e.amount / 60));
        const now = performance.now();
        const a = partySpot(e.from);
        const b = partySpot(e.to);
        for (let k = 0; k < n && bills.current.length < 60; k++) {
          bills.current.push({
            from: a.clone().add(new Vector3((Math.random() - 0.5) * 0.6, k * 0.03, (Math.random() - 0.5) * 0.4)),
            to: b.clone().add(new Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.4)),
            start: now + (k / n) * dur * 0.4,
            dur: dur * 0.6,
            spin: (Math.random() - 0.5) * 6,
            lift: 2.5 + Math.random() * 2,
          });
        }
      }),
    [],
  );
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const now = performance.now();
    bills.current = bills.current.filter((b) => now < b.start + b.dur);
    let n = 0;
    for (const b of bills.current) {
      const t = (now - b.start) / b.dur;
      if (t < 0) continue;
      dummy.position.lerpVectors(b.from, b.to, t);
      dummy.position.y += b.lift * 4 * t * (1 - t);
      dummy.rotation.set(-Math.PI / 2 + Math.sin(t * 9 + b.spin) * 0.6, t * b.spin, Math.sin(t * 7) * 0.4);
      dummy.scale.setScalar(t < 0.08 ? t / 0.08 : 1);
      dummy.updateMatrix();
      m.setMatrixAt(n++, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, top, 60]} frustumCulled={false} castShadow />;
}
