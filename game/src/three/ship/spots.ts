import { polar } from './paint';

// Where people stand and sit aboard, away from the table. Heights are the seat or the floor in world units;
// `ry` turns someone who faces −z so that they look the way the place asks for.

export interface Spot {
  name: string;
  kind: 'sit' | 'stand';
  pos: [number, number, number];
  ry: number;
}

const FLOOR = -40;
const deg = Math.PI / 180;

/** The bar and the bandstand stand on either side of the bow. */
export const BAR_AT = -56 * deg;
export const BAND_AT = 56 * deg;

/** Somebody at angle `a`, radius `r`, facing the middle of the deck (or away from it). */
function spot(name: string, kind: Spot['kind'], a: number, r: number, y: number, inward: boolean): Spot {
  const p = polar(a, r, y);
  // Facing −z at rest: outward at the bow. Turn to look out along `a`, or right round to look in.
  return { name, kind, pos: [p.x, p.y, p.z], ry: -a + (inward ? Math.PI : 0) };
}

export const SPOTS: Spot[] = [
  spot('bartender', 'stand', BAR_AT - 0.03, 137, FLOOR, true),
  // Bar stools: they look in at the game, with their backs to the counter.
  spot('stool_0', 'sit', BAR_AT + 0.30, 107, -2, true),
  spot('stool_1', 'sit', BAR_AT + 0.11, 107, -2, true),
  spot('stool_2', 'sit', BAR_AT - 0.14, 107, -2, true),
  spot('stool_3', 'sit', BAR_AT - 0.33, 107, -2, true),
  spot('slot_0', 'sit', 117.5 * deg, 118, -10, false),
  spot('slot_1', 'sit', 146 * deg, 118, -10, false),
  spot('sofa_0', 'sit', -112 * deg, 132, -15, true),
  spot('sofa_1', 'sit', -124 * deg, 134, -15, true),
  spot('sofa_2', 'sit', -142 * deg, 132, -15, true),
];
