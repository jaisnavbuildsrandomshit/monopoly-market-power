import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
  Euler,
  type Material,
  type BufferGeometry,
} from 'three';

// Cartoon effects in 3D: sweat that flies off a worried forehead, puffs of smoke and soot, sparks from an
// overworked calculator, stars circling a bonked head, a snore bubble, perfume mist and a rain of chips.
// Each kind is one instanced mesh drawn from a fixed pool.

export type FxKind = 'sweat' | 'puff' | 'spark' | 'star' | 'bubble' | 'chip' | 'mist' | 'coin' | 'paper' | 'heart';

interface P {
  kind: FxKind;
  pos: Vector3;
  vel: Vector3;
  rot: Vector3;
  spin: Vector3;
  age: number;
  life: number;
  size: number;
  grow: number;
  gravity: number;
  follow: Object3D | null;
  orbit: number;
  color: Color | null;
}

const MAX: Record<FxKind, number> = { sweat: 40, puff: 60, spark: 80, star: 24, bubble: 6, chip: 120, mist: 40, coin: 10, paper: 8, heart: 24 };
const live: P[] = [];

const tmp = new Vector3();

/** Starts one effect at a world position. */
export function spawn(kind: FxKind, at: Vector3, o: Partial<Omit<P, 'kind' | 'pos'>> & { count?: number; spread?: number } = {}) {
  const n = o.count ?? 1;
  for (let i = 0; i < n; i++) {
    if (live.filter((p) => p.kind === kind).length >= MAX[kind]) return;
    const s = o.spread ?? 0;
    live.push({
      kind,
      pos: at.clone().add(tmp.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s)),
      vel: o.vel ? o.vel.clone().add(tmp.set((Math.random() - 0.5) * s * 2, Math.random() * s, (Math.random() - 0.5) * s * 2)) : new Vector3(),
      rot: kind === 'heart' ? new Vector3(0, (Math.random() - 0.5) * 0.6, 0) : new Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: o.spin ?? new Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
      age: 0,
      life: o.life ?? 1,
      size: o.size ?? 1,
      grow: o.grow ?? 0,
      gravity: o.gravity ?? 0,
      follow: o.follow ?? null,
      orbit: o.orbit ?? i * ((Math.PI * 2) / n),
      color: o.color ?? null,
    });
  }
}

/** Stars circling above a head (follow the head bone). */
export function stars(head: Object3D, life = 2.4) {
  spawn('star', new Vector3(), { follow: head, life, count: 5, size: 1 });
}

function heartGeometry(): BufferGeometry {
  const s = new Shape();
  s.moveTo(0, -1);
  s.bezierCurveTo(-0.2, -0.75, -1.1, -0.35, -1.05, 0.25);
  s.bezierCurveTo(-1, 0.8, -0.35, 1.05, 0, 0.55);
  s.bezierCurveTo(0.35, 1.05, 1, 0.8, 1.05, 0.25);
  s.bezierCurveTo(1.1, -0.35, 0.2, -0.75, 0, -1);
  const g = new ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 16 });
  g.center();
  return g;
}

function starGeometry(): BufferGeometry {
  const s = new Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.45 : 1;
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
  g.center();
  return g;
}

const m4 = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const sc = new Vector3();
const p3 = new Vector3();

export function CartoonFx() {
  const meshes = useMemo(() => {
    const make = (kind: FxKind, geo: BufferGeometry, mat: Material) => {
      const m = new InstancedMesh(geo, mat, MAX[kind]);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = kind === 'chip' || kind === 'coin';
      return [kind, m] as const;
    };
    const chipMat = new MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 });
    return new Map<FxKind, InstancedMesh>([
      make('sweat', new SphereGeometry(0.5, 12, 10).scale(1, 1.5, 1), new MeshPhysicalMaterial({ color: '#cfe9ff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85, envMapIntensity: 2 })),
      make('puff', new SphereGeometry(1, 14, 10), new MeshStandardMaterial({ color: '#8f8a86', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false })),
      make('spark', new SphereGeometry(0.22, 6, 4), new MeshBasicMaterial({ color: new Color('#ffcf4a').multiplyScalar(4), toneMapped: false })),
      make('star', starGeometry(), new MeshBasicMaterial({ color: new Color('#ffd23f').multiplyScalar(2.2), toneMapped: false })),
      make('bubble', new SphereGeometry(1, 20, 14), new MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0, transparent: true, opacity: 0.35, iridescence: 1, clearcoat: 1, depthWrite: false })),
      make('chip', new CylinderGeometry(1.3, 1.3, 0.32, 20), chipMat),
      make('mist', new SphereGeometry(1, 12, 8), new MeshStandardMaterial({ color: '#f3a8d0', roughness: 1, transparent: true, opacity: 0.4, depthWrite: false })),
      make('coin', new CylinderGeometry(1, 1, 0.22, 20), new MeshStandardMaterial({ color: '#f0c24a', metalness: 1, roughness: 0.25 })),
      make('paper', new CylinderGeometry(0.01, 0.01, 1, 3), new MeshStandardMaterial({ color: '#f6f3ea', roughness: 0.9 })),
      make('heart', heartGeometry(), new MeshBasicMaterial({ color: new Color('#ff4f8f').multiplyScalar(2.2), toneMapped: false })),
    ]);
  }, []);
  const chipColors = useMemo(() => ['#d1142a', '#1a1a1a', '#1d5fd1', '#12a04a', '#f2f2f2'].map((c) => new Color(c)), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const counts = new Map<FxKind, number>();
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.age += dt;
      if (p.age >= p.life) {
        live.splice(i, 1);
        continue;
      }
      const f = p.age / p.life;
      let size = p.size * (1 + p.grow * f);
      if (p.kind === 'star' && p.follow) {
        p.follow.getWorldPosition(p3);
        const a = p.orbit + p.age * 4;
        p.pos.set(p3.x + Math.cos(a) * 6, p3.y + 9 + Math.sin(p.age * 6 + p.orbit) * 0.6, p3.z + Math.sin(a) * 6);
      } else if (p.kind === 'bubble' && p.follow) {
        p.follow.getWorldPosition(p3);
        p.pos.copy(p3).add(tmp.set(0, -1, 0));
        // Swells with the snore, then pops.
        size = p.size * (0.3 + Math.sin(Math.min(1, f * 1.1) * Math.PI) * 2.4);
      } else {
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.kind === 'puff' || p.kind === 'mist') p.vel.multiplyScalar(1 - dt * 1.6);
        if ((p.kind === 'chip' || p.kind === 'coin') && p.pos.y < -0.9) {
          p.pos.y = -0.9;
          p.vel.set(0, 0, 0);
          p.spin.set(0, 0, 0);
          p.rot.x = Math.PI / 2;
          p.rot.z = 0;
        }
      }
      if (p.kind === 'sweat' || p.kind === 'spark') size *= 1 - f * 0.6;
      if (p.kind === 'puff' || p.kind === 'mist') size *= f < 0.2 ? f / 0.2 : 1;
      if (p.kind === 'heart') {
        size *= (f < 0.15 ? f / 0.15 : 1) * (f > 0.75 ? (1 - f) / 0.25 : 1) * (1 + Math.sin(p.age * 12) * 0.08);
        p.vel.multiplyScalar(1 - dt * 0.8);
      }
      p.rot.addScaledVector(p.spin, dt);
      const m = meshes.get(p.kind)!;
      const k = counts.get(p.kind) ?? 0;
      if (p.kind === 'paper') {
        e.set(0, 0, 0);
        q.setFromEuler(e);
        sc.set(1.6, size * (1 + f * 6), 0.1);
      } else {
        e.set(p.rot.x, p.rot.y, p.rot.z);
        q.setFromEuler(e);
        sc.setScalar(size);
      }
      m4.compose(p.pos, q, sc);
      m.setMatrixAt(k, m4);
      if (p.kind === 'chip') m.setColorAt(k, p.color ?? chipColors[k % chipColors.length]);
      counts.set(p.kind, k + 1);
    }
    for (const [kind, m] of meshes) {
      m.count = counts.get(kind) ?? 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      {[...meshes.values()].map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </group>
  );
}
