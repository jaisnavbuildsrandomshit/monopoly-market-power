import type { Material } from 'three';

/**
 * 1 while a picture goes through the ink pass, 0 when it is drawn straight to the page. The ink pass reads how
 * heavily to outline a thing from the alpha channel, which must stay solid when nobody reads it.
 */
export const INKED = { value: 0 };

/** How a surface hands its colour over: `ink` is 0 (no outline) to 1. */
export const inkOut = (ink: string | number) => `gl_FragColor = vec4( outgoingLight, mix( 1.0, ${typeof ink === 'number' ? ink.toFixed(3) : ink}, uInked ) );`;

/** Tells the ink pass how heavily to outline what an ordinary opaque material covers (it is 1 without this). */
export function inked<M extends Material>(m: M, ink: number): M {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.uInked = INKED;
    s.fragmentShader = `uniform float uInked;\n${s.fragmentShader.replace('#include <opaque_fragment>', inkOut(ink))}`;
  };
  m.customProgramCacheKey = () => `${key}|ink${ink}`;
  return m;
}
