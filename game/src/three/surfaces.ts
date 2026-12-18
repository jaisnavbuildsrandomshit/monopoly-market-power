import { CanvasTexture, NoColorSpace, RepeatWrapping, type Texture } from 'three';

// Procedural micro-surface maps: the small imperfections that make a material read as real.
// All tile seamlessly, are generated once and shared; each use clones with its own repeat.

const cache = new Map<string, CanvasTexture>();

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Smooth value noise on a wrapping lattice, so the result tiles. */
function noise(size: number, cells: number, rnd: () => number): Float32Array {
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const ya = (y0 % cells) * cells;
    const yb = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const xa = x0 % cells;
      const xb = (x0 + 1) % cells;
      const top = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx;
      const bot = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
      out[y * size + x] = top + (bot - top) * sy;
    }
  }
  return out;
}

/** Fractal noise in 0..1. */
function fbm(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const rnd = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = noise(size, cells << o, rnd);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function finish(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = NoColorSpace;
  return t;
}

/** A tangent-space normal map from a wrapping height field. */
function normalFromHeight(h: Float32Array, size: number, strength: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const up = ((y - 1 + size) % size) * size;
    const dn = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const nx = (l - r) * strength;
      const ny = (h[dn + x] - h[up + x]) * strength;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (nx / len) * 127.5 + 127.5;
      img.data[i + 1] = (ny / len) * 127.5 + 127.5;
      img.data[i + 2] = (1 / len) * 127.5 + 127.5;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}

/** A grey map (all channels), values 0..1. */
function greyFrom(v: Float32Array, size: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let i = 0; i < v.length; i++) {
    const b = Math.max(0, Math.min(255, v[i] * 255));
    img.data[i * 4] = b;
    img.data[i * 4 + 1] = b;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}

function cached(key: string, make: () => CanvasTexture): CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Linen-finish card: the fine woven emboss pressed into printed board-game boards. */
function linen(): CanvasTexture {
  return cached('linen', () => {
    const S = 512;
    const period = 8;
    const jitter = fbm(S, 16, 3, 41);
    const slub = fbm(S, 64, 2, 43);
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        // Warp and weft threads crossing over and under, with uneven thickness (slubs).
        const wx = Math.sin(((x + jitter[i] * 3) / period) * Math.PI * 2);
        const wy = Math.sin(((y + jitter[(i + 7919) % (S * S)] * 3) / period) * Math.PI * 2);
        const over = Math.sin((x / period) * Math.PI) * Math.sin((y / period) * Math.PI) > 0 ? 1 : 0.6;
        h[i] = (wx * wx * over + wy * wy * (1.6 - over)) * (0.75 + slub[i] * 0.5);
      }
    }
    return normalFromHeight(h, S, 0.9);
  });
}

/** Orange peel: the soft ripple in a sprayed lacquer or clear coat that wobbles reflections. */
function peel(): CanvasTexture {
  return cached('peel', () => {
    const S = 512;
    return normalFromHeight(fbm(S, 16, 3, 7), S, 3.2);
  });
}

/** Handling smudges and wear: a gentle roughness multiplier between 0.62 and 1. */
function smudge(): CanvasTexture {
  return cached('smudge', () => {
    const S = 512;
    const big = fbm(S, 4, 4, 19);
    const fine = fbm(S, 64, 2, 23);
    const v = new Float32Array(S * S);
    for (let i = 0; i < v.length; i++) {
      const blot = Math.max(0, Math.min(1, (big[i] - 0.38) * 2.2));
      v[i] = 0.62 + 0.3 * blot + 0.08 * fine[i];
    }
    return greyFrom(v, S);
  });
}

/** Handled metal: broad, soft roughness variation (a multiplier between 0.82 and 1) that stays calm on small parts. */
function wear(): CanvasTexture {
  return cached('wear', () => {
    const S = 256;
    const big = fbm(S, 2, 3, 29);
    const v = new Float32Array(S * S);
    for (let i = 0; i < v.length; i++) v[i] = 0.82 + 0.18 * Math.max(0, Math.min(1, (big[i] - 0.3) * 1.8));
    return greyFrom(v, S);
  });
}

/**
 * Polishing swirls: fine circular scratches that only show in a highlight. A multiplier between
 * about 0.55 (clean film) and 1 (scratch), so clear-coat roughness never drops near zero (zero
 * roughness clear coat can produce NaN pixels that black out the frame through bloom).
 */
function swirl(): CanvasTexture {
  return cached('swirl', () => {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgb(140,140,140)';
    g.fillRect(0, 0, S, S);
    const rnd = rng(97);
    const centres = Array.from({ length: 9 }, () => [rnd() * S, rnd() * S] as const);
    g.lineCap = 'round';
    for (let k = 0; k < 900; k++) {
      const [cx, cy] = centres[k % centres.length];
      const r = 20 + Math.pow(rnd(), 0.7) * 420;
      const a0 = rnd() * Math.PI * 2;
      const len = 0.15 + rnd() * 0.6;
      const v = 175 + rnd() * 80;
      g.strokeStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.5})`;
      g.lineWidth = 0.6 + rnd() * 1.1;
      // Draw each arc nine times around the tile so scratches cross the seams.
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          g.beginPath();
          g.arc(cx + ox, cy + oy, r, a0, a0 + len);
          g.stroke();
        }
    }
    return finish(c);
  });
}

/** A clone of a shared map with its own tiling (the image is uploaded once). */
function tiled(t: Texture, repeat: number): Texture {
  const c = t.clone();
  c.repeat.set(repeat, repeat);
  c.needsUpdate = true;
  return c;
}

export const surfaces = {
  linen: (repeat: number) => tiled(linen(), repeat),
  peel: (repeat: number) => tiled(peel(), repeat),
  smudge: (repeat: number) => tiled(smudge(), repeat),
  wear: (repeat: number) => tiled(wear(), repeat),
  swirl: (repeat: number) => tiled(swirl(), repeat),
};
