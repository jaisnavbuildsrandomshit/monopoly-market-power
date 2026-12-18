import { describe, it, expect } from 'vitest';
import { botAction, PERSONALITIES } from '../src/engine/ai';
import { SPACES } from '../src/engine/board';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState, PersonalityId, TradeOffer } from '../src/engine/types';
import { tradeDelta, valueOf } from '../src/engine/valuation';
import { playBotGame } from './botgame';
import { act, edit, own, seat } from './helpers';

const twoSeats = () =>
  createGame({ seats: [seat('Ana'), seat('Ben', 'ada')], seed: 3, maxRounds: 25 });

const offer = (give: Partial<TradeOffer['give']>, get: Partial<TradeOffer['get']>): TradeOffer => ({
  from: 0,
  to: 1,
  give: { spaces: [], cash: 0, legal: 0, ...give },
  get: { spaces: [], cash: 0, legal: 0, ...get },
});

describe('valuation', () => {
  it('values a property that completes a group above its list price', () => {
    const s = own(twoSeats(), 0, 15, 16);
    expect(valueOf(s, 0, 17)).toBeGreaterThan(SPACES[17].price!);
    expect(valueOf(s, 1, 17)).toBeGreaterThan(SPACES[17].price!); // blocking value for a rival
  });

  it('counts a trade as a loss for a bot asked to hand over a monopoly at list price', () => {
    const s = own(own(twoSeats(), 0, 15, 16), 1, 17);
    expect(tradeDelta(s, offer({ cash: 200 }, { spaces: [17] }), 1)).toBeLessThan(0);
  });
});

describe('trades', () => {
  const ready = (s: GameState) => edit(s, (x) => (x.phase = 'postRoll'));

  it('lets a bot reject a trade that hands the proposer a monopoly cheaply', () => {
    let s = ready(own(own(twoSeats(), 0, 15, 16), 1, 17));
    s = act(s, { type: 'PROPOSE_TRADE', offer: offer({ cash: 200 }, { spaces: [17] }) }).state;
    expect(s.phase).toBe('trade');
    const response = botAction(s, 1);
    expect(response).toEqual({ type: 'RESPOND_TRADE', accept: false });
    const after = act(s, response!).state;
    expect(after.props[17].owner).toBe(1);
    expect(after.phase).toBe('postRoll');
  });

  it('lets a bot accept a trade with a clear gain, and moves the goods', () => {
    let s = ready(own(twoSeats(), 1, 6));
    s = act(s, { type: 'PROPOSE_TRADE', offer: offer({ cash: 300 }, { spaces: [6] }) }).state;
    const response = botAction(s, 1);
    expect(response).toEqual({ type: 'RESPOND_TRADE', accept: true });
    const after = act(s, response!).state;
    expect(after.props[6].owner).toBe(0);
    expect([after.players[0].cash, after.players[1].cash]).toEqual([1200, 1800]);
    expect(after.concepts).toContain('gains-from-trade');
  });

  it('refuses trades of things a player does not own or groups with plants', () => {
    const s = ready(own(own(twoSeats(), 0, 1, 3), 1, 6));
    expect(applyAction(s, { type: 'PROPOSE_TRADE', offer: offer({ spaces: [6] }, {}) }).error).toBeTruthy();
    const built = edit(s, (x) => (x.props[1].level = 1));
    expect(applyAction(built, { type: 'PROPOSE_TRADE', offer: offer({ spaces: [3] }, { spaces: [6] }) }).error).toBeTruthy();
    expect(applyAction(s, { type: 'PROPOSE_TRADE', offer: offer({ cash: 99999 }, { spaces: [6] }) }).error).toBeTruthy();
  });
});

describe('bot personalities', () => {
  it('defines five distinct rivals', () => {
    expect(Object.keys(PERSONALITIES).sort()).toEqual(['ada', 'otto', 'penny', 'rex', 'vera']);
  });
});

describe('simulation', () => {
  it('200 seeded bot games finish', () => {
    const mixes: PersonalityId[][] = [
      ['ada', 'rex', 'penny', 'vera'],
      ['otto', 'ada', 'rex', 'penny'],
      ['vera', 'otto', 'ada'],
      ['rex', 'penny'],
    ];
    let bankruptcies = 0;
    let monopolies = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { state } = playBotGame(seed, mixes[seed % mixes.length]);
      expect(state.round).toBeLessThanOrEqual(26);
      expect(state.winner).not.toBe(null);
      bankruptcies += state.players.filter((p) => p.bankrupt).length;
      if (state.concepts.includes('monopoly')) monopolies++;
    }
    // The economy should be lively: monopolies form and some firms fail.
    expect(monopolies).toBeGreaterThan(100);
    expect(bankruptcies).toBeGreaterThan(20);
  }, 120000);
});

describe('simple rules simulation', () => {
  it('50 seeded simple-rules bot games finish', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { state } = playBotGame(seed, ['ada', 'rex', 'vera', 'otto'], 25, true);
      expect(state.phase).toBe('gameOver');
      expect(state.players.every((p) => p.heat === 0)).toBe(true);
    }
  }, 60000);
});
