import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { GROUPS, SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';

// One 2048² canvas holds the face of every tile. Cells are drawn with "up" toward the board centre.

export const ATLAS = 2048;
const CW = 256; // regular cell width (tile along-edge)
const CH = 363; // regular cell height (tile depth), 2.4 : 3.4
const CC = 363; // corner cell
const INK = '#2a1a14';
const PAPER_A = '#fff7e2';
const PAPER_B = '#ffeec4';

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

const FONT = '"Fredoka", "Inter Variable", system-ui, sans-serif';
const DISPLAY = '"Lilita One", "Fredoka", system-ui, sans-serif';

function paper(c: Ctx, r: Cell) {
  const g = c.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  g.addColorStop(0, PAPER_A);
  g.addColorStop(1, PAPER_B);
  c.fillStyle = g;
  c.fillRect(r.x, r.y, r.w, r.h);
  // Fine grain so the enamel does not look flat up close.
  c.save();
  c.globalAlpha = 0.05;
  for (let n = 0; n < 220; n++) {
    c.fillStyle = n % 2 ? '#000' : '#7a5a2a';
    c.fillRect(r.x + Math.random() * r.w, r.y + Math.random() * r.h, 1.4, 1.4);
  }
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.strokeRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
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

function title(c: Ctx, text: string, cx: number, y: number, maxW: number, size = 30) {
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let s = size + 4;
  c.font = `400 ${s}px ${DISPLAY}`;
  let lines = wrap(c, text, maxW);
  while ((lines.length > 2 || lines.some((l) => c.measureText(l).width > maxW)) && s > 18) {
    s -= 2;
    c.font = `400 ${s}px ${DISPLAY}`;
    lines = wrap(c, text, maxW);
  }
  lines.forEach((l, k) => c.fillText(l, cx, y + (k - (lines.length - 1) / 2) * s * 1.12));
}

function small(c: Ctx, text: string, cx: number, y: number, maxW: number, size = 20, color = '#4a564f') {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `600 ${size}px ${FONT}`;
  const lines = wrap(c, text, maxW);
  lines.forEach((l, k) => c.fillText(l, cx, y + (k - (lines.length - 1) / 2) * size * 1.2));
}

function price(c: Ctx, text: string, cx: number, y: number) {
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `400 40px ${DISPLAY}`;
  c.fillText(text, cx, y);
}

// ---------------------------------------------------------------------------
// Icons: simple confident vector shapes, drawn around (x, y) at scale s (≈ 1 → 80 px).
// ---------------------------------------------------------------------------

type Icon = (c: Ctx, x: number, y: number, s: number, color: string) => void;

const fillPath = (c: Ctx, color: string, draw: () => void) => {
  c.beginPath();
  draw();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.stroke();
};

const ICONS: Record<string, Icon> = {
  truck(c, x, y, s, col) {
    c.fillStyle = col;
    c.fillRect(x - 38 * s, y - 20 * s, 52 * s, 34 * s);
    c.fillRect(x + 14 * s, y - 6 * s, 22 * s, 20 * s);
    c.fillStyle = '#1d2a26';
    for (const dx of [-24, 22]) fillPath(c, '#1d2a26', () => c.arc(x + dx * s, y + 18 * s, 8 * s, 0, Math.PI * 2));
    c.fillStyle = '#fff';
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
    c.strokeStyle = '#8a6a4a';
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
    fillPath(c, '#3f7a2a', () => c.ellipse(x + 10 * s, y - 26 * s, 12 * s, 6 * s, -0.5, 0, Math.PI * 2));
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
  chip(c, x, y, s, col) {
    c.fillStyle = col;
    c.fillRect(x - 22 * s, y - 22 * s, 44 * s, 44 * s);
    c.fillStyle = '#dfe6ff';
    c.fillRect(x - 10 * s, y - 10 * s, 20 * s, 20 * s);
    c.fillStyle = col;
    for (let k = -2; k <= 2; k++) {
      c.fillRect(x + k * 8 * s - 2 * s, y - 32 * s, 4 * s, 10 * s);
      c.fillRect(x + k * 8 * s - 2 * s, y + 22 * s, 4 * s, 10 * s);
      c.fillRect(x - 32 * s, y + k * 8 * s - 2 * s, 10 * s, 4 * s);
      c.fillRect(x + 22 * s, y + k * 8 * s - 2 * s, 10 * s, 4 * s);
    }
  },
  gem(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 30 * s, y - 10 * s);
      c.lineTo(x - 16 * s, y - 26 * s);
      c.lineTo(x + 16 * s, y - 26 * s);
      c.lineTo(x + 30 * s, y - 10 * s);
      c.lineTo(x, y + 28 * s);
      c.closePath();
    });
    c.strokeStyle = 'rgba(255,255,255,0.7)';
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
  train(c, x, y, s, col) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x - 26 * s, y - 30 * s, 52 * s, 50 * s, 10 * s);
    c.fill();
    c.fillStyle = '#e8eef5';
    c.fillRect(x - 18 * s, y - 22 * s, 36 * s, 16 * s);
    fillPath(c, '#1d2a26', () => c.arc(x - 12 * s, y + 8 * s, 5 * s, 0, Math.PI * 2));
    fillPath(c, '#1d2a26', () => c.arc(x + 12 * s, y + 8 * s, 5 * s, 0, Math.PI * 2));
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
  tag(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 30 * s, y - 24 * s);
      c.lineTo(x + 12 * s, y - 24 * s);
      c.lineTo(x + 34 * s, y);
      c.lineTo(x + 12 * s, y + 24 * s);
      c.lineTo(x - 30 * s, y + 24 * s);
      c.closePath();
    });
    c.fillStyle = '#fff';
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
    c.fillStyle = 'rgba(90,100,110,0.55)';
    for (const [dx, dy, r] of [
      [16, -40, 9],
      [24, -52, 12],
      [36, -64, 15],
    ]) {
      c.beginPath();
      c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      c.fill();
    }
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
    c.fillStyle = '#7a5532';
    c.fillRect(x - 5 * s, y + 6 * s, 10 * s, 32 * s);
    fillPath(c, col, () => {
      c.arc(x, y - 18 * s, 24 * s, 0, Math.PI * 2);
      c.arc(x - 20 * s, y, 18 * s, 0, Math.PI * 2);
      c.arc(x + 20 * s, y, 18 * s, 0, Math.PI * 2);
    });
  },
  siren(c, x, y, s, col) {
    fillPath(c, col, () => {
      c.moveTo(x - 26 * s, y + 20 * s);
      c.lineTo(x - 24 * s, y - 10 * s);
      c.arc(x, y - 10 * s, 24 * s, Math.PI, 0);
      c.lineTo(x + 26 * s, y + 20 * s);
      c.closePath();
    });
    c.fillStyle = '#1d2a26';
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

const NETWORK_ICON: Record<string, string> = {
  'Freight Rail': 'train',
  'Fiber Network': 'fiber',
  'Cargo Port': 'ship',
  'Air Hub': 'plane',
};

export function drawIcon(c: Ctx, name: string, x: number, y: number, s: number, color: string) {
  ICONS[name]?.(c, x, y, s, color);
}

function drawTile(c: Ctx, i: number) {
  const sp = SPACES[i];
  const r = cellOf(i);
  const cx = r.x + r.w / 2;
  paper(c, r);
  const pad = 22;
  const maxW = r.w - pad * 2;

  if (sp.kind === 'property') {
    const g = GROUPS[sp.group!];
    const band = c.createLinearGradient(r.x, r.y, r.x, r.y + 78);
    band.addColorStop(0, g.color);
    band.addColorStop(1, shade(g.color, -0.18));
    c.fillStyle = band;
    c.fillRect(r.x + 8, r.y + 8, r.w - 16, 78);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(r.x + 14, r.y + 14, r.w - 28, 12);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(r.x + 8, r.y + 86);
    c.lineTo(r.x + r.w - 8, r.y + 86);
    c.stroke();
    title(c, sp.name, cx, r.y + 140, maxW);
    drawIcon(c, GROUP_ICON[sp.group!], cx, r.y + 228, 0.72, shade(g.color, -0.25));
    price(c, `$${sp.price}`, cx, r.y + r.h - 46);
    return;
  }
  if (sp.kind === 'network') {
    title(c, sp.name, cx, r.y + 66, maxW);
    drawIcon(c, NETWORK_ICON[sp.name], cx, r.y + 172, 1, '#4a5868');
    small(c, 'Network', cx, r.y + 248, maxW, 20);
    price(c, `$${sp.price}`, cx, r.y + r.h - 46);
    return;
  }
  if (sp.kind === 'utility') {
    const power = sp.name === 'Power Grid';
    title(c, sp.name, cx, r.y + 66, maxW);
    drawIcon(c, power ? 'bolt' : 'drop', cx, r.y + 172, 1, power ? '#e9a91f' : '#2f8fe0');
    small(c, 'Utility', cx, r.y + 248, maxW, 20);
    price(c, `$${sp.price}`, cx, r.y + r.h - 46);
    return;
  }
  if (sp.kind === 'shock') {
    c.fillStyle = '#ffe2d6';
    c.fillRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
    title(c, 'Market Shock', cx, r.y + 70, maxW, 30);
    drawIcon(c, 'chart', cx, r.y + 182, 1.25, '#e2513a');
    small(c, 'Supply and demand move', cx, r.y + 290, maxW, 19);
    return;
  }
  if (sp.kind === 'policy') {
    c.fillStyle = '#dde8ff';
    c.fillRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
    title(c, 'Policy Desk', cx, r.y + 70, maxW, 30);
    drawIcon(c, 'columns', cx, r.y + 182, 1.2, '#3157c9');
    small(c, 'The government acts', cx, r.y + 290, maxW, 19);
    return;
  }
  if (sp.kind === 'salesTax') {
    title(c, 'Sales Tax', cx, r.y + 66, maxW);
    drawIcon(c, 'tag', cx, r.y + 172, 1.1, '#c1462f');
    price(c, 'Pay $100', cx, r.y + r.h - 50);
    return;
  }
  if (sp.kind === 'carbonTax') {
    title(c, 'Carbon Tax', cx, r.y + 66, maxW);
    drawIcon(c, 'factory', cx, r.y + 182, 1.05, '#5b6b63');
    small(c, '$50 + $10 per plant', cx, r.y + r.h - 50, maxW, 22, INK);
    return;
  }
  // Corners
  const corner = (bg: string, name: string, icon: string, iconColor: string, note: string) => {
    c.fillStyle = bg;
    c.fillRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
    title(c, name, cx, r.y + 62, r.w - 40, 34);
    drawIcon(c, icon, cx, r.y + 178, 1.35, iconColor);
    small(c, note, cx, r.y + r.h - 62, r.w - 50, 22, INK);
  };
  if (sp.kind === 'start') corner('#fff1c9', 'Opening Bell', 'bell', '#d29a14', 'Collect your $200 wage and payday profits');
  else if (sp.kind === 'court') corner('#e6e1f5', 'Antitrust Court', 'scales', '#5a4a9a', 'Under review, or just observing');
  else if (sp.kind === 'park') corner('#dcf1d4', 'Public Park', 'tree', '#3e9a3a', 'The Public Fund is shared by all');
  else if (sp.kind === 'raid') corner('#ffd9d2', 'Regulator Raid', 'siren', '#d8432c', 'Go to Antitrust Court');
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function buildAtlas(scale = 1): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS * scale;
  canvas.height = ATLAS * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.fillStyle = PAPER_B;
  c.fillRect(0, 0, ATLAS, ATLAS);
  for (let i = 0; i < 36; i++) drawTile(c, i);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}
