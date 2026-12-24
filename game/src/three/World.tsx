import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, SpotLight } from 'three';
import { moodOf } from '../engine/mood';
import { isFinale } from '../engine/wheel';
import { useGame, type Quality } from '../store/gameStore';
import { lightState, shadowDirty, TABLE_TOP } from './lighting';
import { shipLight } from './ship/paint';
import { Ship } from './ship/Ship';
import { moonlight } from './ship/Sky';
import { weather } from './ship/weather';

const WARM = new Color('#ffe2b4');
const COLD = new Color('#cfdcff');
/** The lamps in the last round: hotter and redder. */
const LAST = new Color('#ffa06a');
/** Where the table's own light hangs: a little to one side, so that things throw shadows you can see. */
const KEY = { x: -17, y: 66, z: -11 };
/** Enough candela to print a white thing white from there. */
const KEY_CD = Math.PI * (KEY.x ** 2 + KEY.z ** 2 + (KEY.y - TABLE_TOP) ** 2) * 0.98;

// ---------------------------------------------------------------------------
// Quality tiers.
// ---------------------------------------------------------------------------

export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; post: boolean }> = {
  insane: { dpr: [2, 2], shadow: 4096, post: true },
  ultra: { dpr: [1.5, 2], shadow: 4096, post: true },
  high: { dpr: [1, 1.75], shadow: 2048, post: true },
  medium: { dpr: [1, 1.25], shadow: 1024, post: true },
  low: { dpr: [0.75, 1], shadow: 0, post: false },
};

/** A cheap repeatable flicker: mostly on, with brief dips, more of them as the market sours. */
function flicker(t: number, seed: number, badness: number): number {
  if (badness <= 0.01) return 1;
  const a = Math.sin(t * 7.3 + seed * 13.1) * Math.sin(t * 2.9 + seed * 3.7) * Math.sin(t * 17.9 + seed);
  const dip = a > 0.82 - badness * 0.3 ? 0.35 : 1;
  return 1 - (1 - dip) * badness;
}

/** The light over the table, the mood it follows, and the ship around it. */
export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const last = useRef(0);

  // People and room are painted in their own light. This one is for the table: board, dice, money, hands' shadows.
  const key = useMemo(() => {
    const s = new SpotLight('#ffe2b4', KEY_CD, 0, 0.62, 0.35, 2);
    s.position.set(KEY.x, KEY.y, KEY.z);
    s.target.position.set(0, TABLE_TOP, 0);
    s.shadow.camera.near = 30;
    s.shadow.camera.far = 100;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.03;
    s.shadow.autoUpdate = false;
    return s;
  }, []);
  useEffect(() => {
    key.castShadow = q.shadow > 0;
    if (!q.shadow) return;
    if (key.shadow.mapSize.x !== q.shadow) {
      key.shadow.mapSize.set(q.shadow, q.shadow);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    key.shadow.needsUpdate = true;
  }, [key, q.shadow]);
  useEffect(() => () => key.dispose(), [key]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    mood.current += (target - mood.current) * Math.min(1, dt * 0.8);
    const m = mood.current;
    const storm = Math.min(1, Math.max(0, (0.8 - m) / 0.32));
    weather.storm = storm;
    lightState.mood = m;
    lightState.time = t;
    // The last round: the lamps burn redder, the neon hums brighter, and the lights surge as it is announced.
    const st = useGame.getState();
    const playing = st.playing;
    if (playing || shadowDirty.frames > 0) key.shadow.needsUpdate = key.castShadow;
    if (shadowDirty.frames > 0) shadowDirty.frames--;
    const calm = st.settings.reduceMotion;
    const finale = !!st.game && st.game.phase !== 'gameOver' && isFinale(st.game) && !st.queue.some((e) => e.t === 'finale');
    last.current += ((finale ? 1 : 0) - last.current) * Math.min(1, dt * 1.6);
    const surge = playing?.event.t === 'finale' && !calm ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
    lightState.pendantColor.copy(WARM).lerp(COLD, storm * 0.75).lerp(LAST, last.current * 0.7);
    lightState.pendantPower = (1 - 0.14 * storm) * (calm ? 1 : flicker(t, 1, storm * 0.5)) * (1 - surge * 0.35);
    lightState.neonPower = (1 - 0.25 * storm) * (calm ? 1 : flicker(t, 2, storm)) * (1 + last.current * 0.35 + surge * 0.6);
    key.color.copy(lightState.pendantColor);
    key.intensity = KEY_CD * lightState.pendantPower;
    shipLight.uLamp.value.copy(lightState.pendantColor).multiplyScalar(lightState.pendantPower);
    shipLight.uFlash.value = calm ? 0 : weather.flash;
    moonlight(storm, shipLight.uMoon.value);
    shipLight.uDusk.value.setRGB(0.036 - 0.022 * storm + 0.05 * last.current, 0.008 + 0.012 * storm, 0.076 - 0.045 * storm);
  });

  return (
    <>
      {/* What the shade is made of: violet from above, wine from below. */}
      <hemisphereLight args={['#b4a8f6', '#7a3560', 1.25]} />
      <primitive object={key} />
      <primitive object={key.target} />
      <Ship />
    </>
  );
}
