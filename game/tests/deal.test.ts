import { beforeEach, describe, expect, it } from 'vitest';
import { GROUPS, SPACES } from '../src/engine/board';
import { CONCEPTS } from '../src/engine/concepts';
import { DEAL_EACH, openingEvents } from '../src/engine/deal';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState, TokenKind } from '../src/engine/types';
import { useGame } from '../src/store/gameStore';

const TOKENS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear'];
const seats = (n: number) => TOKENS.slice(0, n).map((token, i) => ({ name: `P${i}`, color: '#fff', token, bot: i ? ('ada' as const) : null }));
const deal = (seed: number, n = 4) => createGame({ seats: seats(n), seed, deal: true });
const handOf = (s: GameState, p: number) => Object.keys(s.props).map(Number).filter((i) => s.props[i].owner === p);

describe('the opening deal', () => {
  it('gives everybody two firms from different industries, never the same industry twice', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const n of [2, 3, 4]) {
        const s = deal(seed, n);
        const hands = s.players.map((p) => handOf(s, p.id));
        expect(hands.every((h) => h.length === DEAL_EACH)).toBe(true);
        const families = hands.flat().map((i) => SPACES[i].group ?? SPACES[i].kind);
        expect(new Set(families).size).toBe(n * DEAL_EACH);
        expect(families.every((f) => f === 'network' || f in GROUPS)).toBe(true);
      }
    }
  });

  it('is about fair: no hand is worth much more than another', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = deal(seed);
      const worth = s.players.map((p) => handOf(s, p.id).reduce((t, i) => t + SPACES[i].price!, 0));
      expect(Math.max(...worth) - Math.min(...worth)).toBeLessThanOrEqual(50);
    }
  });

  it('is the same for the same seed, costs nothing and is off unless asked for', () => {
    expect(deal(7)).toEqual(deal(7));
    const plain = createGame({ seats: seats(4), seed: 7 });
    expect(deal(7).players.map((p) => p.cash)).toEqual(plain.players.map((p) => p.cash));
    expect(plain.players.flatMap((p) => handOf(plain, p.id))).toEqual([]);
    expect(openingEvents(plain)).toEqual([]);
  });

  it('is shown card by card round the table, once, before the first roll', () => {
    const s = deal(3, 3);
    const ev = openingEvents(s);
    expect(ev.slice(0, 6).map((e) => (e.t === 'deal' ? e.player : null))).toEqual([0, 1, 2, 0, 1, 2]);
    expect(ev[6]).toEqual({ t: 'concept', id: 'endowment' });
    expect(CONCEPTS.endowment).toBeTruthy();
    expect(openingEvents(applyAction(s, { type: 'ROLL' }).state)).toEqual([]);
  });
});

describe('sitting down to a dealt game', () => {
  beforeEach(() => useGame.getState().quit());

  it('shows each firm changing hands as its card is dealt', () => {
    useGame.getState().newGame({ seats: seats(2), seed: 5, tips: false, deal: true });
    const first = useGame.getState();
    expect(first.queue.map((e) => e.t).slice(0, 4)).toEqual(['deal', 'deal', 'deal', 'deal']);
    expect(first.visual.owner.every((o) => o === null)).toBe(true);
    let t = 0;
    for (let k = 0; k < 400 && (useGame.getState().queue.length || useGame.getState().playing); k++) useGame.getState().tick((t += 50));
    const g = useGame.getState().game!;
    expect(useGame.getState().visual.owner).toEqual(Array.from({ length: SPACES.length }, (_, i) => g.props[i]?.owner ?? null));
    expect(g.turn).toBe(1);
    expect(g.phase).toBe('preRoll');
  });
});
