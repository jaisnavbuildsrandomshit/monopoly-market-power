import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { SPACES } from '../src/engine/board';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState } from '../src/engine/types';
import { actorOf } from '../src/store/gameStore';
import { oddsOf, roadAhead, SHORT } from '../src/ui/hud/ahead';
import { seat } from './helpers';
import { TOKENS } from './botgame';

const table = (seed: number): GameState =>
  createGame({
    seats: (['ada', 'rex', 'penny', 'ada'] as const).map((b, i) => ({ ...seat(`Bot${i}`, b), token: TOKENS[(seed + i) % TOKENS.length] })),
    seed,
    maxRounds: 12,
    simple: true,
    perks: true,
    dynamic: true,
    deal: true,
    standoffs: false,
  });

describe('the road ahead', () => {
  it('covers two to twelve, and seven is the likeliest', () => {
    const road = roadAhead(table(1), 0);
    expect(road.map((s) => s.total)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(road.reduce((n, s) => n + s.ways, 0)).toBe(36);
    expect(road.reduce((a, b) => (b.ways > a.ways ? b : a)).total).toBe(7);
    expect(oddsOf(6)).toBe('about 1 in 6');
    expect(oddsOf(1)).toBe('about 1 in 36');
  });

  it('has a short word for every space', () => {
    expect(SHORT).toHaveLength(SPACES.length);
    for (const w of SHORT) expect(w.length).toBeLessThanOrEqual(8);
  });

  it('tells the truth about every landing in whole games', () => {
    let rents = 0;
    let sales = 0;
    let others = 0;
    for (let seed = 1; seed <= 14; seed++) {
      let g = table(seed);
      for (let k = 0; k < 6000 && g.phase !== 'gameOver'; k++) {
        const action = botAction(g, actorOf(g))!;
        const me = g.current;
        const before = g;
        const r = applyAction(g, action);
        expect(r.error).toBeFalsy();
        g = r.state;
        if (action.type !== 'ROLL' || before.players[me].inCourt) continue;
        const moves = r.events.filter((e) => e.t === 'move');
        const roll = g.lastRoll!;
        const total = roll[0] + roll[1];
        // The third double goes to court instead.
        if (moves.length !== 1 || moves[0].t !== 'move' || moves[0].path.at(-1) !== (before.players[me].pos + total) % SPACES.length) continue;
        const stop = roadAhead(before, me)[total - 2];
        expect(stop.space).toBe(moves[0].path.at(-1));
        // What was charged on landing: paid at once, or owed because the cash was not there.
        const passed = r.events.findIndex((e) => e.t === 'move');
        const paid = r.events.slice(passed).find((e) => e.t === 'pay' && e.from === me && (e.reason.startsWith('Rent at') || /Tax/.test(e.reason)));
        const owed = paid?.t === 'pay' ? paid.amount : g.pending?.kind === 'debt' ? g.pending.amount : 0;
        if (stop.kind === 'pay' && stop.amount) {
          expect(owed, `${stop.name} seed ${seed}`).toBe(stop.amount);
          rents++;
        } else if (stop.kind === 'sale') {
          expect(g.phase).toBe('buy');
          sales++;
        } else {
          expect(owed, `${stop.name} seed ${seed}`).toBe(0);
          others++;
        }
      }
    }
    expect(Math.min(rents, sales, others)).toBeGreaterThan(20);
  });
});
