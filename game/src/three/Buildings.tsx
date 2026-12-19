import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, type Mesh } from 'three';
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
      old.traverse((o) => (o as Mesh).geometry?.dispose());
      root.remove(old);
    }
    root.add(makeSite(space, level, owner));
    if (shown.current && shown.current !== key) born.current = performance.now();
    shown.current = key;
  }, [space, level, owner, root]);

  useFrame((state) => {
    const t = born.current ? Math.min(1, (performance.now() - born.current) / 900) : 1;
    root.scale.set(1, Math.max(0.02, easeOutBack(t)), 1);
    const spin = root.getObjectByName('spin');
    if (spin) spin.rotation.z = state.clock.elapsedTime * 1.8;
    const beacon = root.getObjectByName('beacon');
    if (beacon) beacon.visible = Math.sin(state.clock.elapsedTime * 3.2 + space) > -0.2;
  });

  return <primitive object={root} position={pos} rotation-y={POSES[space].rotY} />;
}
