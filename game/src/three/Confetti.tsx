import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { GROUPS } from '../engine/board';
import { onGameEvent, useGame } from '../store/gameStore';
import { inked } from './ink/inked';
import { POSES } from './layout';

// Celebrations: a burst of confetti over a newly won monopoly, and over the winner at the end.

const MAX = 420;

interface Bit {
  p: Vector3;
  v: Vector3;
  rot: Vector3;
  spin: Vector3;
  born: number;
  life: number;
  color: Color;
}

export function Confetti() {
  const ref = useRef<InstancedMesh>(null);
  const bits = useRef<Bit[]>([]);
  const geo = useMemo(() => new PlaneGeometry(0.34, 0.56), []);
  const mat = useMemo(() => inked(new MeshBasicMaterial({ side: DoubleSide }), 0.35), []);
  const dummy = useMemo(() => new Object3D(), []);

  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start') return;
        let center: Vector3 | null = null;
        let palette: string[] = [];
        if (e.t === 'monopoly') {
          const m = GROUPS[e.group].members;
          center = new Vector3(m.reduce((t, i) => t + POSES[i].x, 0) / m.length, 1, m.reduce((t, i) => t + POSES[i].z, 0) / m.length);
          const owner = useGame.getState().game?.players[e.player];
          palette = [GROUPS[e.group].color, '#f6d593', owner?.color ?? '#ffffff', '#ffffff'];
        } else if (e.t === 'gameOver') {
          center = new Vector3(0, 2, 0);
          palette = ['#f6d593', '#ff6b57', '#4cc3ff', '#4be3a5', '#b18cff', '#ffffff'];
        }
        if (!center) return;
        const now = performance.now();
        const n = e.t === 'gameOver' ? 380 : 220;
        for (let k = 0; k < n && bits.current.length < MAX; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 3 + Math.random() * 6;
          const won = e.t === 'gameOver';
          bits.current.push({
            p: center.clone().add(new Vector3((Math.random() - 0.5) * (won ? 14 : 2), Math.random(), (Math.random() - 0.5) * (won ? 14 : 2))),
            v: new Vector3(Math.cos(a) * sp * 0.5, won ? 16 + Math.random() * 16 : 9 + Math.random() * 9, Math.sin(a) * sp * 0.5),
            rot: new Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
            spin: new Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
            born: now,
            life: (won ? 4200 : 2600) + Math.random() * 1400,
            color: new Color(palette[k % palette.length]),
          });
        }
      }),
    [],
  );

  useFrame((_, delta) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(0.05, delta);
    const now = performance.now();
    bits.current = bits.current.filter((b) => now - b.born < b.life && b.p.y > -0.5);
    let n = 0;
    for (const b of bits.current) {
      b.v.y -= 14 * dt;
      b.v.multiplyScalar(1 - 1.6 * dt); // air drag makes it flutter down
      b.v.x += Math.sin(b.rot.y * 0.7 + b.born) * 4 * dt;
      b.p.addScaledVector(b.v, dt);
      b.rot.addScaledVector(b.spin, dt);
      dummy.position.copy(b.p);
      dummy.rotation.set(b.rot.x, b.rot.y, b.rot.z);
      const fade = 1 - Math.max(0, (now - b.born) / b.life - 0.8) * 5;
      dummy.scale.setScalar(Math.max(0.01, fade));
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      m.setColorAt(n, b.color);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, MAX]} frustumCulled={false} />;
}
