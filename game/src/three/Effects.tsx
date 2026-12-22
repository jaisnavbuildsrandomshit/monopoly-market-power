import { useEffect, useMemo, type ReactElement } from 'react';
import { useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, ChromaticAberration, DepthOfField, EffectComposer, HueSaturation, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, type DepthOfFieldEffect, ToneMappingMode } from 'postprocessing';
import { Vector2, type PerspectiveCamera } from 'three';
import { useGame } from '../store/gameStore';
import { gazeWorld } from './CameraRig';
import { VolumetricLightPass } from './volumetric';
import { QUALITY } from './World';

const CA_OFFSET = new Vector2(0.0005, 0.0003);

/**
 * A night in the lounge through a good lens: contact shading, the pendants' beams through the cigar
 * smoke, focus that follows your eyes (the neon and chandeliers behind melt into bokeh), bloom on every
 * light, then a warm filmic grade with a little fringing, a heavy vignette and grain.
 */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const q = QUALITY[quality];
  const volumetric = useMemo(() => {
    if (!q.post) return null;
    const heavy = quality === 'insane' || quality === 'ultra';
    return new VolumetricLightPass(camera, { steps: heavy ? 32 : quality === 'high' ? 16 : 10, scale: quality === 'insane' ? 0.75 : quality === 'medium' ? 0.28 : 0.375, octaves: heavy ? 3 : 2 });
  }, [camera, quality, q.post]);
  useEffect(() => () => volumetric?.dispose(), [volumetric]);
  if (!q.post) return null;
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [];
  if (q.ao) fx.push(<N8AO key="ao" aoRadius={1.2} distanceFalloff={0.6} intensity={2.6} halfRes={quality === 'high'} quality={quality === 'ultra' || quality === 'insane' ? 'ultra' : 'high'} />);
  if (volumetric) fx.push(<primitive key="vol" object={volumetric} />);
  fx.push(
    <DepthOfField
      key="dof"
      ref={(e: DepthOfFieldEffect | null) => {
        if (e) e.target = gazeWorld;
      }}
      worldFocusRange={90}
      bokehScale={quality === 'medium' ? 2 : 3.2}
      resolutionScale={quality === 'medium' ? 0.35 : 0.5}
    />,
  );
  fx.push(<Bloom key="bloom" mipmapBlur intensity={0.7} luminanceThreshold={0.95} luminanceSmoothing={0.25} radius={0.72} />);
  // Tone map before grain and grading: they belong in display space.
  fx.push(<ToneMapping key="tone" mode={ToneMappingMode.AGX} />);
  fx.push(<HueSaturation key="sat" saturation={0.14} />);
  fx.push(<BrightnessContrast key="contrast" brightness={0.01} contrast={0.2} />);
  fx.push(<ChromaticAberration key="ca" offset={CA_OFFSET} radialModulation modulationOffset={0.35} />);
  fx.push(<Vignette key="vig" offset={0.22} darkness={0.68} />);
  fx.push(<Noise key="grain" opacity={0.055} blendFunction={BlendFunction.OVERLAY} />);
  fx.push(<SMAA key="smaa" />);
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={0}>
      {list}
    </EffectComposer>
  );
}
