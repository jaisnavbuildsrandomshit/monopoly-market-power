import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, InstancedMesh, type Material, type Mesh, type MeshStandardMaterial } from 'three';
import { SPACES } from '../engine/board';
import { useGame } from '../store/gameStore';
import { makeSite } from './cityKit';
import { lotSpot, POSES } from './layout';

/** Every space's model: lots and firms that grow with plant level, and the city's landmarks. */
export function Buildings() {
  const hasGame = useGame((s) => !!s.game);
  const level = useGame((s) => s.visual.level);
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);
  return (
    <>
      {SPACES.map((sp) => {
        const o = hasGame ? owner[sp.index] : null;
        const color = o !== null && o !== undefined && players ? (players[o]?.color ?? null) : null;
        return <Site key={sp.index} space={sp.index} level={hasGame ? (level[sp.index] ?? 0) : 0} owner={color} />;
      })}
    </>
  );
}

const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** One space. A change of owner or level rebuilds the model and raises it out of the ground. */
function Site({ space, level, owner }: { space: number; level: number; owner: string | null }) {
  const root = useMemo(() => new Group(), []);
  const born = useRef(0);
  const shown = useRef('');
  const pos = useMemo(() => lotSpot(space), [space]);

  useEffect(() => {
    const key = `${level}|${owner}`;
    for (const old of [...root.children]) {
      old.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
        if (o instanceof InstancedMesh) o.dispose();
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as (Material | undefined)[];
        for (const m of mats)
          if (m?.userData.owned) {
            (m as MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
      });
      root.remove(old);
    }
    root.add(makeSite(space, level, owner));
    if (shown.current && shown.current !== key) born.current = performance.now();
    shown.current = key;
  }, [space, level, owner, root]);

  useFrame((state) => {
    const grow = born.current ? Math.min(1, (performance.now() - born.current) / 900) : 1;
    root.scale.set(1, Math.max(0.02, easeOutBack(grow)), 1);
    const t = state.clock.elapsedTime;
    const spin = root.getObjectByName('spin');
    if (spin) spin.rotation.z = t * 1.8;
    const beacon = root.getObjectByName('beacon');
    if (beacon) beacon.visible = Math.sin(t * 3.2 + space) > -0.2;
    const bell = root.getObjectByName('bell');
    if (bell) bell.rotation.x = Math.sin(t * 2.2) * 0.22;
    root.traverse((o) => {
      if (o.name !== 'steam') return;
      o.children.forEach((p) => {
        // Each puff rises, swells and thins out, then starts again at the lip.
        const k = (t * 0.12 + (p.userData.phase as number)) % 1;
        p.position.set(Math.sin(k * 5 + (p.userData.phase as number) * 9) * 0.06, k * 0.9, Math.cos(k * 4) * 0.05);
        p.scale.setScalar(0.5 + k * 1.6);
        p.visible = k < 0.96;
      });
    });
  });

  return <primitive object={root} position={pos} rotation-y={POSES[space].rotY} />;
}
