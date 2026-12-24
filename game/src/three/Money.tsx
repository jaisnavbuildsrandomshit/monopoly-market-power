import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Party } from '../engine/types';
import { FONTS_READY } from '../fonts';
import { eventDuration, paceOf } from '../store/director';
import { onGameEvent, useGame } from '../store/gameStore';
import { jewel } from './kit';
import { TABLE_TOP } from './lighting';
import { FUND_SPOT, BANK_SPOT, toWorld } from './layout';
import { SEAT_ANGLE, sideOf } from './seating';

// Paper money of the game's own design: each player keeps a strapped stack on the table,
// and bills flutter from stack to stack whenever money changes hands.

const BILL_W = 4.2;
const BILL_D = 1.9;

/** A house note: engraved in green-black on cream, with the bar's own front door where a ruler would be. */
export function banknoteCanvas(value = 100): HTMLCanvasElement {
  const W = 1024;
  const H = 464;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const INK = '#22352b';
  const PAPER = '#d8d3bd';
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  // Fibres, and a tint that comes and goes.
  let seed = 5;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const wash = g.createLinearGradient(0, 0, W, 0);
  wash.addColorStop(0, 'rgba(96,132,104,0.34)');
  wash.addColorStop(0.5, 'rgba(188,160,104,0.20)');
  wash.addColorStop(1, 'rgba(96,132,104,0.34)');
  g.fillStyle = wash;
  g.fillRect(0, 0, W, H);
  for (let k = 0; k < 1400; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,60,50' : '120,60,50'},${0.05 + r() * 0.12})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 5, 1);
  }
  g.strokeStyle = INK;
  /** A rosette of overlapping loops, as an engraving machine draws it. */
  const rosette = (x: number, y: number, a: number, b: number, n: number, m: number, alpha: number, squash = 1) => {
    g.globalAlpha = alpha;
    g.lineWidth = 0.9;
    for (let k = 0; k < m; k++) {
      g.beginPath();
      for (let t = 0; t <= 240; t++) {
        const q = (t / 240) * Math.PI * 2;
        const rr = a + b * Math.sin(n * q + (k / m) * Math.PI * 2);
        const px = x + Math.cos(q) * rr;
        const py = y + Math.sin(q) * rr * squash;
        if (t) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  rosette(W / 2, H / 2, 300, 60, 9, 12, 0.22, 0.62);
  for (const x of [150, W - 150]) {
    rosette(x, H / 2, 96, 22, 12, 9, 0.75);
    rosette(x, H / 2, 60, 16, 8, 7, 0.75);
  }
  // Border of fine lines.
  for (const [m, w] of [[14, 6], [26, 1.5], [32, 1.5], [46, 2.5]]) {
    g.lineWidth = w;
    g.strokeRect(m, m, W - m * 2, H - m * 2);
  }
  g.lineWidth = 1;
  for (let x = 48; x < W - 48; x += 7) for (const y of [34, H - 45]) g.strokeRect(x, y, 4, 9);
  // The oval, hatched, and the door under its lamp.
  g.save();
  g.beginPath();
  g.ellipse(W / 2, H / 2 + 4, 118, 150, 0, 0, Math.PI * 2);
  g.fillStyle = PAPER;
  g.fill();
  g.lineWidth = 5;
  g.stroke();
  g.clip();
  g.lineWidth = 1.1;
  g.globalAlpha = 0.6;
  for (let y = 60; y < H - 40; y += 5) {
    g.beginPath();
    g.moveTo(W / 2 - 130, y);
    g.lineTo(W / 2 + 130, y);
    g.stroke();
  }
  g.globalAlpha = 1;
  const cone = g.createRadialGradient(W / 2, 128, 4, W / 2, 200, 150);
  cone.addColorStop(0, 'rgba(216,211,189,1)');
  cone.addColorStop(1, 'rgba(216,211,189,0)');
  g.fillStyle = cone;
  g.fillRect(W / 2 - 130, 90, 260, 300);
  g.fillStyle = INK;
  g.fillRect(W / 2 - 46, 176, 92, 210);
  g.fillStyle = PAPER;
  for (const [x, y, w, h] of [[-36, 188, 32, 70], [4, 188, 32, 70], [-36, 270, 32, 100], [4, 270, 32, 100]]) {
    g.fillRect(W / 2 + x, y, w, h);
    g.fillStyle = INK;
    for (let k = 3; k < h; k += 4) g.fillRect(W / 2 + x + 3, y + k, w - 6, 1.6);
    g.fillStyle = PAPER;
  }
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(W / 2 - 24, 132);
  g.lineTo(W / 2 + 24, 132);
  g.lineTo(W / 2 + 9, 112);
  g.lineTo(W / 2 - 9, 112);
  g.fill();
  g.fillRect(W / 2 - 1.5, 80, 3, 34);
  g.fillRect(W / 2 - 78, 160, 156, 7);
  g.restore();
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 112px "Barlow Condensed", serif';
  for (const x of [150, W - 150]) {
    g.lineWidth = 14;
    g.strokeStyle = PAPER;
    g.lineJoin = 'round';
    g.strokeText(`${value}`, x, H / 2 + 6);
    g.fillText(`${value}`, x, H / 2 + 6);
  }
  g.letterSpacing = '7px';
  g.font = '600 32px "Barlow Condensed", serif';
  g.fillText('HOUSE NOTE', 326, 92);
  g.fillText('THE HIGH DEMAND', W - 318, 92);
  g.letterSpacing = '4px';
  g.font = '600 24px "Barlow Condensed", serif';
  g.fillText('GOOD AT THIS TABLE ONLY', 318, H - 84);
  g.fillText('NOT LEGAL TENDER', W - 318, H - 84);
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

/** A note for anything outside the stacks (it is printed as soon as the lettering has arrived). */
export function noteMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#d8d3bd', roughness: 0.9, side: DoubleSide });
  void getNoteTexture().then((t) => {
    m.map = t;
    m.color.set('#ffffff');
    m.needsUpdate = true;
  });
  return m;
}

/** Where each seat keeps its money: beside the near, left, far or right edge of the board. */
export function stackSpot(seat: number): Vector3 {
  const spots = [new Vector3(-6.6, 0, 22.4), new Vector3(-22.4, 0, -6.6), new Vector3(6.6, 0, -22.4), new Vector3(22.4, 0, 6.6)];
  return spots[sideOf(seat)].clone().setY(TABLE_TOP);
}


export function Money() {
  const players = useGame((s) => s.game?.players);
  const cash = useGame((s) => s.visual.cash);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0, side: DoubleSide }), []);
  const edge = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), []);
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
  const strapMat = useMemo(() => new MeshStandardMaterial({ color: jewel(color).multiplyScalar(1.5), roughness: 0.7 }), [color]);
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
      m.setColorAt(i, c.set(i % 4 === 3 ? '#8d9a80' : '#cfc9b2').offsetHSL(0, 0, (rnd() - 0.5) * 0.10));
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
    <group ref={group} position={pos} rotation-y={SEAT_ANGLE[seat % 4]}>
      <instancedMesh ref={sheets} args={[sheetGeo, side, MAX_SHEETS]} castShadow receiveShadow frustumCulled={false} />
      <mesh ref={cap} material={top} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[BILL_W, BILL_D]} />
      </mesh>
      <instancedMesh ref={straps} args={[strapGeo, strapMat, MAX_SHEETS / BUNDLE]} frustumCulled={false} />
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
