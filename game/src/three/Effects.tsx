import type { ReactElement } from 'react';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, Noise, SMAA, TiltShift, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, KernelSize, ToneMappingMode } from 'postprocessing';
import { useGame } from '../store/gameStore';
import { QUALITY } from './World';

/**
 * The miniature photograph: a tilt-shift lens keeps a band across the board sharp and melts the room
 * behind and the table edge in front, which is what makes a real city read as a model. Then contact
 * shading, a little bloom on the beacons and lights, and a bright, punchy grade.
 */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  if (!q.post) return null;
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [];
  if (q.ao) fx.push(<N8AO key="ao" aoRadius={0.9} distanceFalloff={0.5} intensity={2.2} halfRes={false} quality={quality === 'ultra' || quality === 'insane' ? 'ultra' : 'high'} />);
  fx.push(<TiltShift key="tilt" offset={-0.2} focusArea={0.63} feather={0.26} kernelSize={quality === 'medium' ? KernelSize.MEDIUM : KernelSize.LARGE} />);
  fx.push(<Bloom key="bloom" mipmapBlur intensity={0.25} luminanceThreshold={1.6} luminanceSmoothing={0.3} radius={0.6} />);
  // Tone map before grain and grading: they belong in display space.
  fx.push(<ToneMapping key="tone" mode={ToneMappingMode.AGX} />);
  fx.push(<HueSaturation key="sat" saturation={0.32} />);
  fx.push(<BrightnessContrast key="contrast" brightness={0} contrast={0.16} />);
  fx.push(<Vignette key="vig" offset={0.32} darkness={0.4} />);
  fx.push(<Noise key="grain" opacity={0.025} blendFunction={BlendFunction.OVERLAY} />);
  fx.push(<SMAA key="smaa" />);
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={0}>
      {list}
    </EffectComposer>
  );
}
