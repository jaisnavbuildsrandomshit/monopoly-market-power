import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Color, type PointLight, SpotLight } from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { GameState } from '../engine/types';
import { useGame, type Quality } from '../store/gameStore';
import { windUniforms } from './foliage';
import { CHANDELIERS, lightState, NEONS, PENDANT_ANGLE, PENDANT_PENUMBRA, PENDANTS, TABLE_TOP } from './lighting';
import { Lounge } from './Terrace';

// ---------------------------------------------------------------------------
// Market mood: 1 = bull (warm, lively lamps and steady neon), 0 = bear (dim, cold light, flickering signs).
// Driven by live card effects.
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

const WARM = new Color('#ffc98a');
const COLD = new Color('#c4d2ff');
/** Candela of each pendant at full power (physical units: about 3 lux on the felt from 27 units up). */
const PENDANT_CD = 2300;

// ---------------------------------------------------------------------------
// Quality tiers.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; ao: boolean; post: boolean }> = {
  insane: { dpr: [2, 2], shadow: 8192, ao: true, post: true },
  ultra: { dpr: [1.5, 2], shadow: 8192, ao: true, post: true },
  high: { dpr: [1, 2], shadow: 4096, ao: true, post: true },
  medium: { dpr: [1, 1.25], shadow: 2048, ao: false, post: true },
  low: { dpr: [0.75, 1], shadow: 1024, ao: false, post: false },
};

/** A cheap repeatable flicker: mostly on, with brief dips, more of them as the market sours. */
function flicker(t: number, seed: number, badness: number): number {
  if (badness <= 0.01) return 1;
  const a = Math.sin(t * 7.3 + seed * 13.1) * Math.sin(t * 2.9 + seed * 3.7) * Math.sin(t * 17.9 + seed);
  const dip = a > 0.82 - badness * 0.3 ? 0.25 : 1;
  return 1 - (1 - dip) * badness;
}

export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  // The chandeliers' and bar's own lights only on the richer tiers; their glow stays everywhere.
  const rich = quality === 'insane' || quality === 'ultra' || quality === 'high';
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const neonLights = useRef<(PointLight | null)[]>([]);

  useMemo(() => RectAreaLightUniformsLib.init(), []);

  // The two pendants: real spot lights with shadows, shared with the volumetric pass.
  const pendants = useMemo(
    () =>
      PENDANTS.map((p) => {
        const s = new SpotLight('#ffc98a', PENDANT_CD, 0, PENDANT_ANGLE, PENDANT_PENUMBRA, 2);
        s.position.set(p.x, p.y + 0.4, p.z);
        s.target.position.set(p.x * 0.6, TABLE_TOP, p.z);
        s.shadow.camera.near = 3;
        s.shadow.camera.far = 90;
        s.shadow.bias = -0.00025;
        s.shadow.normalBias = 0.02;
        return s;
      }),
    [],
  );
  useEffect(() => {
    lightState.pendants = pendants;
    const size = Math.max(1024, q.shadow / 2);
    for (const s of pendants) {
      s.castShadow = q.shadow > 0;
      if (s.shadow.mapSize.x !== size) {
        s.shadow.mapSize.set(size, size);
        s.shadow.map?.dispose();
        s.shadow.map = null;
      }
    }
  }, [pendants, q.shadow]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    mood.current += (target - mood.current) * Math.min(1, dt * 0.8);
    const m = mood.current;
    const bad = Math.max(0, (0.6 - m) / 0.6);
    lightState.mood = m;
    lightState.time = t;
    lightState.pendantColor.copy(COLD).lerp(WARM, m);
    lightState.pendantPower = (0.72 + 0.32 * m) * flicker(t, 1, bad * 0.6);
    lightState.neonPower = (0.65 + 0.45 * m) * flicker(t, 2, bad);
    lightState.glowPower = 0.75 + 0.3 * m;
    for (const s of pendants) {
      s.color.copy(lightState.pendantColor);
      s.intensity = PENDANT_CD * lightState.pendantPower;
    }
    neonLights.current.forEach((l, i) => {
      if (l) l.intensity = 2600 * lightState.neonPower * flicker(t, 5 + i, bad);
    });
    windUniforms.uWindTime.value = t;
    windUniforms.uWindStrength.value = 0.35;
  });

  return (
    <>
      <hemisphereLight args={['#3b2a46', '#150a0c', 0.32]} />
      {pendants.map((s, i) => (
        <group key={i}>
          <primitive object={s} />
          <primitive object={s.target} />
        </group>
      ))}
      {/* Light thrown back up off the felt: it lights the faces of the players leaning over the table. */}
      <rectAreaLight args={['#ffdcae', 2.6, 46, 46]} position={[0, TABLE_TOP + 0.6, 0]} rotation-x={Math.PI / 2} />
      {/* Each neon sign spills its colour into the room in front of it. */}
      {quality !== 'low' && NEONS.map((n, i) => (
        <pointLight
          key={n.text}
          ref={(l) => {
            neonLights.current[i] = l;
          }}
          color={n.color}
          intensity={2600}
          decay={2}
          position={[n.x + Math.sin(n.ry) * 22, n.y - 6, n.z + Math.cos(n.ry) * 22]}
        />
      ))}
      {rich && CHANDELIERS.map((c, i) => (
        <pointLight key={i} color="#ffd8a0" intensity={1700} decay={2} position={[c.x, c.y - 8, c.z]} />
      ))}
      {rich ? <pointLight color="#ff9b52" intensity={1400} decay={2} position={[0, 24, -178]} /> : null}
      <Environment resolution={256} frames={1} environmentIntensity={0.45}>
        <Lightformer form="circle" intensity={6} color="#ffd9a6" position={[0, 60, 0]} rotation-x={Math.PI / 2} scale={[40, 40, 1]} />
        <Lightformer form="rect" intensity={3} color="#ffb347" position={[0, 70, -190]} scale={[120, 24, 1]} />
        <Lightformer form="rect" intensity={3} color="#ff3d9a" position={[-190, 70, 0]} rotation-y={Math.PI / 2} scale={[90, 24, 1]} />
        <Lightformer form="rect" intensity={3} color="#3fe0ff" position={[190, 70, 0]} rotation-y={-Math.PI / 2} scale={[100, 24, 1]} />
        <Lightformer form="rect" intensity={2.5} color="#b06bff" position={[0, 70, 190]} rotation-y={Math.PI} scale={[70, 24, 1]} />
        <Lightformer form="ring" intensity={4} color="#ffe2b8" position={[-100, 88, -95]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="ring" intensity={4} color="#ffe2b8" position={[100, 88, -95]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#6a2030" position={[0, -40, 0]} rotation-x={-Math.PI / 2} scale={[300, 300, 1]} />
      </Environment>
      <Lounge />
    </>
  );
}
