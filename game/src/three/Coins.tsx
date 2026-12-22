import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, InstancedMesh, MeshPhysicalMaterial, Object3D, Vector3 } from 'three';
import type { Party } from '../engine/types';
import { sfx } from '../audio/sfx';
import { eventDuration, paceOf } from '../store/director';
import { onGameEvent, useGame } from '../store/gameStore';
import { tokenWorld } from './CameraRig';
import { BANK_SPOT, FUND_SPOT, onTile, toBoard } from './layout';

const MAX = 90;

interface Coin {
  from: Vector3;
  to: Vector3;
  start: number;
  dur: number;
  height: number;
  spin: number;
}

function spotOf(p: Party, space?: number): Vector3 {
  if (typeof p === 'number') return toBoard(tokenWorld[p].clone()).add(new Vector3(0, 0.7, 0));
  if (p === 'fund') return FUND_SPOT.clone().add(new Vector3(0, 1.4, 0));
  if (space !== undefined) return onTile(space, 0, 0.9, 0.6);
  return BANK_SPOT.clone();
}

/** Gold coins arc from payer to payee for every payment the rules engine makes. */
export function Coins() {
  const ref = useRef<InstancedMesh>(null);
  const coins = useRef<Coin[]>([]);
  const geo = useMemo(() => new CylinderGeometry(0.2, 0.2, 0.05, 24), []);
  const mat = useMemo(() => new MeshPhysicalMaterial({ color: '#f5c451', metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: '#6b4300', emissiveIntensity: 0.5 }), []);
  const dummy = useMemo(() => new Object3D(), []);

  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start' || e.t !== 'pay' || e.amount <= 0) return;
        const st = useGame.getState();
        const dur = eventDuration(e, paceOf(st, e)) * 1000;
        const n = Math.min(18, 3 + Math.round(Math.sqrt(e.amount) / 2.2));
        const from = spotOf(e.from, e.to === 'bank' ? e.space : undefined);
        const to = spotOf(e.to, e.from === 'bank' ? e.space : undefined);
        const now = performance.now();
        // A few chimes as the first coins land (not one per coin: that would be noise).
        for (let k = 0; k < Math.min(4, n); k++) sfx.play('coin', ((k / n) * dur * 0.45 + dur * 0.55) / 1000);
        for (let k = 0; k < n && coins.current.length < MAX; k++) {
          coins.current.push({
            from: from.clone().add(new Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5)),
            to: to.clone().add(new Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)),
            start: now + (k / n) * dur * 0.45,
            dur: dur * 0.55,
            height: 1.6 + Math.random() * 1.6,
            spin: 6 + Math.random() * 10,
          });
        }
      }),
    [],
  );

  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const now = performance.now();
    coins.current = coins.current.filter((c) => now < c.start + c.dur);
    let n = 0;
    for (const c of coins.current) {
      const t = (now - c.start) / c.dur;
      if (t < 0) continue;
      dummy.position.lerpVectors(c.from, c.to, t);
      dummy.position.y += c.height * 4 * t * (1 - t);
      dummy.rotation.set(t * c.spin, t * c.spin * 0.6, Math.PI / 2);
      const s = t < 0.1 ? t / 0.1 : t > 0.9 ? (1 - t) / 0.1 : 1;
      dummy.scale.setScalar(Math.max(0.01, s));
      dummy.updateMatrix();
      m.setMatrixAt(n++, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, MAX]} frustumCulled={false} castShadow />;
}
