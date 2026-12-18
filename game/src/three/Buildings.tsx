import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group } from 'three';
import { SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';
import { useGame } from '../store/gameStore';
import { makeFlagship, makePlant } from './buildingKit';
import { POSES, plantSpot } from './layout';

const PROPERTIES = SPACES.filter((s) => s.kind === 'property').map((s) => s.index);

export function Buildings() {
  const level = useGame((s) => s.visual.level);
  const hasGame = useGame((s) => !!s.game);
  if (!hasGame) return null;
  return (
    <>
      {PROPERTIES.map((i) => (level[i] ?? 0) > 0 && <Site key={i} space={i} level={level[i]} />)}
    </>
  );
}

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** All plants on one property; pieces added since the last level rise out of the ground. */
function Site({ space, level }: { space: number; level: number }) {
  const group = SPACES[space].group as GroupId;
  const root = useMemo(() => new Group(), []);
  const born = useRef<Map<string, number>>(new Map());
  const pose = POSES[space];

  useEffect(() => {
    root.clear();
    const now = performance.now();
    const keys = level >= 5 ? ['f'] : Array.from({ length: level }, (_, k) => `p${k}`);
    for (const key of keys) {
      const piece = key === 'f' ? makeFlagship(group) : makePlant(group, Number(key.slice(1)));
      const spot = key === 'f' ? plantSpot(space, -1) : plantSpot(space, Number(key.slice(1)));
      piece.position.copy(spot);
      piece.rotation.y = pose.rotY;
      piece.name = key;
      if (!born.current.has(key)) born.current.set(key, now);
      root.add(piece);
    }
    for (const k of [...born.current.keys()]) if (!keys.includes(k)) born.current.delete(k);
  }, [level, group, space, root, pose.rotY]);

  useFrame((state) => {
    const now = performance.now();
    for (const child of root.children) {
      const t = Math.min(1, (now - (born.current.get(child.name) ?? 0)) / 750);
      const k = Math.max(0.001, easeOutBack(t));
      child.scale.set(1, k, 1);
      const beam = child.getObjectByName('beam');
      if (beam) beam.rotation.y = state.clock.elapsedTime * 0.6;
    }
  });

  return <primitive object={root} />;
}
