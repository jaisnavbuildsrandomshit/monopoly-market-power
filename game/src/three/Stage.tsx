import { Suspense, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { AgXToneMapping, type CanvasTexture } from 'three';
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
import { Seats } from './Seats';
import { Characters } from './characters/Characters';
import { Crowd } from './characters/Crowd';
import { Pranks } from './Pranks';
import { Street } from './Street';
import { Wheel } from './Wheel';
import { Life } from './Life';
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

export function Stage() {
  const quality = useGame((s) => s.settings.quality);
  const auto = useGame((s) => s.settings.autoQuality);
  const q = QUALITY[quality];
  const [atlas, setAtlas] = useState<CanvasTexture | null>(null);

  useEffect(() => {
    let live = true;
    // Sharper tile text where the GPU can afford a 4K atlas.
    FONTS_READY.then(() => live && setAtlas(buildAtlas(quality === 'low' || quality === 'medium' ? 1 : 2)));
    return () => {
      live = false;
    };
  }, []);

  return (
    <Canvas
      key={q.post ? 'post' : 'plain'}
      className="stage"
      shadows={q.shadow > 0 ? 'soft' : false}
      dpr={q.dpr}
      flat={q.post}
      gl={{ antialias: !q.post, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 38, near: 0.5, far: 1400, position: [0, 30, 40] }}
      onCreated={({ gl }) => {
        if (!q.post) gl.toneMapping = AgXToneMapping;
      }}
    >
      <Director />
      <PerformanceMonitor
        ms={400}
        iterations={6}
        threshold={0.8}
        onDecline={() => {
          const st = useGame.getState();
          if (st.settings.autoQuality && STEP_DOWN[st.settings.quality] !== st.settings.quality) {
            st.updateSettings({ quality: STEP_DOWN[st.settings.quality] });
          }
        }}
      />
      <Suspense fallback={null}>
        <World />
        {/* The board and all that stands on it, in board units. */}
        <group scale={BOARD_SCALE} position-y={BOARD_LIFT}>
          {atlas ? <Board atlas={atlas} /> : null}
          <Wheel />
          <CenterProps />
          <Buildings />
          <Street />
          <Life />
          <Tokens />
          <Dice />
          <Coins />
          <Confetti />
        </group>
        <DiceHand />
        <Money />
        {atlas ? <Deeds atlas={atlas} /> : null}
        <Seats />
        <Characters />
        <Crowd />
        <Pranks />
        <Effects />
      </Suspense>
      <CameraRig />
      {auto ? null : null}
    </Canvas>
  );
}
