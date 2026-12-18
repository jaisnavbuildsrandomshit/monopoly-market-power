import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import { surfaces } from './surfaces';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';

// Game night on a rooftop terrace: a big wooden table, a stone deck that mirrors the sunset,
// a glass balustrade and strings of warm bulbs. The city drops away below.

export const TABLE_TOP = -1.3;
export const TABLE_R = 20.5;
export const DECK_Y = -7;
const RAIL_R = 50;

function woodTexture(): CanvasTexture {
  const S = 2048;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const plank = 256;
  for (let p = 0; p < S / plank; p++) {
    const y0 = p * plank;
    const tone = 0.85 + rnd() * 0.3;
    const grad = g.createLinearGradient(0, y0, 0, y0 + plank);
    grad.addColorStop(0, `rgb(${Math.round(92 * tone)},${Math.round(46 * tone)},${Math.round(24 * tone)})`);
    grad.addColorStop(0.5, `rgb(${Math.round(118 * tone)},${Math.round(60 * tone)},${Math.round(30 * tone)})`);
    grad.addColorStop(1, `rgb(${Math.round(84 * tone)},${Math.round(41 * tone)},${Math.round(21 * tone)})`);
    g.fillStyle = grad;
    g.fillRect(0, y0, S, plank);
    // Grain: long wavy strokes.
    for (let k = 0; k < 70; k++) {
      const y = y0 + rnd() * plank;
      const amp = 2 + rnd() * 6;
      const freq = 0.002 + rnd() * 0.006;
      const ph = rnd() * 6.28;
      g.strokeStyle = rnd() < 0.5 ? `rgba(40,18,8,${0.08 + rnd() * 0.14})` : `rgba(190,120,70,${0.05 + rnd() * 0.08})`;
      g.lineWidth = 0.8 + rnd() * 2.2;
      g.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const yy = y + Math.sin(x * freq + ph) * amp;
        if (x === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
    // A knot now and then.
    if (rnd() < 0.5) {
      const kx = rnd() * S;
      const ky = y0 + plank * (0.3 + rnd() * 0.4);
      for (let r = 26; r > 2; r -= 4) {
        g.strokeStyle = `rgba(45,20,8,${0.12 + (26 - r) * 0.008})`;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(kx, ky, r * 2.4, r, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(25,10,4,0.65)';
    g.fillRect(0, y0, S, 3);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function stoneTexture(): CanvasTexture {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const n = 8;
  const cell = S / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 34 + Math.random() * 14;
      g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      g.fillRect(i * cell, j * cell, cell, cell);
      for (let k = 0; k < 60; k++) {
        g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
        g.fillRect(i * cell + Math.random() * cell, j * cell + Math.random() * cell, 3, 3);
      }
    }
  g.strokeStyle = 'rgba(8,10,12,0.9)';
  g.lineWidth = 5;
  for (let k = 0; k <= n; k++) {
    g.beginPath();
    g.moveTo(k * cell, 0);
    g.lineTo(k * cell, S);
    g.moveTo(0, k * cell);
    g.lineTo(S, k * cell);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(14, 14);
  t.anisotropy = 8;
  return t;
}

/** Warm bulbs strung between posts around the balustrade, sagging in catenaries. */
function StringLights({ spans = 16, perSpan = 11 }: { spans?: number; perSpan?: number }) {
  const ref = useRef<InstancedMesh>(null);
  const count = spans * perSpan;
  const { wire, bulbs } = useMemo(() => {
    const pts: number[] = [];
    const out: Vector3[] = [];
    const r = RAIL_R - 2;
    const top = DECK_Y + 6.2;
    for (let s = 0; s < spans; s++) {
      const a0 = (s / spans) * Math.PI * 2;
      const a1 = ((s + 1) / spans) * Math.PI * 2;
      const p0 = new Vector3(Math.cos(a0) * r, top, Math.sin(a0) * r);
      const p1 = new Vector3(Math.cos(a1) * r, top, Math.sin(a1) * r);
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        const p = p0.clone().lerp(p1, t);
        p.y -= Math.sin(Math.PI * t) * 1.6;
        pts.push(p.x, p.y, p.z);
        if (k < 20) {
          const q = p0.clone().lerp(p1, (k + 1) / 20);
          q.y -= Math.sin(Math.PI * ((k + 1) / 20)) * 1.6;
          pts.push(q.x, q.y, q.z);
        }
      }
      for (let k = 0; k < perSpan; k++) {
        const t = (k + 0.5) / perSpan;
        const p = p0.clone().lerp(p1, t);
        p.y -= Math.sin(Math.PI * t) * 1.6 + 0.25;
        out.push(p);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pts, 3));
    return { wire: geo, bulbs: out };
  }, [spans, perSpan]);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    bulbs.forEach((p, k) => {
      o.position.copy(p);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [bulbs]);

  const wireMat = useMemo(() => new LineBasicMaterial({ color: '#1a1410' }), []);
  const bulbMat = useMemo(() => new MeshStandardMaterial({ color: '#000', emissive: new Color('#ffbf6e'), emissiveIntensity: 5, toneMapped: false }), []);
  useFrame((state) => {
    bulbMat.emissiveIntensity = 4.6 + Math.sin(state.clock.elapsedTime * 1.3) * 0.4;
  });

  return (
    <group>
      <lineSegments geometry={wire} material={wireMat} />
      <instancedMesh ref={ref} args={[undefined, bulbMat, count]} frustumCulled={false}>
        <sphereGeometry args={[0.2, 12, 8]} />
      </instancedMesh>
      {Array.from({ length: spans }, (_, s) => {
        const a = (s / spans) * Math.PI * 2;
        return (
          <mesh key={s} position={[Math.cos(a) * (RAIL_R - 2), DECK_Y + 3.1, Math.sin(a) * (RAIL_R - 2)]} castShadow>
            <cylinderGeometry args={[0.12, 0.16, 6.2, 10]} />
            <meshStandardMaterial color="#1b1d20" roughness={0.5} metalness={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}

export function Terrace({ reflector }: { reflector: number }) {
  const wood = useMemo(woodTexture, []);
  const stone = useMemo(stoneTexture, []);
  // Open pores under a sprayed finish: grain as bump, smudges in the oil, swirls and peel in the coat.
  const finish = useMemo(() => ({ rough: surfaces.smudge(3), peel: surfaces.peel(18), swirl: surfaces.swirl(1.5) }), []);
  return (
    <group>
      {/* The game table: a thick round slab of oiled wood with a brass edge. */}
      <mesh position={[0, TABLE_TOP - 0.45, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[TABLE_R, TABLE_R, 0.9, 160]} />
        <meshPhysicalMaterial
          map={wood}
          bumpMap={wood}
          bumpScale={0.03}
          roughness={0.62}
          roughnessMap={finish.rough}
          clearcoat={0.75}
          clearcoatRoughness={0.3}
          clearcoatRoughnessMap={finish.swirl}
          clearcoatNormalMap={finish.peel}
          clearcoatNormalScale={[0.1, 0.1]}
        />
      </mesh>
      <mesh position={[0, TABLE_TOP - 0.45, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[TABLE_R, 0.12, 12, 200]} />
        <meshStandardMaterial color="#d9a24f" metalness={1} roughness={0.28} />
      </mesh>
      <mesh position={[0, (TABLE_TOP - 0.9 + DECK_Y) / 2, 0]} castShadow>
        <cylinderGeometry args={[4.5, 7, TABLE_TOP - 0.9 - DECK_Y, 48]} />
        <meshStandardMaterial color="#2a1a12" roughness={0.6} metalness={0.2} />
      </mesh>
      {/* Stone deck that mirrors the sky. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, DECK_Y, 0]} receiveShadow>
        <circleGeometry args={[RAIL_R + 4, 128]} />
        {reflector > 0 ? (
          <MeshReflectorMaterial
            map={stone}
            resolution={reflector}
            blur={[300, 90]}
            mixBlur={1}
            mixStrength={3.2}
            mixContrast={1.1}
            depthScale={0.6}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.2}
            mirror={0.75}
            roughness={0.7}
            metalness={0.5}
            color="#9aa4ad"
          />
        ) : (
          <meshStandardMaterial map={stone} color="#9aa4ad" roughness={0.55} metalness={0.3} />
        )}
      </mesh>
      {/* Glass balustrade with a brass rail. */}
      <mesh position={[0, DECK_Y + 0.8, 0]}>
        <cylinderGeometry args={[RAIL_R, RAIL_R, 1.6, 160, 1, true]} />
        <meshPhysicalMaterial color="#bfe3ff" transparent opacity={0.14} roughness={0.05} metalness={0.2} depthWrite={false} side={2} />
      </mesh>
      <mesh position={[0, DECK_Y + 1.62, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[RAIL_R, 0.09, 10, 220]} />
        <meshStandardMaterial color="#d9a24f" metalness={1} roughness={0.3} />
      </mesh>
      <StringLights />
    </group>
  );
}
