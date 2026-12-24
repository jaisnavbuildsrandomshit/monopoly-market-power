import { CanvasTexture, ClampToEdgeWrapping, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { FONTS_READY } from '../../fonts';

// The city below, drawn once at the start: three rows of towers, each a strip of paper that slides past at its
// own speed (see Sky.tsx). Transparent above the roofs. Flat shapes, chunky lit windows, a few signs.

type Ctx = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

interface Row {
  /** Height of the roofs above the foot of the strip, lowest and highest, as a share of the strip. */
  low: number;
  high: number;
  /** Width of a tower in pixels, narrowest and widest. */
  thin: number;
  wide: number;
  body: string[];
  /** The side turned from the moon. */
  shade: string;
  windows: string[];
  /** Share of windows that are lit. */
  lit: number;
  /** Size of a window and the gap to the next. */
  win: [number, number, number, number];
  /** How many of the towers carry a sign. */
  signs: number;
  line: string | null;
}

const W = 2048;
const H = 512;

const ROWS: Row[] = [
  // Far away, almost the colour of the sky.
  { low: 0.40, high: 0.62, thin: 26, wide: 66, body: ['#4a3f9e', '#54439f', '#43409a'], shade: '#3b3589', windows: ['#ffb36b', '#ff8fa3'], lit: 0.22, win: [3, 4, 5, 7], signs: 0, line: null },
  { low: 0.38, high: 0.74, thin: 52, wide: 120, body: ['#2c2a78', '#322c80', '#28286f'], shade: '#211f60', windows: ['#ffc861', '#ff9d52', '#ff7fb0'], lit: 0.36, win: [6, 8, 7, 9], signs: 0.12, line: '#1a1850' },
  // Close by, dark against the glow, with signs you can read.
  { low: 0.30, high: 0.88, thin: 96, wide: 210, body: ['#1a1548', '#1d1850', '#171341'], shade: '#110d33', windows: ['#ffd76b', '#ffb14a', '#7be7f5', '#ff6fae'], lit: 0.40, win: [11, 14, 11, 13], signs: 0.42, line: '#0a0720' },
];

const SIGNS: [string, string, string][] = [
  ['BUY LOW', '#ff3d8b', '#1a0a22'],
  ['OPEN 24H', '#35d6e8', '#0a1a22'],
  ['SOLD', '#ff5a36', '#1a0a0a'],
  ['CAFE', '#ffc531', '#1a1206'],
  ['SELL HIGH', '#7dff9a', '#06180e'],
  ['HOTEL', '#ff8a3d', '#1a0c06'],
  ['+3%', '#7dff9a', '#06180e'],
  ['NEWS', '#f4f0ff', '#14122a'],
];

/** A tower with its foot off the bottom of the strip. Returns nothing: it paints. */
function tower(g: Ctx, r: Row, x: number, w: number, h: number, rand: () => number) {
  const body = r.body[Math.floor(rand() * r.body.length)];
  const top = H - h;
  const kind = Math.floor(rand() * 5);
  const edge = Math.max(4, w * 0.24);
  g.lineJoin = 'round';
  const slab = (x0: number, y0: number, w0: number) => {
    g.fillStyle = body;
    g.fillRect(x0, y0, w0, H - y0);
    g.fillStyle = r.shade;
    g.fillRect(x0 + w0 - Math.min(edge, w0 * 0.3), y0, Math.min(edge, w0 * 0.3), H - y0);
    if (r.line) {
      g.strokeStyle = r.line;
      g.lineWidth = 4;
      g.strokeRect(x0, y0, w0, H - y0 + 8);
    }
  };
  // The crown: stepped, spired, domed, slanted or flat with a water tank.
  if (kind === 0) {
    slab(x, top + h * 0.16, w);
    slab(x + w * 0.16, top + h * 0.07, w * 0.68);
    slab(x + w * 0.34, top, w * 0.32);
    g.fillStyle = body;
    g.fillRect(x + w * 0.49, top - h * 0.12, Math.max(2, w * 0.03), h * 0.13);
  } else if (kind === 1) {
    slab(x, top + h * 0.1, w);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(x + w * 0.1, top + h * 0.1);
    g.lineTo(x + w * 0.5, top - h * 0.1);
    g.lineTo(x + w * 0.9, top + h * 0.1);
    g.closePath();
    g.fill();
    if (r.line) g.stroke();
  } else if (kind === 2) {
    slab(x, top + w * 0.3, w);
    g.fillStyle = body;
    g.beginPath();
    g.arc(x + w / 2, top + w * 0.3, w * 0.42, Math.PI, 0);
    g.closePath();
    g.fill();
    if (r.line) g.stroke();
  } else if (kind === 3) {
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(x, H);
    g.lineTo(x, top + w * 0.35);
    g.lineTo(x + w, top);
    g.lineTo(x + w, H);
    g.closePath();
    g.fill();
    if (r.line) {
      g.strokeStyle = r.line;
      g.lineWidth = 4;
      g.stroke();
    }
  } else {
    slab(x, top, w);
    g.fillStyle = r.shade;
    g.fillRect(x + w * 0.18, top - w * 0.2, w * 0.24, w * 0.2);
    g.fillRect(x + w * 0.2, top - w * 0.28, w * 0.2, w * 0.09);
  }
  // Windows in rows: whole floors tend to be lit together.
  const [ww, wh, gx, gy] = r.win;
  const x0 = x + gx * 0.9;
  const cols = Math.max(1, Math.floor((w - gx * 1.6) / (ww + gx)));
  const first = top + (kind === 3 ? w * 0.42 : kind === 2 ? w * 0.4 : h * 0.2);
  for (let y = first; y < H; y += wh + gy) {
    const floor = rand();
    for (let c = 0; c < cols; c++) {
      if (rand() > r.lit * (floor < 0.25 ? 2 : 0.8)) continue;
      g.fillStyle = r.windows[Math.floor(rand() ** 1.6 * r.windows.length)];
      g.fillRect(x0 + c * (ww + gx), y, ww, wh);
    }
  }
  // A sign standing on the roof or hung down the front.
  if (rand() < r.signs) {
    const [text, colour, back] = SIGNS[Math.floor(rand() * SIGNS.length)];
    const down = rand() < 0.45 && h > H * 0.45;
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (down) {
      const size = Math.min(34, w * 0.3);
      const letters = text.replace(' ', '').split('');
      const tall = letters.length * size * 1.02 + size * 0.5;
      const sx = x + w * 0.24;
      const sy = top + h * 0.24;
      g.fillStyle = back;
      g.fillRect(sx - size * 0.62, sy, size * 1.24, tall);
      g.strokeStyle = colour;
      g.lineWidth = 3;
      g.strokeRect(sx - size * 0.62, sy, size * 1.24, tall);
      g.fillStyle = colour;
      g.font = `400 ${size}px "Anton", "Bricolage Grotesque", sans-serif`;
      letters.forEach((l, i) => g.fillText(l, sx, sy + size * (0.78 + i * 1.02)));
    } else {
      const size = Math.min(40, (w * 1.5) / text.length);
      const sw = size * text.length * 0.5 + 22;
      const sy = top - size * 0.95 - (kind === 0 ? h * 0.02 : 0);
      g.fillStyle = r.shade;
      g.fillRect(x + w / 2 - sw * 0.34, sy + size * 0.4, 5, size * 0.9);
      g.fillRect(x + w / 2 + sw * 0.32, sy + size * 0.4, 5, size * 0.9);
      g.fillStyle = back;
      g.fillRect(x + w / 2 - sw / 2, sy - size * 0.62, sw, size * 1.24);
      g.strokeStyle = colour;
      g.lineWidth = 3;
      g.strokeRect(x + w / 2 - sw / 2, sy - size * 0.62, sw, size * 1.24);
      g.fillStyle = colour;
      g.font = `400 ${size}px "Anton", "Bricolage Grotesque", sans-serif`;
      g.fillText(text, x + w / 2, sy + size * 0.04);
    }
    g.restore();
  }
}

function strip(row: number, scale: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W * scale;
  c.height = H * scale;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, W, H);
    const r = ROWS[row];
    const rand = rng(11 + row * 977);
    // Two passes, back and front, so nobody can see between the towers at street level.
    for (const pass of [0, 1]) {
      const list: [number, number, number][] = [];
      for (let x = 0; x < W; ) {
        const w = r.thin + rand() * (r.wide - r.thin);
        const h = (r.low + rand() ** 1.7 * (r.high - r.low)) * H * (pass ? 0.8 : 1);
        list.push([x, w, h]);
        x += w * (pass ? 0.98 : 0.86);
      }
      // The strip repeats: a tower over the seam is drawn at both ends.
      for (const [x, w, h] of list) {
        const seed = Math.floor(rand() * 1e6) + 1;
        for (const dx of x + w > W ? [0, -W] : [0]) tower(g, r, x + dx, w, h, rng(seed));
      }
    }
    t.needsUpdate = true;
  };
  draw();
  void FONTS_READY.then(draw);
  return t;
}

let made: { scale: number; rows: CanvasTexture[] } | null = null;
/** The three rows of the city, far to near. */
export function cityRows(scale: number): CanvasTexture[] {
  if (made?.scale !== scale) {
    made?.rows.forEach((t) => t.dispose());
    made = { scale, rows: ROWS.map((_, i) => strip(i, scale)) };
  }
  return made.rows;
}
