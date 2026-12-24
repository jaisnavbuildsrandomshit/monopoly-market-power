import { useEffect, useMemo, type ReactElement } from 'react';
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useGame } from '../store/gameStore';
import { gazeWorld } from './CameraRig';
import { FilmEffect } from './film';
import { QUALITY } from './World';

/** The camera: soft contact shade, a lens that focuses where you look, light that blooms, film. */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const film = useMemo(() => (q.post ? new FilmEffect() : null), [q.post]);
  useEffect(() => () => film?.dispose(), [film]);
  if (!q.post || !film) return null;
  const fine = quality !== 'medium';
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [];
  if (fine) fx.push(<N8AO key="ao" halfRes aoRadius={7} distanceFalloff={0.6} intensity={2.4} quality={quality === 'high' ? 'performance' : 'medium'} color="black" />);
  if (fine) fx.push(<DepthOfField key="dof" target={gazeWorld} worldFocusRange={150} bokehScale={1.35} resolutionScale={0.5} />);
  fx.push(<Bloom key="bloom" mipmapBlur intensity={0.75} luminanceThreshold={0.9} luminanceSmoothing={0.4} radius={0.72} />, <ToneMapping key="tone" mode={ToneMappingMode.AGX} />, <primitive key="film" object={film} />, <SMAA key="smaa" />);
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={fine ? 4 : 0}>
      {list}
    </EffectComposer>
  );
}
