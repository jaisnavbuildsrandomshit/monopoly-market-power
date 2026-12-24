import { at } from './air';

// Where people stand and sit in the bar, away from the table (Blender's metres). `ry` turns someone who faces −z.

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

export const SPOTS: Spot[] = [
  spot('bartender', 'stand', -3.72, 1.2, 0, 90),
  spot('stool_3', 'sit', -2.1, 1.69, 0.75, -62),
  spot('stool_4', 'sit', -2.1, 0.83, 0.75, -118),
  spot('stool_1', 'sit', -2.1, -0.89, 0.75, -80),
  spot('bench_0', 'sit', -0.35, 4.02, 0.46, 170),
  spot('bench_1', 'sit', 0.62, 4.02, 0.46, 196),
  spot('slot_0', 'sit', 2.72, 3.35, 0.65, 0),
];
