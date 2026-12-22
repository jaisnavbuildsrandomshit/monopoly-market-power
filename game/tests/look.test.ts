import { describe, expect, it } from 'vitest';
import { cleanLook, DEFAULT_LOOK } from '../src/cosmetics/types';
import { createGame } from '../src/engine/engine';

describe('looks', () => {
  it('keeps a valid look as it is', () => {
    const look = { ...DEFAULT_LOOK, outfit: 2, hair: 4, hat: 'viking' as const, eyewear: 'none' as const, piece: 'mini' as const, finish: 'holo' as const };
    expect(cleanLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
  });

  it('replaces anything unknown with the default', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK);
    expect(cleanLook({ outfit: 99, hair: 'red', hat: '<script>', eyewear: 7, finish: 'plutonium', dice: {}, extra: 1 })).toEqual(DEFAULT_LOOK);
  });

  it('rides along on the player without touching the rules', () => {
    const seat = { name: 'A', color: '#fff', token: 'rocket' as const, bot: null };
    const g = createGame({ seats: [{ ...seat, look: { ...DEFAULT_LOOK, dice: 'onyx' } }, { ...seat, name: 'B', token: 'gear' }], seed: 1 });
    expect(g.players[0].look?.dice).toBe('onyx');
    expect('look' in g.players[1]).toBe(false);
  });
});
