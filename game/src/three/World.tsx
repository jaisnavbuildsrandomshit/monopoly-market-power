import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, SpotLight } from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { GameState } from '../engine/types';
import { isFinale } from '../engine/wheel';
import { useGame, type Quality } from '../store/gameStore';
import { windUniforms } from './foliage';
import { lightState, shadowDirty, PENDANT_ANGLE, PENDANT_PENUMBRA, PENDANTS, TABLE_TOP } from './lighting';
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
/** The lamps in the last round: hotter and redder. */
const LAST = new Color('#ff9a5c');
/** Candela of each pendant at full power (physical units: about 2.4 lux on the felt from 35 units up). */
const PENDANT_CD = 2900;

// ---------------------------------------------------------------------------
// Quality tiers.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; ao: boolean; post: boolean }> = {
  insane: { dpr: [2, 2], shadow: 8192, ao: true, post: true },
  ultra: { dpr: [1.5, 2], shadow: 8192, ao: true, post: true },
  high: { dpr: [1, 1.5], shadow: 3072, ao: true, post: true },
  medium: { dpr: [1, 1.25], shadow: 2048, ao: false, post: true },
  low: { dpr: [0.75, 1], shadow: 0, ao: false, post: false },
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
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const last = useRef(0);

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
      s.castShadow = q.shadow > 0 && (s === pendants[0] || q.shadow > 4096);
      s.shadow.autoUpdate = false;
      s.shadow.needsUpdate = true;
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
    // The last round: the lamps burn redder, the neon hums brighter, and the lights surge as it is announced.
    const st = useGame.getState();
    const playing = st.playing;
    const moving = !!playing || shadowDirty.frames > 0;
    if (shadowDirty.frames > 0) shadowDirty.frames--;
    for (const lamp of pendants) {
      if (lamp.castShadow && moving) lamp.shadow.needsUpdate = true;
    }
    const finale = !!st.game && st.game.phase !== 'gameOver' && isFinale(st.game) && !st.queue.some((e) => e.t === 'finale');
    last.current += ((finale ? 1 : 0) - last.current) * Math.min(1, dt * 1.6);
    const surge = playing?.event.t === 'finale' && !st.settings.reduceMotion ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
    lightState.pendantColor.copy(COLD).lerp(WARM, m).lerp(LAST, last.current * 0.65);
    lightState.pendantPower = (0.72 + 0.32 * m) * flicker(t, 1, bad * 0.6) * (1 - surge * 0.35);
    lightState.neonPower = (0.65 + 0.45 * m) * flicker(t, 2, bad) * (1 + last.current * 0.45 + surge * 0.8);
    lightState.glowPower = 0.75 + 0.3 * m;
    for (const s of pendants) {
      s.color.copy(lightState.pendantColor);
      s.intensity = PENDANT_CD * lightState.pendantPower;
    }
    windUniforms.uWindTime.value = t;
    windUniforms.uWindStrength.value = 0.35;
  });

  return (
    <>
      {/* The room's own light is baked (lounge/Hall.tsx); a faint sky only keeps the unbaked props from going black. */}
      <hemisphereLight args={['#3b2a46', '#150a0c', 0.18]} />
      {pendants.map((s, i) => (
        <group key={i}>
          <primitive object={s} />
          <primitive object={s.target} />
        </group>
      ))}
      {/* Light thrown back up off the felt: it lights the faces of the players leaning over the table. */}
      <rectAreaLight args={['#ffdcae', 2.6, 46, 46]} position={[0, TABLE_TOP + 0.6, 0]} rotation-x={Math.PI / 2} />
      {/* A soft warm fill from the dome for faces and props (no shadows). */}
      <pointLight color="#ffd3a0" intensity={900} decay={2} position={[0, 95, 0]} />
      <Lounge />
    </>
  );
}
