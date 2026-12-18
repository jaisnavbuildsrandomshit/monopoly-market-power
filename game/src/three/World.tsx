import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sparkles } from '@react-three/drei';
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
} from 'three';
import { useGame, type Quality } from '../store/gameStore';
import { CartoonSky, SkyIsland, SUN_DIR as ISLAND_SUN } from './SkyIsland';
import type { GameState } from '../engine/types';

// ---------------------------------------------------------------------------
// Market mood: 1 = bull (golden dusk), 0 = bear (blue hour). Driven by live card effects.
// ---------------------------------------------------------------------------

const BEARISH = new Set(['recession', 'coffee-blight', 'chip-shortage', 'oil-spike', 'new-substitute', 'price-war', 'rent-control', 'public-health']);
const BULLISH = new Set(['boom', 'viral-food', 'blockbuster', 'network-boom', 'tech-breakthrough', 'flu-season']);

export function moodOf(g: GameState | null): number {
  if (!g) return 0.85;
  let m = 0.85;
  for (const e of g.effects) {
    if (BEARISH.has(e.card)) m -= 0.3;
    if (BULLISH.has(e.card)) m += 0.12;
  }
  return Math.max(0, Math.min(1, m));
}

const BEAR = {
  top: new Color('#070c24'),
  mid: new Color('#2f3a7a'),
  horizon: new Color('#8a6aa6'),
  sun: new Color('#ffb3a6'),
  sunLight: new Color('#b9c6ff'),
  fog: new Color('#3d3a68'),
  hemiSky: new Color('#4a5a9a'),
  hemiGround: new Color('#2a2238'),
};


// ---------------------------------------------------------------------------
// Lights, environment, plaza floor.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; detail: number; ao: boolean; dof: boolean; reflector: number; post: boolean }> = {
  ultra: { dpr: [1, 2], shadow: 4096, detail: 2, ao: false, dof: false, reflector: 0, post: true },
  high: { dpr: [1, 1.5], shadow: 2048, detail: 2, ao: false, dof: false, reflector: 0, post: true },
  medium: { dpr: [1, 1.25], shadow: 1024, detail: 1, ao: false, dof: false, reflector: 0, post: true },
  low: { dpr: [0.75, 1], shadow: 0, detail: 0, ao: false, dof: false, reflector: 0, post: false },
};

export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const scene = useThree((s) => s.scene);

  useLayoutEffect(() => {
    scene.fog = new Fog(0xcdeeff, 170, 720);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, dt) => {
    mood.current += (target - mood.current) * Math.min(1, dt * 0.8);
    const m = mood.current;
    if (sun.current) {
      sun.current.color.set('#fff3dc').lerp(BEAR.sunLight, (1 - m) * 0.5);
      sun.current.intensity = 1.8 + 0.8 * m;
    }
    if (hemi.current) {
      hemi.current.intensity = 0.9 + 0.3 * m;
    }
    if (scene.fog instanceof Fog) scene.fog.color.set('#d4c4ee').lerp(new Color('#cdeeff'), m);
  });

  const sunPos = ISLAND_SUN.clone().multiplyScalar(60);

  return (
    <>
      <CartoonSky mood={mood} />
      <SkyIsland detail={q.detail} />
      <hemisphereLight ref={hemi} args={['#cdeeff', '#7fae5a', 1.1]} />
      <directionalLight
        ref={sun}
        position={[sunPos.x, sunPos.y, sunPos.z]}
        intensity={2.4}
        castShadow={q.shadow > 0}
        shadow-mapSize={[q.shadow || 512, q.shadow || 512]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={10}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Environment resolution={128} frames={1} environmentIntensity={0.7}>
        <Lightformer form="rect" intensity={2} color="#fff1d6" position={[10, 12, -12]} scale={[20, 8, 1]} />
        <Lightformer form="rect" intensity={1} color="#bfe6ff" position={[-14, 8, 14]} scale={[20, 8, 1]} />
      </Environment>
      <Sparkles count={60} scale={[50, 12, 50]} position={[0, 5, 0]} size={3} speed={0.3} opacity={0.8} color="#fff6c8" />
    </>
  );
}
