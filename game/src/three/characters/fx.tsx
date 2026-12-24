import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, CylinderGeometry, Euler, InstancedMesh, type BufferGeometry, type Material, MathUtils, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { chipPrint } from '../chip';
import { noteMaterial } from '../Money';

// The small things that fly about at a table: sparks and a wisp of smoke from an overworked machine, perfume, a
// flipped chip, a strip of paper, and banknotes over the winner. Each kind is one instanced mesh with a fixed pool.

export type FxKind = 'puff' | 'spark' | 'chip' | 'mist' | 'paper' | 'bill';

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
}

const MAX: Record<FxKind, number> = { puff: 40, spark: 80, chip: 12, mist: 40, paper: 8, bill: 90 };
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
      rot: new Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: o.spin ?? new Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
      age: 0,
      life: o.life ?? 1,
      size: o.size ?? 1,
      grow: o.grow ?? 0,
      gravity: o.gravity ?? 0,
    });
  }
}

const UP = new Vector3(0, 1, 0);
const m4 = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const sc = new Vector3();

/** Smoke: soft sheets that always face the camera, torn at the edges, lit by the room. `aFade` thins each one out. */
function smoke(color: string, thick: number): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying float vSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xy;\nvSeed = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vQ;
varying float vSeed;
float sh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <opaque_fragment>', `float n = sn(vQ * 2.2 + vSeed * 40.0) * 0.6 + sn(vQ * 5.0 + vSeed * 90.0) * 0.4;
float body = smoothstep(1.0, 0.15, length(vQ) + (n - 0.5) * 0.7);
outgoingLight *= 0.55 + 0.6 * n + 0.25 * vQ.y;
diffuseColor.a = body * n * ${thick.toFixed(2)} * 1.6;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `smoke${thick}`;
  return m;
}

export function SmallThings() {
  const meshes = useMemo(() => {
    const make = (kind: FxKind, geo: BufferGeometry, mat: Material | Material[]) => {
      const m = new InstancedMesh(geo, mat, MAX[kind]);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = kind === 'chip' || kind === 'bill';
      return [kind, m] as const;
    };
    return new Map<FxKind, InstancedMesh>([
      make('puff', new PlaneGeometry(2, 2), smoke('#8f8a86', 0.22)),
      make('spark', new CylinderGeometry(0.03, 0.03, 0.7, 4), new MeshBasicMaterial({ color: new Color('#ffb45a').multiplyScalar(9), toneMapped: false })),
      make('chip', new CylinderGeometry(1, 1, 0.2, 40), chipPrint('#7d1420', '25')),
      make('mist', new PlaneGeometry(2, 2), smoke('#d8c4cc', 0.14)),
      make('paper', new CylinderGeometry(0.01, 0.01, 1, 3), new MeshStandardMaterial({ color: '#ddd6c6', roughness: 0.92 })),
      make('bill', new PlaneGeometry(5.6, 2.5), noteMaterial()),
    ]);
  }, []);
  const way = useMemo(() => new Vector3(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const eye = state.camera.position;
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
      p.vel.y -= p.gravity * dt;
      if (p.kind === 'bill') {
        // Paper falls slowly and slides from side to side as it turns.
        p.vel.multiplyScalar(1 - dt * 1.9);
        p.pos.x += Math.sin(p.age * 2.3 + p.size * 90) * dt * 5;
        p.pos.z += Math.cos(p.age * 1.9 + p.size * 70) * dt * 5;
      }
      p.pos.addScaledVector(p.vel, dt);
      const lie = p.kind === 'chip' ? -0.95 : p.kind === 'bill' ? -1.02 + p.size * 0.02 : -1e9;
      if (p.pos.y < lie && Math.hypot(p.pos.x, p.pos.z) < 27) {
        p.pos.y = lie;
        p.vel.set(0, 0, 0);
        p.spin.set(0, 0, 0);
        p.rot.x = p.kind === 'bill' ? -Math.PI / 2 : 0;
        p.rot[p.kind === 'bill' ? 'y' : 'z'] = 0;
      }
      if (p.kind === 'spark') size *= 1 - f * 0.6;
      if (p.kind === 'bill') size *= Math.min(1, (1 - f) * 6);
      if (p.kind === 'puff' || p.kind === 'mist') {
        // Never in front of your own nose.
        p.vel.multiplyScalar(1 - dt * 1.6);
        size *= (f < 0.2 ? f / 0.2 : f > 0.5 ? (1 - f) * 2 : 1) * MathUtils.smoothstep(eye.distanceTo(p.pos), 24, 36);
      }
      p.rot.addScaledVector(p.spin, dt);
      const m = meshes.get(p.kind)!;
      const k = counts.get(p.kind) ?? 0;
      if (p.kind === 'paper') {
        e.set(0, 0, 0);
        q.setFromEuler(e);
        sc.set(1.6, size * (1 + f * 6), 0.1);
      } else {
        if (p.kind === 'puff' || p.kind === 'mist') q.copy(state.camera.quaternion);
        else if (p.kind === 'spark') q.setFromUnitVectors(UP, way.copy(p.vel).normalize());
        else {
          e.set(p.rot.x, p.rot.y, p.rot.z);
          q.setFromEuler(e);
        }
        sc.setScalar(size);
      }
      m4.compose(p.pos, q, sc);
      m.setMatrixAt(k, m4);
      counts.set(p.kind, k + 1);
    }
    for (const [kind, m] of meshes) {
      m.count = counts.get(kind) ?? 0;
      m.instanceMatrix.needsUpdate = true;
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
