import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Party } from '../engine/types';
import { FONTS_READY } from '../fonts';
import { eventDuration } from '../store/director';
import { onGameEvent, useGame } from '../store/gameStore';
import { TABLE_TOP } from './Terrace';
import { FUND_SPOT, BANK_SPOT } from './layout';

// Paper money of the game's own design: each player keeps a strapped stack on the table,
// and bills flutter from stack to stack whenever money changes hands.

const BILL_W = 1.9;
const BILL_D = 0.86;

export function banknoteCanvas(value = 100): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 232;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 512, 232);
  grad.addColorStop(0, '#1d5e4d');
  grad.addColorStop(0.55, '#2c7d64');
  grad.addColorStop(1, '#1a5546');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 232);
  // Guilloche: overlapping sine bands, the classic anti-forgery engraving.
  g.lineWidth = 1;
  for (let k = 0; k < 26; k++) {
    g.strokeStyle = `rgba(214, 240, 222, ${0.08 + (k % 3) * 0.03})`;
    g.beginPath();
    for (let x = 0; x <= 512; x += 4) {
      const y = 116 + Math.sin(x * 0.035 + k * 0.5) * (40 + k * 1.6) * Math.cos(x * 0.006 + k);
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.strokeStyle = '#e8dcb5';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 212);
  g.lineWidth = 1.5;
  g.strokeRect(22, 22, 468, 188);
  // Seal.
  g.fillStyle = 'rgba(232, 220, 181, 0.92)';
  g.beginPath();
  g.arc(398, 116, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1d5e4d';
  g.font = '800 46px "Bricolage Grotesque", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('MP', 398, 118);
  g.fillStyle = '#f4ecd2';
  g.font = '800 74px "Bricolage Grotesque", system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(`$${value}`, 44, 104);
  g.font = '700 22px "Inter Variable", system-ui, sans-serif';
  g.fillText('MARKET POWER RESERVE NOTE', 46, 176);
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
  const spots = [new Vector3(-6, 0, 16.4), new Vector3(-16.4, 0, -6), new Vector3(6, 0, -16.4), new Vector3(16.4, 0, 6)];
  return spots[seat % 4].clone().setY(TABLE_TOP);
}
const stackRot = (seat: number) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][seat % 4];

/** Bills thick per dollar: a $1,500 stack stands a little over half a unit. */
const heightFor = (cash: number) => Math.max(0.03, Math.min(2.4, (cash / 1500) * 0.55));

export function Money() {
  const players = useGame((s) => s.game?.players);
  const cash = useGame((s) => s.visual.cash);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0, side: DoubleSide }), []);
  const edge = useMemo(() => new MeshStandardMaterial({ color: '#dcd3b4', roughness: 0.9 }), []);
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

function Stack({ seat, cash, color, top, side }: { seat: number; cash: number; color: string; top: MeshStandardMaterial; side: MeshStandardMaterial }) {
  const group = useRef<Object3D>(null);
  const body = useRef<Object3D>(null);
  const cap = useRef<Object3D>(null);
  const strap = useRef<Object3D>(null);
  const h = useRef(heightFor(cash));
  const pos = stackSpot(seat);
  const strapMat = useMemo(() => new MeshStandardMaterial({ color, roughness: 0.6, emissive: new Color(color), emissiveIntensity: 0.15 }), [color]);
  useFrame((_, dt) => {
    h.current += (heightFor(cash) - h.current) * Math.min(1, dt * 5);
    const y = h.current;
    if (body.current) {
      body.current.scale.set(1, y, 1);
      body.current.position.y = y / 2;
    }
    if (cap.current) cap.current.position.y = y + 0.002;
    if (strap.current) {
      strap.current.position.y = y / 2;
      strap.current.scale.set(1, Math.min(1, y / 0.2), 1);
    }
    if (group.current) group.current.visible = cash > 0;
  });
  return (
    <group ref={group} position={pos} rotation-y={stackRot(seat)}>
      <mesh ref={body} material={side} castShadow receiveShadow>
        <boxGeometry args={[BILL_W, 1, BILL_D]} />
      </mesh>
      <mesh ref={cap} material={top} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[BILL_W, BILL_D]} />
      </mesh>
      <mesh ref={strap} material={strapMat}>
        <boxGeometry args={[0.32, 0.2, BILL_D + 0.03]} />
      </mesh>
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
  if (typeof p === 'number') return stackSpot(p).add(new Vector3(0, 0.6, 0));
  if (p === 'fund') return FUND_SPOT.clone().add(new Vector3(0, 1.8, 0));
  return BANK_SPOT.clone().add(new Vector3(0, 0.8, 0));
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
        const dur = eventDuration(e, st.settings.speed) * 1000;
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
