import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, SpotLight } from 'three';
import { moodOf } from '../engine/mood';
import { isFinale } from '../engine/wheel';
import { useGame, type Quality } from '../store/gameStore';
import { lightState, shadowDirty, TABLE_TOP } from './lighting';
import { air, mixed } from './bar/air';
import { Bar } from './bar/Bar';
import { LAMP_Y } from './bar/Lamp';

/** The camera has got used to the lamp: it reads as warm, not as orange. */
const WARM = new Color('#ffe8d0');
const COLD = new Color('#dfe6ff');
/** The lamps in the last round: hotter and redder. */
const LAST = new Color('#ffb080');
/** The bulb over the table. */
const KEY = { x: 0, y: LAMP_Y + 1.5, z: 0 };
/** Its strength in the units of the traced room (a white card on the cloth comes out just under white). */
const KEY_CD = Math.PI * (KEY.y - TABLE_TOP) ** 2 * 1.15;

// ---------------------------------------------------------------------------
// Quality tiers.
// ---------------------------------------------------------------------------

/** `lean`: for weak devices, pictures read the quick way and the room's soft light as a few numbers. */
export const QUALITY: Record<Quality, { dpr: [number, number]; shadow: number; post: boolean; lean: boolean }> = {
  insane: { dpr: [2, 2], shadow: 4096, post: true, lean: false },
  ultra: { dpr: [1.5, 2], shadow: 4096, post: true, lean: false },
  high: { dpr: [1, 1.75], shadow: 2048, post: true, lean: false },
  medium: { dpr: [1, 1.25], shadow: 1024, post: true, lean: true },
  low: { dpr: [0.75, 1], shadow: 0, post: false, lean: true },
};

/** A cheap repeatable flicker: mostly on, with brief dips, more of them as the market sours. */
function flicker(t: number, seed: number, badness: number): number {
  if (badness <= 0.01) return 1;
  const a = Math.sin(t * 7.3 + seed * 13.1) * Math.sin(t * 2.9 + seed * 3.7) * Math.sin(t * 17.9 + seed);
  const dip = a > 0.82 - badness * 0.3 ? 0.35 : 1;
  return 1 - (1 - dip) * badness;
}

/** The lamp over the table, the mood it follows, and the bar around it. */
export function World() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const game = useGame((s) => s.game);
  const target = moodOf(game);
  const mood = useRef(target);
  const last = useRef(0);

  const key = useMemo(() => {
    // Wide enough for the faces round the table; its shadows are kept for what stands and moves on the cloth.
    const s = new SpotLight('#ffb872', KEY_CD, 0, 1.2, 0.34, 2);
    s.shadow.focus = 0.54;
    s.position.set(KEY.x, KEY.y, KEY.z);
    s.target.position.set(0, TABLE_TOP, 0);
    s.shadow.camera.near = 12;
    s.shadow.camera.far = 130;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.05;
    s.shadow.radius = 2.4;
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
    air.storm = storm;
    air.time = t;
    mixed.uTime.value = t;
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
    lightState.pendantColor.copy(WARM).lerp(COLD, storm * 0.4).lerp(LAST, last.current * 0.7);
    lightState.pendantPower = (1 - 0.12 * storm) * (calm ? 1 : flicker(t, 1, storm * 0.5)) * (1 - surge * 0.35);
    lightState.neonPower = (1 - 0.2 * storm) * (calm ? 1 : flicker(t, 2, storm)) * (1 + last.current * 0.4 + surge * 0.6);
    key.color.copy(lightState.pendantColor);
    key.intensity = KEY_CD * lightState.pendantPower;
    // The same three knobs turn the traced light of the room.
    const p = lightState.pendantPower * (1 - 0.18 * storm);
    air.lamps.setRGB(p, p * (1 - 0.26 * last.current), p * (1 - 0.42 * last.current + 0.12 * storm));
    air.neon.setRGB(1, 1 - 0.35 * last.current, 1 - 0.25 * last.current).multiplyScalar(lightState.neonPower);
    const f = calm ? 0 : air.flash;
    air.street.setRGB(1 + f * 5 + air.burst.r * 2, 1 + f * 5.6 + air.burst.g * 2, 1 + f * 7 + air.burst.b * 2);
  });

  return (
    <>
      <primitive object={key} />
      <primitive object={key.target} />
      <Bar />
    </>
  );
}
