import { type Object3D } from 'three';
import { SPACES } from '../engine/board';
import { C, Deco, lit, rng } from './kit';

// What stands on the spaces that are not firms of an industry: engines, ships, towers, the court and the taxman.
// Fine models, each of one thing, so it can be told from across the table. Local frame: origin at the middle of the
// lot, +z toward the outer edge.

const INK = '#141112';
const STEEL = '#8b9298';
const DARK = '#33383d';

/** The colour of a light: the weaker channels give way, so it glows instead of looking painted. */
function ledOf(color: string) {
  const c = lit(color);
  const top = Math.max(c.r, c.g, c.b, 0.01);
  return c.setRGB((c.r / top) ** 1.7, (c.g / top) ** 1.7, (c.b / top) ** 1.7).multiplyScalar(1.6);
}

/** The slab everything stands on: black stone in a brass band; a line of light in their colour once somebody owns it. */
export function plinth(d: Deco, owner: string | null, w = 2.06, depth = 1.16) {
  d.prism('metal', C.brass, w + 0.035, depth + 0.035, 0.035, 0.09, 0, 0, 0);
  d.prism('enamel', '#151213', w, depth, 0.10, 0.08, 0, 0, 0);
  if (owner) {
    d.prism('glow', ledOf(owner), w - 0.10, depth - 0.10, 0.014, 0.06, 0, 0.10, 0);
    d.prism('enamel', '#151213', w - 0.15, depth - 0.15, 0.020, 0.05, 0, 0.10, 0);
    return 0.12;
  }
  return 0.10;
}

const wheel = (d: Deco, x: number, y: number, z: number, r: number, side: number) => {
  d.cyl('matte', INK, r, r, 0.1, x, y - 0.05, z, 14, { rx: Math.PI / 2 });
  d.cyl('metal', C.gold, r * 0.5, r * 0.5, 0.04, x, y - 0.02, z + side * 0.06, 10, { rx: Math.PI / 2 });
};

function train(d: Deco, y: number) {
  d.box('matte', INK, 1.72, 0.12, 0.5, 0, y + 0.2, 0);
  for (const s of [-1, 1]) for (const x of [-0.6, -0.12, 0.36]) wheel(d, x, y + 0.2, s * 0.3, x < 0.2 ? 0.2 : 0.15, s);
  d.cyl('enamel', '#17251d', 0.27, 0.27, 1.0, 0.28, y + 0.06, 0, 24, { rz: Math.PI / 2 });
  for (const x of [-0.02, 0.42]) d.cyl('metal', C.gold, 0.29, 0.29, 0.07, x, y + 0.525, 0, 18, { rz: Math.PI / 2 });
  d.cyl('matte', INK, 0.24, 0.24, 0.08, 0.8, y + 0.52, 0, 18, { rz: Math.PI / 2 });
  d.box('enamel', '#17251d', 0.56, 0.78, 0.62, -0.56, y + 0.3, 0);
  d.box('matte', INK, 0.68, 0.08, 0.74, -0.56, y + 1.08, 0);
  for (const s of [-1, 1]) d.box('glow', lit('#ffc070', 0.9), 0.3, 0.26, 0.02, -0.56, y + 0.66, s * 0.315);
  d.cyl('matte', INK, 0.15, 0.09, 0.42, 0.55, y + 0.8, 0, 14);
  d.cyl('metal', C.gold, 0.17, 0.17, 0.07, 0.55, y + 1.16, 0, 14);
  d.cyl('metal', C.gold, 0.055, 0.075, 0.13, 0.12, y + 0.84, 0, 14);
  d.ball('glow', lit('#ffe0b0', 1.6), 0.06, 0.86, y + 0.60, 0, 0.6, 1, 1, 10);
  d.cut('metal', C.gold, [[0, 0], [0.3, 0], [0, 0.3]], 0.5, 0.86, y + 0.02, 0);
}

function fiber(d: Deco, y: number) {
  d.box('matte', DARK, 0.9, 0.36, 0.8, 0, y, 0);
  d.box('metal', STEEL, 0.94, 0.03, 0.84, 0, y + 0.36, 0);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) d.box('glow', lit(k % 3 ? '#5ad0ff' : '#7dff9a', 1.2), 0.03, 0.03, 0.02, -0.3 + k * 0.1, y + 0.2, s * 0.405);
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) d.rod('metal', STEEL, 0.018, [x, y + 0.39, z], [x * 0.2, y + 1.80, z * 0.2], 6);
  for (let k = 0; k < 7; k++) {
    const a = 0.42 + k * 0.19;
    const q = 0.2 * (1 - ((a - 0.39) / 1.41) * 0.8);
    const r = 0.2 * (1 - ((a + 0.19 - 0.39) / 1.41) * 0.8);
    for (const s of [-1, 1]) {
      d.rod('metal', STEEL, 0.009, [-q, y + a, s * q], [r, y + a + 0.19, s * r], 5);
      d.rod('metal', STEEL, 0.009, [s * q, y + a, -q], [s * r, y + a + 0.19, r], 5);
    }
  }
  for (const [h, t] of [[1.25, 0.3], [1.5, 2.4]]) d.lathe('enamel', '#d8d6d0', [[0, 0], [0.09, 0.02], [0.16, 0.07], [0.17, 0.08], [0.09, 0.04], [0, 0.03]], Math.sin(t) * 0.14, y + h, Math.cos(t) * 0.14, 18, { rx: Math.PI / 2, ry: t });
  d.cyl('metal', STEEL, 0.008, 0.012, 0.3, 0, y + 1.78, 0, 6);
  d.ball('glow', lit('#ff2f2f', 2.4), 0.035, 0, y + 2.1, 0, 1, 1, 1, 10);
}

function ship(d: Deco, y: number) {
  d.prism('enamel', '#0d2a3a', 2.0, 1.06, 0.05, 0.12, 0, y, 0);
  d.cut('enamel', '#5a1512', [[-0.80, 0.03], [0.70, 0.03], [0.80, 0.16], [-0.84, 0.16]], 0.625, 0, y, 0);
  d.cut('enamel', '#1c2733', [[-0.82, 0.05], [0.72, 0.05], [1.0, 0.5], [-0.92, 0.5]], 0.62, 0, y, 0);
  d.box('matte', '#4a2a22', 1.72, 0.05, 0.62, 0, y + 0.48, 0);
  const colours = ['#8a5a1c', '#24426e', '#3d5a34', '#8a3418', '#5c5f63', '#9a9388'];
  for (let i = 0; i < 3; i++) for (let h = 0; h < 2; h++) d.box('matte', colours[(i * 2 + h) % 6], 0.36, 0.26, 0.52, -0.06 + i * 0.38, y + 0.55 + h * 0.27, 0);
  d.walls('#c9c6bd', 0.42, 0.62, 0.5, -0.6, y + 0.53, 0, 4, 4, 5);
  d.box('matte', '#8f8d86', 0.46, 0.04, 0.60, -0.6, y + 1.13, 0);
  for (const s of [-1, 1]) d.ball('glow', lit(s > 0 ? '#ff3a2a' : '#4aff7a', 1.6), 0.022, -0.6, y + 1.2, s * 0.28, 1, 1, 1, 8);
  d.cyl('matte', INK, 0.085, 0.10, 0.30, -0.66, y + 1.17, 0, 14);
  d.cyl('enamel', '#7a1a14', 0.092, 0.092, 0.07, -0.66, y + 1.30, 0, 14);
}

function plane(d: Deco, y: number) {
  d.cyl('metal', C.brass, 0.05, 0.16, 0.6, 0, y, 0, 10);
  d.at(0, y + 0.88, 0, 1, () => {
    d.cyl('metal', '#c9ccd0', 0.2, 0.2, 1.2, 0, -0.6, 0, 16, { rz: Math.PI / 2 });
    d.ball('metal', '#c9ccd0', 0.2, 0.6, 0, 0, 1.6, 1, 1, 14);
    d.cyl('metal', '#c9ccd0', 0.2, 0.06, 0.4, -0.8, -0.2, 0, 16, { rz: Math.PI / 2 });
    d.cut('metal', '#b4b8bd', [[0.32, 0], [0.0, 0.98], [-0.24, 0.98], [-0.12, 0]], 0.07, 0, -0.04, 0, { rx: Math.PI / 2 });
    d.cut('metal', '#b4b8bd', [[0.32, 0], [0.0, -0.98], [-0.24, -0.98], [-0.12, 0]], 0.07, 0, -0.04, 0, { rx: Math.PI / 2 });
    d.cut('enamel', '#1c2f56', [[-0.62, 0.05], [-0.86, 0.62], [-1.04, 0.62], [-0.98, 0.05]], 0.08, 0, 0, 0);
    d.box('metal', '#b4b8bd', 0.26, 0.06, 0.8, -0.88, 0.02, 0);
    for (const s of [-1, 1]) d.box('glow', lit('#ffdca8', 0.7), 0.86, 0.08, 0.02, 0.05, 0.03, s * 0.196);
    for (const s of [-1, 1]) d.cyl('metal', '#6a6f75', 0.09, 0.09, 0.32, 0.12, -0.3, s * 0.5, 12, { rz: Math.PI / 2 });
  }, { rz: 0.26, ry: 0.25 });
}

const BOLT: [number, number][] = [[0.12, 1.5], [-0.42, 0.62], [-0.06, 0.62], [-0.2, 0], [0.42, 0.88], [0.06, 0.88], [0.34, 1.5]];

function power(d: Deco, y: number) {
  d.box('metal', '#4b5258', 1.7, 0.3, 0.9, 0, y, 0);
  for (let k = 0; k < 13; k++) for (const s of [-1, 1]) d.box('metal', '#6b737a', 0.03, 0.24, 0.05, -0.72 + k * 0.12, y + 0.03, s * 0.46);
  for (const x of [-0.6, 0.6]) {
    d.cyl('enamel', '#4a2a1c', 0.07, 0.09, 0.6, x, y + 0.3, 0, 14);
    for (let k = 0; k < 6; k++) d.lathe('enamel', '#5a3222', [[0.07, 0], [0.15, 0.0], [0.14, 0.03], [0.07, 0.06]], x, y + 0.36 + k * 0.085, 0, 16);
    d.ball('metal', '#b9bdc2', 0.07, x, y + 0.93, 0, 1, 1, 1, 12);
  }
  d.at(0, y + 0.3, 0, 0.82, () => {
    d.cut('metal', C.gold, BOLT, 0.12, 0, 0, 0);
    d.cut('glow', lit('#ffc24a', 1.5), BOLT.map(([a, b]) => [a * 0.72, (b - 0.75) * 0.8 + 0.75]), 0.135, 0, 0, 0);
  });
}

function water(d: Deco, y: number) {
  for (const [x, z] of [[-0.4, -0.3], [0.4, -0.3], [-0.4, 0.3], [0.4, 0.3]]) {
    d.rod('metal', '#4a4642', 0.03, [x, y, z], [x * 0.85, y + 0.82, z * 0.85], 6);
    d.rod('metal', '#4a4642', 0.012, [x, y + 0.08, z], [-x * 0.88, y + 0.72, z * 0.88], 5);
  }
  d.cyl('metal', '#5a5f64', 0.05, 0.05, 0.82, 0, y, 0, 10);
  d.cyl('matte', '#4a4642', 0.62, 0.62, 0.05, 0, y + 0.80, 0, 24);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    d.box('matte', ['#6a4a34', '#5c402c', '#74533a'][k % 3], 0.128, 0.66, 0.05, Math.sin(a) * 0.545, y + 0.85, Math.cos(a) * 0.545, { ry: a });
  }
  for (const h of [0.93, 1.1, 1.27, 1.42]) d.ring('metal', '#3a3532', 0.575, 0.011, 0, y + h, 0, { rx: Math.PI / 2 }, Math.PI * 2, 32);
  d.cyl('matte', '#2f2a27', 0.02, 0.66, 0.34, 0, y + 1.50, 0, 24);
  d.ball('metal', C.brass, 0.04, 0, y + 1.86, 0, 1, 1, 1, 10);
}

function shock(d: Deco, y: number) {
  d.cyl('enamel', '#151213', 0.62, 0.66, 0.10, 0, y, 0, 32);
  d.ring('glow', lit('#ff2a1a', 1.8), 0.52, 0.022, 0, y + 0.115, 0, { rx: Math.PI / 2 }, Math.PI * 2, 40);
  d.at(0, y + 0.10, 0, 0.98, () => {
    d.cut('metal', C.gold, BOLT, 0.10, 0, 0, 0);
    d.cut('glow', lit('#ff3a20', 1.7), BOLT.map(([a, b]) => [a * 0.68, (b - 0.75) * 0.78 + 0.75]), 0.115, 0, 0, 0);
  });
}

function policy(d: Deco, y: number) {
  const STONE = '#cfc6b2';
  for (let k = 0; k < 4; k++) d.box('matte', STONE, 1.66 - k * 0.09, 0.05, 1.0 - k * 0.07, 0, y + k * 0.05, 0);
  d.walls('#bdb39d', 1.12, 0.62, 0.46, 0, y + 0.2, 0, 7, 2, 9);
  for (let k = 0; k < 8; k++) for (const z of [-0.33, 0.33]) d.cyl('matte', STONE, 0.038, 0.046, 0.62, -0.56 + k * 0.16, y + 0.2, z, 12);
  d.box('matte', STONE, 1.32, 0.09, 0.82, 0, y + 0.82, 0);
  d.cut('matte', STONE, [[-0.68, 0], [0.68, 0], [0, 0.24]], 0.80, 0, y + 0.91, 0);
  d.cyl('matte', STONE, 0.26, 0.28, 0.16, 0, y + 1.0, 0, 24);
  for (let k = 0; k < 12; k++) d.box('glow', lit('#ffce90', 0.9), 0.05, 0.09, 0.02, Math.sin((k * Math.PI) / 6) * 0.272, y + 1.03, Math.cos((k * Math.PI) / 6) * 0.272, { ry: (k * Math.PI) / 6 });
  d.lathe('metal', '#5f7a68', [[0.27, 0], [0.25, 0.12], [0.18, 0.22], [0.07, 0.29], [0, 0.31]], 0, y + 1.16, 0, 24);
  d.cyl('metal', C.gold, 0.012, 0.018, 0.22, 0, y + 1.46, 0, 8);
}

function salesTax(d: Deco, y: number) {
  d.box('enamel', '#151213', 1.5, 0.08, 0.86, 0, y, 0);
  for (const [x, z, n] of [[-0.42, 0.02, 9], [0.04, -0.08, 14], [0.46, 0.06, 6]] as const)
    for (let k = 0; k < n; k++) {
      const q = Math.sin(k * 2.7 + x * 9) * 0.018;
      d.cyl('metal', k % 4 ? C.gold : C.brass, 0.205, 0.205, 0.052, x + q, y + 0.08 + k * 0.058, z + Math.cos(k * 3.1) * 0.018, 28);
      d.ring('metal', '#8a6a34', 0.196, 0.008, x + q, y + 0.133 + k * 0.058, z + Math.cos(k * 3.1) * 0.018, { rx: Math.PI / 2 }, Math.PI * 2, 24);
    }
}

function carbonTax(d: Deco, y: number) {
  d.walls('#5a3022', 1.6, 0.46, 0.86, 0, y, 0, 9, 2, 3);
  for (const x of [-0.60, -0.24, 0.12]) d.cut('metal', '#4a4f54', [[-0.18, 0], [0.18, 0], [-0.18, 0.22]], 0.88, x, y + 0.46, 0);
  for (const s of [-1, 1]) d.box('metal', '#6a7076', 1.62, 0.03, 0.03, 0, y + 0.46, s * 0.43);
  for (const [x, h] of [[0.42, 1.05], [0.66, 1.30]]) {
    d.cyl('matte', '#6b3a28', 0.075, 0.105, h, x, y + 0.36, 0, 18);
    for (const k of [0.45, 0.72, 0.93]) d.cyl('metal', '#3a3532', 0.105 - 0.03 * k + 0.004, 0.105 - 0.03 * k + 0.006, 0.02, x, y + 0.36 + h * k, 0, 18);
    d.cyl('glow', lit('#ff6a20', 1.4), 0.05, 0.05, 0.012, x, y + 0.36 + h - 0.006, 0, 14);
  }
}

function start(d: Deco, y: number) {
  for (const s of [-1, 1]) {
    d.box('enamel', '#3a1f14', 0.16, 1.5, 0.30, s * 0.72, y, 0);
    d.box('metal', C.brass, 0.24, 0.06, 0.38, s * 0.72, y, 0);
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
  d.cyl('enamel', '#151213', 0.52, 0.58, 0.12, 0, y, 0, 32);
  d.cyl('metal', C.gold, 0.07, 0.11, 1.3, 0, y + 0.14, 0, 10);
  d.ball('metal', C.gold, 0.14, 0, y + 1.54, 0, 1, 1, 1, 10);
  d.at(0, y + 1.34, 0, 1, () => {
    d.box('metal', C.gold, 1.56, 0.09, 0.1, 0, -0.045, 0);
    for (const s of [-1, 1]) {
      for (const k of [-0.2, 0.2]) d.rod('matte', INK, 0.018, [s * 0.72, 0, 0], [s * 0.72 + k, -0.5, 0], 5);
      d.cyl('metal', C.brass, 0.32, 0.14, 0.12, s * 0.72, -0.62, 0, 16);
    }
    for (const k of [0, 1, 2]) d.cyl('metal', C.gold, 0.13, 0.13, 0.035, 0.72, -0.5 + k * 0.04, 0, 20);
    d.box('metal', '#8b9298', 0.16, 0.12, 0.12, -0.72, -0.5, 0);
  }, { rz: 0.1 });
}

function park(d: Deco, y: number) {
  d.prism('matte', '#2f4a22', 1.96, 1.06, 0.06, 0.14, 0, y, 0);
  d.box('matte', '#8a7a62', 1.9, 0.012, 0.16, 0, y + 0.058, 0.34);
  // Clump foliage on twigs, the way it is glued on a model railway.
  const r = rng(77);
  for (const [x, z, s] of [[-0.66, -0.14, 0.95], [0.0, -0.22, 1.25], [0.62, -0.06, 0.85], [-0.30, 0.02, 0.6]] as const) {
    d.cyl('matte', '#3a2a1e', 0.025 * s, 0.045 * s, 0.5 * s, x, y + 0.06, z, 7);
    for (let k = 0; k < 34; k++) {
      const a = r() * Math.PI * 2;
      const u = Math.sqrt(r());
      const h = r();
      const w = Math.sin(Math.PI * (0.12 + 0.80 * h)) * 0.34 * s;
      d.ball('matte', ['#2c4a1f', '#38592a', '#456a30', '#24401b'][k % 4], (0.075 + 0.05 * r()) * s, x + Math.cos(a) * u * w, y + (0.42 + 0.70 * h) * s, z + Math.sin(a) * u * w, 1, 0.8, 1, 6);
    }
  }
  d.box('matte', '#5a3a26', 0.42, 0.022, 0.12, 0.28, y + 0.17, 0.20);
  d.box('matte', '#5a3a26', 0.42, 0.10, 0.018, 0.28, y + 0.21, 0.13);
  for (const x of [0.12, 0.44]) d.box('metal', '#2a2725', 0.02, 0.12, 0.12, x, y + 0.06, 0.19);
  for (const x of [-0.84, 0.86]) {
    d.cyl('metal', '#2a2725', 0.010, 0.016, 0.62, x, y + 0.06, 0.44, 8);
    d.ball('glow', lit('#ffd9a0', 2), 0.042, x, y + 0.71, 0.44, 1, 1, 1, 10);
  }
}

function raid(d: Deco, y: number) {
  for (const s of [-1, 1]) for (const x of [-0.5, 0.5]) wheel(d, x, y + 0.2, s * 0.4, 0.2, s);
  d.prism('enamel', '#10182c', 1.74, 0.8, 0.34, 0.1, 0, y + 0.18, 0);
  d.box('enamel', '#c9c6bd', 0.7, 0.35, 0.82, 0, y + 0.18, 0);
  d.cut('enamel', '#10182c', [[-0.6, 0], [0.5, 0], [0.32, 0.36], [-0.44, 0.36]], 0.7, 0, y + 0.52, 0);
  for (const s of [-1, 1]) d.cut('glow', lit('#6f8494', 0.35), [[-0.46, 0.05], [0.38, 0.05], [0.26, 0.29], [-0.36, 0.29]], 0.02, 0, y + 0.52, s * 0.355);
  d.box('matte', INK, 0.7, 0.06, 0.24, -0.06, y + 0.88, 0);
  d.box('glow', lit('#ff1f2a', 2.4), 0.28, 0.17, 0.2, -0.24, y + 0.94, 0);
  d.box('glow', lit('#2a6aff', 2.4), 0.28, 0.17, 0.2, 0.12, y + 0.94, 0);
  for (const s of [-1, 1]) d.ball('glow', lit('#fff0d0', 1.8), 0.08, 0.86, y + 0.36, s * 0.24, 0.6, 1, 1, 8);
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

