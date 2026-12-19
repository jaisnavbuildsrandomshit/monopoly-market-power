import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { GROUPS, SPACES } from '../engine/board';
import type { GroupId } from '../engine/types';

// One 2048² canvas holds the face of every tile. Cells are drawn with "up" toward the board centre.

export const ATLAS = 2048;
const CW = 256; // regular cell width (tile along-edge)
const CH = 363; // regular cell height (tile depth), 2.4 : 3.4
const CC = 363; // corner cell
const INK = '#1d2a26';
const PAPER_B = '#cfcbc3';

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

/** A cell reads, from the board centre outward: the lot, the curb, the sidewalk, then the printed sign. */
const LOT = 120; // px from the inner edge (1.12 units)
const WALK = 100; // sidewalk depth (0.94 units)

function noiseFill(c: Ctx, r: Cell, base: string, specks: string[], count: number, size = 1.6) {
  c.fillStyle = base;
  c.fillRect(r.x, r.y, r.w, r.h);
  for (let n = 0; n < count; n++) {
    c.fillStyle = specks[n % specks.length];
    c.globalAlpha = 0.18 + Math.random() * 0.25;
    const s = size * (0.6 + Math.random());
    c.fillRect(r.x + Math.random() * r.w, r.y + Math.random() * r.h, s, s);
  }
  c.globalAlpha = 1;
}

/** Grass with a gravel margin: an empty plot. */
function lot(c: Ctx, r: Cell) {
  noiseFill(c, r, '#b9b2a2', ['#8f8878', '#d8d2c4', '#a49c8a'], 900, 2.2);
  const g: Cell = { x: r.x + 12, y: r.y + 12, w: r.w - 24, h: r.h - 20 };
  noiseFill(c, g, '#6fa84e', ['#5b9440', '#86bd60', '#4f8a38', '#9ccc72'], 1500, 2.4);
}

/** Paved plaza for landmarks. */
function plaza(c: Ctx, r: Cell, tone = '#d2cec6') {
  c.fillStyle = tone;
  c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = 'rgba(120,112,100,0.35)';
  c.lineWidth = 1.5;
  for (let y = r.y + 26; y < r.y + r.h; y += 26) {
    c.beginPath();
    c.moveTo(r.x, y);
    c.lineTo(r.x + r.w, y);
    c.stroke();
  }
  for (let x = r.x + 26; x < r.x + r.w; x += 26) {
    c.beginPath();
    c.moveTo(x, r.y);
    c.lineTo(x, r.y + r.h);
    c.stroke();
  }
}

/** Sidewalk pavers in a running bond, with a curb toward the lot. */
function sidewalk(c: Ctx, r: Cell) {
  noiseFill(c, r, '#dedbd4', ['#c4c0b7', '#ebe8e2'], 500, 1.6);
  c.strokeStyle = 'rgba(140,132,120,0.45)';
  c.lineWidth = 1.4;
  const rows = Math.round(r.h / 24);
  for (let k = 0; k <= rows; k++) {
    const y = r.y + (k * r.h) / rows;
    c.beginPath();
    c.moveTo(r.x, y);
    c.lineTo(r.x + r.w, y);
    c.stroke();
    for (let x = r.x + (k % 2 ? 18 : 0); x < r.x + r.w; x += 36) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y + r.h / rows);
      c.stroke();
    }
  }
  // The curb: a lit top edge and a shadowed face.
  c.fillStyle = '#f2f0ea';
  c.fillRect(r.x, r.y, r.w, 5);
  c.fillStyle = 'rgba(60,55,48,0.45)';
  c.fillRect(r.x, r.y + 5, r.w, 3);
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

/** The printed sign on the outer band: an optional colour header, the name, and a price or note. */
function sign(c: Ctx, r: Cell, name: string, note: string, color?: string) {
  const x = r.x + 9;
  const y = r.y + 7;
  const w = r.w - 18;
  const h = r.h - 15;
  c.fillStyle = 'rgba(40,36,30,0.25)';
  c.fillRect(x + 2, y + 3, w, h);
  c.fillStyle = '#fbfaf5';
  c.fillRect(x, y, w, h);
  let top = y + 10;
  if (color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, 15);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillRect(x, y, w, 3);
    top = y + 22;
  }
  c.strokeStyle = '#2a2f31';
  c.lineWidth = 2;
  c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  const maxW = w - 18;
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = 36;
  c.font = `700 ${size}px ${DISPLAY}`;
  let lines = wrap(c, name, maxW);
  while ((lines.length > 2 || lines.some((l) => c.measureText(l).width > maxW)) && size > 15) {
    size -= 1;
    c.font = `700 ${size}px ${DISPLAY}`;
    lines = wrap(c, name, maxW);
  }
  const noteY = y + h - 19;
  const nameMid = (top + noteY - 14) / 2;
  lines.forEach((l, k) => c.fillText(l, r.x + r.w / 2, nameMid + (k - (lines.length - 1) / 2) * size * 1.02));
  c.font = `800 ${note.length > 9 ? 19 : 28}px ${FONT}`;
  c.fillStyle = '#3d4446';
  c.fillText(note, r.x + r.w / 2, noteY);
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

export function drawIcon(c: Ctx, name: string, x: number, y: number, s: number, color: string) {
  ICONS[name]?.(c, x, y, s, color);
}

function drawTile(c: Ctx, i: number) {
  const sp = SPACES[i];
  const r = cellOf(i);
  const corner = i % 9 === 0;
  // Corners have a deeper landmark plaza and a shorter walk; regular tiles follow LOT and WALK.
  const lotH = corner ? 168 : LOT;
  const walkH = corner ? 92 : WALK;
  const lotCell: Cell = { x: r.x, y: r.y, w: r.w, h: lotH };
  const walkCell: Cell = { x: r.x, y: r.y + lotH, w: r.w, h: walkH };
  const signCell: Cell = { x: r.x, y: r.y + lotH + walkH, w: r.w, h: r.h - lotH - walkH };
  c.fillStyle = '#cfcbc3';
  c.fillRect(r.x, r.y, r.w, r.h);

  if (sp.kind === 'property') {
    lot(c, lotCell);
    // The industry's colour as a painted strip along the back of the lot.
    c.fillStyle = GROUPS[sp.group!].color;
    c.fillRect(r.x, r.y, r.w, 9);
  } else if (sp.kind === 'park') {
    lot(c, lotCell);
  } else {
    plaza(c, lotCell, sp.kind === 'shock' ? '#d9c9bf' : sp.kind === 'policy' ? '#c9d0dc' : '#d2cec6');
  }
  sidewalk(c, walkCell);

  if (sp.kind === 'property') sign(c, signCell, sp.name, `$${sp.price}`, GROUPS[sp.group!].color);
  else if (sp.kind === 'network') sign(c, signCell, sp.name, `$${sp.price}`, '#58636e');
  else if (sp.kind === 'utility') sign(c, signCell, sp.name, `$${sp.price}`, sp.name === 'Power Grid' ? '#e9a91f' : '#2f8fe0');
  else if (sp.kind === 'shock') sign(c, signCell, 'Market Shock', 'Draw a card', '#e2513a');
  else if (sp.kind === 'policy') sign(c, signCell, 'Policy Desk', 'Draw a card', '#3157c9');
  else if (sp.kind === 'salesTax') sign(c, signCell, 'Sales Tax', 'Pay $100');
  else if (sp.kind === 'carbonTax') sign(c, signCell, 'Carbon Tax', '$50 + $10 per plant');
  else if (sp.kind === 'start') sign(c, signCell, 'Opening Bell', 'Collect $200 wage', '#d29a14');
  else if (sp.kind === 'court') sign(c, signCell, 'Antitrust Court', 'Just visiting', '#5a4a9a');
  else if (sp.kind === 'park') sign(c, signCell, 'Public Park', 'Collect the Public Fund', '#3e9a3a');
  else if (sp.kind === 'raid') sign(c, signCell, 'Regulator Raid', 'Go to court', '#d8432c');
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
