import type { MeshPhysicalMaterial, Texture } from 'three';
import { picture } from '../bar/load';
import { FLAT } from '../bar/scan';

// The cloths people wear, woven by tools/characters/weaves.py: a grey picture of each weave's light and dark (one half on
// average, to be dyed) and one with the relief's x and y and the roughness. They are drawn a little larger than life.

export type Weave = 'linen' | 'herringbone' | 'twill' | 'corduroy' | 'satin' | 'velvet' | 'leather' | 'knit' | 'shearling';
/** How many game units (two centimetres each) one picture is wide. */
const SIDE: Record<Weave, number> = { linen: 6, herringbone: 6.4, twill: 5, corduroy: 6, satin: 5, velvet: 6, leather: 7, knit: 5.2, shearling: 7 };

const FILES = import.meta.glob<string>('../../assets/weave/*.webp', { eager: true, query: '?url', import: 'default' });
const file = (name: string) => FILES[`../../assets/weave/${name}.webp`];

/** Lays a weave on a material whose texture coordinates run over `units` game units; `scale` draws it bigger. */
export function weave(m: MeshPhysicalMaterial, name: Weave, units: number, scale = 1) {
  m.map = FLAT.grey;
  m.normalMap = FLAT.normal;
  const place = (t: Texture) => {
    const c = t.clone();
    c.repeat.setScalar(units / (SIDE[name] * scale));
    c.needsUpdate = true;
    return c;
  };
  void Promise.all([picture(file(`${name}.d`), { repeat: true, aniso: 8 }), picture(file(`${name}.n`), { repeat: true, data: true, aniso: 8 })]).then(([d, n]) => {
    m.map = place(d);
    m.normalMap = place(n);
    m.needsUpdate = true;
  });
}
