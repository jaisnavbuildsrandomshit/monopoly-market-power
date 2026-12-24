import type { Object3D } from 'three';
import { GROUPS, SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';
import { emblem } from './emblems';
import { C, Deco, jewel, lit } from './kit';
import { landmark, plinth } from './landmarks';

// The firms of the board, drawn like the buildings in a comic: a few big shapes, big lit windows and the thing
// they sell standing on the roof. What you need to know can be read from across the table:
//   for sale   only a statue of the goods on a grey slab
//   owned      a shop with an awning, on a slab in the owner's colour
//   1 to 4     as many storeys as it has plants
//   5          the flagship: a tower with flags and its sign lit up
// Local frame: origin at the middle of the lot, +z toward the outer edge. Both faces are dressed, since the
// players across the table see the backs.

const INK = '#20122c';

/** Which of its industry's signs a firm gets. */
const variantOf = (space: number, group: GroupId) => Math.max(0, GROUPS[group].members.indexOf(space));

interface Look {
  wall: string;
  trim: string;
  roof: string;
  glass: string;
  /** How much the upright corners are cut: 0 is square. */
  cut: number;
  windows: number;
}

const LOOK: Record<GroupId, Look> = {
  street: { wall: '#ff7a2a', trim: '#fff1d2', roof: '#a8350c', glass: '#ffe27a', cut: 0.03, windows: 3 },
  coffee: { wall: '#c98a4e', trim: '#fff1d2', roof: '#5a2d14', glass: '#ffcf6a', cut: 0.2, windows: 2 },
  fresh: { wall: '#7acb4c', trim: '#fff6d8', roof: '#1f6a1c', glass: '#fff3a0', cut: 0.06, windows: 3 },
  health: { wall: '#f4fbf8', trim: '#0fa8a2', roof: '#07595e', glass: '#8af0e4', cut: 0.24, windows: 3 },
  fun: { wall: '#ff5aa5', trim: '#ffe27a', roof: '#8a1258', glass: '#fff0a8', cut: 0.14, windows: 2 },
  tech: { wall: '#4a80ff', trim: '#d5e5ff', roof: '#142f96', glass: '#8ff0ff', cut: 0.02, windows: 4 },
  luxury: { wall: '#3a2a55', trim: '#ffc531', roof: '#170e24', glass: '#ffdf8a', cut: 0.18, windows: 2 },
};

/** One floor: a block, a ledge and a row of lit windows on each face. */
function floor(d: Deco, l: Look, w: number, depth: number, y: number, h: number) {
  d.prism('matte', l.wall, w, depth, h, l.cut, 0, y, 0);
  d.prism('matte', l.trim, w + 0.08, depth + 0.08, 0.075, l.cut, 0, y + h - 0.075, 0);
  const flat = w - l.cut * 2 - 0.1;
  const step = flat / l.windows;
  for (const s of [-1, 1]) for (let i = 0; i < l.windows; i++) d.box('glow', lit(l.glass, 1), step * 0.66, h * 0.5, 0.03, -flat / 2 + step * (i + 0.5), y + h * 0.17, (s * depth) / 2);
  for (const s of [-1, 1]) d.box('glow', lit(l.glass, 0.95), 0.03, h * 0.5, depth * 0.36, (s * w) / 2, y + h * 0.17, 0);
}

/** The ground floor: a door, a shop window and a striped awning in the owner's colour. */
function shop(d: Deco, l: Look, owner: string, w: number, depth: number, y: number) {
  const h = 0.56;
  d.prism('matte', l.roof, w, depth, h, l.cut, 0, y, 0);
  d.prism('matte', l.trim, w + 0.08, depth + 0.08, 0.075, l.cut, 0, y + h - 0.02, 0);
  const colour = jewel(owner);
  for (const s of [-1, 1]) {
    d.box('matte', INK, 0.3, 0.38, 0.03, -s * w * 0.27, y, (s * depth) / 2);
    d.box('glow', lit(l.glass, 1.1), w * 0.42, 0.28, 0.03, s * w * 0.14, y + 0.08, (s * depth) / 2);
    const n = 6;
    for (let i = 0; i < n; i++)
      d.box('matte', i % 2 ? '#ffffff' : colour, (w * 0.98) / n, 0.05, 0.3, -(w * 0.98) / 2 + ((w * 0.98) / n) * (i + 0.5), y + 0.44, s * (depth / 2 + 0.12), { rx: s * 0.55 });
  }
  return y + h + 0.05;
}

function flag(d: Deco, colour: string, x: number, y: number, h: number) {
  d.cyl('metal', C.gold, 0.022, 0.028, h, x, y, 0, 6);
  d.cut('matte', jewel(colour), [[0, 0], [0.42, 0.1], [0, 0.26]], 0.03, x + 0.02, y + h - 0.28, 0);
}

export function makeSite(space: number, level: number, owner: string | null): Object3D {
  const sp = SPACES[space];
  if (!sp.group) return landmark(space, owner);
  const d = new Deco();
  const l = LOOK[sp.group];
  const v = variantOf(space, sp.group);
  let y = plinth(d, owner);
  if (!owner) {
    d.prism('matte', l.roof, 0.96, 0.8, 0.2, 0.12, 0, y, 0);
    d.prism('matte', l.trim, 1.02, 0.86, 0.05, 0.12, 0, y + 0.2, 0);
    emblem(d, sp.group, v, 0, y + 0.25, 0, 0.92);
    return d.build();
  }
  const lv = Math.max(0, Math.min(5, level));
  const w = 1.62;
  const depth = 0.84;
  y = shop(d, l, owner, w, depth, y);
  const floors = Math.min(4, lv);
  for (let k = 0; k < floors; k++) {
    // The flagship steps in as it rises.
    const s = lv === 5 ? 1 - k * 0.1 : 1 - k * 0.03;
    floor(d, l, w * 0.94 * s, depth * 0.94 * s, y, 0.44);
    y += 0.44;
  }
  const s = lv === 5 ? 0.66 : 0.94 - 0.03 * floors;
  d.prism('matte', l.roof, w * s * 0.9, depth * s * 0.9, 0.09, l.cut, 0, y, 0);
  y += 0.09;
  if (lv === 5) {
    d.cyl('metal', C.gold, 0.4, 0.46, 0.14, 0, y, 0, 18);
    d.ring('glow', lit(l.glass, 1.7), 0.45, 0.04, 0, y + 0.1, 0, { rx: Math.PI / 2 }, Math.PI * 2, 24);
    emblem(d, sp.group, v, 0, y + 0.14, 0, 1.0);
    for (const x of [-0.62, 0.62]) flag(d, owner, x, y - 0.5, 0.8);
  } else emblem(d, sp.group, v, 0, y, 0, 0.6);
  return d.build();
}
