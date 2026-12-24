import { useEffect, useMemo, type ReactElement } from 'react';
import { useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { PerspectiveCamera } from 'three';
import { useGame } from '../store/gameStore';
import { InkEffect } from './ink/InkEffect';
import { QUALITY } from './World';

/**
 * The printing press: ink lines round everything, light that spills from lamps and neon, then the colours as
 * they will be printed, a darker margin and clean edges. The lines, the grade and the margin share one pass.
 */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const q = QUALITY[quality];
  const ink = useMemo(() => (q.post ? new InkEffect(camera) : null), [camera, q.post]);
  useEffect(() => () => ink?.dispose(), [ink]);
  if (!q.post || !ink) return null;
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [
    <primitive key="ink" object={ink} />,
    <Bloom key="bloom" mipmapBlur intensity={0.55} luminanceThreshold={1.0} luminanceSmoothing={0.15} radius={0.66} />,
    <ToneMapping key="tone" mode={ToneMappingMode.NEUTRAL} />,
    <HueSaturation key="sat" saturation={0.08} />,
    <BrightnessContrast key="contrast" brightness={0} contrast={0.06} />,
    <Vignette key="vig" offset={0.22} darkness={0.42} />,
    <SMAA key="smaa" />,
  ];
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={0}>
      {list}
    </EffectComposer>
  );
}
