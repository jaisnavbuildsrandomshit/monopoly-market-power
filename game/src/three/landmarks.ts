import { Color, type Object3D } from 'three';
import { SPACES } from '../engine/board';
import { C, Deco, jewel, lit } from './kit';

// What stands on the spaces that are not firms of an industry: engines, ships, towers, the court and the taxman.
// Each is one big idea in a few chunky shapes, so it can be told from across the table. Local frame: origin at
// the middle of the lot, +z toward the outer edge.

const INK = '#20122c';

/** The slab everything stands on: grey until somebody owns it, then in their colour. */
export function plinth(d: Deco, owner: string | null, w = 2.06, depth = 1.16) {
  d.prism('matte', INK, w + 0.06, depth + 0.06, 0.05, 0.14, 0, 0, 0);
  d.prism('matte', owner ? jewel(owner) : '#6a5a80', w, depth, 0.13, 0.12, 0, 0, 0);
  return 0.13;
}

const wheel = (d: Deco, x: number, y: number, z: number, r: number, side: number) => {
  d.cyl('matte', INK, r, r, 0.1, x, y - 0.05, z, 14, { rx: Math.PI / 2 });
  d.cyl('metal', C.gold, r * 0.5, r * 0.5, 0.04, x, y - 0.02, z + side * 0.06, 10, { rx: Math.PI / 2 });
};

function train(d: Deco, y: number) {
  d.box('matte', INK, 1.72, 0.12, 0.5, 0, y + 0.2, 0);
  for (const s of [-1, 1]) for (const x of [-0.6, -0.12, 0.36]) wheel(d, x, y + 0.2, s * 0.3, x < 0.2 ? 0.2 : 0.15, s);
  d.cyl('matte', '#d4152f', 0.27, 0.27, 1.0, 0.28, y + 0.06, 0, 18, { rz: Math.PI / 2 });
  for (const x of [-0.02, 0.42]) d.cyl('metal', C.gold, 0.29, 0.29, 0.07, x, y + 0.525, 0, 18, { rz: Math.PI / 2 });
  d.cyl('matte', INK, 0.24, 0.24, 0.08, 0.8, y + 0.52, 0, 18, { rz: Math.PI / 2 });
  d.box('matte', '#24459e', 0.56, 0.78, 0.62, -0.56, y + 0.3, 0);
  d.box('matte', INK, 0.68, 0.08, 0.74, -0.56, y + 1.08, 0);
  for (const s of [-1, 1]) d.box('glow', lit('#ffe27a', 1.1), 0.3, 0.26, 0.02, -0.56, y + 0.66, s * 0.315);
  d.cyl('matte', INK, 0.15, 0.09, 0.42, 0.55, y + 0.8, 0, 14);
  d.cyl('metal', C.gold, 0.17, 0.17, 0.07, 0.55, y + 1.16, 0, 14);
  d.ball('matte', '#ffffff', 0.18, 0.42, y + 1.42, 0, 1, 0.8, 0.9, 10);
  d.ball('matte', '#ffffff', 0.26, 0.16, y + 1.62, 0, 1.1, 0.8, 0.9, 10);
  d.cut('metal', C.gold, [[0, 0], [0.3, 0], [0, 0.3]], 0.5, 0.86, y + 0.02, 0);
}

function fiber(d: Deco, y: number) {
  d.prism('matte', '#3f78ff', 0.9, 0.8, 0.42, 0.16, 0, y, 0);
  for (const s of [-1, 1]) d.box('glow', lit('#9af5ff', 1.1), 0.6, 0.12, 0.02, 0, y + 0.16, s * 0.41);
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) d.rod('matte', '#ffffff', 0.045, [x, y + 0.42, z], [x * 0.25, y + 1.75, z * 0.25], 6);
  for (const h of [0.8, 1.2]) d.box('matte', '#e0142f', 0.36 - h * 0.12, 0.07, 0.36 - h * 0.12, 0, y + h, 0);
  d.ball('glow', lit('#ff5a6a', 1.6), 0.12, 0, y + 1.88, 0, 1, 1, 1, 10);
  for (const [k, r] of [0.34, 0.56].entries()) for (const s of [0, Math.PI]) d.ring('glow', lit('#7ff0ff', 1.3 - k * 0.3), r, 0.05, 0, y + 1.88, 0, { ry: 0, rz: s - Math.PI / 5 }, Math.PI * 0.4, 12);
}

function ship(d: Deco, y: number) {
  d.prism('matte', '#35a6e8', 2.0, 1.06, 0.07, 0.12, 0, y, 0);
  d.cut('matte', '#e0142f', [[-0.82, 0.05], [0.72, 0.05], [1.0, 0.5], [-0.92, 0.5]], 0.62, 0, y, 0);
  d.box('matte', INK, 1.72, 0.07, 0.66, 0, y + 0.48, 0);
  const colours = ['#ffc531', '#3f78ff', '#58b52e', '#ff6a1f', '#f5358c', '#ffffff'];
  for (let i = 0; i < 3; i++) for (let h = 0; h < 2; h++) d.box('matte', colours[(i * 2 + h) % 6], 0.36, 0.26, 0.52, -0.06 + i * 0.38, y + 0.55 + h * 0.27, 0);
  d.box('matte', '#ffffff', 0.42, 0.66, 0.5, -0.6, y + 0.55, 0);
  for (const s of [-1, 1]) d.box('glow', lit('#ffe27a', 1), 0.28, 0.12, 0.02, -0.6, y + 0.96, s * 0.255);
  d.cyl('matte', INK, 0.12, 0.12, 0.34, -0.66, y + 1.21, 0, 12);
  d.cyl('matte', '#ffc531', 0.13, 0.13, 0.1, -0.66, y + 1.32, 0, 12);
}

function plane(d: Deco, y: number) {
  d.cyl('metal', C.brass, 0.05, 0.16, 0.6, 0, y, 0, 10);
  d.at(0, y + 0.88, 0, 1, () => {
    d.cyl('matte', '#ffffff', 0.2, 0.2, 1.2, 0, -0.6, 0, 16, { rz: Math.PI / 2 });
    d.ball('matte', '#ffffff', 0.2, 0.6, 0, 0, 1.6, 1, 1, 14);
    d.cyl('matte', '#ffffff', 0.2, 0.06, 0.4, -0.8, -0.2, 0, 16, { rz: Math.PI / 2 });
    d.cut('matte', '#e0142f', [[0.32, 0], [0.0, 0.98], [-0.24, 0.98], [-0.12, 0]], 0.07, 0, -0.04, 0, { rx: Math.PI / 2 });
    d.cut('matte', '#e0142f', [[0.32, 0], [0.0, -0.98], [-0.24, -0.98], [-0.12, 0]], 0.07, 0, -0.04, 0, { rx: Math.PI / 2 });
    d.cut('matte', '#24459e', [[-0.62, 0.05], [-0.86, 0.62], [-1.04, 0.62], [-0.98, 0.05]], 0.08, 0, 0, 0);
    d.box('matte', '#24459e', 0.26, 0.06, 0.8, -0.88, 0.02, 0);
    for (const s of [-1, 1]) d.box('glow', lit('#9ae0ff', 0.9), 0.86, 0.08, 0.02, 0.05, 0.03, s * 0.196);
    for (const s of [-1, 1]) d.cyl('matte', '#ffc531', 0.09, 0.09, 0.32, 0.12, -0.3, s * 0.5, 12, { rz: Math.PI / 2 });
  }, { rz: 0.26, ry: 0.25 });
}

const BOLT: [number, number][] = [[0.12, 1.5], [-0.42, 0.62], [-0.06, 0.62], [-0.2, 0], [0.42, 0.88], [0.06, 0.88], [0.34, 1.5]];

function power(d: Deco, y: number) {
  d.prism('matte', '#5b6b86', 1.7, 0.9, 0.3, 0.1, 0, y, 0);
  for (const x of [-0.6, 0.6]) {
    d.cyl('matte', '#ffffff', 0.13, 0.17, 0.5, x, y + 0.3, 0, 12);
    for (const h of [0.4, 0.55, 0.7]) d.cyl('matte', '#e0142f', 0.22, 0.22, 0.06, x, y + h, 0, 12);
    d.ball('metal', C.gold, 0.13, x, y + 0.9, 0, 1, 1, 1, 10);
  }
  d.cut('matte', INK, BOLT.map(([a, b]) => [a * 1.18, (b - 0.75) * 1.12 + 0.75]), 0.16, 0, y + 0.3, 0);
  d.cut('glow', lit('#ffd23f', 1.25), BOLT, 0.26, 0, y + 0.3, 0);
}

function water(d: Deco, y: number) {
  for (const [x, z] of [[-0.4, -0.3], [0.4, -0.3], [-0.4, 0.3], [0.4, 0.3]]) d.rod('matte', INK, 0.05, [x, y, z], [x * 0.75, y + 0.86, z * 0.75], 6);
  d.cyl('matte', '#7a4a2a', 0.13, 0.13, 0.8, 0, y, 0, 10);
  d.cyl('matte', '#35a6e8', 0.6, 0.52, 0.66, 0, y + 0.82, 0, 18);
  for (const h of [0.96, 1.3]) d.cyl('metal', C.gold, 0.61, 0.6, 0.06, 0, y + h, 0, 18);
  d.cyl('matte', '#e0142f', 0.02, 0.72, 0.42, 0, y + 1.48, 0, 18);
  d.ball('glow', lit('#bfe9ff', 1.2), 0.14, 0, y + 0.22, 0.34, 1, 1.3, 1, 10);
}

function shock(d: Deco, y: number) {
  const star = (r0: number, r1: number, n: number): [number, number][] =>
    Array.from({ length: n * 2 }, (_, k) => {
      const a = (k / (n * 2)) * Math.PI * 2 + 0.2;
      const r = k % 2 ? r0 : r1 * (0.86 + 0.14 * Math.sin(k * 5));
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  d.cyl('matte', INK, 0.07, 0.12, 0.4, 0, y, 0, 8);
  d.cut('matte', INK, star(0.62, 1.02, 11), 0.12, 0, y + 0.98, 0);
  d.cut('matte', '#e0142f', star(0.52, 0.9, 11), 0.2, 0, y + 0.98, 0);
  d.cut('matte', '#ffd23f', star(0.34, 0.6, 11), 0.28, 0, y + 0.98, 0);
  d.cut('matte', INK, [[-0.1, 0.36], [0.1, 0.36], [0.05, -0.08], [-0.05, -0.08]], 0.36, 0, y + 1.0, 0);
  d.box('matte', INK, 0.12, 0.12, 0.36, 0, y + 0.74, 0);
}

function policy(d: Deco, y: number) {
  for (let k = 0; k < 2; k++) d.box('matte', '#fff1d2', 1.6 - k * 0.16, 0.1, 0.94 - k * 0.12, 0, y + k * 0.1, 0);
  for (const x of [-0.54, -0.18, 0.18, 0.54]) for (const z of [-0.26, 0.26]) d.cyl('matte', '#ffffff', 0.085, 0.1, 0.7, x, y + 0.2, z, 10);
  d.box('matte', '#24459e', 1.1, 0.68, 0.34, 0, y + 0.2, 0);
  d.box('matte', '#fff1d2', 1.5, 0.12, 0.84, 0, y + 0.9, 0);
  d.cut('matte', '#24459e', [[-0.8, 0], [0.8, 0], [0, 0.44]], 0.86, 0, y + 1.02, 0);
  d.cut('matte', '#fff1d2', [[-0.5, 0.06], [0.5, 0.06], [0, 0.33]], 0.92, 0, y + 1.02, 0);
  d.cyl('metal', C.gold, 0.03, 0.03, 0.4, 0, y + 1.42, 0, 6);
  d.cut('matte', '#e0142f', [[0, 0], [0.36, 0.09], [0, 0.2]], 0.03, 0.02, y + 1.6, 0);
}

function salesTax(d: Deco, y: number) {
  d.cyl('matte', INK, 0.06, 0.1, 0.34, 0, y, 0, 8);
  d.at(0, y + 0.92, 0, 1, () => {
    const tag: [number, number][] = [[-0.86, -0.42], [0.42, -0.42], [0.9, 0], [0.42, 0.42], [-0.86, 0.42]];
    d.cut('matte', INK, tag.map(([a, b]) => [a * 1.07, b * 1.16]), 0.12, 0, 0, 0);
    d.cut('matte', '#e0142f', tag, 0.2, 0, 0, 0);
    d.cyl('metal', C.gold, 0.12, 0.12, 0.24, 0.56, -0.12, 0, 14, { rx: Math.PI / 2 });
    for (const [x, h] of [[-0.5, 0.15], [-0.08, -0.15]]) d.cyl('matte', '#ffffff', 0.12, 0.12, 0.25, x, h - 0.125, 0, 14, { rx: Math.PI / 2 });
    d.box('matte', '#ffffff', 0.09, 0.66, 0.25, -0.29, -0.33, 0, { rz: -0.6 });
  }, { rz: 0.22 });
}

function carbonTax(d: Deco, y: number) {
  d.box('matte', '#b5532e', 1.6, 0.52, 0.86, 0, y, 0);
  for (const x of [-0.56, -0.04]) d.cut('matte', '#7a2f1c', [[-0.26, 0], [0.26, 0], [-0.26, 0.3]], 0.88, x, y + 0.52, 0);
  for (const s of [-1, 1]) for (const x of [-0.5, 0, 0.5]) d.box('glow', lit('#ffd23f', 1), 0.26, 0.2, 0.02, x, y + 0.16, s * 0.435);
  for (const [x, h] of [[0.36, 1.0], [0.68, 1.24]]) {
    d.cyl('matte', '#ffffff', 0.12, 0.16, h, x, y + 0.3, 0, 12);
    d.cyl('matte', '#e0142f', 0.135, 0.14, 0.12, x, y + 0.3 + h - 0.2, 0, 12);
    d.ball('matte', '#7a6a92', 0.18, x - 0.06, y + h + 0.46, 0, 1, 0.85, 1, 10);
    d.ball('matte', '#7a6a92', 0.25, x - 0.3, y + h + 0.68, 0, 1.1, 0.8, 1, 10);
  }
}

function start(d: Deco, y: number) {
  for (const s of [-1, 1]) {
    d.box('matte', '#8c1a3c', 0.18, 1.5, 0.34, s * 0.72, y, 0);
    d.ball('metal', C.gold, 0.13, s * 0.72, y + 1.62, 0, 1, 1, 1, 10);
  }
  d.box('metal', C.brass, 1.76, 0.17, 0.4, 0, y + 1.4, 0);
  const bell = new Deco();
  bell.lathe('metal', C.gold, [[0, 0], [0.1, 0], [0.2, -0.06], [0.27, -0.24], [0.32, -0.6], [0.47, -0.82], [0.49, -0.9], [0.4, -0.9]], 0, 0, 0, 22);
  bell.ball('matte', INK, 0.12, 0, -0.94, 0, 1, 1, 1, 10);
  const o = bell.build();
  o.position.set(0, y + 1.4, 0);
  d.extras.push(o);
}

function court(d: Deco, y: number) {
  d.cyl('matte', '#fff1d2', 0.5, 0.6, 0.14, 0, y, 0, 18);
  d.cyl('metal', C.gold, 0.07, 0.11, 1.3, 0, y + 0.14, 0, 10);
  d.ball('metal', C.gold, 0.14, 0, y + 1.54, 0, 1, 1, 1, 10);
  d.at(0, y + 1.34, 0, 1, () => {
    d.box('metal', C.gold, 1.56, 0.09, 0.1, 0, -0.045, 0);
    for (const s of [-1, 1]) {
      for (const k of [-0.2, 0.2]) d.rod('matte', INK, 0.018, [s * 0.72, 0, 0], [s * 0.72 + k, -0.5, 0], 5);
      d.cyl('metal', C.brass, 0.32, 0.14, 0.12, s * 0.72, -0.62, 0, 16);
    }
    d.ball('matte', '#58b52e', 0.16, -0.72, -0.44, 0, 1, 1, 1, 10);
    d.cyl('metal', C.gold, 0.15, 0.15, 0.1, 0.72, -0.5, 0, 14);
  }, { rz: 0.1 });
}

function park(d: Deco, y: number) {
  d.prism('matte', '#58b52e', 1.96, 1.06, 0.08, 0.14, 0, y, 0);
  for (const [x, z, s, c] of [[-0.6, -0.1, 1, '#2f8a3a'], [0.02, -0.22, 1.35, '#3fa84a'], [0.62, 0.04, 0.9, '#2f8a3a']] as const) {
    d.cyl('matte', '#7a4a2a', 0.07 * s, 0.09 * s, 0.4 * s, x, y + 0.08, z, 8);
    d.ball('matte', c, 0.32 * s, x, y + 0.08 + 0.66 * s, z, 1, 1.05, 1, 12);
    d.ball('matte', '#7fd456', 0.2 * s, x - 0.12 * s, y + 0.08 + 0.84 * s, z + 0.12 * s, 1, 0.9, 1, 10);
  }
  d.box('matte', '#e0142f', 0.6, 0.06, 0.2, -0.1, y + 0.26, 0.36);
  for (const x of [-0.34, 0.14]) d.box('matte', INK, 0.06, 0.2, 0.18, x, y + 0.08, 0.36);
}

function raid(d: Deco, y: number) {
  for (const s of [-1, 1]) for (const x of [-0.5, 0.5]) wheel(d, x, y + 0.2, s * 0.4, 0.2, s);
  d.prism('matte', '#24459e', 1.74, 0.8, 0.34, 0.1, 0, y + 0.18, 0);
  d.box('matte', '#ffffff', 0.7, 0.35, 0.82, 0, y + 0.18, 0);
  d.cut('matte', '#24459e', [[-0.6, 0], [0.5, 0], [0.32, 0.36], [-0.44, 0.36]], 0.7, 0, y + 0.52, 0);
  for (const s of [-1, 1]) d.cut('glow', lit('#bfe9ff', 0.95), [[-0.46, 0.05], [0.38, 0.05], [0.26, 0.29], [-0.36, 0.29]], 0.02, 0, y + 0.52, s * 0.355);
  d.box('matte', INK, 0.7, 0.06, 0.24, -0.06, y + 0.88, 0);
  d.box('glow', lit('#ff3d4f', 1.7), 0.28, 0.17, 0.2, -0.24, y + 0.94, 0);
  d.box('glow', lit('#4f9aff', 1.7), 0.28, 0.17, 0.2, 0.12, y + 0.94, 0);
  for (const s of [-1, 1]) d.ball('glow', lit('#fff0b0', 1.4), 0.08, 0.86, y + 0.36, s * 0.24, 0.6, 1, 1, 8);
}

const BY_NAME: Record<string, (d: Deco, y: number) => void> = {
  'Freight Rail': train,
  'Fiber Network': fiber,
  'Cargo Port': ship,
  'Air Hub': plane,
  'Power Grid': power,
  'Water Authority': water,
};
const BY_KIND: Record<string, (d: Deco, y: number) => void> = { shock, policy, salesTax, carbonTax, start, court, park, raid };

export function landmark(space: number, owner: string | null): Object3D {
  const d = new Deco();
  const sp = SPACES[space];
  const make = BY_NAME[sp.name] ?? BY_KIND[sp.kind];
  const ownable = sp.kind === 'network' || sp.kind === 'utility';
  // Corners are larger, and nobody owns them.
  if (space % 9 === 0) d.at(0, 0, 0, 1.2, () => make(d, 0.02));
  else make(d, ownable ? plinth(d, owner) : 0.02);
  return d.build();
}

export const tintOf = (color: string) => new Color(color);
