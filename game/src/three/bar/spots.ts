import { at } from './air';

// Where people stand and sit on the gallery, away from the table (Blender's metres). `ry` turns someone who faces −z.

export interface Spot {
  name: string;
  kind: 'sit' | 'stand';
  pos: [number, number, number];
  ry: number;
}

/** Somebody at x, y with the seat or the floor at z, looking along `face` (degrees from the way the first chair looks, to the right). */
function spot(name: string, kind: Spot['kind'], x: number, y: number, z: number, face: number): Spot {
  const p = at(x, y, z);
  return { name, kind, pos: [p.x, p.y, p.z], ry: (-face * Math.PI) / 180 };
}

/** The bar's stools and the machines' (scene.py: `bar` and `machines`). */
const STOOL = (k: number) => -1.95 + k * 0.94;
const MACHINE = (k: number) => -1.55 + k * 0.76;

export const SPOTS: Spot[] = [
  spot('bartender', 'stand', -5.74, 0.15, 0, 90),
  spot('stool_3', 'sit', -4.12, STOOL(3), 0.72, -78),
  spot('stool_4', 'sit', -4.12, STOOL(4), 0.72, -106),
  spot('stool_1', 'sit', -4.12, STOOL(1), 0.72, -84),
  spot('slot_0', 'sit', 5.03, MACHINE(4), 0.72, 90),
  spot('slot_1', 'sit', 5.03, MACHINE(1), 0.72, 84),
  spot('slot_2', 'sit', 5.03, MACHINE(5), 0.72, 96),
];
