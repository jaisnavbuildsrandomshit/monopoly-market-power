import { describe, expect, it } from 'vitest';
import { allKeys, freeKeys, HAIR_NAMES, ITEM_TABLES, OUTFIT_WAYS, priceOf, SKIN_NAMES } from '../src/cosmetics/catalog';
import { awardBreakdown, awardIn, awardInputFor, botLook, buyIn, cleanProfile, freshProfile, fullRounds, loadProfile, localSeatOf, PROFILE_KEY, randomLookFrom, saveProfile, TOKENS, wearIn } from '../src/cosmetics/profile';
import { suggestedRivals, tableFor } from '../src/cosmetics/seats';
import { AURAS, cleanLook, DEFAULT_LOOK, DICE, EYEWEAR, FINISHES, HAIR_COLORS, HATS, HEADS, NECKWEAR, OUTFITS, PIECES, SKIN_TONES } from '../src/cosmetics/types';
import { createGame } from '../src/engine/engine';
import { seat } from './helpers';

const LISTS = { hat: HATS, eyewear: EYEWEAR, neck: NECKWEAR, head: HEADS, aura: AURAS, finish: FINISHES, piece: PIECES, dice: DICE } as const;

describe('catalogue', () => {
  it('describes every id exactly once, and nothing else', () => {
    for (const kind of Object.keys(LISTS) as (keyof typeof LISTS)[]) {
      expect(Object.keys(ITEM_TABLES[kind]).sort(), kind).toEqual([...LISTS[kind]].sort());
    }
  });
  it('has names, jokes and sensible prices', () => {
    for (const kind of Object.keys(ITEM_TABLES) as (keyof typeof ITEM_TABLES)[]) {
      for (const item of Object.values(ITEM_TABLES[kind])) {
        expect(item.name.length).toBeGreaterThan(2);
        expect(item.blurb.endsWith('.')).toBe(true);
        expect(item.price === 0 || (item.price >= 40 && item.price <= 900)).toBe(true);
      }
    }
  });
  it('makes about a third of each list free', () => {
    for (const kind of ['hat', 'eyewear', 'neck', 'head', 'aura', 'finish', 'dice'] as const) {
      const items = Object.values(ITEM_TABLES[kind]);
      const share = items.filter((i) => i.price === 0).length / items.length;
      expect(share, kind).toBeGreaterThanOrEqual(0.25);
      expect(share, kind).toBeLessThanOrEqual(0.5);
    }
  });
  it('gives each character four colourways, the first free, the last rare', () => {
    expect(OUTFITS).toBe(4);
    for (const t of TOKENS) {
      const ways = OUTFIT_WAYS[t];
      expect(ways).toHaveLength(4);
      expect(ways[0].price).toBe(0);
      expect(ways[1].price).toBeLessThanOrEqual(120);
      expect(ways[2].price).toBeLessThanOrEqual(120);
      expect(ways[3].rarity).toBe('rare');
      for (const w of ways) expect(w.swatch).toHaveLength(3);
    }
  });
  it('names every hair colour and skin tone', () => {
    expect(HAIR_NAMES).toHaveLength(HAIR_COLORS.length);
    expect(SKIN_NAMES).toHaveLength(SKIN_TONES.length);
  });
  it('knows prices by kind', () => {
    expect(priceOf('hat', 'cone')).toBe(120);
    expect(priceOf('outfit', 'rocket:3')).toBe(OUTFIT_WAYS.rocket[3].price);
    expect(priceOf('hat', 'nope')).toBeNull();
    expect(new Set(allKeys()).size).toBe(allKeys().length);
  });
});

describe('profile', () => {
  it('starts with 150 chips and the free things', () => {
    const p = freshProfile();
    expect(p.chips).toBe(150);
    expect(p.owned.sort()).toEqual(freeKeys().sort());
  });
  it('buys once, and not when too dear', () => {
    const p = freshProfile();
    const bought = buyIn(p, 'hat', 'cone')!;
    expect(bought.chips).toBe(30);
    expect(bought.owned).toContain('hat:cone');
    expect(buyIn(bought, 'hat', 'cone')).toBeNull();
    expect(buyIn(p, 'head', 'possum')).toBeNull();
    expect(buyIn(p, 'hat', 'nonsense')).toBeNull();
    expect(buyIn(p, 'hat', 'fedora')).toBeNull();
  });
  it('lets you wear only what you own', () => {
    const p = freshProfile();
    const same = wearIn(p, 'rocket', { hat: 'cone', outfit: 3, dice: 'gold' });
    expect(same.looks.rocket).toEqual(DEFAULT_LOOK);
    const bought = buyIn(p, 'hat', 'cone')!;
    const worn = wearIn(bought, 'rocket', { hat: 'cone', neck: 'pearls' });
    expect(worn.looks.rocket.hat).toBe('cone');
    expect(worn.looks.rocket.neck).toBeNull();
    expect(worn.looks.diamond.hat).toBeNull();
    // Hair and skin are free.
    expect(wearIn(p, 'bars', { hair: 4, skin: 2 }).looks.bars).toMatchObject({ hair: 4, skin: 2 });
    // Outfits belong to one character.
    const out = buyIn(p, 'outfit', 'rocket:1')!;
    expect(wearIn(out, 'rocket', { outfit: 1 }).looks.rocket.outfit).toBe(1);
    expect(wearIn(out, 'bars', { outfit: 1 }).looks.bars.outfit).toBe(0);
  });
  it('makes random looks from owned things only', () => {
    const p = freshProfile();
    let n = 0;
    const rng = () => ((n = (n * 9301 + 49297) % 233280 || 7) / 233280);
    for (let k = 0; k < 60; k++) {
      const look = randomLookFrom(p, TOKENS[k % 6], rng);
      expect(cleanLook(look)).toEqual(look);
      expect(wearIn(p, TOKENS[k % 6], look).looks[TOKENS[k % 6]]).toEqual(look);
    }
  });
  it('cleans junk from storage and survives broken storage', () => {
    expect(cleanProfile(null).chips).toBe(150);
    const dirty = cleanProfile({ chips: -5, owned: ['hat:cone', 'hat:bogus', 7], looks: { rocket: { hat: 'cone', dice: 'gold' } }, favourite: 'toaster', name: '  ', stats: { games: 'x', wins: 3 } });
    expect(dirty.chips).toBe(150);
    expect(dirty.owned).toContain('hat:cone');
    expect(dirty.owned).not.toContain('hat:bogus');
    expect(dirty.looks.rocket.hat).toBe('cone');
    expect(dirty.looks.rocket.dice).toBe('ivory');
    expect(dirty.favourite).toBe('rocket');
    expect(dirty.name).toBe('You');
    expect(dirty.stats).toEqual({ games: 0, wins: 3 });
    const throwing = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, removeItem: () => {} };
    expect(loadProfile(throwing).chips).toBe(150);
    expect(() => saveProfile(freshProfile(), throwing)).not.toThrow();
    expect(loadProfile(null).chips).toBe(150);
  });
  it('round trips through storage', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const p = wearIn(buyIn(freshProfile(), 'hat', 'cone')!, 'gear', { hat: 'cone' });
    saveProfile(p, storage);
    expect(mem.has(PROFILE_KEY)).toBe(true);
    expect(loadProfile(storage)).toEqual(p);
  });
});

describe('awards', () => {
  it('adds up the breakdown', () => {
    expect(awardBreakdown({ finished: true, won: true, monopolies: 2, rounds: 12 }).total).toBe(60 + 90 + 30 + 60);
    expect(awardBreakdown({ finished: true, won: false, monopolies: 0, rounds: 3 }).total).toBe(60 + 15);
    expect(awardBreakdown({ finished: true, won: false, monopolies: 0, rounds: 100 }).lines.at(-1)!.amount).toBe(60);
    expect(awardBreakdown({ finished: false, won: true, monopolies: 0, rounds: 0 }).total).toBe(0);
  });
  it('pays a game once', () => {
    const input = { finished: true, won: true, monopolies: 1, rounds: 10 };
    const first = awardIn(freshProfile(), '5:12', input)!;
    expect(first.profile.chips).toBe(150 + first.result.total);
    expect(first.profile.stats).toEqual({ games: 1, wins: 1 });
    expect(awardIn(first.profile, '5:12', input)).toBeNull();
    expect(awardIn(first.profile, '6:12', input)!.profile.stats.games).toBe(2);
  });
  it('reads a real finished game', () => {
    const g = createGame({ seats: [seat('A', null), seat('B', 'rex')], seed: 3, maxRounds: 5 });
    g.phase = 'gameOver';
    g.round = 5;
    expect(fullRounds(g)).toBe(5);
    expect(awardInputFor(g, 0, true)).toEqual({ finished: true, won: true, monopolies: 0, rounds: 5 });
    g.maxRounds = null;
    expect(fullRounds(g)).toBe(4);
  });
  it('finds the local seat', () => {
    const g = createGame({ seats: [seat('A', 'ada'), { ...seat('B', null), token: 'crown' }, { ...seat('C', null), token: 'gear' }], seed: 1 });
    expect(localSeatOf(g, 'gear')).toBe(2);
    expect(localSeatOf(g, 'rocket')).toBe(1);
    expect(localSeatOf(g, 'gear', 1)).toBe(1);
    expect(localSeatOf(g, 'gear', 9)).toBeNull();
  });
});

describe('bots and quick game', () => {
  it('gives bots a valid look that is the same for the same seed', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const t of TOKENS) {
        const look = botLook(t, seed * 1013);
        expect(cleanLook(look)).toEqual(look);
        expect(botLook(t, seed * 1013)).toEqual(look);
      }
    }
    const looks = new Set(Array.from({ length: 30 }, (_, s) => JSON.stringify(botLook('rocket', s))));
    expect(looks.size).toBeGreaterThan(20);
  });
  it('suggests three different rivals, never the character you play', () => {
    for (const t of TOKENS) {
      const rivals = suggestedRivals(t);
      expect(rivals.length).toBe(3);
      expect(new Set([t, ...rivals]).size, t).toBe(4);
    }
    expect(suggestedRivals('rocket')).toEqual(['diamond', 'bars', 'piggy']);
  });
  it('seats you first and the rivals you chose under their own names', () => {
    const table = tableFor({ name: 'Me', token: 'diamond', look: DEFAULT_LOOK }, ['gear', 'crown'], 9);
    expect(table.map((s) => s.token)).toEqual(['diamond', 'gear', 'crown']);
    expect(table.map((s) => s.name)).toEqual(['Me', 'Ida', 'Percival']);
    expect(table[0].bot).toBe(null);
    expect(table.slice(1).every((s) => s.bot && s.look)).toBe(true);
    expect(new Set(table.map((s) => s.color)).size).toBe(3);
    expect(tableFor({ name: '', token: 'rocket', look: DEFAULT_LOOK }, ['piggy'], 9)[0].name).toBe('You');
    expect(() => createGame({ seats: table, seed: 9 })).not.toThrow();
  });
});
