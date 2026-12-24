import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { cardById } from '../engine/cards';
import { GROUPS, SPACES } from '../engine/board';
import type { GameEvent } from '../engine/types';
import { WHEEL_INFO } from '../engine/wheel';
import { FONTS_READY } from '../fonts';
import { onGameEvent, useGame } from '../store/gameStore';
import { inked } from './ink/inked';
import { WHEEL_R } from './layout';

// The news ticker: a ring of amber letters that runs round the wheel, telling the table what it has just done
// to itself. Everybody sees some of it the right way up.

const R0 = WHEEL_R + 0.2;
const R1 = WHEEL_R + 1.12;
const W = 4096;
const H = 72;

/** What it says between events. */
const FILLER = [
  'MARKET POWER',
  'CAPTAIN SAYS: PLEASE FASTEN YOUR ASSETS',
  'PEANUTS NOW $14. DEMAND FOR PEANUTS: INELASTIC',
  'LOST: ONE INVISIBLE HAND. IF SEEN, SAY NOTHING',
  'EXPERT: PRICE GOES UP, PEOPLE BUY LESS. NOBEL PRIZE EXPECTED',
  'TWO SELLERS SEEN AT LUNCH. PRICES RISE BY COINCIDENCE',
  'MONEY STILL CANNOT BUY HAPPINESS. RENTS IT BY THE HOUR',
  'SUNK COST FOUND, STILL SUNK',
];

function headline(e: GameEvent): string | null {
  const g = useGame.getState().game;
  if (!g) return null;
  const who = (p: number | 'bank' | 'fund') => (typeof p === 'number' ? (g.players[p]?.name ?? '').toUpperCase() : p === 'fund' ? 'THE PUBLIC FUND' : 'THE BANK');
  const what = (i: number) => SPACES[i].name.toUpperCase();
  switch (e.t) {
    case 'buy':
      return `${who(e.player)} BUYS ${what(e.space)}`;
    case 'auction':
      return e.winner === null ? `NOBODY WANTS ${what(e.space)}` : `${what(e.space)} GOES TO ${who(e.winner)} UNDER THE HAMMER`;
    case 'monopoly':
      return `MONOPOLY! ${who(e.player)} OWNS ALL OF ${GROUPS[e.group].name.toUpperCase()}`;
    case 'pay':
      return e.amount >= 100 ? `${who(e.from)} PAYS ${who(e.to)} $${e.amount}` : null;
    case 'card':
      return `BREAKING: ${cardById(e.card).title.toUpperCase()}`;
    case 'wheel':
      return `THE WHEEL SAYS ${WHEEL_INFO[e.event].name.toUpperCase()}`;
    case 'bankrupt':
      return `${who(e.player)} IS OUT OF MONEY AND OUT OF THE GAME`;
    case 'finale':
      return 'LAST ROUND. EVERYBODY LOOK RICH';
    case 'gameOver':
      return e.winner === null ? 'NOBODY WINS' : `${who(e.winner)} WINS IT ALL`;
    default:
      return null;
  }
}

/** A flat ring whose texture runs left to right for whoever looks at the near side of it. */
function band(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = 144;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    for (const [r, v] of [[R1, 0], [R0, 1]]) {
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      uv.push(k / n, v);
    }
    if (k < n) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function Ticker() {
  const parts = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.wrapS = RepeatWrapping;
    map.anisotropy = 8;
    const mesh = new Mesh(band(), inked(new MeshBasicMaterial({ map }), 0.4));
    mesh.position.y = 0.052;
    const news: string[] = [];
    let filler = Math.floor(Math.random() * FILLER.length);
    const draw = () => {
      const c = canvas.getContext('2d')!;
      c.fillStyle = '#150c1e';
      c.fillRect(0, 0, W, H);
      c.font = '400 46px "Anton", sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      // Fresh news first, then whatever fills the ring; the last item must not be cut by the seam.
      const items = [...news.map((t) => ({ t, hot: true }))];
      let x = 30;
      const wide = (t: string) => c.measureText(t).width + 96;
      const fill: { t: string; hot: boolean }[] = [];
      let used = items.reduce((a, i) => a + wide(i.t), 0);
      for (let k = 0; k < FILLER.length; k++) {
        const t = FILLER[(filler + k) % FILLER.length];
        if (used + wide(t) > W - 20) continue;
        used += wide(t);
        fill.push({ t, hot: false });
      }
      const all: { t: string; hot: boolean }[] = [];
      items.forEach((i, k) => {
        all.push(i);
        if (fill[k]) all.push(fill[k]);
      });
      all.push(...fill.slice(items.length));
      const gap = all.length ? Math.max(0, (W - 40 - all.reduce((a, i) => a + wide(i.t), 0)) / all.length) : 0;
      for (const { t, hot } of all) {
        if (x + c.measureText(t).width > W - 10) break;
        c.fillStyle = hot ? '#ffd23f' : '#ff8a3d';
        c.fillText(t, x, H / 2 + 3);
        x += c.measureText(t).width + 34 + gap / 2;
        c.fillStyle = '#e0142f';
        c.beginPath();
        c.arc(x, H / 2, 8, 0, Math.PI * 2);
        c.fill();
        x += 62 + gap / 2;
      }
      map.needsUpdate = true;
    };
    return {
      mesh,
      map,
      draw,
      tell(t: string) {
        if (news[0] === t) return;
        news.unshift(t);
        news.length = Math.min(news.length, 4);
        filler++;
        draw();
      },
    };
  }, []);
  useEffect(() => {
    parts.draw();
    let live = true;
    void FONTS_READY.then(() => live && parts.draw());
    const off = onGameEvent((e, when) => {
      if (when !== 'start') return;
      const t = headline(e);
      if (t) parts.tell(t);
    });
    return () => {
      live = false;
      off();
      parts.mesh.geometry.dispose();
      parts.mesh.material.dispose();
      parts.map.dispose();
    };
  }, [parts]);
  useFrame((_, dt) => {
    if (!useGame.getState().settings.reduceMotion) parts.map.offset.x = (parts.map.offset.x + Math.min(dt, 0.1) * 0.012) % 1;
  });
  return <primitive object={parts.mesh} />;
}
