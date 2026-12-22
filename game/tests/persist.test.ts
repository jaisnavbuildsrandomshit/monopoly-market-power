import { describe, it, expect } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameEvent, GameState } from '../src/engine/types';
import { loadGame, saveGame, SAVE_KEY } from '../src/store/persist';
import { eventDuration } from '../src/store/director';
import { seat } from './helpers';

function actor(s: GameState): number {
  const p = s.pending;
  if (p?.kind === 'auction') return p.bidders.find((b) => p.bids[b] === undefined)!;
  if (p?.kind === 'trade') return p.offer.to;
  return s.current;
}

function run(s: GameState, steps: number): GameState {
  for (let k = 0; k < steps && s.phase !== 'gameOver'; k++) {
    const r = applyAction(s, botAction(s, actor(s))!);
    if (r.error) throw new Error(r.error);
    s = r.state;
  }
  return s;
}

const fresh = () =>
  createGame({ seats: [seat('A', 'ada'), seat('B', 'rex'), seat('C', 'penny')], seed: 11, maxRounds: 25 });

describe('persistence', () => {
  it('state survives JSON round trip and continues', () => {
    const mid = run(fresh(), 40);
    const restored: GameState = JSON.parse(JSON.stringify(mid));
    expect(JSON.stringify(run(restored, 40))).toBe(JSON.stringify(run(mid, 40)));
  });

  it('saves to and loads from storage, ignoring junk', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const s = run(fresh(), 10);
    saveGame(s, storage);
    expect(loadGame(storage)).toEqual(JSON.parse(JSON.stringify(s)));
    mem.set(SAVE_KEY, '{not json');
    expect(loadGame(storage)).toBe(null);
    mem.set(SAVE_KEY, JSON.stringify({ v: 99 }));
    expect(loadGame(storage)).toBe(null);
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => undefined,
    };
    expect(() => saveGame(fresh(), broken)).not.toThrow();
    expect(loadGame(broken)).toBe(null);
  });
});

describe('director timing', () => {
  it('scales event durations with speed and walks longer paths longer', () => {
    const walk: GameEvent = { t: 'move', player: 0, path: [1, 2, 3, 4], kind: 'walk' };
    expect(eventDuration(walk, 1)).toBeGreaterThan(eventDuration({ t: 'move', player: 0, path: [1], kind: 'walk' }, 1));
    expect(eventDuration(walk, 2)).toBeCloseTo(eventDuration(walk, 1) / 2, 5);
    expect(eventDuration({ t: 'concept', id: 'monopoly' }, 1)).toBe(0);
  });
});

it('resumes an old open invoice for its original amount and keeps the random sequence', () => {
  const old = { ...fresh(), phase: 'duel', pending: { kind: 'duel', owner: 1, rent: 45, space: 1 }, sideBet: null };
  const saved = loadGame({ getItem: () => JSON.stringify(old), setItem() {}, removeItem() {} })!;
  expect(saved.phase).toBe('debt');
  expect(saved.rng).toBe(old.rng);
  expect(saved).not.toHaveProperty('sideBet');
  const paid = applyAction(saved, { type: 'PAY_DEBT' });
  expect(paid.error).toBeFalsy();
  expect(paid.state.players[1].cash).toBe(old.players[1].cash + 45);
});

it('lets routine transfers fly during the next action and leaves big rents visible', () => {
  const pay = { t: 'pay', from: 1, to: 2, reason: 'Rent', amount: 20 } as const;
  expect(eventDuration(pay, 1)).toBe(0);
  expect(eventDuration({ ...pay, amount: 250 }, 1)).toBeGreaterThan(0.7);
  expect(eventDuration({ ...pay, amount: 250, to: 'bank' }, 1)).toBe(0);
});
