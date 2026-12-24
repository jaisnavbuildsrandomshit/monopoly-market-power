import { EffectComposer, EffectPass, HueSaturationEffect, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { HalfFloatType, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { InkEffect } from './InkEffect';

/** The printing press without the room around it: ink, print colours, clean edges. For small stages and pictures. */
export function press(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, heavy = 1) {
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType });
  const ink = new InkEffect(camera, heavy);
  const render = new RenderPass(scene, camera);
  composer.addPass(render);
  composer.addPass(new EffectPass(camera, ink, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), new HueSaturationEffect({ saturation: 0.08 }), new SMAAEffect()));
  return {
    composer,
    /** Points the press at another scene. */
    aim(next: Scene) {
      render.mainScene = next;
    },
  };
}
