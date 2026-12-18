import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Mesh, MeshPhysicalMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../audio/sfx';
import { useGame } from '../store/gameStore';
import { AXES, DIE, FACE_ON_AXIS, faceFix, simulateThrow, topFace, toThreeQuat, type Throw } from './diceSim';
import { SURFACE_Y } from './layout';

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

function pipGeometry() {
  const parts: SphereGeometry[] = [];
  const s = DIE * 0.24;
  AXES.forEach((ax, k) => {
    const value = FACE_ON_AXIS[k];
    const u = Math.abs(ax.x) > 0 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const v = Math.abs(ax.y) > 0 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    for (const [a, b] of PIPS[value]) {
      const g = new SphereGeometry(0.078, 14, 10);
      g.scale(Math.abs(ax.x) > 0 ? 0.35 : 1, Math.abs(ax.y) > 0 ? 0.35 : 1, Math.abs(ax.z) > 0 ? 0.35 : 1);
      const c = ax.clone().multiplyScalar(DIE / 2 - 0.005).addScaledVector(u, a * s).addScaledVector(v, b * s);
      g.translate(c.x, c.y, c.z);
      parts.push(g);
    }
  });
  return mergeGeometries(parts)!;
}

function makeDie() {
  const g = new Group();
  const body = new Mesh(
    new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.13),
    new MeshPhysicalMaterial({ color: '#0d0f14', roughness: 0.22, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.14 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  const pips = new Mesh(pipGeometry(), new MeshPhysicalMaterial({ color: '#f6c453', metalness: 1, roughness: 0.18, emissive: '#5a3a00', emissiveIntensity: 0.6 }));
  g.add(body, pips);
  return g;
}

const REST: Vector3[] = [new Vector3(5.6, SURFACE_Y + DIE / 2, 5.4), new Vector3(6.7, SURFACE_Y + DIE / 2, 5.9)];
const q = new Quaternion();

export function Dice() {
  const dice = useMemo(() => [makeDie(), makeDie()], []);
  const anim = useRef<{ id: number; thr: Throw; fix: Quaternion[] } | null>(null);
  const settled = useRef(false);

  useFrame(() => {
    const st = useGame.getState();
    const play = st.playing;
    if (play && play.event.t === 'dice') {
      const e = play.event;
      if (!anim.current || anim.current.id !== play.id) {
        const seed = (st.game?.seed ?? 1) * 31 + play.id * 7919;
        const thr = simulateThrow(seed);
        const last = thr.rot.length - 1;
        const fix = [0, 1].map((k) => faceFix(topFace(toThreeQuat(thr.rot[last][k])), e.d[k]));
        anim.current = { id: play.id, thr, fix };
        settled.current = false;
        // Clacks land exactly where the physics says a die hit something.
        const playback = (play.dur * 0.86) / Math.max(0.001, thr.seconds);
        for (const hit of thr.impacts.slice(0, 14)) sfx.play('clack', hit.t * playback, hit.strength);
      }
      const { thr, fix } = anim.current;
      const p = Math.max(0, Math.min(1, (st.now - play.start) / (play.dur * 1000) / 0.86));
      const f = Math.min(thr.pos.length - 1, Math.floor(p * (thr.pos.length - 1)));
      dice.forEach((d, k) => {
        const [x, y, z] = thr.pos[f][k];
        d.position.set(x, y, z);
        d.quaternion.copy(toThreeQuat(thr.rot[f][k])).multiply(fix[k]);
      });
      return;
    }
    if (anim.current && !settled.current) {
      // Hold the final pose so the result stays readable.
      const { thr, fix } = anim.current;
      const f = thr.pos.length - 1;
      dice.forEach((d, k) => {
        const [x, y, z] = thr.pos[f][k];
        d.position.set(x, y, z);
        d.quaternion.copy(toThreeQuat(thr.rot[f][k])).multiply(fix[k]);
      });
      settled.current = true;
    }
    if (!anim.current) {
      dice.forEach((d, k) => {
        d.position.copy(REST[k]);
        q.setFromAxisAngle(new Vector3(0, 1, 0), k ? 0.5 : -0.3);
        d.quaternion.copy(q);
      });
    }
  });

  return (
    <>
      <primitive object={dice[0]} />
      <primitive object={dice[1]} />
    </>
  );
}
