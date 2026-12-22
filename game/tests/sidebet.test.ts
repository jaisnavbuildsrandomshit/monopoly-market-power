import { describe, it, expect } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import { BET_KINDS, betChance, betEV, betEdge, betPayout, betWins, maxStakeFor, validStake } from '../src/engine/sidebet';
import { seatMayAct } from '../src/net/protocol';
import type { Action, GameEvent, GameState } from '../src/engine/types';
import { act, edit, kinds, newGame, seat } from './helpers';
import { TOKENS } from './botgame';

const bet = (b: 'under' | 'seven' | 'over', stake: number): Action => ({ type: 'SIDE_BET', bet: b, stake });
const err = (s: GameState, a: Action) => applyAction(s, a).error;

describe('side bet odds', () => {
  it('has the true chances and payouts, and every bet loses 1/6 on average', () => {
    expect(betChance('under')).toBeCloseTo(15 / 36);
    expect(betChance('seven')).toBeCloseTo(6 / 36);
    expect(betChance('over')).toBeCloseTo(15 / 36);
    expect(BET_KINDS.map(betPayout)).toEqual([1, 4, 1]);
    for (const k of BET_KINDS) {
      expect(betEdge(k)).toBeCloseTo(-1 / 6);
      expect(betEV(k, 60)).toBeCloseTo(-10);
    }
    expect(BET_KINDS.reduce((t, k) => t + betChance(k), 0)).toBeCloseTo(1);
  });

  it('decides wins from the total', () => {
    expect(betWins('under', 6)).toBe(true);
    expect(betWins('under', 7)).toBe(false);
    expect(betWins('seven', 7)).toBe(true);
    expect(betWins('over', 7)).toBe(false);
    expect(betWins('over', 8)).toBe(true);
  });

  it('validates stakes', () => {
    expect([10, 50, 100].every(validStake)).toBe(true);
    expect([0, 5, 15, 110, -10, 20.5].some(validStake)).toBe(false);
    expect(maxStakeFor(95)).toBe(90);
    expect(maxStakeFor(5000)).toBe(100);
    expect(maxStakeFor(9)).toBe(0);
  });
});

describe('side bet life cycle', () => {
  it('places, replaces and cancels a bet without touching cash', () => {
    let s = newGame();
    s = act(s, bet('over', 30)).state;
    expect(s.sideBet).toEqual({ player: 0, bet: 'over', stake: 30 });
    expect(s.players[0].cash).toBe(1500);
    s = act(s, bet('seven', 50)).state;
    expect(s.sideBet).toEqual({ player: 0, bet: 'seven', stake: 50 });
    s = act(s, bet('seven', 0)).state;
    expect(s.sideBet).toBe(null);
  });

  it('takes the stake only when the dice roll, and a win pays from the bank', () => {
    let s = act(newGame([[2, 3]]), bet('under', 30)).state;
    const r = act(s, { type: 'ROLL' });
    expect(kinds(r.events).slice(0, 2)).toEqual(['dice', 'sidebet']);
    const e = r.events[1];
    expect(e).toEqual({ t: 'sidebet', player: 0, bet: 'under', stake: 30, won: true, payout: 30 });
    expect(r.state.players[0].cash).toBe(1530);
    expect(r.state.fund).toBe(0);
    expect(r.state.sideBet).toBe(null);
    expect(r.state.concepts).toContain('expected-value');
    expect(r.state.log.some((l) => l.text.includes('side bet'))).toBe(true);
  });

  it('sends a lost stake to the Public Fund', () => {
    const r = act(act(newGame([[2, 3]]), bet('over', 40)).state, { type: 'ROLL' });
    const e = r.events.find((x) => x.t === 'sidebet') as Extract<GameEvent, { t: 'sidebet' }>;
    expect(e.won).toBe(false);
    expect(e.payout).toBe(0);
    expect(r.state.players[0].cash).toBe(1460);
    expect(r.state.fund).toBe(40);
  });

  it('pays exactly 7 at 4 to 1', () => {
    const r = act(act(newGame([[3, 4]]), bet('seven', 20)).state, { type: 'ROLL' });
    expect(r.state.players[0].cash).toBe(1500 + 80);
  });

  it('never changes movement: a win does not let you roll again', () => {
    const plain = act(newGame([[2, 3]]), { type: 'ROLL' }).state;
    const betting = act(act(newGame([[2, 3]]), bet('under', 100)).state, { type: 'ROLL' }).state;
    expect(betting.players[0].pos).toBe(plain.players[0].pos);
    expect(betting.phase).toBe(plain.phase);
    expect(betting.extraRoll).toBe(plain.extraRoll);
  });

  it('rejects bad stakes, too much, and the wrong phase', () => {
    const s = newGame();
    expect(err(s, bet('over', 15))).toBeTruthy();
    expect(err(s, bet('over', 110))).toBeTruthy();
    expect(err(s, bet('over', -10))).toBeTruthy();
    expect(err(edit(s, (x) => (x.players[0].cash = 25)), bet('over', 30))).toMatch(/cash/);
    expect(err(edit(s, (x) => (x.phase = 'postRoll')), bet('over', 30))).toBeTruthy();
    expect(err(edit(s, (x) => (x.phase = 'buy')), bet('over', 30))).toBeTruthy();
    expect(err(s, { type: 'SIDE_BET', bet: 'nope' as 'over', stake: 20 })).toBeTruthy();
  });

  it('is not allowed in court', () => {
    const s = edit(newGame(), (x) => {
      x.players[0].inCourt = true;
      x.players[0].pos = 9;
    });
    expect(err(s, bet('over', 30))).toBeTruthy();
  });

  it('works for the seat whose turn it is, and only that seat', () => {
    const s = newGame();
    expect(seatMayAct(s, 0, bet('over', 30))).toBe(true);
    expect(seatMayAct(s, 1, bet('over', 30))).toBe(false);
  });

  it('settles on doubles, clears the bet, and the next roll starts without one', () => {
    let s = act(newGame([[2, 2], [1, 2]]), bet('under', 20)).state;
    s = act(s, { type: 'ROLL' }).state;
    expect(s.players[0].cash).toBe(1500 + 20 - 100); // won 20; Sales Tax $100
    expect(s.sideBet).toBe(null);
    expect(s.phase).toBe('preRoll');
    expect(s.extraRoll).toBe(true);
    const r = act(s, { type: 'ROLL' });
    expect(kinds(r.events)).not.toContain('sidebet');
  });

  it('settles before a three-doubles trip to court', () => {
    let s = edit(newGame([[1, 1]]), (x) => (x.doublesInRow = 2));
    s = act(s, bet('under', 10)).state;
    const r = act(s, { type: 'ROLL' });
    expect(r.state.players[0].inCourt).toBe(true);
    expect(r.state.players[0].cash).toBe(1510);
    expect(r.state.sideBet).toBe(null);
  });

  it('takes only what the player can still cover if cash fell after placing', () => {
    let s = act(newGame([[2, 3]]), bet('over', 100)).state;
    s = edit(s, (x) => (x.players[0].cash = 45));
    const r = act(s, { type: 'ROLL' });
    const e = r.events.find((x) => x.t === 'sidebet') as Extract<GameEvent, { t: 'sidebet' }>;
    expect(e.stake).toBe(40);
    expect(r.state.players[0].cash).toBe(5);
  });

  it('never carries a stale bet into another player turn', () => {
    // A bet left over for player 0 does not resolve on player 1's roll.
    let s = edit(newGame([[2, 3]]), (x) => {
      x.current = 1;
      x.sideBet = { player: 0, bet: 'under', stake: 50 };
    });
    const r = act(s, { type: 'ROLL' });
    expect(kinds(r.events)).not.toContain('sidebet');
    expect(r.state.players[1].cash).toBe(1500);
    expect(r.state.sideBet).toBe(null);
    // Ending a turn clears it too.
    s = edit(newGame(), (x) => {
      x.phase = 'postRoll';
      x.sideBet = { player: 0, bet: 'under', stake: 50 };
    });
    expect(act(s, { type: 'END_TURN' }).state.sideBet).toBe(null);
  });

  it('drops an open bet on bankruptcy', () => {
    const s = edit(newGame(), (x) => {
      x.sideBet = { player: 0, bet: 'seven', stake: 50 };
      x.phase = 'debt';
      x.pending = { kind: 'debt', amount: 5000, to: 'bank', reason: 'Test' };
    });
    const r = act(s, { type: 'BANKRUPT' });
    expect(r.state.sideBet).toBe(null);
    expect(r.state.current).toBe(1);
  });
});

describe('side bets in bots and saves', () => {
  it('lets only Rex and Otto bet, and not every turn', () => {
    const make = (bot: 'ada' | 'rex' | 'penny' | 'vera' | 'otto') =>
      createGame({ seats: [seat('A', bot), seat('B', 'ada')], seed: 1 });
    for (const b of ['ada', 'penny', 'vera'] as const) {
      for (let turn = 1; turn < 60; turn++) {
        const s = edit(make(b), (x) => {
          x.turn = turn;
          x.players[0].cash = 5000;
        });
        expect(botAction(s, 0)?.type).toBe('ROLL');
      }
    }
    for (const b of ['rex', 'otto'] as const) {
      let bets = 0;
      for (let turn = 1; turn < 200; turn++) {
        const s = edit(make(b), (x) => {
          x.turn = turn;
          x.players[0].cash = 5000;
        });
        const a = botAction(s, 0);
        if (a?.type === 'SIDE_BET') {
          bets++;
          expect(validStake(a.stake)).toBe(true);
          expect(applyAction(s, a).error).toBeUndefined();
        }
      }
      expect(bets).toBeGreaterThan(15);
      expect(bets).toBeLessThan(70);
    }
  });

  it('does not bet when short of cash', () => {
    const s = edit(createGame({ seats: [seat('A', 'rex'), seat('B', 'ada')], seed: 1 }), (x) => (x.players[0].cash = 300));
    for (let turn = 1; turn < 60; turn++) {
      expect(botAction(edit(s, (x) => (x.turn = turn)), 0)?.type).toBe('ROLL');
    }
  });

  it('survives JSON save and restore with a bet and perks, and old saves without the fields', () => {
    const s = act(newGame([[2, 3]], { perks: true }), bet('over', 30)).state;
    const restored: GameState = JSON.parse(JSON.stringify(s));
    expect(restored.sideBet).toEqual(s.sideBet);
    expect(restored.perks).toBe(true);
    expect(JSON.stringify(act(restored, { type: 'ROLL' }).state)).toBe(JSON.stringify(act(s, { type: 'ROLL' }).state));
    const old: GameState = JSON.parse(JSON.stringify(newGame([[2, 3]])));
    delete old.sideBet;
    delete old.perks;
    const r = act(old, { type: 'ROLL' });
    expect(r.state.players[0].pos).toBe(5);
    expect(act(old, bet('under', 20)).state.sideBet?.stake).toBe(20);
  });
});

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

describe('full bot games with perks and side bets', () => {
  it('finishes 100 seeds with no negative cash and money conserved', () => {
    let bets = 0;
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
        if (r.state.sideBet) expect(r.state.sideBet.player).toBe(r.state.current);
        if (a.type === 'SIDE_BET') bets++;
        s = r.state;
      }
    }
    expect(bets).toBeGreaterThan(0);
  }, 180000);
});
