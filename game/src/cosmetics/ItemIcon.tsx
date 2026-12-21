import type { ReactNode } from 'react';
import { DICE, FINISHES, HAIR_COLORS, SKIN_TONES } from './types';

// Small drawn icons for every wardrobe item: one line style (dark outline, flat fills), 48 by 48.

const O = '#2a1408';
const G = '#e0b13c';
const sw = { stroke: O, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const HAT: Record<string, ReactNode> = {
  fedora: (<><path d="M6 33c8 5 28 5 36 0-2-3-6-4-6-4l-2-12c-4-3-16-3-20 0l-2 12s-4 1-6 4z" fill="#6b5a4a" /><path d="M13 27c7 3 15 3 22 0" fill="none" stroke="#c0392b" strokeWidth="4" /></>),
  crown: (<path d="M8 35l-2-18 11 9 7-13 7 13 11-9-2 18z" fill={G} />),
  cowboy: (<><path d="M4 28c4 7 36 7 40 0-4 2-8-1-9-4-2-4-1-12-3-12-2 2-5 1-6 0-2 1-4 2-6 0-2 0-1 8-3 12-1 3-5 6-9 4z" fill="#a8743c" /><path d="M14 27c6 2 14 2 20 0" fill="none" stroke="#5c3a1a" strokeWidth="3" /></>),
  party: (<><path d="M24 7l11 28H13z" fill="#ff5fa2" /><path d="M18 24l14-4M15 32l19-5" stroke="#fff3c0" strokeWidth="3" fill="none" /><circle cx="24" cy="7" r="3" fill="#4cc3ff" /></>),
  beanie: (<><path d="M9 32c0-14 6-20 15-20s15 6 15 20z" fill="#3a8fd9" /><path d="M9 32h30v6H9z" fill="#2a6aa8" /><circle cx="24" cy="10" r="4" fill="#f4ead6" /></>),
  halo: (<><ellipse cx="24" cy="18" rx="15" ry="5" fill="none" stroke={G} strokeWidth="5" /><ellipse cx="24" cy="18" rx="15" ry="5" fill="none" stroke={O} strokeWidth="1.2" /></>),
  horns: (<><path d="M10 36C4 28 5 16 12 9c0 8 4 13 10 16z" fill="#d0342a" /><path d="M38 36c6-8 5-20-2-27 0 8-4 13-10 16z" fill="#d0342a" /></>),
  chef: (<><path d="M12 38V26c-7-2-7-14 1-14 2-6 18-6 22 0 8 0 8 12 1 14v12z" fill="#fbf6ea" /><path d="M12 33h24" fill="none" /></>),
  viking: (<><path d="M9 36c0-14 4-22 15-22s15 8 15 22z" fill="#9aa3ad" /><path d="M9 36h30v-4H9z" fill="#c9a04e" /><path d="M10 24C4 24 3 16 6 10c2 5 5 8 6 9zM38 24c6 0 7-8 4-14-2 5-5 8-6 9z" fill="#f4ead6" /></>),
  cone: (<><path d="M24 6l10 28H14z" fill="#ff7a1a" /><path d="M19 20h10M16.5 27h15" stroke="#fff" strokeWidth="3.4" fill="none" /><rect x="9" y="34" width="30" height="5" rx="1.5" fill="#e65f0a" /></>),
  propeller: (<><path d="M9 34c0-12 5-18 15-18s15 6 15 18z" fill="#ffd23f" /><path d="M24 16V9M12 9c6-4 10-1 12 0-2 1-6 4-12 0zM36 9c-6-4-10-1-12 0 2 1 6 4 12 0z" fill="#ff5a5a" /></>),
  duck: (<><path d="M10 36c-1-8 2-14 9-15 0-6 4-10 9-8 5 2 3 8 0 10 5 1 9 5 9 11 0 3-3 4-6 4H14c-3 0-4-1-4-2z" fill="#ffd23f" /><path d="M30 17l9 2-8 4z" fill="#ff8a1f" /><circle cx="25" cy="16" r="1.6" fill={O} stroke="none" /></>),
  visor: (<><path d="M8 28c0-8 7-12 16-12s16 4 16 12z" fill="#2f9a6c" /><path d="M6 28h38c-3 8-35 8-38 0z" fill="#1d6a46" /></>),
};

const EYE: Record<string, ReactNode> = {
  shades: (<><path d="M5 18h38v5c0 6-5 9-10 9s-7-3-9-9c-2 6-4 9-9 9s-10-3-10-9z" fill="#15161b" /><path d="M10 21l6-1" stroke="#fff" strokeWidth="2" fill="none" /></>),
  hearts: (<><path d="M14 33C5 27 6 17 12 17c3 0 4 2 4 3 0-1 1-3 4-3 6 0 7 10-6 16z" fill="#ff4f8a" transform="translate(-1 0)" /><path d="M34 33c-9-6-8-16-2-16 3 0 4 2 4 3 0-1 1-3 4-3 6 0 7 10-6 16z" fill="#ff4f8a" transform="translate(1 0)" /></>),
  stars: (<><path d="M13 14l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd23f" /><path d="M35 14l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd23f" /></>),
  threeD: (<><rect x="5" y="16" width="19" height="16" rx="2" fill="#ff4a4a" opacity=".85" /><rect x="24" y="16" width="19" height="16" rx="2" fill="#3a9bff" opacity=".85" /><path d="M2 14h44v5H2z" fill="#f4ead6" /></>),
  patch: (<><path d="M2 12l44 14" fill="none" /><circle cx="17" cy="26" r="8.5" fill="#15161b" /><path d="M3 14l11 9M45 20L25 24" fill="none" /></>),
  nerd: (<><circle cx="14" cy="26" r="9" fill="#cfe9ff" opacity=".6" /><circle cx="34" cy="26" r="9" fill="#cfe9ff" opacity=".6" /><path d="M23 25h2" /><path d="M10 22l7 8" stroke="#f4ead6" strokeWidth="3.4" /></>),
  pixel: (<><path d="M5 18h38v8h-4v4h-8v-4h-2v-2h-6v2h-2v4H9v-4H5z" fill="#15161b" /><path d="M9 20h6v3H9zM31 20h6v3h-6z" fill="#4be3a5" stroke="none" /></>),
  ski: (<><path d="M5 17h38v10c0 5-4 8-9 8H14c-5 0-9-3-9-8z" fill="#ff7a1a" /><path d="M9 21h30v9c0 2-2 3-4 3H13c-2 0-4-1-4-3z" fill="#7fd0ff" /></>),
};

const NECK: Record<string, ReactNode> = {
  boa: (<path d="M6 26c2-10 10-14 18-14s16 4 18 14c-4 4-8 0-10 2s-6 6-8 0c-2 6-6 2-8 0s-6 2-10-2z" fill="#ff6fb1" />),
  chain: (<><path d="M8 14c0 18 8 24 16 24s16-6 16-24" fill="none" stroke={G} strokeWidth="5" strokeDasharray="1 7" /><circle cx="24" cy="39" r="5" fill={G} /></>),
  lei: (<><path d="M8 12c-2 16 6 26 16 26s18-10 16-26" fill="none" stroke="#ff7a4a" strokeWidth="4" strokeDasharray="2 5" /><circle cx="14" cy="30" r="4.5" fill="#ff4f8a" /><circle cx="24" cy="37" r="4.5" fill="#ffd23f" /><circle cx="34" cy="30" r="4.5" fill="#4be3a5" /></>),
  scarf: (<><path d="M6 16c10 8 26 8 36 0v8c-10 8-26 8-36 0z" fill="#d0342a" /><path d="M30 28l4 14h-8l-1-12z" fill="#d0342a" /><path d="M10 20c10 6 18 6 28 0M10 26c8 4 20 4 28 0" stroke="#f4ead6" strokeWidth="2" fill="none" /></>),
  bowtie: (<><path d="M24 24L8 14v20zM24 24l16-10v20z" fill="#d0342a" /><circle cx="24" cy="24" r="4.5" fill="#a5241c" /><circle cx="14" cy="24" r="1.4" fill="#fff" stroke="none" /><circle cx="34" cy="24" r="1.4" fill="#fff" stroke="none" /></>),
  medal: (<><path d="M14 6l10 16 10-16" fill="none" stroke="#3a8fd9" strokeWidth="5" /><circle cx="24" cy="32" r="10" fill={G} /><path d="M24 26l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z" fill="#fff3c0" stroke="none" /></>),
  pearls: (<>{[...Array(9)].map((_, k) => <circle key={k} cx={7 + k * 4.2} cy={13 + Math.sin((k / 8) * Math.PI) * 22} r="3.6" fill="#f4ead6" />)}</>),
};

const HEAD: Record<string, ReactNode> = {
  raccoon: (<><path d="M8 14l8 6h16l8-6 2 16c0 8-8 12-18 12S6 38 6 30z" fill="#8c8f94" /><path d="M10 26c4-3 8-2 10 2-4 3-8 3-10-2zM38 26c-4-3-8-2-10 2 4 3 8 3 10-2z" fill="#2a2d33" /><circle cx="16" cy="28" r="1.6" fill="#fff" stroke="none" /><circle cx="32" cy="28" r="1.6" fill="#fff" stroke="none" /><ellipse cx="24" cy="35" rx="3" ry="2.2" fill={O} /></>),
  toad: (<><path d="M5 30c0-10 8-14 19-14s19 4 19 14c0 6-9 10-19 10S5 36 5 30z" fill="#6c9a3c" /><circle cx="14" cy="15" r="6" fill="#6c9a3c" /><circle cx="34" cy="15" r="6" fill="#6c9a3c" /><circle cx="14" cy="15" r="2.4" fill={O} /><circle cx="34" cy="15" r="2.4" fill={O} /><path d="M12 33c8 4 16 4 24 0" fill="none" /></>),
  walrus: (<><path d="M6 28c0-10 8-16 18-16s18 6 18 16c0 8-8 12-18 12S6 36 6 28z" fill="#a8744a" /><path d="M16 34l-3 10M32 34l3 10" stroke="#f4ead6" strokeWidth="4.5" /><ellipse cx="24" cy="31" rx="9" ry="5" fill="#c99a6c" /><circle cx="16" cy="24" r="1.8" fill={O} stroke="none" /><circle cx="32" cy="24" r="1.8" fill={O} stroke="none" /></>),
  rat: (<><circle cx="11" cy="13" r="6" fill="#d9a3b0" /><circle cx="37" cy="13" r="6" fill="#d9a3b0" /><path d="M24 40L8 28c0-8 6-14 16-14s16 6 16 14z" fill="#8a8e98" /><circle cx="24" cy="38" r="2.6" fill="#ff6f9a" /><circle cx="17" cy="25" r="1.8" fill={O} stroke="none" /><circle cx="31" cy="25" r="1.8" fill={O} stroke="none" /><path d="M2 32l12-2M2 37l12-4M46 32l-12-2M46 37l-12-4" strokeWidth="1.4" fill="none" /></>),
  cat: (<><path d="M7 8l9 8h16l9-8 2 22c0 8-8 12-19 12S5 38 5 30z" fill="#e0933c" /><path d="M17 17v6M24 15v7M31 17v6" stroke="#9a5a1c" strokeWidth="2.4" fill="none" /><ellipse cx="17" cy="27" rx="2.4" ry="3" fill="#ffe96a" /><ellipse cx="31" cy="27" rx="2.4" ry="3" fill="#ffe96a" /><path d="M21 34l3 2 3-2z" fill="#ff6f9a" /></>),
  possum: (<><circle cx="10" cy="13" r="6" fill="#4a4a52" /><circle cx="38" cy="13" r="6" fill="#4a4a52" /><path d="M24 44L9 28c0-8 6-14 15-14s15 6 15 14z" fill="#e9e6e0" /><path d="M13 22c3-2 6-2 8 2-3 3-6 2-8-2zM35 22c-3-2-6-2-8 2 3 3 6 2 8-2z" fill="#4a4a52" /><circle cx="24" cy="42" r="2.8" fill="#ff8aa8" /></>),
};

const AURA: Record<string, ReactNode> = {
  sparkle: (<><path d="M24 4l4 14 14 4-14 4-4 14-4-14-14-4 14-4z" fill="#fff3c0" /><path d="M38 30l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" fill={G} /></>),
  money: (<><rect x="6" y="14" width="26" height="16" rx="2" fill="#6cc48c" transform="rotate(-12 19 22)" /><circle cx="19" cy="22" r="4.4" fill="#d9f2c8" transform="rotate(-12 19 22)" /><circle cx="36" cy="30" r="7" fill={G} /><path d="M36 26v8" strokeWidth="2" /></>),
  hearts: (<><path d="M24 40C6 28 8 12 18 12c4 0 6 3 6 5 0-2 2-5 6-5 10 0 12 16-6 28z" fill="#ff4f8a" /><path d="M38 14c-3-2-5 0-5 2 0-2-2-4-5-2" fill="none" /></>),
  smoke: (<><path d="M14 40c-8-2-8-10-2-12-2-6 6-10 10-6 4-6 14-2 12 6 6 2 4 12-4 12z" fill="#c9ccd4" /><path d="M20 28c2 2 4 2 6 0" fill="none" /></>),
  stars: (<><path d="M24 8l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#ffd23f" /><circle cx="40" cy="10" r="2.4" fill="#fff3c0" /><circle cx="8" cy="36" r="2" fill="#fff3c0" /></>),
  embers: (<><path d="M24 4c2 8 12 12 12 24 0 8-5 14-12 14s-12-6-12-14c0-6 4-8 5-14 3 3 4 5 5 7 2-4 2-10 2-17z" fill="#ff7a1a" /><path d="M24 22c1 5 6 7 6 13 0 4-3 6-6 6s-6-2-6-6c0-4 4-6 6-13z" fill="#ffd23f" /></>),
};

/** Fill and highlight for the finish swatches (gradient stops, dark to light). */
const FIN: Record<(typeof FINISHES)[number], [string, string, string]> = {
  classic: ['#8a6b4a', '#d8c4a0', '#f4ead6'],
  gold: ['#8a5f14', '#e0b13c', '#fff0b0'],
  chrome: ['#5a6068', '#c8ced6', '#ffffff'],
  jade: ['#14583c', '#2f9a6c', '#bff0d8'],
  ruby: ['#6a0a1c', '#c01a3a', '#ff9ab0'],
  obsidian: ['#050507', '#1e1e28', '#6a6a80'],
  neon: ['#0a8f78', '#2af0c8', '#e0fff8'],
  holo: ['#ff7ab6', '#9ad0ff', '#fff0a8'],
  candy: ['#ff4f8a', '#ffd0e4', '#ffffff'],
  galaxy: ['#120a3a', '#4a2a9a', '#ff8ad8'],
  lava: ['#5a0a00', '#ff5a1f', '#ffe08a'],
  ice: ['#3a8fd9', '#a8e4ff', '#ffffff'],
};

const DICE_FACE: Record<(typeof DICE)[number], [string, string]> = {
  ivory: ['#f1e8d4', '#2a1408'],
  casino: ['#b3202a', '#fff3dc'],
  onyx: ['#1c1c22', '#e8e8f0'],
  emerald: ['#14825a', '#d8ffe8'],
  gold: ['#e0b13c', '#5a3a00'],
  galaxy: ['#2a1a6a', '#ffd0f4'],
  neon: ['#20e0b8', '#06382c'],
  wood: ['#8a5a2b', '#f1d9ae'],
};

let uid = 0;

export type IconKind = 'hat' | 'eyewear' | 'neck' | 'head' | 'aura' | 'finish' | 'piece' | 'dice' | 'hair' | 'skin' | 'outfit';

export function ItemIcon({ kind, id, swatch, size = 44 }: { kind: IconKind; id: string; swatch?: readonly string[]; size?: number }) {
  const gid = `ig${++uid}`;
  let body: ReactNode = null;
  if (kind === 'hat') body = HAT[id];
  else if (kind === 'eyewear') body = id === 'own' ? <path d="M8 24h32M14 18l-4 12M34 18l4 12" fill="none" strokeDasharray="3 4" /> : id === 'none' ? <path d="M10 10l28 28M38 10L10 38" fill="none" /> : EYE[id];
  else if (kind === 'neck') body = NECK[id];
  else if (kind === 'head') body = HEAD[id];
  else if (kind === 'aura') body = AURA[id];
  else if (kind === 'finish') {
    const [a, b, c] = FIN[id as (typeof FINISHES)[number]] ?? FIN.classic;
    body = (
      <>
        <defs>
          <radialGradient id={gid} cx="35%" cy="30%" r="80%">
            <stop offset="0" stopColor={c} />
            <stop offset="0.45" stopColor={b} />
            <stop offset="1" stopColor={a} />
          </radialGradient>
        </defs>
        <circle cx="24" cy="24" r="16" fill={`url(#${gid})`} />
        <path d="M13 22a12 12 0 0 1 8-9" stroke="#fff" strokeWidth="2.4" fill="none" opacity=".6" />
      </>
    );
  } else if (kind === 'piece') {
    body = id === 'mini' ? (
      <><circle cx="24" cy="15" r="8" fill="#f3d2bd" /><path d="M9 40c0-9 6-14 15-14s15 5 15 14z" fill="#6e1530" /><circle cx="21" cy="14" r="1.4" fill={O} stroke="none" /><circle cx="27" cy="14" r="1.4" fill={O} stroke="none" /><ellipse cx="24" cy="41" rx="16" ry="3.4" fill="#15161b" /></>
    ) : (
      <><path d="M24 6l6 8-2 18H20l-2-18z" fill="#f4ead6" /><path d="M20 32l-6 8h20l-6-8z" fill="#d0342a" /><circle cx="24" cy="18" r="3" fill="#4cc3ff" /><ellipse cx="24" cy="42" rx="15" ry="3.4" fill="#15161b" /></>
    );
  } else if (kind === 'dice') {
    const [f, p] = DICE_FACE[id as (typeof DICE)[number]] ?? DICE_FACE.ivory;
    body = (
      <>
        <rect x="8" y="8" width="32" height="32" rx="7" fill={f} />
        {[[17, 17], [31, 31], [24, 24], [31, 17], [17, 31]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="2.9" fill={p} stroke="none" />)}
      </>
    );
  } else if (kind === 'hair') {
    const c = id === '-1' ? '#b8a890' : HAIR_COLORS[Number(id)];
    body = (<><path d="M8 40c-3-16 4-32 16-32s19 16 16 32c-3-8-6-12-8-18-6 2-12 2-16 0-2 6-5 10-8 18z" fill={c} /></>);
  } else if (kind === 'skin') {
    const c = id === '-1' ? '#b8a890' : SKIN_TONES[Number(id)];
    body = (<><circle cx="24" cy="24" r="16" fill={c} /><circle cx="19" cy="21" r="1.7" fill={O} stroke="none" /><circle cx="29" cy="21" r="1.7" fill={O} stroke="none" /><path d="M18 29c4 3 8 3 12 0" fill="none" /></>);
  } else if (kind === 'outfit') {
    const [a, b, c] = (swatch ?? ['#888', '#bbb', '#fff']) as string[];
    body = (<><path d="M14 8l-10 8 5 8 5-3v21h20V21l5 3 5-8-10-8c-2 4-6 6-10 6s-8-2-10-6z" fill={a} /><path d="M18 8c2 4 4 6 6 6s4-2 6-6" fill={b} /><path d="M19 22h10M19 28h10" stroke={c} strokeWidth="3" fill="none" /></>);
  }
  return (
    <svg className="wd-icon" width={size} height={size} viewBox="0 0 48 48" aria-hidden focusable="false" {...sw}>
      {body}
    </svg>
  );
}

