import type { Object3D } from 'three';
import { GROUPS, SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';
import { emblem } from './emblems';
import { C, Deco, jewel, lit } from './kit';
import { landmark, plinth } from './landmarks';

// The firms of the board as an architect would build them: small stone, brick and glass blocks with lamps in their
// windows, on slabs of black stone. What you need to know can be read from across the table:
//   for sale   only a brass casting of the goods on its slab
//   owned      two storeys with an awning and a line of light in the owner's colour
//   1 to 4     three more storeys for every plant
//   5          the flagship: a stepped tower with a lit crown and a mast
// Local frame: origin at the middle of the lot, +z toward the outer edge. Both faces are dressed, since the
// players across the table see the backs.

/** Which of its industry's signs a firm gets. */
const variantOf = (space: number, group: GroupId) => Math.max(0, GROUPS[group].members.indexOf(space));

interface Look {
  wall: string;
  trim: string;
  roof: string;
  /** The light of its sign. */
  sign: string;
  /** Windows across the front. */
  cols: number;
  style: 'brick' | 'stone' | 'glass' | 'deco';
}

const LOOK: Record<GroupId, Look> = {
  street: { wall: '#6b3320', trim: '#b9a488', roof: '#231512', sign: '#ff7a32', cols: 7, style: 'brick' },
  coffee: { wall: '#4d3222', trim: '#a8957c', roof: '#1c1310', sign: '#ffb866', cols: 6, style: 'brick' },
  fresh: { wall: '#8d8a78', trim: '#3a5a34', roof: '#20301c', sign: '#9be070', cols: 8, style: 'stone' },
  health: { wall: '#b8bdb9', trim: '#7f9694', roof: '#2a3534', sign: '#4fe0d2', cols: 9, style: 'glass' },
  fun: { wall: '#5e2438', trim: '#b98a45', roof: '#1f0c14', sign: '#ff5aa8', cols: 6, style: 'deco' },
  tech: { wall: '#2b3646', trim: '#8fa0b4', roof: '#10151c', sign: '#5aa8ff', cols: 11, style: 'glass' },
  luxury: { wall: '#171319', trim: '#b98a45', roof: '#0b090d', sign: '#ffc870', cols: 7, style: 'deco' },
};

/** A block of `rows` storeys with its ledge; tall blocks get upright ribs between the windows. */
function block(d: Deco, l: Look, w: number, deep: number, y: number, rows: number, at: number) {
  const h = rows * 0.145;
  d.walls(l.wall, w, h, deep, 0, y, 0, Math.max(3, Math.round((l.cols * w) / 1.5)), rows, at);
  const metal = l.style === 'deco' || l.style === 'glass';
  d.box(metal ? 'metal' : 'matte', l.trim, w + 0.05, 0.028, deep + 0.05, 0, y + h - 0.014, 0);
  // Tar and gravel behind the ledge.
  d.box('matte', l.roof, w - 0.03, 0.006, deep - 0.03, 0, y + h + 0.013, 0);
  if (l.style === 'brick' || l.style === 'stone') d.box('matte', l.trim, w + 0.025, 0.014, deep + 0.025, 0, y + h - 0.05, 0);
  if (l.style === 'deco')
    for (const s of [-1, 1]) for (const q of [-0.5, -0.25, 0, 0.25, 0.5]) d.box('metal', l.trim, 0.022, h, 0.022, q * w * 0.96, y, (s * deep) / 2);
  return y + h + 0.012;
}

/** The ground floor: tall shop windows, a door, and an awning in the owner's colour. */
function shop(d: Deco, l: Look, owner: string, w: number, deep: number, y: number, at: number) {
  const h = 0.27;
  d.box('matte', l.roof, w, h, deep, 0, y, 0);
  const cloth = jewel(owner);
  for (const s of [-1, 1]) {
    for (const [x, k] of [[-0.33, 0.24], [0.0, 0.22], [0.33, 0.24]]) d.box('glow', lit('#ffcf94', 0.62 + 0.12 * ((at + k * 50) % 3)), k * w, h * 0.62, 0.012, x * w, y + 0.05, (s * deep) / 2);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) d.box('matte', l.trim, 0.035, h, 0.035, x * w * 0.99, y, (s * deep) / 2);
    d.box('matte', cloth, w * 0.98, 0.016, 0.20, 0, y + h - 0.035, s * (deep / 2 + 0.085), { rx: s * 0.42 });
    d.box('matte', cloth, w * 0.98, 0.045, 0.010, 0, y + h - 0.108, s * (deep / 2 + 0.178));
  }
  d.box('matte', l.trim, w + 0.05, 0.03, deep + 0.05, 0, y + h, 0);
  return y + h + 0.03;
}

/** What gathers on a roof: a tank on legs, an air handler, a hatch. */
function roofscape(d: Deco, w: number, deep: number, y: number, at: number) {
  const s = at % 2 ? 1 : -1;
  for (const [x, z] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) d.cyl('metal', '#3a3532', 0.007, 0.007, 0.10, s * w * 0.32 + x, y, -deep * 0.2 + z, 5);
  d.cyl('matte', '#5a4232', 0.085, 0.085, 0.15, s * w * 0.32, y + 0.09, -deep * 0.2, 14);
  d.cyl('matte', '#2a211c', 0.004, 0.095, 0.06, s * w * 0.32, y + 0.24, -deep * 0.2, 14);
  d.box('metal', '#8b8d8e', 0.20, 0.085, 0.14, -s * w * 0.30, y, deep * 0.18);
  d.cyl('metal', '#4b4d4f', 0.045, 0.045, 0.012, -s * w * 0.30 - 0.04, y + 0.085, deep * 0.18, 12);
  d.box('matte', '#38322e', 0.13, 0.11, 0.12, -s * w * 0.05, y, -deep * 0.22);
}

/** The goods in brass on a stand over the street, with the industry's light behind them. */
function roofSign(d: Deco, l: Look, group: GroupId, v: number, y: number, size: number) {
  d.box('metal', '#3a3532', 0.62 * size + 0.1, 0.03, 0.2, 0, y, 0);
  d.box('glow', lit(l.sign, 1.5), 0.56 * size + 0.06, 0.012, 0.13, 0, y + 0.03, 0);
  d.cast('metal', C.gold, () => emblem(d, group, v, 0, y + 0.045, 0, size));
}

export function makeSite(space: number, level: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  if (!sp.group) return landmark(space, owner);
  const d = new Deco();
  const l = LOOK[sp.group];
  const v = variantOf(space, sp.group);
  let y = plinth(d, owner);
  if (!owner) {
    d.box('enamel', '#1c1718', 0.92, 0.10, 0.70, 0, y, 0);
    d.box('metal', C.brass, 0.96, 0.02, 0.74, 0, y + 0.10, 0);
    d.cast('metal', C.gold, () => emblem(d, sp.group!, v, 0, y + 0.12, 0, 0.80));
    return d.build();
  }
  const lv = Math.max(0, Math.min(5, level));
  const w = 1.56;
  const deep = 0.82;
  y = shop(d, l, owner, w, deep, y, space);
  y = block(d, l, w, deep, y, 1, space);
  for (let k = 0; k < Math.min(4, lv); k++) {
    // Each plant adds three storeys; the flagship steps in as it rises.
    const s = lv === 5 ? 1 - (k + 1) * 0.125 : k < 2 ? 0.97 : 0.90;
    y = block(d, l, w * s, deep * (lv === 5 ? 1 - (k + 1) * 0.10 : k < 2 ? 0.96 : 0.90), y, 3, space + k * 7);
  }
  if (lv === 5) {
    // A lit crown, the mast, and a red lamp for aeroplanes.
    d.box('metal', l.trim, w * 0.44, 0.03, deep * 0.52, 0, y, 0);
    d.box('glow', lit(l.sign, 1.7), w * 0.36, 0.17, deep * 0.44, 0, y + 0.03, 0);
    for (const q of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) for (const s of [-1, 1]) d.box('metal', l.trim, 0.026, 0.19, 0.026, q * w * 0.38, y + 0.03, s * deep * 0.23);
    d.box('metal', l.trim, w * 0.42, 0.035, deep * 0.50, 0, y + 0.20, 0);
    y += 0.235;
    d.cast('metal', C.gold, () => emblem(d, sp.group!, v, 0, y, 0, 0.62));
    for (const s of [-1, 1]) {
      d.cyl('metal', '#9aa0a6', 0.006, 0.016, 0.72, s * w * 0.18, y, 0, 6);
      d.ball('glow', lit('#ff2f2f', 2.2), 0.020, s * w * 0.18, y + 0.73, 0, 1, 1, 1, 8);
    }
  } else {
    roofscape(d, w * 0.9, deep, y, space);
    roofSign(d, l, sp.group, v, y, 0.44);
  }
  return d.build();
}
