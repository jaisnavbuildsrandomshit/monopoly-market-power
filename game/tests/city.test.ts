import { describe, expect, it } from 'vitest';
import { DISTRICTS, START_CASH } from '../src/city/sim/config';
import { createCity } from '../src/city/sim/sim';
import type { BotId, CityState } from '../src/city/sim/types';

/** A city with the given seats: null is a person, a BotId is a bot. */
function newCity(seats: (BotId | null)[] = [null, null], extra: { seed?: number; maxDays?: number } = {}): CityState {
  const names = ['Ana', 'Ben', 'Cy', 'Dee'];
  return createCity({
    companies: seats.map((bot, k) => ({ name: names[k], color: '#ffffff', bot })),
    seed: extra.seed ?? 7,
    maxDays: extra.maxDays,
  });
}

describe('a new city', () => {
  it('a new city has 32 plots in four districts and every company starts with START_CASH', () => {
    const s = newCity([null, 'undercutter', 'colluder']);
    expect(s.plots).toHaveLength(32);
    for (let d = 0; d < DISTRICTS.length; d++) expect(s.plots.filter((p) => p.district === d)).toHaveLength(8);
    expect(s.plots[0].space).toBe(1);
    expect(s.plots.every((p) => p.space % 9 !== 0)).toBe(true);
    expect(s.plots.every((p) => p.district === Math.floor(p.space / 9))).toBe(true);
    expect(s.plots.map((p) => p.index)).toEqual([...Array(32).keys()]);
    expect(s.day).toBe(1);
    expect(s.phase).toBe('trading');
    expect(s.shops).toEqual([]);
    expect(s.companies).toHaveLength(3);
    expect(s.companies.every((c) => c.cash === START_CASH && !c.out)).toBe(true);
    expect(s.companies.map((c) => c.id)).toEqual([0, 1, 2]);
    expect(s.companies[1].bot).toBe('undercutter');
    expect(s.winner).toBeNull();
    // Plain data: it survives a network round trip unchanged.
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('is reproducible from its seed', () => {
    expect(newCity([null, null], { seed: 42 })).toEqual(newCity([null, null], { seed: 42 }));
  });
});
