import { type ReactElement, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Bloom, BrightnessContrast, ChromaticAberration, DepthOfField, EffectComposer, HueSaturation, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, type DepthOfFieldEffect, ToneMappingMode } from 'postprocessing';
import { Vector2 } from 'three';
import { useGame } from '../store/gameStore';
import { gazeWorld } from './CameraRig';
import { QUALITY } from './World';

const CA_OFFSET = new Vector2(0.00045, 0.0003);

/** The filmic image: AO for contact, HDR bloom on emissives, a gentle lens, AgX grade last. */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  const dof = useRef<DepthOfFieldEffect>(null);
  // Focus follows the player's gaze, like eyes (or a lens) refocusing.
  useFrame(() => {
    const e = dof.current;
    if (e?.target) e.target.copy(gazeWorld);
  });
  if (!q.post) return null;
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [];
  if (q.ao) fx.push(<N8AO key="ao" aoRadius={1.6} distanceFalloff={0.6} intensity={2.4} halfRes={quality !== 'ultra'} quality={quality === 'ultra' ? 'high' : 'medium'} />);
  if (q.dof) fx.push(<DepthOfField key="dof" ref={dof} target={[0, 0, 0]} focusRange={60} bokehScale={3} resolutionScale={0.5} />);
  fx.push(<Bloom key="bloom" mipmapBlur intensity={0.7} luminanceThreshold={1.35} luminanceSmoothing={0.3} radius={0.7} />);
  // Tone map first: grain and lens effects belong in display space. A soft-light grain on raw HDR
  // values goes negative on bright highlights, and AgX turns that into NaN (a black hole on screen).
  fx.push(<ToneMapping key="tone" mode={ToneMappingMode.AGX} />);
  fx.push(<HueSaturation key="sat" saturation={0.16} />);
  fx.push(<BrightnessContrast key="contrast" contrast={0.1} />);
  fx.push(<ChromaticAberration key="ca" offset={CA_OFFSET} radialModulation modulationOffset={0.35} />);
  fx.push(<Vignette key="vig" offset={0.28} darkness={0.55} />);
  fx.push(<Noise key="grain" opacity={0.045} blendFunction={BlendFunction.OVERLAY} />);
  fx.push(<SMAA key="smaa" />);
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={0}>
      {list}
    </EffectComposer>
  );
}
