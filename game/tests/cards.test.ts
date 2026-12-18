import { describe, it, expect } from 'vitest';
import { CARDS, cardById } from '../src/engine/cards';
import { CONCEPTS } from '../src/engine/concepts';
import { applyAction, effectivePi, rentFor } from '../src/engine/engine';
import { insightFor } from '../src/engine/insights';
import type { GameState } from '../src/engine/types';
import { act, edit, kinds, newGame, own } from './helpers';

/** Put a chosen card on top of a deck and land the current player on that deck's space. */
function drawCard(state: GameState, deck: 'shock' | 'policy', card: string): GameState {
  const space = deck === 'shock' ? 20 : 2;
  let s = edit(state, (x) => {
    x.decks[deck].order[x.decks[deck].i] = card;
    x.players[x.current].pos = space - 2;
    x.forcedDice = [[1, 1]];
  });
  s = act(s, { type: 'ROLL' }).state;
  expect(s.phase).toBe('card');
  return s;
}

function endRounds(state: GameState, rounds: number): GameState {
  let s = state;
  for (let k = 0; k < rounds * s.players.length; k++) {
    s = edit(s, (x) => {
      x.phase = 'postRoll';
      x.pending = null;
    });
    s = act(s, { type: 'END_TURN' }).state;
  }
  return s;
}

describe('decks', () => {
  it('holds 14 cards per deck, shuffled the same way for the same seed', () => {
    const a = newGame();
    const b = newGame();
    for (const d of ['shock', 'policy'] as const) {
      const ids = CARDS.filter((c) => c.deck === d).map((c) => c.id);
      expect(ids).toHaveLength(14);
      expect([...a.decks[d].order].sort()).toEqual([...ids].sort());
      expect(a.decks[d].order).toEqual(b.decks[d].order);
    }
  });

  it('names a codex concept on every card', () => {
    for (const c of CARDS) expect(CONCEPTS[c.concept], c.id).toBeTruthy();
  });

  it('cycles and reshuffles when a deck runs out', () => {
    let s = edit(newGame([[1, 1]]), (x) => {
      x.decks.shock.i = 13;
      x.players[0].pos = 18;
    });
    s = act(s, { type: 'ROLL' }).state;
    expect(s.pending).toMatchObject({ kind: 'card', deck: 'shock' });
    expect(s.decks.shock.i).toBe(0);
    expect([...s.decks.shock.order].sort()).toEqual(CARDS.filter((c) => c.deck === 'shock').map((c) => c.id).sort());
  });
});

describe('card effects', () => {
  it('Recession cuts luxury rent to 60% for three rounds, then expires', () => {
    let s = drawCard(own(newGame(), 1, 33), 'shock', 'recession');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(rentFor(s, 33, 7)).toBe(21);
    s = endRounds(s, 2);
    expect(rentFor(s, 33, 7)).toBe(21);
    s = endRounds(s, 1);
    expect(rentFor(s, 33, 7)).toBe(35);
  });

  it('Rent Control caps the highest-rent market at P = MC', () => {
    let s = drawCard(own(own(newGame(), 0, 15, 16, 17), 1, 1), 'policy', 'rent-control');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(effectivePi(s, 'health')).toBe(1);
  });

  it('keeps a Legal Team card that frees its holder from court', () => {
    let s = drawCard(newGame(), 'policy', 'legal-team');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(s.players[0].legal).toBe(1);
    s = edit(s, (x) => {
      Object.assign(x.players[0], { inCourt: true, pos: 9 });
      x.phase = 'preRoll';
    });
    const { state } = act(s, { type: 'USE_LEGAL' });
    expect([state.players[0].inCourt, state.players[0].legal]).toEqual([false, 0]);
  });

  it('Infrastructure Levy moves $40 from every player into the fund', () => {
    let s = drawCard(newGame(), 'policy', 'infrastructure');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(s.fund).toBe(120);
    expect(s.players.map((p) => p.cash)).toEqual([1460, 1460, 1460]);
  });

  it('Price War breaks every cartel for the round', () => {
    let s = edit(own(own(newGame(), 0, 6, 7), 1, 8), (x) => (x.groups.coffee.strategy = { 0: 'collude', 1: 'collude' }));
    expect(effectivePi(s, 'coffee')).toBe(1.5);
    s = drawCard(s, 'shock', 'price-war');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(effectivePi(s, 'coffee')).toBe(1);
  });

  it('Patent Granted lets a lone firm charge the monopoly price', () => {
    let s = drawCard(own(newGame(), 0, 33), 'policy', 'patent');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(rentFor(s, 33, 7)).toBe(44);
  });

  it('opens a debt when a card cost exceeds cash', () => {
    let s = drawCard(edit(own(newGame(), 0, 1, 3), (x) => {
      x.props[1].level = 3;
      x.props[3].level = 3;
      x.players[0].cash = 10;
    }), 'shock', 'oil-spike');
    s = act(s, { type: 'ACK_CARD' }).state;
    expect(s.phase).toBe('debt');
  });

  it('describes every card with a title, text and graph', () => {
    for (const c of CARDS) {
      expect(c.title.length).toBeGreaterThan(3);
      expect(c.text.length).toBeGreaterThan(20);
      expect(cardById(c.id)).toBe(c);
    }
  });
});

describe('concepts and insights', () => {
  it('unlocks opportunity cost on the first purchase only', () => {
    let s = act(newGame([[3, 4], [1, 2], [1, 2], [1, 1]]), { type: 'ROLL' }).state;
    const first = act(s, { type: 'BUY' });
    expect(first.events).toContainEqual({ t: 'concept', id: 'opportunity-cost' });
    expect(first.state.concepts).toContain('opportunity-cost');
    s = edit(first.state, (x) => {
      x.phase = 'buy';
      x.pending = { kind: 'buy', space: 8 };
    });
    const second = act(s, { type: 'BUY' });
    expect(kinds(second.events)).not.toContain('concept');
  });

  it('explains a Vickrey auction result', () => {
    const s = newGame();
    const text = insightFor({ t: 'auction', space: 7, bids: { 0: 120, 1: 90, 2: 0 }, winner: 0, price: 90 }, s);
    expect(text).toMatch(/second-highest/);
  });

  it('rejects acknowledging a card when none is showing', () => {
    expect(applyAction(newGame(), { type: 'ACK_CARD' }).error).toBeTruthy();
  });
});
