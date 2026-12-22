import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';

// One 2048² canvas holds the face of every tile: enamel in the colour of its industry, laid between gold
// lines, with a bold icon, the name and the price. Cells are drawn with "up" toward the board centre.

export const ATLAS = 2048;
const CW = 256; // regular cell width (tile along-edge)
const CH = 363; // regular cell height (tile depth), 2.4 : 3.4
const CC = 363; // corner cell
const IVORY = '#fff3d6';
const GOLD = '#e3b65a';
const NIGHT = '#170f14';

/**
 * A second canvas carries roughness (green) and metalness (blue) for the same cells: the gold lines are
 * real metal under the lamps, the enamel has a glassy sheen and the price plates a softer one.
 */
let orm: Ctx | null = null;
const ORM_ENAMEL = 'rgb(0,128,0)';
const ORM_PLATE = 'rgb(0,165,0)';
const ORM_GOLD = 'rgb(0,72,235)';
const ormRect = (fill: string, x: number, y: number, w: number, h: number) => {
  if (!orm) return;
  orm.fillStyle = fill;
  orm.fillRect(x, y, w, h);
};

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

const FONT = '"Inter Variable", "Inter", system-ui, sans-serif';
const DISPLAY = '"Bricolage Grotesque", "Inter Variable", system-ui, sans-serif';

/** How a tile is enamelled: the field, its shadowed end under the building, the lettering and the price plate. */
interface Enamel {
  base: string;
  deep: string;
  ink: string;
  plate: string;
  plateInk: string;
}
const enamel = (base: string, deep: string, ink = IVORY, plate = IVORY, plateInk = NIGHT): Enamel => ({ base, deep, ink, plate, plateInk });

/** Deeper than the printed industry colours, and further apart: warm lamps pull oranges, browns and golds together. */
export const GROUP_ENAMEL: Record<GroupId, Enamel> = {
  street: enamel('#e2571a', '#8a2a0a'),
  coffee: enamel('#7b4526', '#3a1c0f'),
  fresh: enamel('#4c9f2c', '#1d5214'),
  health: enamel('#109a9a', '#074a50'),
  fun: enamel('#d42c86', '#74104a'),
  tech: enamel('#2b5cec', '#122a7c'),
  luxury: enamel('#221c2a', '#0d0a12', '#ffd672', '#e9bd5c', '#1a1010'),
};
const STEEL = enamel('#3a4657', '#171e28', '#eef4ff', '#d5deea', '#141a22');
const RED = enamel('#c01a30', '#5e0816');
const PAPER = enamel('#ead9b4', '#8d7647', '#1d2c63', '#1d2c63', '#fff3d6');

const line = (c: Ctx, x: number, y: number, w: number, h: number, width: number) => {
  c.strokeStyle = GOLD;
  c.lineWidth = width;
  c.strokeRect(x, y, w, h);
  if (!orm) return;
  orm.strokeStyle = ORM_GOLD;
  orm.lineWidth = width + 0.6;
  orm.strokeRect(x, y, w, h);
};
const bar = (c: Ctx, x: number, y: number, w: number, h: number) => {
  c.fillStyle = GOLD;
  c.fillRect(x, y, w, h);
  ormRect(ORM_GOLD, x, y, w, h);
};

/** Rays fanning out from a point, clipped to the cell: the engraving under the enamel. */
function rays(c: Ctx, r: Cell, cx: number, cy: number, n: number, color: string) {
  c.save();
  c.beginPath();
  c.rect(r.x, r.y, r.w, r.h);
  c.clip();
  c.fillStyle = color;
  const R = r.h * 1.4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = a + Math.PI / n;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    c.lineTo(cx + Math.cos(b) * R, cy + Math.sin(b) * R);
    c.fill();
  }
  c.restore();
}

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
function lettering(c: Ctx, text: string, x: number, y: number, maxW: number, maxH: number, size: number, color: string, shadow: string) {
  let lines: string[];
  for (; ; size -= 1) {
    c.font = `800 ${size}px ${DISPLAY}`;
    lines = wrap(c, text, maxW);
    const fits = lines.length <= 2 && lines.length * size * 0.98 <= maxH && lines.every((l) => c.measureText(l).width <= maxW);
    if (fits || size < 16) break;
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((l, k) => {
    const at = y + (k - (lines.length - 1) / 2) * size * 0.98;
    c.fillStyle = shadow;
    c.fillText(l, x, at + 3);
    c.fillStyle = color;
    c.fillText(l, x, at);
  });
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
    const boxes = ['#e9893a', '#4f7cff', '#7cc74a', '#e24fa0'];
    boxes.forEach((b, k) => {
      c.fillStyle = b;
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
    c.font = `800 ${30 * s}px ${FONT}`;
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
    c.font = `800 ${20 * s}px ${FONT}`;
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
    c.font = `800 ${88 * s}px ${DISPLAY}`;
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
function faceOf(i: number): { paint: Enamel; icon: string; name: string; note: string; tint?: string } {
  const sp = SPACES[i];
  const price = `$${sp.price}`;
  switch (sp.kind) {
    case 'property':
      return { paint: GROUP_ENAMEL[sp.group!], icon: FIRM_ICON[sp.name] ?? GROUP_ICON[sp.group!], name: sp.name, note: price };
    case 'network':
      return { paint: STEEL, icon: { 'Freight Rail': 'train', 'Fiber Network': 'fiber', 'Cargo Port': 'ship', 'Air Hub': 'plane' }[sp.name] ?? 'train', name: sp.name, note: price };
    case 'utility':
      return sp.name === 'Power Grid' ? { paint: STEEL, icon: 'bolt', name: sp.name, note: price, tint: '#ffd23f' } : { paint: STEEL, icon: 'drop', name: sp.name, note: price, tint: '#63c5ff' };
    case 'shock':
      return { paint: RED, icon: 'chart', name: 'Market Shock', note: 'Draw a card' };
    case 'policy':
      return { paint: PAPER, icon: 'columns', name: 'Policy Desk', note: 'Draw a card' };
    case 'salesTax':
      return { paint: PAPER, icon: 'tag', name: 'Sales Tax', note: 'Pay $100', tint: '#b3162c' };
    case 'carbonTax':
      return { paint: PAPER, icon: 'factory', name: 'Carbon Tax', note: '$50 + $10 a plant', tint: '#b3162c' };
    case 'start':
      return { paint: enamel('#e8aa2a', '#8a5410', '#2a1408', '#2a1408', '#ffe7a8'), icon: 'bell', name: 'Opening Bell', note: 'Collect your $200 wage' };
    case 'court':
      return { paint: enamel('#4a2f8f', '#1d1140'), icon: 'scales', name: 'Antitrust Court', note: 'Just visiting' };
    case 'park':
      return { paint: enamel('#2f8a3a', '#0f3f1c'), icon: 'tree', name: 'Public Park', note: 'Collect the Public Fund' };
    default:
      return { paint: RED, icon: 'siren', name: 'Regulator Raid', note: 'Go to court' };
  }
}

/**
 * From the board centre outward: the shadowed plot where the building stands, the open middle where the
 * tokens stop (with the icon), the name, and the price on its plate.
 */
function drawTile(c: Ctx, i: number) {
  const r = cellOf(i);
  const corner = i % 9 === 0;
  const { paint, icon, name, note, tint } = faceOf(i);
  const mid = r.x + r.w / 2;
  const plotH = corner ? 158 : 118;
  const plateH = corner ? 44 : 50;
  const iconY = r.y + (corner ? 196 : 166);

  const g = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, paint.deep);
  g.addColorStop(plotH / r.h, paint.deep);
  g.addColorStop(Math.min(1, plotH / r.h + 0.16), paint.base);
  g.addColorStop(1, paint.base);
  c.fillStyle = g;
  c.fillRect(r.x, r.y, r.w, r.h);
  ormRect(ORM_ENAMEL, r.x, r.y, r.w, r.h);
  // The engraving under the enamel, and a glow behind the icon.
  rays(c, r, mid, iconY, corner ? 28 : 20, 'rgba(255,255,255,0.055)');
  const halo = c.createRadialGradient(mid, iconY, 6, mid, iconY, corner ? 130 : 105);
  halo.addColorStop(0, 'rgba(255,255,255,0.2)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = halo;
  c.fillRect(r.x, r.y, r.w, r.h);

  // Gold lines: a double frame, and the kerb of the plot.
  line(c, r.x + 8, r.y + 8, r.w - 16, r.h - 16, 5);
  line(c, r.x + 16, r.y + 16, r.w - 32, r.h - 32, 1.6);
  bar(c, r.x + 16, r.y + plotH, r.w - 32, 3.5);

  // The icon, with a drop shadow so it lifts off the enamel.
  const s = corner ? 1.05 : 1.16;
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 8;
  c.shadowOffsetY = 4;
  drawIcon(c, icon, mid, iconY, s, tint ?? paint.ink, paint.base);
  c.restore();

  // The name.
  const top = iconY + (corner ? 46 : 47);
  const plateY = r.y + r.h - 20 - plateH;
  const dark = paint.ink !== IVORY && paint !== STEEL && paint !== GROUP_ENAMEL.luxury;
  lettering(c, name, mid, (top + plateY) / 2 - 3, r.w - 38, plateY - top - 5, corner ? 48 : 47, paint.ink, dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.55)');

  // The price plate.
  c.fillStyle = paint.plate;
  c.fillRect(r.x + 18, plateY, r.w - 36, plateH);
  ormRect(ORM_PLATE, r.x + 18, plateY, r.w - 36, plateH);
  bar(c, r.x + 18, plateY - 3, r.w - 36, 3);
  c.fillStyle = paint.plateInk;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = note.startsWith('$') && note.length < 6 ? 45 : 33;
  c.font = `800 ${size}px ${FONT}`;
  while (c.measureText(note).width > r.w - 52 && size > 14) c.font = `800 ${--size}px ${FONT}`;
  c.fillText(note, mid, plateY + plateH / 2 + 2);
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

export function buildAtlas(scale = 1): CanvasTexture {
  const canvas = document.createElement('canvas');
  printed = canvas;
  canvas.width = ATLAS * scale;
  canvas.height = ATLAS * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.fillStyle = NIGHT;
  c.fillRect(0, 0, ATLAS, ATLAS);
  // The roughness and metalness canvas, at half the resolution (sheen does not need the fine print).
  const ormCanvas = document.createElement('canvas');
  ormCanvas.width = ATLAS * scale * 0.5;
  ormCanvas.height = ATLAS * scale * 0.5;
  orm = ormCanvas.getContext('2d')!;
  orm.scale(scale * 0.5, scale * 0.5);
  orm.fillStyle = ORM_ENAMEL;
  orm.fillRect(0, 0, ATLAS, ATLAS);
  for (let i = 0; i < 36; i++) drawTile(c, i);
  orm = null;
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  const ormTex = new CanvasTexture(ormCanvas);
  ormTex.anisotropy = 8;
  tex.userData.orm = ormTex;
  return tex;
}
