// Small procedural maps (256 px), made from plain pixel maths so they also work without a canvas.
// Every map is made once and shared by all the wearables.
import { DataTexture, LinearMipmapLinearFilter, LinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';

const hash = (x: number, y: number, s = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth value noise that repeats every px x py cells. */
export function pnoise(x: number, y: number, px: number, py: number, s = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash(((i % px) + px) % px, ((j % py) + py) % py, s);
  return h(x0, y0) * (1 - ux) * (1 - uy) + h(x0 + 1, y0) * ux * (1 - uy) + h(x0, y0 + 1) * (1 - ux) * uy + h(x0 + 1, y0 + 1) * ux * uy;
}

/** Distance to the nearest of a jittered grid of points (repeats every n cells). */
export function worley(x: number, y: number, n: number, s = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = x0 + i, cy = y0 + j;
      const wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
      const px = cx + hash(wx, wy, s), py = cy + hash(wx, wy, s + 7);
      best = Math.min(best, Math.hypot(px - x, py - y));
    }
  return best;
}

function make(size: number, px: (u: number, v: number) => [number, number, number, number], srgb: boolean) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const c = px(i / size, j / size);
      const o = (j * size + i) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = c[3];
    }
  const t = new DataTexture(data, size, size);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function normalMap(size: number, height: (u: number, v: number) => number, strength: number) {
  const h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = height(i / size, j / size);
  const at = (i: number, j: number) => h[((j + size) % size) * size + ((i + size) % size)];
  return make(size, (u, v) => {
    const i = Math.round(u * size), j = Math.round(v * size);
    const dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255];
  }, false);
}

const cache = new Map<string, DataTexture>();
const once = (k: string, f: () => DataTexture) => cache.get(k) ?? (cache.set(k, f()), cache.get(k)!);

/** Ribbed knit: vertical ribs with little V stitches. */
export const knitNormal = () => once('knit', () => normalMap(256, (u, v) => {
  const ribs = 16, rows = 24;
  const cu = (u * ribs) % 1, cv = (v * rows) % 1;
  const rib = Math.pow(Math.sin(cu * Math.PI), 0.7);
  const vee = 1 - Math.abs(cu - 0.5) * 2;
  const stitch = Math.pow(Math.max(0, Math.sin((cv + vee * 0.55) * Math.PI)), 1.4);
  return rib * 0.7 + stitch * 0.5 * rib + pnoise(u * 64, v * 64, 64, 64) * 0.08;
}, 2.2));

/** Straw weave: basket plait. */
export const strawNormal = () => once('straw', () => normalMap(256, (u, v) => {
  const n = 12;
  const iu = Math.floor(u * n), iv = Math.floor(v * n);
  const cu = (u * n) % 1, cv = (v * n) % 1;
  const horiz = (iu + iv) % 2 === 0;
  const a = horiz ? Math.sin(cv * Math.PI) : Math.sin(cu * Math.PI);
  const strands = horiz ? Math.sin(cu * Math.PI * 6) * 0.15 : Math.sin(cv * Math.PI * 6) * 0.15;
  return Math.pow(a, 0.6) * 0.8 + strands + pnoise(u * 48, v * 48, 48, 48) * 0.2 + (horiz ? 0.15 : 0);
}, 2.6));

/** Streaky fur: long thin fibres running along v. */
export const furNormal = () => once('fur', () => normalMap(256, (u, v) => {
  const a = pnoise(u * 96, v * 6, 96, 6, 3);
  const b = pnoise(u * 48, v * 4, 48, 4, 5);
  return a * 0.7 + b * 0.5 + pnoise(u * 160, v * 12, 160, 12, 9) * 0.3;
}, 2.4));

/** Hammered metal dimples. */
export const hammerNormal = () => once('hammer', () => normalMap(256, (u, v) => {
  const d = worley(u * 14, v * 14, 14, 2);
  return Math.pow(Math.min(1, d * 1.3), 0.6) * 0.9 + pnoise(u * 32, v * 32, 32, 32) * 0.1;
}, 2.0));

/** Crinkled foil. */
export const foilNormal = () => once('foil', () => normalMap(256, (u, v) => {
  const a = Math.abs(pnoise(u * 8, v * 8, 8, 8, 1) - 0.5) * 2;
  const b = Math.abs(pnoise(u * 16, v * 16, 16, 16, 4) - 0.5) * 2;
  return a * 0.8 + b * 0.35;
}, 3.0));

/** Warty skin bumps (toad, walrus). */
export const wartNormal = () => once('wart', () => normalMap(256, (u, v) => {
  const d = worley(u * 10, v * 10, 10, 5);
  const big = Math.max(0, 1 - d * 2.4);
  return big * big * 0.9 + pnoise(u * 40, v * 40, 40, 40, 2) * 0.12;
}, 2.4));

/** Fine felt / cloth fuzz as a bump map. */
export const fuzzBump = () => once('fuzz', () => make(128, (u, v) => {
  const g = (pnoise(u * 64, v * 64, 64, 64) * 0.6 + pnoise(u * 128, v * 128, 128, 128, 3) * 0.4) * 255;
  return [g, g, g, 255];
}, false));

/** Coarse twill for rope and scarves (diagonal lines). */
export const twillNormal = () => once('twill', () => normalMap(256, (u, v) => {
  const d = (u * 20 + v * 20) % 1;
  return Math.pow(Math.sin(d * Math.PI), 0.8) * 0.8 + pnoise(u * 80, v * 80, 80, 80, 6) * 0.15;
}, 2.0));

/** Polka dots on a base colour (bow tie). */
export const dotsMap = (base: string, dot: string) => once(`dots${base}${dot}`, () => {
  const b = hex(base), d = hex(dot);
  return make(256, (u, v) => {
    const n = 6;
    const cu = (u * n) % 1 - 0.5, cv = (v * n) % 1 - 0.5;
    const cu2 = ((u * n + 0.5) % 1) - 0.5, cv2 = ((v * n + 0.5) % 1) - 0.5;
    const inDot = Math.min(Math.hypot(cu, cv), Math.hypot(cu2, cv2)) < 0.17;
    const c = inDot ? d : b;
    return [c[0], c[1], c[2], 255];
  }, true);
});

/** Horizontal stripes (scarf, propeller cap): colours repeat in the order given. */
export const stripesMap = (colors: string[], horizontal = true) => once(`stripes${colors.join()}${horizontal}`, () => {
  const cs = colors.map(hex);
  return make(128, (u, v) => {
    const t = horizontal ? v : u;
    const c = cs[Math.floor(t * cs.length) % cs.length];
    const n = (pnoise(u * 90, v * 90, 90, 90) - 0.5) * 22;
    return [c[0] + n, c[1] + n, c[2] + n, 255];
  }, true);
});

/** A banknote: border, oval portrait window, fine wavy lines. */
export const noteMap = () => once('note', () => make(256, (u, v) => {
  const x = u * 2 - 1, y = v * 2 - 1;
  const edge = Math.max(Math.abs(x) / 1, Math.abs(y) / 1);
  const frame = edge > 0.88 && edge < 0.93 ? 1 : 0;
  const inner = edge < 0.84;
  const oval = Math.hypot(x / 0.34, (y) / 0.62) < 1;
  const ring = Math.abs(Math.hypot(x / 0.4, y / 0.7) - 1) < 0.045;
  const wave = 0.5 + 0.5 * Math.sin(v * 140 + Math.sin(u * 9) * 3);
  let r = 120, g = 176, b = 120;
  if (!inner) { r = 235; g = 240; b = 215; }
  else {
    const k = 0.78 + wave * 0.22;
    r *= k; g *= k; b *= k;
    if (oval) { r = 218; g = 228; b = 190; }
    if (ring || frame) { r = 40; g = 90; b = 60; }
    if (Math.abs(x) > 0.55 && Math.abs(y) < 0.2) { r = 205; g = 220; b = 180; }
  }
  if (frame) { r = 60; g = 110; b = 78; }
  return [r, g, b, 255];
}, true));

const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
