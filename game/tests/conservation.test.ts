import { describe, it, expect } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameEvent, GameState } from '../src/engine/types';
import { seat } from './helpers';
import { TOKENS } from './botgame';

/** Who must act next when every seat is a bot. */
function actor(s: GameState): number {
  const p = s.pending;
  if (p?.kind === 'auction') return p.bidders.find((b) => p.bids[b] === undefined)!;
  if (p?.kind === 'trade') return p.offer.to;
  return s.current;
}

const pool = (s: GameState) => s.players.reduce((t, p) => t + p.cash, 0) + s.fund;

/** Money enters or leaves the table only through the bank: pay events with the bank, and payday. */
function bankFlow(events: GameEvent[]): number {
  let n = 0;
  for (const e of events) {
    if (e.t === 'pay') n += (e.from === 'bank' ? e.amount : 0) - (e.to === 'bank' ? e.amount : 0);
    else if (e.t === 'payday') n += e.net;
  }
  return n;
}

describe('full bot games with perks', () => {
  it('finishes 100 seeds with no negative cash and money conserved', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const bots = (['ada', 'rex', 'penny', 'vera', 'otto'] as const).slice(seed % 2, (seed % 2) + 4);
      const seats = bots.map((b, i) => ({ ...seat(`Bot${i}`, b), token: TOKENS[(seed + i) % 6] }));
      let s = createGame({ seats, seed, maxRounds: 25, perks: true });
      for (let steps = 0; s.phase !== 'gameOver'; steps++) {
        if (steps > 25000) throw new Error(`seed ${seed}: did not finish`);
        const a = botAction(s, actor(s));
        if (!a) throw new Error(`seed ${seed}: no action in ${s.phase}`);
        const before = pool(s);
        const r = applyAction(s, a);
        if (r.error) throw new Error(`seed ${seed}: ${a.type} rejected: ${r.error}`);
        const broke = r.events.some((e) => e.t === 'bankrupt');
        if (!broke) expect(pool(r.state) - before, `seed ${seed} ${a.type}`).toBe(bankFlow(r.events));
        for (const p of r.state.players) {
          if (!(r.state.phase === 'debt' && p.id === r.state.current)) expect(p.cash, `seed ${seed} ${p.name}`).toBeGreaterThanOrEqual(0);
        }
        expect(r.state.fund).toBeGreaterThanOrEqual(0);
        s = r.state;
      }
    }
  }, 180000);
});
