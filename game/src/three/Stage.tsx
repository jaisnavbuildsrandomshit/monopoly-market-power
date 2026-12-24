import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { type CanvasTexture } from 'three';
import { FONTS_READY } from '../fonts';
import { useGame, type Quality } from '../store/gameStore';
import { Board } from './Board';
import { Buildings } from './Buildings';
import { CameraRig } from './CameraRig';
import { CenterProps } from './CenterProps';
import { BOARD_LIFT, BOARD_SCALE } from './layout';
import { Coins } from './Coins';
import { Confetti } from './Confetti';
import { Deeds } from './Deeds';
import { Money } from './Money';
import { Dice } from './Dice';
import { DiceHand } from './DiceHand';
import { plain, printed } from './plain';
import { seatPlayers } from './seating';
import { Seats } from './Seats';
import { Characters } from './characters/Characters';
import { SOFT_EDGES } from './characters/materials';
import { Crowd } from './characters/Crowd';
import { Pranks } from './Pranks';
import { Wheel } from './Wheel';
import { Effects } from './Effects';
import { buildAtlas } from './tileAtlas';
import { Tokens } from './Tokens';
import { QUALITY, World } from './World';

/** Drives the event director from the render loop. */
function Director() {
  useFrame(() => useGame.getState().tick(performance.now()));
  return null;
}

const STEP_DOWN: Record<Quality, Quality> = { insane: 'ultra', ultra: 'high', high: 'medium', medium: 'low', low: 'low' };

/**
 * Keeps play smooth. When frames come late the picture gets a little softer first, in small steps; only when
 * that is not enough does the quality level drop. With time to spare it sharpens again, but it stops trying
 * after a few swings, so it never flickers between the two.
 */
function Pace() {
  const quality = useGame((s) => s.settings.quality);
  const auto = useGame((s) => s.settings.autoQuality);
  const setDpr = useThree((s) => s.setDpr);
  const sharp = useRef(1);
  const swings = useRef(0);
  const apply = useCallback(
    (to: number) => {
      sharp.current = to;
      const [lo, hi] = QUALITY[quality].dpr;
      setDpr(Math.max(0.55, Math.min(hi, Math.max(lo, window.devicePixelRatio || 1)) * to));
    },
    [quality, setDpr],
  );
  useEffect(() => {
    swings.current = 0;
    apply(1);
  }, [apply, auto]);
  if (!auto) return null;
  return (
    <PerformanceMonitor
      ms={400}
      iterations={5}
      threshold={0.7}
      bounds={(rate) => (rate > 100 ? [52, 88] : [43, 57])}
      onDecline={() => {
        if (sharp.current > 0.72) return apply(sharp.current - 0.14);
        if (STEP_DOWN[quality] !== quality) useGame.getState().updateSettings({ quality: STEP_DOWN[quality] });
      }}
      onIncline={() => {
        if (sharp.current < 0.99 && swings.current++ < 3) apply(Math.min(1, sharp.current + 0.14));
      }}
    />
  );
}

export function Stage() {
  const quality = useGame((s) => s.settings.quality);
  const small = quality === 'low';
  const scale = small || quality === 'medium' ? 1 : 2;
  const q = QUALITY[quality];
  const seating = seatPlayers(useGame((s) => s.game?.players.length ?? 4));
  // Hair is cut out strand by strand: smoothly where the picture has several samples a pixel.
  SOFT_EDGES.value = !q.post || quality !== 'medium' ? 1 : 0;
  plain.on = small;
  const [atlas, setAtlas] = useState<CanvasTexture | null>(null);

  useEffect(() => {
    let live = true;
    // Sharper tile text where the GPU can afford a 4K atlas.
    FONTS_READY.then(() => live && setAtlas(buildAtlas(scale)));
    return () => {
      live = false;
    };
  }, [scale]);
  useEffect(() => () => atlas?.dispose(), [atlas]);

  return (
    <Canvas
      key={`${q.post ? 'post' : 'plain'}-${seating}`}
      className={q.post ? 'stage' : 'stage plain'}
      shadows={q.shadow > 0}
      dpr={q.dpr}
      flat={q.post}
      gl={{ antialias: !q.post, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 38, near: 0.5, far: 1400, position: [0, 30, 40] }}
      onCreated={({ gl }) => {
        if (!q.post) printed(gl);
      }}
    >
      <Director />
      <Pace />
      <Suspense fallback={null}>
        <World />
        {/* The board and all that stands on it, in board units. */}
        <group scale={BOARD_SCALE} position-y={BOARD_LIFT}>
          {atlas ? <Board atlas={atlas} /> : null}
          <Wheel />
          <CenterProps />
          <Buildings />
          <Tokens />
          <Dice />
          <Coins />
          <Confetti />
        </group>
        <DiceHand />
        <Money />
        {atlas ? <Deeds atlas={atlas} /> : null}
        {!small && <Seats />}
        <Characters />
        <Crowd />
        <Pranks />
        <Effects />
      </Suspense>
      <CameraRig />
    </Canvas>
  );
}
