import type { ReactElement } from 'react';
import { Bloom, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useGame } from '../store/gameStore';
import { QUALITY } from './World';


/** The filmic image: AO for contact, HDR bloom on emissives, a gentle lens, AgX grade last. */
export function Effects() {
  const quality = useGame((s) => s.settings.quality);
  const q = QUALITY[quality];
  if (!q.post) return null;
  // The composer needs a flat list of effect elements (no fragments or falsy children).
  const fx: ReactElement[] = [];
  fx.push(<Bloom key="bloom" mipmapBlur intensity={0.55} luminanceThreshold={1.05} luminanceSmoothing={0.2} radius={0.6} />);
  // Neutral tone mapping keeps cartoon colours saturated (AgX would wash them out).
  fx.push(<ToneMapping key="tone" mode={ToneMappingMode.NEUTRAL} />);
  fx.push(<HueSaturation key="sat" saturation={0.12} />);
  fx.push(<Vignette key="vig" offset={0.35} darkness={0.35} />);
  fx.push(<SMAA key="smaa" />);
  const only = (typeof localStorage !== 'undefined' && localStorage.getItem('mp-fx')) || '';
  const list = only ? fx.filter((e) => only.split(',').includes(String(e.key))) : fx;
  return (
    <EffectComposer key={quality + only} multisampling={0}>
      {list}
    </EffectComposer>
  );
}
