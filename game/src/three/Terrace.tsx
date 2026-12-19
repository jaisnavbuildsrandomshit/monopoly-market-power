import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D, RepeatWrapping, SRGBColorSpace, TorusGeometry } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surfaces } from './surfaces';

// The model-maker's workshop: a birch workbench with a cutting mat under the board, the bench clutter
// of a modeller (paint pots, brushes, tape, a ruler, a knife), and the room around it, kept simple
// because the tilt-shift lens blurs it.

/** The bench top, in world units (the board sits on the mat just above it). */
export const TABLE_TOP = -1.3;
export const TABLE_HALF = 29;
export const FLOOR_Y = -40;
const ROOM = 150;
const CEIL = 120;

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
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Pale birch ply with soft grain. */
function birch(): CanvasTexture {
  return canvas(1024, 1024, (g) => {
    const rnd = rng(5);
    g.fillStyle = '#e8d4b0';
    g.fillRect(0, 0, 1024, 1024);
    for (let k = 0; k < 260; k++) {
      const y = rnd() * 1024;
      const amp = 3 + rnd() * 9;
      const f = 0.003 + rnd() * 0.006;
      const ph = rnd() * 6.28;
      g.strokeStyle = rnd() < 0.6 ? `rgba(170,128,80,${0.05 + rnd() * 0.08})` : `rgba(255,240,215,${0.08 + rnd() * 0.1})`;
      g.lineWidth = 0.6 + rnd() * 2;
      g.beginPath();
      for (let x = 0; x <= 1024; x += 16) {
        const yy = y + Math.sin(x * f + ph) * amp;
        if (x === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
  });
}

/** The ply edge: thin alternating layers. */
function plies(): CanvasTexture {
  const t = canvas(64, 256, (g) => {
    const tones = ['#e9d3ac', '#c9a676', '#efdcb8', '#b98f5c', '#e6cfa6', '#cfae80', '#ecd8b2'];
    const h = 256 / tones.length;
    tones.forEach((c, k) => {
      g.fillStyle = c;
      g.fillRect(0, k * h, 64, h);
    });
  });
  t.wrapS = RepeatWrapping;
  t.repeat.set(40, 1);
  return t;
}

/** A green self-healing cutting mat: centimetre grid, bold lines every five, rulers and angle guides. */
function cuttingMat(size: number): CanvasTexture {
  const S = 2048;
  const u = S / size;
  return canvas(S, S, (g) => {
    g.fillStyle = '#2b7464';
    g.fillRect(0, 0, S, S);
    const rnd = rng(17);
    // Mottled vinyl.
    for (let k = 0; k < 1400; k++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,30,20'},${0.012 + rnd() * 0.02})`;
      g.beginPath();
      g.arc(rnd() * S, rnd() * S, 6 + rnd() * 40, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i <= size; i++) {
      const p = Math.round(i * u) + 0.5;
      const bold = i % 5 === 0;
      g.strokeStyle = bold ? 'rgba(214,240,230,0.55)' : 'rgba(214,240,230,0.22)';
      g.lineWidth = bold ? 2.4 : 1.1;
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, S);
      g.moveTo(0, p);
      g.lineTo(S, p);
      g.stroke();
    }
    // Ruler numbers along two edges.
    g.fillStyle = 'rgba(226,246,238,0.8)';
    g.font = '600 26px "Inter Variable", system-ui, sans-serif';
    g.textAlign = 'center';
    for (let i = 5; i < size; i += 5) {
      g.fillText(String(i), i * u, 34);
      g.save();
      g.translate(30, i * u + 9);
      g.fillText(String(i), 0, 0);
      g.restore();
    }
    // Angle guides from one corner.
    g.strokeStyle = 'rgba(214,240,230,0.35)';
    g.lineWidth = 1.6;
    for (const a of [30, 45, 60]) {
      const r = (a * Math.PI) / 180;
      g.beginPath();
      g.moveTo(S, S);
      g.lineTo(S - Math.cos(r) * S * 0.45, S - Math.sin(r) * S * 0.45);
      g.stroke();
    }
    g.beginPath();
    g.arc(S, S, S * 0.3, Math.PI, Math.PI * 1.5);
    g.stroke();
    // Old knife cuts.
    for (let k = 0; k < 60; k++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const a = rnd() * Math.PI;
      const l = 30 + rnd() * 160;
      g.strokeStyle = `rgba(190,225,212,${0.12 + rnd() * 0.15})`;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  });
}

/** Warm oak floorboards. */
function oakFloor(): CanvasTexture {
  const t = canvas(1024, 1024, (g) => {
    const rnd = rng(23);
    const plank = 128;
    for (let p = 0; p < 1024 / plank; p++) {
      const tone = 0.86 + rnd() * 0.24;
      g.fillStyle = `rgb(${Math.round(176 * tone)},${Math.round(128 * tone)},${Math.round(84 * tone)})`;
      g.fillRect(0, p * plank, 1024, plank);
      for (let k = 0; k < 30; k++) {
        const y = p * plank + rnd() * plank;
        g.strokeStyle = `rgba(90,55,30,${0.06 + rnd() * 0.1})`;
        g.lineWidth = 0.8 + rnd() * 1.6;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(300, y + rnd() * 6 - 3, 700, y + rnd() * 6 - 3, 1024, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,35,18,0.5)';
      g.fillRect(0, p * plank, 1024, 2);
    }
  });
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

/** Bench clutter: paint pots with dabs on the lids, a brush jar, tape, a steel rule, a knife and a pencil. */
function BenchProps() {
  const pots = ['#d63b2f', '#f0b429', '#2f6fd6', '#2e9e5b', '#f2f2ee', '#1b1d20'];
  const tin = useMemo(() => new MeshStandardMaterial({ color: '#c9ccd1', metalness: 1, roughness: 0.32, roughnessMap: surfaces.wear(1) }), []);
  const steel = useMemo(() => new MeshStandardMaterial({ color: '#d7dbe0', metalness: 1, roughness: 0.26, roughnessMap: surfaces.wear(1) }), []);
  const sketch = useMemo(() => {
    // A pencil plan of the board: the ring of plots, the square and a few notes.
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 360;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f6f3ea';
    g.fillRect(0, 0, 512, 360);
    g.strokeStyle = 'rgba(60,60,70,0.55)';
    g.lineWidth = 2;
    g.strokeRect(120, 40, 280, 280);
    g.strokeRect(160, 80, 200, 200);
    for (let i = 1; i < 9; i++) {
      const t = 160 + i * 22;
      g.beginPath();
      g.moveTo(t, 40);
      g.lineTo(t, 80);
      g.moveTo(t, 280);
      g.lineTo(t, 320);
      g.moveTo(120, t);
      g.lineTo(160, t);
      g.moveTo(360, t);
      g.lineTo(400, t);
      g.stroke();
    }
    g.beginPath();
    g.arc(260, 180, 26, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(60,60,70,0.6)';
    g.font = 'italic 18px "Inter Variable", system-ui, sans-serif';
    g.fillText('1:500', 30, 60);
    g.fillText('square', 236, 230);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  const geos = useMemo(
    () => ({ tape: new TorusGeometry(1.45, 0.55, 18, 48), handle: new CylinderGeometry(0.32, 0.32, 6, 16), pencil: new CylinderGeometry(0.26, 0.26, 7, 6) }),
    [],
  );
  return (
    <group>
      {/* Paint pots, far left corner. */}
      <group position={[-21.5, TABLE_TOP, -20.5]}>
        {pots.map((c, k) => (
          <group key={k} position={[(k % 3) * 2.1 - 2, 0, Math.floor(k / 3) * 2.1 - 1]}>
            <mesh position-y={0.7} material={tin} castShadow receiveShadow>
              <cylinderGeometry args={[0.85, 0.85, 1.4, 32]} />
            </mesh>
            <mesh position-y={1.43} castShadow>
              <cylinderGeometry args={[0.88, 0.88, 0.08, 48]} />
              <meshStandardMaterial color={c} roughness={0.35} />
            </mesh>
            <mesh position-y={0.7}>
              <cylinderGeometry args={[0.862, 0.862, 0.7, 48, 1, true]} />
              <meshStandardMaterial color="#f3efe4" roughness={0.85} />
            </mesh>
            <mesh position-y={0.82}>
              <cylinderGeometry args={[0.866, 0.866, 0.16, 48, 1, true]} />
              <meshStandardMaterial color={c} roughness={0.5} />
            </mesh>
            <mesh position={[0.5, 1.2, 0.6]} scale={[0.09, 0.32, 0.09]}>
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial color={c} roughness={0.3} />
            </mesh>
          </group>
        ))}
        {/* A jar of brushes. */}
        <group position={[4.2, 0, 1.6]}>
          <mesh position-y={1.3} castShadow>
            <cylinderGeometry args={[1, 0.9, 2.6, 32, 1, true]} />
            <meshStandardMaterial color="#9fb7c4" roughness={0.1} transparent opacity={0.35} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => (
            <group key={k} rotation={[Math.sin(k * 2.1) * 0.25, k, Math.cos(k * 1.7) * 0.25]}>
              <mesh position-y={3.2} castShadow>
                <cylinderGeometry args={[0.07, 0.1, 5.2, 8]} />
                <meshStandardMaterial color={['#b5452c', '#2d2d2d', '#d8a23a', '#3a6fb5', '#6b4a2b'][k]} roughness={0.4} />
              </mesh>
              <mesh position-y={5.95} castShadow>
                <cylinderGeometry args={[0.11, 0.08, 0.5, 16]} />
                <meshStandardMaterial color="#cfd3d8" metalness={1} roughness={0.3} />
              </mesh>
              <mesh position-y={6.42} castShadow>
                <coneGeometry args={[0.11, 0.5, 16]} />
                <meshStandardMaterial color={['#c9a46b', '#2b2b2b', '#8a6a44', '#d9c7a0', '#5a3f28'][k]} roughness={0.9} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
      {/* Masking tape and a steel rule, far right corner. */}
      <group position={[21, TABLE_TOP, -21]}>
        <mesh position-y={0.55} rotation-x={-Math.PI / 2} castShadow receiveShadow geometry={geos.tape}>
          <meshStandardMaterial color="#efd27e" roughness={0.85} />
        </mesh>
        <mesh position-y={0.55} castShadow>
          <cylinderGeometry args={[0.98, 0.98, 1.08, 32, 1, true]} />
          <meshStandardMaterial color="#b48a5a" roughness={0.9} side={2} />
        </mesh>
        <mesh position={[-1.5, 0.05, 4]} rotation-y={0.7} castShadow receiveShadow material={steel}>
          <boxGeometry args={[1.4, 0.08, 16]} />
        </mesh>
      </group>
      {/* A glue bottle, a boxed model kit and balsa strips, far left. */}
      <group position={[-15.5, TABLE_TOP, -22.5]}>
        <mesh position-y={1.1} castShadow>
          <cylinderGeometry args={[0.55, 0.62, 2.2, 32]} />
          <meshStandardMaterial color="#f4f2ec" roughness={0.4} />
        </mesh>
        <mesh position-y={2.55} castShadow>
          <coneGeometry args={[0.42, 0.9, 32]} />
          <meshStandardMaterial color="#f07a2a" roughness={0.45} />
        </mesh>
        <mesh position={[3.8, 1.0, 0.6]} rotation-y={0.25} castShadow>
          <boxGeometry args={[5.5, 2, 3.8]} />
          <meshStandardMaterial color="#2f6fd6" roughness={0.6} />
        </mesh>
        <mesh position={[3.8, 2.01, 0.6]} rotation-y={0.25}>
          <boxGeometry args={[5.0, 0.02, 3.3]} />
          <meshStandardMaterial color="#f2d04c" roughness={0.6} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <mesh key={k} position={[-1.2 + k * 0.32, 0.12 + (k % 2) * 0.24, 3.6]} rotation-y={0.08 * k} castShadow>
            <boxGeometry args={[0.28, 0.24, 9]} />
            <meshStandardMaterial color="#e9d2a6" roughness={0.85} />
          </mesh>
        ))}
      </group>
      {/* A sketchbook with the board's plan, and tweezers, far right. */}
      <group position={[14.5, TABLE_TOP, -22]} rotation-y={-0.2}>
        <mesh position-y={0.12} castShadow receiveShadow>
          <boxGeometry args={[7, 0.24, 5]} />
          <meshStandardMaterial color="#2b3338" roughness={0.7} />
        </mesh>
        <mesh position-y={0.25} receiveShadow>
          <boxGeometry args={[6.7, 0.04, 4.7]} />
          <meshStandardMaterial map={sketch} roughness={0.95} />
        </mesh>
        <mesh position={[4.6, 0.12, 1.2]} rotation={[0, 0.5, 0.03]} castShadow>
          <boxGeometry args={[4, 0.1, 0.22]} />
          <meshStandardMaterial color="#cfd3d8" metalness={1} roughness={0.25} />
        </mesh>
        <mesh position={[4.6, 0.12, 1.55]} rotation={[0, 0.42, -0.03]} castShadow>
          <boxGeometry args={[4, 0.1, 0.22]} />
          <meshStandardMaterial color="#cfd3d8" metalness={1} roughness={0.25} />
        </mesh>
      </group>
      {/* A craft knife and a pencil, near right. */}
      <group position={[20.5, TABLE_TOP, 20]} rotation-y={-0.5}>
        <mesh position={[0, 0.35, 0]} rotation-z={Math.PI / 2} castShadow geometry={geos.handle}>
          <meshStandardMaterial color="#c8ccd2" metalness={1} roughness={0.25} />
        </mesh>
        <mesh position={[3.6, 0.35, 0]} rotation-z={Math.PI / 2} castShadow>
          <coneGeometry args={[0.3, 1.4, 4]} />
          <meshStandardMaterial color="#e9edf1" metalness={1} roughness={0.12} />
        </mesh>
        <mesh position={[-0.8, 0.28, 2.2]} rotation={[0, 0.3, Math.PI / 2]} castShadow geometry={geos.pencil}>
          <meshStandardMaterial color="#f2b81d" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/** Shelves of model kits and paint against the walls, out of focus behind the table. */
function Shelves({ position, rotation }: { position: [number, number, number]; rotation: number }) {
  const items = useMemo(() => {
    const rnd = rng(position[0] * 7 + position[2] * 13 + 101);
    const palette = ['#d64b3c', '#3c7bd6', '#f0c23c', '#3ca66b', '#f4f1ea', '#2c3036', '#e07b39', '#8a5cc7'];
    const out: { x: number; y: number; w: number; h: number; d: number; c: string; round: boolean }[] = [];
    for (const shelfY of [12, 36, 60]) {
      let x = -70;
      while (x < 70) {
        const round = rnd() < 0.3;
        const w = round ? 5 + rnd() * 3 : 8 + rnd() * 16;
        const h = round ? 6 + rnd() * 5 : 6 + rnd() * 14;
        out.push({ x: x + w / 2, y: shelfY + h / 2, w, h, d: round ? w : 10 + rnd() * 8, c: palette[Math.floor(rnd() * palette.length)], round });
        x += w + 1 + rnd() * 5;
      }
    }
    return out;
  }, [position]);
  return (
    <group position={position} rotation-y={rotation}>
      {[12, 36, 60].map((y) => (
        <mesh key={y} position={[0, y - 1, 0]} receiveShadow>
          <boxGeometry args={[150, 2, 24]} />
          <meshStandardMaterial color="#d9c4a0" roughness={0.7} />
        </mesh>
      ))}
      {items.map((it, k) =>
        it.round ? (
          <mesh key={k} position={[it.x, it.y, 0]}>
            <cylinderGeometry args={[it.w / 2, it.w / 2, it.h, 20]} />
            <meshStandardMaterial color={it.c} roughness={0.45} />
          </mesh>
        ) : (
          <mesh key={k} position={[it.x, it.y, 0]}>
            <boxGeometry args={[it.w, it.h, it.d]} />
            <meshStandardMaterial color={it.c} roughness={0.6} />
          </mesh>
        ),
      )}
    </group>
  );
}

/** A wall with a big window opening, white mullions and faint glass. */
function WindowWall({ axis, at, openW, openTop, openBottom }: { axis: 'x' | 'z'; at: number; openW: number; openTop: number; openBottom: number }) {
  const wall = '#e5e7e1';
  const span = ROOM * 2;
  const h = CEIL - FLOOR_Y;
  const midY = (CEIL + FLOOR_Y) / 2;
  const side = (span - openW) / 2;
  const parts: { pos: [number, number, number]; size: [number, number, number] }[] = [
    { pos: [-(openW / 2 + side / 2), midY, 0], size: [side, h, 2] },
    { pos: [openW / 2 + side / 2, midY, 0], size: [side, h, 2] },
    { pos: [0, (openTop + CEIL) / 2, 0], size: [openW, CEIL - openTop, 2] },
    { pos: [0, (FLOOR_Y + openBottom) / 2, 0], size: [openW, openBottom - FLOOR_Y, 2] },
  ];
  const mullions: { pos: [number, number, number]; size: [number, number, number] }[] = [];
  const panes = 4;
  for (let k = 0; k <= panes; k++) mullions.push({ pos: [-openW / 2 + (openW / panes) * k, (openTop + openBottom) / 2, 0], size: [1.6, openTop - openBottom, 3] });
  for (const y of [openBottom, (openTop + openBottom) / 2, openTop]) mullions.push({ pos: [0, y, 0], size: [openW, 1.6, 3] });
  return (
    <group position={axis === 'z' ? [0, 0, at] : [at, 0, 0]} rotation-y={axis === 'z' ? 0 : Math.PI / 2}>
      {parts.map((p, k) => (
        <mesh key={k} position={p.pos}>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={wall} roughness={0.9} />
        </mesh>
      ))}
      {mullions.map((m, k) => (
        <mesh key={`m${k}`} position={m.pos}>
          <boxGeometry args={m.size} />
          <meshStandardMaterial color="#f7f7f4" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}


/** What the windows look out on: a lawn, rows of trees and a pastel town, soft behind the lens. */
function Outdoors() {
  const crowns = useRef<InstancedMesh>(null);
  const houses = useRef<InstancedMesh>(null);
  const crownGeo = useMemo(() => {
    // Lumpy crowns, welded so they shade smoothly.
    const g = mergeVertices(new IcosahedronGeometry(1, 3));
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 1 + 0.16 * Math.sin(x * 4.1 + y * 3.3) * Math.cos(z * 3.7 - y * 2.6) + 0.06 * Math.sin(x * 11 + z * 9);
      pos.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const trunkGeo = useMemo(() => new CylinderGeometry(0.07, 0.11, 1, 7).translate(0, 0.5, 0), []);
  const trunks = useRef<InstancedMesh>(null);
  const trees = useMemo(() => {
    const rnd = rng(77);
    const out: { x: number; y: number; z: number; s: number }[] = [];
    for (let k = 0; k < 70; k++) {
      const west = k % 3 === 0;
      const a = 300 + rnd() * 320;
      const b = (rnd() - 0.5) * 700;
      const s = 10 + rnd() * 12;
      out.push(west ? { x: -a, y: FLOOR_Y - 4 + s * 0.9, z: b, s } : { x: b, y: FLOOR_Y - 4 + s * 0.9, z: -a, s });
    }
    return out;
  }, []);
  const town = useMemo(() => {
    const rnd = rng(91);
    const palette = ['#e6cdb8', '#d3dde6', '#e8dcc0', '#d6e0d0', '#e0cfd6', '#e9e7e0'];
    return Array.from({ length: 46 }, () => ({
      x: (rnd() - 0.5) * 900,
      z: -480 - rnd() * 220,
      w: 30 + rnd() * 50,
      h: 30 + rnd() * 110,
      d: 30 + rnd() * 40,
      c: palette[Math.floor(rnd() * palette.length)],
    }));
  }, []);
  useLayoutEffect(() => {
    const o = new Object3D();
    // Hazed by distance: softer and a little blue, like real trees across a garden.
    const greens = ['#7a9c69', '#6d915e', '#86a674', '#6a8c63', '#93ad80'].map((h) => new Color(h));
    const cm = crowns.current;
    if (cm) {
      trees.forEach((t, k) => {
        o.position.set(t.x, t.y, t.z);
        o.scale.set(t.s, t.s * 0.85, t.s);
        o.updateMatrix();
        cm.setMatrixAt(k, o.matrix);
        cm.setColorAt(k, greens[k % greens.length]);
        o.position.set(t.x, FLOOR_Y - 4, t.z);
        o.scale.set(t.s, t.s * 1.1, t.s);
        o.updateMatrix();
        trunks.current?.setMatrixAt(k, o.matrix);
      });
      if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
      cm.instanceMatrix.needsUpdate = true;
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    }
    const hm = houses.current;
    if (hm) {
      town.forEach((b, k) => {
        o.position.set(b.x, FLOOR_Y - 4 + b.h / 2, b.z);
        o.scale.set(b.w, b.h, b.d);
        o.updateMatrix();
        hm.setMatrixAt(k, o.matrix);
        hm.setColorAt(k, new Color(b.c));
      });
      hm.instanceMatrix.needsUpdate = true;
      if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
    }
  }, [trees, town]);
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y - 4, 0]}>
        <planeGeometry args={[3000, 3000]} />
        <meshStandardMaterial color="#7fae5e" roughness={1} />
      </mesh>
      <instancedMesh ref={trunks} args={[trunkGeo, undefined, trees.length]}>
        <meshStandardMaterial color="#6d5a4a" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[crownGeo, undefined, trees.length]}>
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={houses} args={[box, undefined, town.length]}>
        <meshStandardMaterial color="#ffffff" roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

export function Workshop() {
  const top = useMemo(birch, []);
  const edge = useMemo(plies, []);
  const mat = useMemo(() => cuttingMat(38), []);
  const floor = useMemo(oakFloor, []);
  const finish = useMemo(() => ({ rough: surfaces.smudge(3) }), []);
  const benchMats = useMemo(() => {
    const face = new MeshStandardMaterial({ map: top, roughness: 0.62, roughnessMap: finish.rough });
    const side = new MeshStandardMaterial({ map: edge, roughness: 0.75 });
    // Box faces: +x, −x, +y (top), −y, +z, −z.
    return [side, side, face, face, side, side];
  }, [top, edge, finish]);
  const benchGeo = useMemo(() => new BoxGeometry(TABLE_HALF * 2, 1.8, TABLE_HALF * 2), []);
  const legH = TABLE_TOP - 1.8 - FLOOR_Y;
  return (
    <group>
      {/* The workbench. */}
      <mesh geometry={benchGeo} material={benchMats} position={[0, TABLE_TOP - 0.9, 0]} receiveShadow castShadow />
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz], k) => (
        <mesh key={k} position={[sx * (TABLE_HALF - 3), FLOOR_Y + legH / 2, sz * (TABLE_HALF - 3)]}>
          <boxGeometry args={[3.2, legH, 3.2]} />
          <meshStandardMaterial color="#cdb58e" roughness={0.7} />
        </mesh>
      ))}
      {/* The cutting mat under the board. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, TABLE_TOP + 0.03, 0]} receiveShadow>
        <planeGeometry args={[38, 38]} />
        <meshStandardMaterial map={mat} roughness={0.82} />
      </mesh>
      <BenchProps />
      {/* The room. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y, 0]} receiveShadow>
        <planeGeometry args={[ROOM * 2, ROOM * 2]} />
        <meshStandardMaterial map={floor} roughness={0.6} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, CEIL, 0]}>
        <planeGeometry args={[ROOM * 2, ROOM * 2]} />
        <meshStandardMaterial color="#f2f2ef" roughness={1} />
      </mesh>
      <WindowWall axis="z" at={-ROOM} openW={210} openTop={104} openBottom={FLOOR_Y + 4} />
      <Outdoors />
      <WindowWall axis="x" at={-ROOM} openW={150} openTop={96} openBottom={0} />
      <mesh position={[ROOM, (CEIL + FLOOR_Y) / 2, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[ROOM * 2, CEIL - FLOOR_Y]} />
        <meshStandardMaterial color="#e5e7e1" roughness={0.9} />
      </mesh>
      <mesh position={[0, (CEIL + FLOOR_Y) / 2, ROOM]} rotation-y={Math.PI}>
        <planeGeometry args={[ROOM * 2, CEIL - FLOOR_Y]} />
        <meshStandardMaterial color="#e5e7e1" roughness={0.9} />
      </mesh>
      <Shelves position={[ROOM - 13, 0, 0]} rotation={-Math.PI / 2} />
      <Shelves position={[0, 0, ROOM - 13]} rotation={Math.PI} />
    </group>
  );
}
