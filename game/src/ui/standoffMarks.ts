import type { Mark } from '../engine/standoffGames';

// The little pictures on the standoff cards, on a grid of 24 by 24. The page draws them as SVG and the cards on the
// table draw the same lines on a canvas (three/StandoffCards.tsx).

export interface Stroke {
  d: string;
  /** Width of the line; a filled shape when there is none. */
  line?: number;
}

const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** A gaming chip from above: a rim, six notches and the ring in the middle. */
function chip(x: number, y: number, r: number): Stroke[] {
  const notches = Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2 + 0.26;
    const at = (f: number) => `${(x + Math.cos(a) * r * f).toFixed(2)} ${(y + Math.sin(a) * r * f).toFixed(2)}`;
    return `M${at(0.72)}L${at(0.96)}`;
  }).join('');
  return [
    { d: ring(x, y, r), line: r * 0.17 },
    { d: notches, line: r * 0.38 },
    { d: ring(x, y, r * 0.4) },
  ];
}

export const MARKS: Record<Mark, Stroke[]> = {
  coin: chip(12, 12, 7),
  coins: [...chip(7, 15.4, 5.6), ...chip(17, 8.6, 5.6)],
  heap: [...chip(12, 6.4, 5.2), ...chip(6, 17, 5.2), ...chip(18, 17, 5.2)],
  purse: [{ d: 'M8.2 9h7.6c3.6 3 5 5.9 4.4 9.2c-.4 2-1.8 2.8-3.6 2.8H7.4c-1.8 0-3.2-.8-3.6-2.8C3.2 14.9 4.6 12 8.2 9z' }, { d: 'M7.6 3.2c1.5 1 2.9 1 4.4 0c1.5 1 2.9 1 4.4 0l-1.8 4.6H9.4z' }],
  bowl: [{ d: 'M2.5 12.5h19c0 4.6-3.6 8-7.5 8.5h-4c-3.9-.5-7.5-3.9-7.5-8.5z' }, { d: ring(12, 6, 3.4) }],
  number: [],
  glass: [{ d: 'M3.5 4h17L12 13.5z' }, { d: 'M12 12.5V20M7.5 20.5h9', line: 1.9 }, { d: 'M14.5 9.5L19 2', line: 1.4 }],
  terrace: [{ d: 'M15.5 2.5a6 6 0 1 0 5.5 8.5a5 5 0 0 1-5.5-8.5z' }, { d: 'M2 15h20M4.5 15v6.5M9.5 15v6.5M14.5 15v6.5M19.5 15v6.5', line: 1.9 }, { d: 'M5 5v3M3.5 6.5h3', line: 1.4 }],
  cellar: [{ d: 'M7 3h10c2.6 5.6 2.6 12.4 0 18H7C4.4 15.4 4.4 8.6 7 3z', line: 1.9 }, { d: 'M5.3 8.5h13.4M5.3 15.5h13.4', line: 1.9 }, { d: ring(12, 12, 1.7) }],
  note: [{ d: 'M9.2 17.5v-13l10-2v13', line: 2 }, { d: ring(6.6, 17.5, 2.8) }, { d: ring(16.6, 15.5, 2.8) }],
  shades: [{ d: 'M2 8.5h20', line: 1.9 }, { d: 'M2.5 9H11v2.5a4.25 4.25 0 0 1-8.5 0z' }, { d: 'M13 9h8.5v2.5a4.25 4.25 0 0 1-8.5 0z' }],
  pen: [{ d: 'M14.8 2.8l6.4 6.4l-9.6 7.2l-6 1.2l1.2-6z' }, { d: 'M2.5 21.2c3-2.6 4.6 1 7.4-.4s4-1.2 6.6.2', line: 1.7 }],
  umbrella: [{ d: 'M2.5 12.5a9.5 9.5 0 0 1 19 0c-1.6-1.4-3.2-1.4-4.75 0c-1.6-1.4-3.2-1.4-4.75 0c-1.6-1.4-3.2-1.4-4.75 0c-1.6-1.4-3.2-1.4-4.75 0z' }, { d: 'M12 12v7a2.2 2.2 0 0 1-4.4 0', line: 1.9 }],
  hand: [{ d: 'M8 12.5v-7M11.2 11.5v-8M14.4 11.5V4.3M17.6 13V7', line: 2.5 }, { d: 'M6.75 12h12.1v3.5c0 3.6-2 6-5.3 6c-3 0-4.2-1-5.8-3.3L3.95 13c1-1.2 2.2-1 3.3.4z' }],
};
