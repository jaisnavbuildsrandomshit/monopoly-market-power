import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { TokenKind } from '../../engine/types';
import { FilmEffect } from '../film';
import { surround } from './surround';

// A corner of the casino for the small stages (choosing a player, the dressing room): the same room out of focus behind,
// one warm lamp in front and above, neon from the side.

/** Whose neon is on. */
export const SIGN: Record<TokenKind, string> = { rocket: '#ff6a2a', diamond: '#ff2a5c', bars: '#ffb52a', gear: '#2ad8c0', piggy: '#4a86ff', crown: '#a05aff' };

export function Studio({ sign, from = [-34, 118, 96], at = [0, 46, 0], power = 1, shadow = 1024 }: { sign: string; from?: [number, number, number]; at?: [number, number, number]; power?: number; shadow?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    let live = true;
    let undo = () => {};
    void surround(gl).then((it) => {
      if (!live) return it.dispose();
      scene.environment = it.texture;
      scene.background = it.texture;
      scene.backgroundBlurriness = 0.045;
      scene.backgroundIntensity = 0.95;
      scene.environmentIntensity = 0.9;
      // Behind them the gaming floor and the lights of the city.
      scene.backgroundRotation.y = scene.environmentRotation.y = 0.12;
      undo = () => {
        scene.environment = null;
        scene.background = null;
        it.dispose();
      };
    });
    return () => {
      live = false;
      undo();
    };
  }, [gl, scene]);
  const target = useMemo(() => at, [at.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const far = Math.hypot(from[0] - at[0], from[1] - at[1], from[2] - at[2]);
  return (
    <>
      <spotLight
        position={from}
        angle={0.62}
        penumbra={0.7}
        decay={2}
        intensity={far * far * 3.4 * power}
        color="#ffc48a"
        castShadow={shadow > 0}
        shadow-mapSize={[shadow || 16, shadow || 16]}
        shadow-bias={-0.0008}
        shadow-normalBias={0.06}
        shadow-radius={3}
        shadow-camera-near={20}
        shadow-camera-far={400}
        ref={(l) => {
          if (l) {
            l.target.position.set(...target);
            l.target.updateMatrixWorld();
          }
        }}
      />
      <pointLight position={[92, 74, -34]} intensity={9000 * power} decay={2} color={sign} />
      <pointLight position={[-104, 58, -46]} intensity={5200 * power} decay={2} color="#3f6cff" />
    </>
  );
}

/** The lens for the small stages. */
export function Lens() {
  const film = useMemo(() => new FilmEffect({ vignette: 0.62, grain: 0.028 }), []);
  useEffect(() => () => film.dispose(), [film]);
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.7} luminanceThreshold={0.95} luminanceSmoothing={0.4} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <primitive object={film} />
      <SMAA />
    </EffectComposer>
  );
}
