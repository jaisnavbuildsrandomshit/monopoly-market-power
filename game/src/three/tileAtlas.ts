import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';

// One 2048² canvas holds the face of every space: lacquer in its industry's colour, a fine double line and an emblem
// in gold foil, the name in ivory. A second, smaller one says where the foil is, so that it shines like metal.
// Cells are drawn with "up" toward the board centre.

export const ATLAS = 2048;
const CW = 256; // regular cell width (tile along-edge)
const CH = 363; // regular cell height (tile depth), 2.4 : 3.4
const CC = 363; // corner cell
/** Gold foil. Whatever is drawn in exactly this colour is metal. */
export const FOIL = '#e2b86a';
const IVORY = '#efe6d2';
const INK = '#0d0b0a';

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function cellOf(i: number): Cell {
  if (i % 9 === 0) return { x: (i / 9) * CC, y: 4 * CH, w: CC, h: CC };
  const k = i - Math.floor(i / 9) - 1; // 0..31 for regular tiles
  return { x: (k % 8) * CW, y: Math.floor(k / 8) * CH, w: CW, h: CH };
}

type Ctx = CanvasRenderingContext2D;

const FONT = '"Barlow Condensed", "Barlow", system-ui, sans-serif';

/** A space's lacquer: the field, its darker plot under the building, and whether it is a pale one. */
interface Inks {
  base: string;
  deep: string;
  pale?: boolean;
}
const inks = (base: string, deep: string, pale = false): Inks => ({ base, deep, pale });

const GROUP_INKS: Record<GroupId, Inks> = {
  street: inks('#9c4413', '#3a1806'),
  coffee: inks('#5c3720', '#24140a'),
  fresh: inks('#33682a', '#11260e'),
  health: inks('#0e6765', '#062827'),
  fun: inks('#8c2156', '#340a1f'),
  tech: inks('#214092', '#0a1638'),
  luxury: inks('#221a29', '#0c0910'),
};
const STEEL = inks('#434d5b', '#171c22');
const RED = inks('#8e131c', '#33060a');
const PAPER = inks('#d9c9a6', '#a08a5e', true);

function wrap(c: Ctx, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (c.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** The name as large as it will go on at most two lines, centred on (x, y). */
function title(c: Ctx, text: string, x: number, y: number, maxW: number, maxH: number, size: number) {
  let lines: string[];
  for (; ; size -= 1) {
    c.font = `600 ${size}px ${FONT}`;
    lines = wrap(c, text, maxW);
    const fits = lines.length <= 2 && lines.length * size * 0.98 <= maxH && lines.every((l) => c.measureText(l).width <= maxW);
    if (fits || size < 16) break;
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((l, k) => c.fillText(l, x, y + (k - (lines.length - 1) / 2) * size * 0.98 + size * 0.04));
}

// ---------------------------------------------------------------------------
// Icons: simple confident vector shapes, drawn around (x, y) at scale s (≈ 1 → 80 px).
// ---------------------------------------------------------------------------

type Icon = (c: Ctx, x: number, y: number, s: number, color: string, cut: string) => void;

const fillPath = (c: Ctx, color: string, draw: () => void) => {
  c.beginPath();
  draw();
  c.fillStyle = color;
  c.fill();
};

const ICONS: Record<string, Icon> = {
  truck(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.fillRect(x - 38 * s, y - 20 * s, 52 * s, 34 * s);
    c.fillRect(x + 14 * s, y - 6 * s, 22 * s, 20 * s);
    c.fillStyle = cut;
    for (const dx of [-24, 22]) fillPath(c, cut, () => c.arc(x + dx * s, y + 18 * s, 8 * s, 0, Math.PI * 2));
    c.fillStyle = cut;
    c.fillRect(x - 30 * s, y - 12 * s, 36 * s, 10 * s);
  },
  cup(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 26 * s, y - 18 * s);
      c.lineTo(x + 22 * s, y - 18 * s);
      c.lineTo(x + 16 * s, y + 22 * s);
      c.lineTo(x - 20 * s, y + 22 * s);
      c.closePath();
    });
    c.strokeStyle = col;
    c.lineWidth = 6 * s;
    c.beginPath();
    c.arc(x + 24 * s, y, 10 * s, -Math.PI / 2, Math.PI / 2);
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = 4 * s;
    for (const dx of [-10, 4]) {
      c.beginPath();
      c.moveTo(x + dx * s, y - 26 * s);
      c.bezierCurveTo(x + (dx - 8) * s, y - 34 * s, x + (dx + 8) * s, y - 40 * s, x + dx * s, y - 48 * s);
      c.stroke();
    }
  },
  apple(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.arc(x - 10 * s, y + 4 * s, 22 * s, 0, Math.PI * 2);
      c.arc(x + 10 * s, y + 4 * s, 22 * s, 0, Math.PI * 2);
    });
    fillPath(c, col, () => c.ellipse(x + 10 * s, y - 26 * s, 12 * s, 6 * s, -0.5, 0, Math.PI * 2));
  },
  cross(c, x, y, s, col) {
    c.fillStyle = col;
    c.fillRect(x - 10 * s, y - 30 * s, 20 * s, 60 * s);
    c.fillRect(x - 30 * s, y - 10 * s, 60 * s, 20 * s);
  },
  star(c, x, y, s, col) {
    fillPath(c, col, () => {
      for (let k = 0; k < 10; k++) {
        const r = (k % 2 ? 13 : 32) * s;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        k ? c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)) : c.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
      }
      c.closePath();
    });
  },
  chip(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.fillRect(x - 22 * s, y - 22 * s, 44 * s, 44 * s);
    c.fillStyle = cut;
    c.fillRect(x - 10 * s, y - 10 * s, 20 * s, 20 * s);
    c.fillStyle = col;
    for (let k = -2; k <= 2; k++) {
      c.fillRect(x + k * 8 * s - 2 * s, y - 32 * s, 4 * s, 10 * s);
      c.fillRect(x + k * 8 * s - 2 * s, y + 22 * s, 4 * s, 10 * s);
      c.fillRect(x - 32 * s, y + k * 8 * s - 2 * s, 10 * s, 4 * s);
      c.fillRect(x + 22 * s, y + k * 8 * s - 2 * s, 10 * s, 4 * s);
    }
  },
  gem(c, x, y, s, col, cut) {
    fillPath(c, col, () => {
      c.moveTo(x - 30 * s, y - 10 * s);
      c.lineTo(x - 16 * s, y - 26 * s);
      c.lineTo(x + 16 * s, y - 26 * s);
      c.lineTo(x + 30 * s, y - 10 * s);
      c.lineTo(x, y + 28 * s);
      c.closePath();
    });
    c.strokeStyle = cut;
    c.lineWidth = 3 * s;
    c.beginPath();
    c.moveTo(x - 30 * s, y - 10 * s);
    c.lineTo(x + 30 * s, y - 10 * s);
    c.moveTo(x - 10 * s, y - 26 * s);
    c.lineTo(x - 14 * s, y - 10 * s);
    c.lineTo(x, y + 28 * s);
    c.moveTo(x + 10 * s, y - 26 * s);
    c.lineTo(x + 14 * s, y - 10 * s);
    c.stroke();
  },
  train(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x - 26 * s, y - 30 * s, 52 * s, 50 * s, 10 * s);
    c.fill();
    c.fillStyle = cut;
    c.fillRect(x - 18 * s, y - 22 * s, 36 * s, 16 * s);
    fillPath(c, cut, () => c.arc(x - 12 * s, y + 8 * s, 5 * s, 0, Math.PI * 2));
    fillPath(c, cut, () => c.arc(x + 12 * s, y + 8 * s, 5 * s, 0, Math.PI * 2));
    c.strokeStyle = col;
    c.lineWidth = 5 * s;
    c.beginPath();
    c.moveTo(x - 20 * s, y + 22 * s);
    c.lineTo(x - 30 * s, y + 34 * s);
    c.moveTo(x + 20 * s, y + 22 * s);
    c.lineTo(x + 30 * s, y + 34 * s);
    c.stroke();
  },
  fiber(c, x, y, s, col) {
    const pts = [
      [0, -28],
      [-28, 8],
      [26, 12],
      [-6, 30],
      [8, 0],
    ];
    c.strokeStyle = col;
    c.lineWidth = 4 * s;
    c.beginPath();
    for (const [a, b] of [
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
      [0, 1],
      [2, 3],
    ]) {
      c.moveTo(x + pts[a][0] * s, y + pts[a][1] * s);
      c.lineTo(x + pts[b][0] * s, y + pts[b][1] * s);
    }
    c.stroke();
    for (const [px, py] of pts) fillPath(c, col, () => c.arc(x + px * s, y + py * s, 7 * s, 0, Math.PI * 2));
  },
  ship(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 36 * s, y + 4 * s);
      c.lineTo(x + 36 * s, y + 4 * s);
      c.lineTo(x + 24 * s, y + 24 * s);
      c.lineTo(x - 26 * s, y + 24 * s);
      c.closePath();
    });
    [0, 1, 2, 3].forEach((k) => {
      c.fillStyle = col;
      c.fillRect(x - 28 * s + k * 14 * s, y - 12 * s, 12 * s, 14 * s);
    });
  },
  plane(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x, y - 34 * s);
      c.lineTo(x + 6 * s, y - 8 * s);
      c.lineTo(x + 34 * s, y + 6 * s);
      c.lineTo(x + 6 * s, y + 4 * s);
      c.lineTo(x + 4 * s, y + 24 * s);
      c.lineTo(x + 14 * s, y + 32 * s);
      c.lineTo(x - 14 * s, y + 32 * s);
      c.lineTo(x - 4 * s, y + 24 * s);
      c.lineTo(x - 6 * s, y + 4 * s);
      c.lineTo(x - 34 * s, y + 6 * s);
      c.lineTo(x - 6 * s, y - 8 * s);
      c.closePath();
    });
  },
  bolt(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x + 6 * s, y - 36 * s);
      c.lineTo(x - 20 * s, y + 4 * s);
      c.lineTo(x - 2 * s, y + 4 * s);
      c.lineTo(x - 8 * s, y + 36 * s);
      c.lineTo(x + 20 * s, y - 6 * s);
      c.lineTo(x + 2 * s, y - 6 * s);
      c.closePath();
    });
  },
  drop(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x, y - 34 * s);
      c.bezierCurveTo(x + 6 * s, y - 20 * s, x + 26 * s, y, x + 24 * s, y + 12 * s);
      c.arc(x, y + 12 * s, 24 * s, 0, Math.PI);
      c.bezierCurveTo(x - 26 * s, y, x - 6 * s, y - 20 * s, x, y - 34 * s);
    });
  },
  chart(c, x, y, s, col) {
    c.strokeStyle = col;
    c.lineWidth = 8 * s;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x - 32 * s, y + 22 * s);
    c.lineTo(x - 12 * s, y - 2 * s);
    c.lineTo(x + 2 * s, y + 12 * s);
    c.lineTo(x + 28 * s, y - 22 * s);
    c.stroke();
    fillPath(c, col, () => {
      c.moveTo(x + 34 * s, y - 30 * s);
      c.lineTo(x + 34 * s, y - 8 * s);
      c.lineTo(x + 14 * s, y - 26 * s);
      c.closePath();
    });
  },
  columns(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 36 * s, y - 16 * s);
      c.lineTo(x, y - 36 * s);
      c.lineTo(x + 36 * s, y - 16 * s);
      c.closePath();
    });
    c.fillStyle = col;
    for (const dx of [-26, -9, 9, 26]) c.fillRect(x + dx * s - 5 * s, y - 12 * s, 10 * s, 36 * s);
    c.fillRect(x - 38 * s, y + 26 * s, 76 * s, 8 * s);
  },
  tag(c, x, y, s, col, cut) {
    fillPath(c, col, () => {
      c.moveTo(x - 30 * s, y - 24 * s);
      c.lineTo(x + 12 * s, y - 24 * s);
      c.lineTo(x + 34 * s, y);
      c.lineTo(x + 12 * s, y + 24 * s);
      c.lineTo(x - 30 * s, y + 24 * s);
      c.closePath();
    });
    c.fillStyle = cut;
    c.font = `700 ${34 * s}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('%', x - 6 * s, y + 2 * s);
  },
  factory(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 36 * s, y + 28 * s);
      c.lineTo(x - 36 * s, y - 4 * s);
      c.lineTo(x - 14 * s, y + 8 * s);
      c.lineTo(x - 14 * s, y - 4 * s);
      c.lineTo(x + 8 * s, y + 8 * s);
      c.lineTo(x + 8 * s, y - 30 * s);
      c.lineTo(x + 22 * s, y - 30 * s);
      c.lineTo(x + 22 * s, y + 28 * s);
      c.closePath();
    });
    c.fillStyle = col;
    c.globalAlpha = 0.6;
    for (const [dx, dy, r] of [
      [16, -40, 9],
      [24, -52, 12],
      [36, -64, 15],
    ]) {
      c.beginPath();
      c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  bell(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 40 * s, y + 26 * s);
      c.bezierCurveTo(x - 30 * s, y + 10 * s, x - 34 * s, y - 40 * s, x, y - 42 * s);
      c.bezierCurveTo(x + 34 * s, y - 40 * s, x + 30 * s, y + 10 * s, x + 40 * s, y + 26 * s);
      c.closePath();
    });
    fillPath(c, col, () => c.arc(x, y + 34 * s, 9 * s, 0, Math.PI * 2));
  },
  scales(c, x, y, s, col) {
    c.fillStyle = col;
    c.fillRect(x - 3 * s, y - 36 * s, 6 * s, 70 * s);
    c.fillRect(x - 24 * s, y + 30 * s, 48 * s, 7 * s);
    c.fillRect(x - 42 * s, y - 30 * s, 84 * s, 5 * s);
    for (const dx of [-36, 36]) {
      c.strokeStyle = col;
      c.lineWidth = 2.5 * s;
      c.beginPath();
      c.moveTo(x + dx * s, y - 28 * s);
      c.lineTo(x + (dx - 14) * s, y + 4 * s);
      c.moveTo(x + dx * s, y - 28 * s);
      c.lineTo(x + (dx + 14) * s, y + 4 * s);
      c.stroke();
      fillPath(c, col, () => c.ellipse(x + dx * s, y + 6 * s, 17 * s, 7 * s, 0, 0, Math.PI));
    }
  },
  tree(c, x, y, s, col) {
    c.fillStyle = col;
    c.fillRect(x - 5 * s, y + 6 * s, 10 * s, 32 * s);
    for (const [dx, dy, r] of [
      [0, -18, 24],
      [-20, 0, 18],
      [20, 0, 18],
    ])
      fillPath(c, col, () => c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2));
  },
  siren(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 26 * s, y + 20 * s);
      c.lineTo(x - 24 * s, y - 10 * s);
      c.arc(x, y - 10 * s, 24 * s, Math.PI, 0);
      c.lineTo(x + 26 * s, y + 20 * s);
      c.closePath();
    });
    c.fillStyle = col;
    c.fillRect(x - 34 * s, y + 20 * s, 68 * s, 12 * s);
    c.strokeStyle = col;
    c.lineWidth = 5 * s;
    for (const a of [-2.6, -2.1, -1.57, -1.05, -0.55]) {
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 34 * s, y - 10 * s + Math.sin(a) * 34 * s);
      c.lineTo(x + Math.cos(a) * 46 * s, y - 10 * s + Math.sin(a) * 46 * s);
      c.stroke();
    }
  },
  flame(c, x, y, s, col, cut) {
    fillPath(c, col, () => {
      c.moveTo(x + 2 * s, y - 42 * s);
      c.bezierCurveTo(x + 10 * s, y - 22 * s, x + 32 * s, y - 10 * s, x + 28 * s, y + 14 * s);
      c.bezierCurveTo(x + 26 * s, y + 32 * s, x + 12 * s, y + 38 * s, x, y + 38 * s);
      c.bezierCurveTo(x - 14 * s, y + 38 * s, x - 28 * s, y + 30 * s, x - 28 * s, y + 10 * s);
      c.bezierCurveTo(x - 28 * s, y - 4 * s, x - 18 * s, y - 10 * s, x - 14 * s, y - 20 * s);
      c.bezierCurveTo(x - 8 * s, y - 14 * s, x - 6 * s, y - 10 * s, x - 6 * s, y - 6 * s);
      c.bezierCurveTo(x + 2 * s, y - 16 * s, x + 4 * s, y - 28 * s, x + 2 * s, y - 42 * s);
    });
    fillPath(c, cut, () => {
      c.moveTo(x + 2 * s, y - 2 * s);
      c.bezierCurveTo(x + 16 * s, y + 10 * s, x + 14 * s, y + 30 * s, x, y + 30 * s);
      c.bezierCurveTo(x - 14 * s, y + 30 * s, x - 14 * s, y + 12 * s, x + 2 * s, y - 2 * s);
    });
  },
  snow(c, x, y, s, col) {
    c.strokeStyle = col;
    c.lineWidth = 7 * s;
    c.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - Math.PI / 2;
      const at = (r: number, t = 0): [number, number] => [x + Math.cos(a + t) * r * s, y + Math.sin(a + t) * r * s];
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(...at(36));
      for (const t of [0.42, -0.42]) {
        c.moveTo(...at(20));
        c.lineTo(...at(32, t));
      }
      c.stroke();
    }
    c.lineCap = 'butt';
  },
  note(c, x, y, s, col, cut) {
    for (const [dx, dy] of [
      [5, -9],
      [-5, 7],
    ]) {
      c.fillStyle = cut;
      c.fillRect(x + (dx - 37) * s, y + (dy - 21) * s, 74 * s, 42 * s);
      c.fillStyle = col;
      c.fillRect(x + (dx - 34) * s, y + (dy - 18) * s, 68 * s, 36 * s);
    }
    fillPath(c, cut, () => c.arc(x - 5 * s, y + 7 * s, 12 * s, 0, Math.PI * 2));
    c.fillStyle = col;
    c.font = `700 ${24 * s}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('$', x - 5 * s, y + 8 * s);
  },
  taco(c, x, y, s, col, cut) {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI * (1.12 + k * 0.152);
      fillPath(c, col, () => c.arc(x + Math.cos(a) * 34 * s, y + 20 * s + Math.sin(a) * 36 * s, 9.5 * s, 0, Math.PI * 2));
    }
    c.strokeStyle = cut;
    c.lineWidth = 5 * s;
    c.beginPath();
    c.arc(x, y + 22 * s, 34 * s, Math.PI, 0);
    c.stroke();
    fillPath(c, col, () => {
      c.arc(x, y + 22 * s, 33 * s, Math.PI, 0);
      c.closePath();
    });
  },
  noodles(c, x, y, s, col, cut) {
    c.strokeStyle = col;
    c.lineWidth = 5 * s;
    c.lineCap = 'round';
    for (const [x0, x1] of [
      [2, 34],
      [12, 42],
    ]) {
      c.beginPath();
      c.moveTo(x + x0 * s, y - 2 * s);
      c.lineTo(x + x1 * s, y - 38 * s);
      c.stroke();
    }
    for (const dx of [-24, -12, 0]) {
      c.beginPath();
      c.moveTo(x + dx * s, y);
      c.bezierCurveTo(x + (dx - 9) * s, y - 9 * s, x + (dx + 9) * s, y - 16 * s, x + dx * s, y - 25 * s);
      c.stroke();
    }
    c.lineCap = 'butt';
    fillPath(c, col, () => {
      c.arc(x, y + 3 * s, 37 * s, 0, Math.PI);
      c.closePath();
    });
    c.fillStyle = cut;
    c.fillRect(x - 30 * s, y + 11 * s, 60 * s, 5 * s);
    c.fillStyle = col;
    c.fillRect(x - 15 * s, y + 36 * s, 30 * s, 6 * s);
  },
  bean(c, x, y, s, col, cut) {
    fillPath(c, col, () => c.ellipse(x, y, 25 * s, 36 * s, 0.6, 0, Math.PI * 2));
    c.strokeStyle = cut;
    c.lineWidth = 7 * s;
    c.beginPath();
    c.moveTo(x + 20 * s, y - 30 * s);
    c.bezierCurveTo(x - 10 * s, y - 14 * s, x + 14 * s, y + 10 * s, x - 20 * s, y + 30 * s);
    c.stroke();
  },
  bread(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x - 40 * s, y - 16 * s, 80 * s, 40 * s, [22 * s, 22 * s, 10 * s, 10 * s]);
    c.fill();
    c.strokeStyle = cut;
    c.lineWidth = 6 * s;
    c.lineCap = 'round';
    for (const dx of [-19, 0, 19]) {
      c.beginPath();
      c.moveTo(x + (dx - 5) * s, y + 4 * s);
      c.lineTo(x + (dx + 5) * s, y - 9 * s);
      c.stroke();
    }
    c.lineCap = 'butt';
  },
  basket(c, x, y, s, col, cut) {
    c.strokeStyle = col;
    c.lineWidth = 6 * s;
    c.beginPath();
    c.arc(x, y - 4 * s, 26 * s, Math.PI, 0);
    c.stroke();
    fillPath(c, col, () => {
      c.moveTo(x - 38 * s, y - 6 * s);
      c.lineTo(x + 38 * s, y - 6 * s);
      c.lineTo(x + 28 * s, y + 30 * s);
      c.lineTo(x - 28 * s, y + 30 * s);
      c.closePath();
    });
    c.fillStyle = cut;
    c.fillRect(x - 34 * s, y + 3 * s, 68 * s, 4 * s);
    for (const dx of [-18, -6, 6, 18]) c.fillRect(x + (dx - 2) * s, y + 11 * s, 4 * s, 14 * s);
  },
  cart(c, x, y, s, col, cut) {
    c.strokeStyle = col;
    c.lineWidth = 6 * s;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x - 42 * s, y - 28 * s);
    c.lineTo(x - 29 * s, y - 28 * s);
    c.lineTo(x - 15 * s, y + 16 * s);
    c.lineTo(x + 30 * s, y + 16 * s);
    c.stroke();
    fillPath(c, col, () => {
      c.moveTo(x - 25 * s, y - 20 * s);
      c.lineTo(x + 40 * s, y - 20 * s);
      c.lineTo(x + 31 * s, y + 8 * s);
      c.lineTo(x - 16 * s, y + 8 * s);
      c.closePath();
    });
    c.fillStyle = cut;
    for (const dx of [-6, 8, 22]) c.fillRect(x + dx * s, y - 14 * s, 4 * s, 16 * s);
    for (const dx of [-9, 24]) fillPath(c, col, () => c.arc(x + dx * s, y + 29 * s, 7 * s, 0, Math.PI * 2));
  },
  pill(c, x, y, s, col, cut) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.72);
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(-39 * s, -17 * s, 78 * s, 34 * s, 17 * s);
    c.fill();
    c.fillStyle = cut;
    c.fillRect(-2.5 * s, -17 * s, 5 * s, 34 * s);
    c.beginPath();
    c.roundRect(9 * s, -10 * s, 20 * s, 6 * s, 3 * s);
    c.fill();
    c.restore();
  },
  flask(c, x, y, s, col, cut) {
    fillPath(c, col, () => {
      c.moveTo(x - 10 * s, y - 34 * s);
      c.lineTo(x + 10 * s, y - 34 * s);
      c.lineTo(x + 10 * s, y - 10 * s);
      c.lineTo(x + 33 * s, y + 26 * s);
      c.quadraticCurveTo(x + 34 * s, y + 36 * s, x + 24 * s, y + 36 * s);
      c.lineTo(x - 24 * s, y + 36 * s);
      c.quadraticCurveTo(x - 34 * s, y + 36 * s, x - 33 * s, y + 26 * s);
      c.lineTo(x - 10 * s, y - 10 * s);
      c.closePath();
    });
    c.fillRect(x - 16 * s, y - 39 * s, 32 * s, 8 * s);
    fillPath(c, cut, () => {
      c.moveTo(x - 14 * s, y + 8 * s);
      c.lineTo(x + 14 * s, y + 8 * s);
      c.lineTo(x + 24 * s, y + 27 * s);
      c.lineTo(x - 24 * s, y + 27 * s);
      c.closePath();
    });
    for (const [dx, dy, r] of [
      [-6, 18, 5],
      [8, 21, 3.4],
    ])
      fillPath(c, col, () => c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2));
  },
  joystick(c, x, y, s, col, cut) {
    fillPath(c, col, () => c.arc(x - 6 * s, y - 24 * s, 15 * s, 0, Math.PI * 2));
    c.fillRect(x - 10 * s, y - 14 * s, 8 * s, 30 * s);
    c.beginPath();
    c.roundRect(x - 38 * s, y + 8 * s, 76 * s, 28 * s, 9 * s);
    c.fill();
    fillPath(c, cut, () => c.arc(x + 22 * s, y + 22 * s, 7 * s, 0, Math.PI * 2));
    fillPath(c, cut, () => c.arc(x - 10 * s, y - 29 * s, 4 * s, 0, Math.PI * 2));
  },
  clapper(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.fillRect(x - 36 * s, y - 6 * s, 72 * s, 42 * s);
    c.save();
    c.translate(x - 36 * s, y - 9 * s);
    c.rotate(-0.24);
    c.fillStyle = col;
    c.fillRect(0, -15 * s, 74 * s, 15 * s);
    c.fillStyle = cut;
    for (const at of [8, 28, 48]) {
      c.beginPath();
      c.moveTo(at * s, 0);
      c.lineTo((at + 9) * s, -15 * s);
      c.lineTo((at + 18) * s, -15 * s);
      c.lineTo((at + 9) * s, 0);
      c.fill();
    }
    c.restore();
    fillPath(c, cut, () => {
      c.moveTo(x - 8 * s, y + 3 * s);
      c.lineTo(x + 14 * s, y + 15 * s);
      c.lineTo(x - 8 * s, y + 27 * s);
      c.closePath();
    });
  },
  music(c, x, y, s, col) {
    for (const [dx, dy] of [
      [-20, 24],
      [22, 16],
    ])
      fillPath(c, col, () => c.ellipse(x + dx * s, y + dy * s, 14 * s, 10.5 * s, -0.35, 0, Math.PI * 2));
    c.fillRect(x - 13 * s, y - 28 * s, 6.5 * s, 52 * s);
    c.fillRect(x + 29 * s, y - 36 * s, 6.5 * s, 52 * s);
    fillPath(c, col, () => {
      c.moveTo(x - 13 * s, y - 30 * s);
      c.lineTo(x + 35.5 * s, y - 40 * s);
      c.lineTo(x + 35.5 * s, y - 24 * s);
      c.lineTo(x - 13 * s, y - 14 * s);
      c.closePath();
    });
  },
  code(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x - 38 * s, y - 32 * s, 76 * s, 64 * s, 9 * s);
    c.fill();
    c.fillStyle = cut;
    c.fillRect(x - 38 * s, y - 18 * s, 76 * s, 4.5 * s);
    for (const dx of [-29, -19, -9]) fillPath(c, cut, () => c.arc(x + dx * s, y - 25 * s, 3 * s, 0, Math.PI * 2));
    c.strokeStyle = cut;
    c.lineWidth = 6 * s;
    c.lineJoin = 'round';
    for (const d of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + d * 12 * s, y - 5 * s);
      c.lineTo(x + d * 24 * s, y + 8 * s);
      c.lineTo(x + d * 12 * s, y + 21 * s);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(x + 5 * s, y - 7 * s);
    c.lineTo(x - 5 * s, y + 23 * s);
    c.stroke();
  },
  cloud(c, x, y, s, col, cut) {
    for (const [dx, dy, r] of [
      [-21, 8, 18],
      [0, -8, 24],
      [23, 7, 17],
    ])
      fillPath(c, col, () => c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2));
    c.fillRect(x - 22 * s, y + 6 * s, 46 * s, 19.5 * s);
    fillPath(c, cut, () => {
      c.moveTo(x, y - 14 * s);
      c.lineTo(x + 14 * s, y + 2 * s);
      c.lineTo(x + 5 * s, y + 2 * s);
      c.lineTo(x + 5 * s, y + 17 * s);
      c.lineTo(x - 5 * s, y + 17 * s);
      c.lineTo(x - 5 * s, y + 2 * s);
      c.lineTo(x - 14 * s, y + 2 * s);
      c.closePath();
    });
  },
  watch(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x - 13 * s, y - 42 * s, 26 * s, 84 * s, 6 * s);
    c.fill();
    fillPath(c, col, () => c.arc(x, y, 28 * s, 0, Math.PI * 2));
    c.fillRect(x + 26 * s, y - 5 * s, 8 * s, 10 * s);
    fillPath(c, cut, () => c.arc(x, y, 21 * s, 0, Math.PI * 2));
    c.strokeStyle = col;
    c.lineWidth = 5 * s;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y - 13 * s);
    c.lineTo(x, y);
    c.lineTo(x + 9 * s, y + 6 * s);
    c.stroke();
    c.lineCap = 'butt';
  },
  yacht(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 3 * s, y - 42 * s);
      c.lineTo(x - 3 * s, y + 12 * s);
      c.lineTo(x - 34 * s, y + 12 * s);
      c.closePath();
    });
    fillPath(c, col, () => {
      c.moveTo(x + 3 * s, y - 32 * s);
      c.lineTo(x + 28 * s, y + 12 * s);
      c.lineTo(x + 3 * s, y + 12 * s);
      c.closePath();
    });
    fillPath(c, col, () => {
      c.moveTo(x - 40 * s, y + 18 * s);
      c.lineTo(x + 40 * s, y + 18 * s);
      c.quadraticCurveTo(x + 32 * s, y + 38 * s, x + 18 * s, y + 38 * s);
      c.lineTo(x - 22 * s, y + 38 * s);
      c.closePath();
    });
  },
  tower(c, x, y, s, col, cut) {
    c.fillStyle = col;
    c.fillRect(x - 2.5 * s, y - 46 * s, 5 * s, 14 * s);
    c.fillRect(x - 10 * s, y - 34 * s, 20 * s, 20 * s);
    c.fillRect(x - 18 * s, y - 18 * s, 36 * s, 24 * s);
    c.fillRect(x - 28 * s, y + 4 * s, 56 * s, 34 * s);
    c.fillStyle = cut;
    for (const [dx, dy] of [
      [-10, -10],
      [4, -10],
      [-20, 11],
      [-3, 11],
      [14, 11],
      [-20, 24],
      [14, 24],
    ])
      c.fillRect(x + dx * s, y + dy * s, 6 * s, 8 * s);
    c.fillRect(x - 5 * s, y + 24 * s, 10 * s, 14 * s);
  },
  seven(c, x, y, s, col) {
    c.fillStyle = col;
    c.font = `700 ${84 * s}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('7', x, y + 5 * s);
  },
};

/** The icon of each firm, and of its whole industry. */
const FIRM_ICON: Record<string, string> = {
  'Taco Truck': 'taco',
  'Noodle Cart': 'noodles',
  'Bean Bar': 'bean',
  'Espresso Lab': 'cup',
  'Bakery Loft': 'bread',
  'Corner Grocer': 'basket',
  'Farmers Market': 'apple',
  MegaMart: 'cart',
  'Walk-in Clinic': 'cross',
  Pharmacy: 'pill',
  BioLab: 'flask',
  Arcade: 'joystick',
  Cinema: 'clapper',
  'Concert Arena': 'music',
  'App Studio': 'code',
  'Chip Fab': 'chip',
  'Cloud Campus': 'cloud',
  'Watch Atelier': 'watch',
  'Yacht Club': 'yacht',
  'Penthouse Tower': 'tower',
};
export const GROUP_ICON: Record<GroupId, string> = {
  street: 'truck',
  coffee: 'cup',
  fresh: 'apple',
  health: 'cross',
  fun: 'star',
  tech: 'chip',
  luxury: 'gem',
};

export function drawIcon(c: Ctx, name: string, x: number, y: number, s: number, color: string, cut = '#1d2a26') {
  ICONS[name]?.(c, x, y, s, color, cut);
}

/** What stands printed on a space. */
function faceOf(i: number): { paint: Inks; icon: string; name: string; note: string } {
  const sp = SPACES[i];
  const price = `$${sp.price}`;
  switch (sp.kind) {
    case 'property':
      return { paint: GROUP_INKS[sp.group!], icon: FIRM_ICON[sp.name] ?? GROUP_ICON[sp.group!], name: sp.name, note: price };
    case 'network':
      return { paint: STEEL, icon: { 'Freight Rail': 'train', 'Fiber Network': 'fiber', 'Cargo Port': 'ship', 'Air Hub': 'plane' }[sp.name] ?? 'train', name: sp.name, note: price };
    case 'utility':
      return { paint: STEEL, icon: sp.name === 'Power Grid' ? 'bolt' : 'drop', name: sp.name, note: price };
    case 'shock':
      return { paint: RED, icon: 'bolt', name: 'Market Shock', note: 'Draw a card' };
    case 'policy':
      return { paint: PAPER, icon: 'columns', name: 'Policy Desk', note: 'Draw a card' };
    case 'salesTax':
      return { paint: PAPER, icon: 'tag', name: 'Sales Tax', note: 'Pay $100' };
    case 'carbonTax':
      return { paint: PAPER, icon: 'factory', name: 'Carbon Tax', note: '$50 + $10 a plant' };
    case 'start':
      return { paint: inks('#8f6212', '#3a2604'), icon: 'bell', name: 'Opening Bell', note: 'Collect your $200 wage' };
    case 'court':
      return { paint: inks('#41297a', '#170c30'), icon: 'scales', name: 'Antitrust Court', note: 'Just visiting' };
    case 'park':
      return { paint: inks('#235c34', '#0a2212'), icon: 'tree', name: 'Public Park', note: 'Collect the public fund' };
    default:
      return { paint: RED, icon: 'siren', name: 'Regulator Raid', note: 'Go to court' };
  }
}

/** The paint down the sides of a space. */
export const flankOf = (i: number) => faceOf(i).paint.deep;

/** How a colour goes onto the sheet: as itself, or as what it is made of (red: nothing, green: how rough, blue: metal). */
type Sheet = (color: string) => string;
const COLOR: Sheet = (c) => c;
const STUFF: Sheet = (c) => (c === FOIL ? '#004ea8' : c === PAPER.base || c === PAPER.deep ? '#00b400' : c === IVORY || c === INK ? '#008c00' : '#005a00');

let grain: HTMLCanvasElement | null = null;
/** Fine wear for the lacquer: pores, hairlines and slow clouds, grey on clear. */
function wear(): HTMLCanvasElement {
  if (grain) return grain;
  const g = document.createElement('canvas');
  g.width = g.height = 512;
  const c = g.getContext('2d')!;
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 90; k++) {
    const x = r() * 512;
    const y = r() * 512;
    const s = 40 + r() * 90;
    const q = c.createRadialGradient(x, y, 0, x, y, s);
    const dark = r() < 0.5;
    q.addColorStop(0, dark ? 'rgba(0,0,0,0.10)' : 'rgba(255,240,215,0.06)');
    q.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = q;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let k = 0; k < 9000; k++) {
    c.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.05 + r() * 0.12})` : `rgba(255,245,225,${0.03 + r() * 0.07})`;
    c.fillRect(r() * 512, r() * 512, 1 + r(), 1 + r());
  }
  c.lineWidth = 0.7;
  for (let k = 0; k < 46; k++) {
    c.strokeStyle = `rgba(255,245,225,${0.04 + r() * 0.08})`;
    const x = r() * 512;
    const y = r() * 512;
    const a = r() * 6.28;
    const l = 14 + r() * 60;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  return (grain = g);
}

/**
 * From the board centre outward: the dark plot where the building stands, the emblem where the pieces stop, the
 * name, and the price between two fine rules along the outer edge.
 */
function drawTile(c: Ctx, i: number, ink: Sheet) {
  const r = cellOf(i);
  const corner = i % 9 === 0;
  const { paint, icon, name, note } = faceOf(i);
  const W = r.w;
  const H = r.h;
  const mid = W / 2;
  const plotH = corner ? 118 : 104;
  const iconY = corner ? 180 : 156;
  const foil = ink(FOIL);
  const text = ink(paint.pale ? INK : IVORY);
  const line = ink(paint.pale ? '#5c4a26' : FOIL);
  c.save();
  c.translate(r.x, r.y);
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  c.fillStyle = ink(paint.base);
  c.fillRect(0, 0, W, H);
  c.fillStyle = ink(paint.deep);
  c.fillRect(0, 0, W, plotH);
  if (ink === COLOR) {
    // Lacquer pools a little darker toward the edges, and nothing handled stays perfect.
    const q = c.createRadialGradient(mid, H * 0.6, H * 0.2, mid, H * 0.6, H * 0.75);
    q.addColorStop(0, 'rgba(255,235,200,0.07)');
    q.addColorStop(1, 'rgba(0,0,0,0.30)');
    c.fillStyle = q;
    c.fillRect(0, 0, W, H);
    c.drawImage(wear(), (i * 97) % 200, (i * 61) % 140, W, H, 0, 0, W, H);
  }
  // The double line, broken by the rule under the plot.
  const box = (m: number, w: number) => {
    c.lineWidth = w;
    c.strokeRect(m, m, W - m * 2, H - m * 2);
  };
  c.strokeStyle = line;
  box(9, 3.2);
  box(16, 1.3);
  c.fillStyle = line;
  c.fillRect(16, plotH - 1.5, W - 32, 3);
  c.fillRect(16, plotH + 4.5, W - 32, 1.3);

  drawIcon(c, icon, mid, iconY, corner ? 0.86 : 0.80, paint.pale ? ink('#5c1a14') : foil, ink(paint.base));

  // The price between two rules.
  const baseY = H - (corner ? 42 : 46);
  c.fillStyle = paint.pale ? ink('#5c1a14') : foil;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = note.length < 6 ? 52 : 34;
  c.font = `700 ${size}px ${FONT}`;
  while (c.measureText(note).width > W - 50 && size > 14) c.font = `600 ${--size}px ${FONT}`;
  c.fillText(note, mid, baseY + 2);
  c.fillStyle = line;
  c.fillRect(34, baseY - 30, W - 68, 1.6);

  // The name between them.
  const top = iconY + 38;
  c.fillStyle = text;
  title(c, name.toUpperCase(), mid, (top + baseY - 32) / 2, W - 46, baseY - 32 - top, corner ? 46 : 45);
  c.restore();
}

/** The printed board as a picture, for showing a title deed in the interface (see DeedCard). */
let printed: HTMLCanvasElement | null = null;

/** Copies one square's artwork into a canvas of the page. False while the board is not printed yet. */
export function paintDeed(to: HTMLCanvasElement, space: number): boolean {
  const c = to.getContext('2d');
  if (!printed || !c) return false;
  const k = printed.width / ATLAS;
  const cell = cellOf(space);
  to.width = Math.round(cell.w * k);
  to.height = Math.round(cell.h * k);
  c.drawImage(printed, cell.x * k, cell.y * k, cell.w * k, cell.h * k, 0, 0, to.width, to.height);
  return true;
}

function sheet(scale: number, ink: Sheet): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.fillStyle = ink(INK);
  c.fillRect(0, 0, ATLAS, ATLAS);
  for (let i = 0; i < 36; i++) drawTile(c, i, ink);
  return canvas;
}

function asTexture(canvas: HTMLCanvasElement, color: boolean): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  if (color) tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

/** The print, and in `userData.stuff` what it is made of (roughness in green, metal in blue). */
export function buildAtlas(scale = 1): CanvasTexture {
  printed = sheet(scale, COLOR);
  const tex = asTexture(printed, true);
  // The names are read at a slant: where the small print is all there is, this one is still filtered for it (see plain.ts).
  if (scale === 1) tex.anisotropy = 16;
  const stuff = asTexture(sheet(1, STUFF), false);
  tex.userData.stuff = stuff;
  tex.addEventListener('dispose', () => stuff.dispose());
  return tex;
}
