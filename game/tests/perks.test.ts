import { describe, it, expect } from 'vitest';
import { GROUPS } from '../src/engine/board';
import { applyAction, createGame, paydayFor, plantCostFor, rentFor } from '../src/engine/engine';
import { INTEREST_CAP, OLD_MONEY_CASH, VOLATILE_WAGES } from '../src/engine/perks';
import type { GameConfig, GameState, TokenKind } from '../src/engine/types';
import { act, edit, seat } from './helpers';

/** Seat i gets tokens[i]. Player 0 rolls first. */
function withTokens(tokens: TokenKind[], perks: boolean, dice: [number, number][] = [], extra: Partial<GameConfig> = {}): GameState {
  return createGame({
    seats: tokens.map((token, i) => ({ ...seat(`P${i}`), token })),
    seed: 7,
    maxRounds: 25,
    dice,
    perks,
    ...extra,
  });
}

/** Player 1 owns Farmers Market (rent 10) at plant level 2 (rent 90); player 0 lands on it. */
function rentSetup(visitor: TokenKind, owner: TokenKind, perks: boolean) {
  return edit(withTokens([visitor, owner], perks, [[6, 6]]), (s) => {
    s.props[12] = { owner: 1, level: 2, mortgaged: false };
  });
}

describe('perks: off by default', () => {
  it('changes nothing when perks are off', () => {
    const s = rentSetup('diamond', 'bars', false);
    expect(s.perks).toBe(false);
    expect(rentFor(s, 12, 12)).toBe(90);
    const r = act(s, { type: 'ROLL' });
    const pay = r.events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(90);
    expect(pay && pay.t === 'pay' && pay.reason).toBe('Rent at Farmers Market');
  });

  it('gives nobody extra cash or cheaper plants when perks are off', () => {
    const s = withTokens(['crown', 'gear'], false);
    expect(s.players[0].cash).toBe(1500);
    expect(plantCostFor(s, 1, 'street')).toBe(GROUPS.street.plantCost);
  });
});

describe('perks: rent', () => {
  it('Charm: Vivienne pays 20% less, and the pay event and reason show it', () => {
    const s = rentSetup('diamond', 'rocket', true);
    expect(rentFor(s, 12, 12, 0)).toBe(72);
    const r = act(s, { type: 'ROLL' });
    const pay = r.events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(72);
    expect(pay && pay.t === 'pay' && pay.reason).toContain('charm');
    expect(r.state.players[0].cash).toBe(1500 - 72);
    expect(r.state.players[1].cash).toBe(1500 + 72);
    expect(r.state.log.at(-1)?.text ?? '').toBeTruthy();
  });

  it('Muscle: Big Lou collects 10% more', () => {
    const s = rentSetup('rocket', 'bars', true);
    expect(rentFor(s, 12, 12)).toBe(99);
    const r = act(s, { type: 'ROLL' });
    const pay = r.events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(99);
    expect(pay && pay.t === 'pay' && pay.reason).toContain('muscle');
  });

  it('multiplies both rent perks and rounds once', () => {
    const s = rentSetup('diamond', 'bars', true);
    expect(rentFor(s, 12, 12)).toBe(79); // 90 × 0.8 × 1.1 = 79.2
    const pay = act(s, { type: 'ROLL' }).events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(79);
    expect(pay && pay.t === 'pay' && pay.reason).toMatch(/charm.*muscle/);
  });

  it('does not give the owner a charm discount on their own properties', () => {
    const s = rentSetup('rocket', 'diamond', true);
    expect(rentFor(s, 12, 12, 1)).toBe(90);
    expect(rentFor(s, 12, 12, 0)).toBe(90);
  });

  it('applies to utilities and networks too', () => {
    const s = edit(withTokens(['diamond', 'bars'], true), (x) => {
      x.props[11] = { owner: 1, level: 0, mortgaged: false };
      x.props[5] = { owner: 1, level: 0, mortgaged: false };
    });
    expect(rentFor(s, 11, 10)).toBe(Math.round(10 * 5 * 0.8 * 1.1 + 1e-9));
    expect(rentFor(s, 5, 7)).toBe(Math.round(25 * 0.8 * 1.1 + 1e-9));
  });
});

describe('perks: building', () => {
  const owning = (token: TokenKind, perks: boolean) =>
    edit(withTokens([token, 'rocket'], perks), (s) => {
      for (const m of GROUPS.fresh.members) s.props[m] = { owner: 0, level: 0, mortgaged: false };
    });

  it('Tinkerer: plants cost Ida 20% less', () => {
    const s = owning('gear', true);
    expect(plantCostFor(s, 0, 'fresh')).toBe(80);
    const r = act(s, { type: 'BUILD', space: GROUPS.fresh.members[0] });
    expect(r.state.players[0].cash).toBe(1500 - 80);
    const pay = r.events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(80);
  });

  it('Tinkerer can afford a plant with less cash', () => {
    const s = edit(owning('gear', true), (x) => (x.players[0].cash = 85));
    expect(applyAction(s, { type: 'BUILD', space: GROUPS.fresh.members[0] }).error).toBeUndefined();
    const t = edit(owning('rocket', true), (x) => (x.players[0].cash = 85));
    expect(applyAction(t, { type: 'BUILD', space: GROUPS.fresh.members[0] }).error).toMatch(/\$100/);
  });

  it('others and perks-off pay full price', () => {
    expect(plantCostFor(owning('rocket', true), 0, 'fresh')).toBe(100);
    expect(plantCostFor(owning('gear', false), 0, 'fresh')).toBe(100);
  });
});

describe('perks: payday', () => {
  const passing = (tokens: TokenKind[], perks: boolean, cash: number, seed = 7) =>
    edit(withTokens(tokens, perks, [[1, 2]], { seed }), (s) => {
      s.players[0].pos = 34;
      s.players[0].cash = cash;
    });

  it('Compound interest: Agatha earns 5% of her cash at payday', () => {
    const s = passing(['piggy', 'rocket'], true, 1000);
    expect(paydayFor(s, 0).items).toEqual([{ label: 'Compound interest', amount: 50 }]);
    const r = act(s, { type: 'ROLL' });
    expect(r.state.players[0].cash).toBe(1000 + 200 + 50);
  });

  it('Compound interest is capped at $50', () => {
    const s = passing(['piggy', 'rocket'], true, 5000);
    expect(paydayFor(s, 0).items[0].amount).toBe(INTEREST_CAP);
    expect(act(s, { type: 'ROLL' }).state.players[0].cash).toBe(5000 + 200 + INTEREST_CAP);
  });

  it('no interest for others or with perks off', () => {
    expect(paydayFor(passing(['rocket', 'rocket'], true, 1000), 0).items).toEqual([]);
    expect(paydayFor(passing(['piggy', 'rocket'], false, 1000), 0).items).toEqual([]);
  });

  it('Volatile income: Jet gets a wage from $120 to $360 in steps of $20, and it varies', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const r = act(passing(['rocket', 'diamond'], true, 1000, seed), { type: 'ROLL' });
      const p = r.events.find((e) => e.t === 'payday');
      if (!p || p.t !== 'payday') throw new Error('no payday');
      expect(VOLATILE_WAGES).toContain(p.wage);
      expect(p.net).toBe(p.wage);
      expect(r.state.players[0].cash).toBe(1000 + p.wage);
      seen.add(p.wage);
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(120);
    expect(Math.max(...seen)).toBeLessThanOrEqual(360);
  });

  it('Volatile income is deterministic for a seed, and flat when perks are off', () => {
    const a = act(passing(['rocket', 'diamond'], true, 1000, 5), { type: 'ROLL' }).state.players[0].cash;
    const b = act(passing(['rocket', 'diamond'], true, 1000, 5), { type: 'ROLL' }).state.players[0].cash;
    expect(a).toBe(b);
    expect(act(passing(['rocket', 'diamond'], false, 1000, 5), { type: 'ROLL' }).state.players[0].cash).toBe(1200);
  });
});

describe('perks: old money', () => {
  it('starts Lord Percival with $100 extra', () => {
    const s = withTokens(['crown', 'rocket'], true);
    expect(s.players[0].cash).toBe(1500 + OLD_MONEY_CASH);
    expect(s.players[1].cash).toBe(1500);
  });

  it('takes 20% off Sales Tax and says so', () => {
    const s = withTokens(['crown', 'rocket'], true, [[2, 2]]);
    const r = act(s, { type: 'ROLL' });
    const pay = r.events.find((e) => e.t === 'pay');
    expect(pay && pay.t === 'pay' && pay.amount).toBe(80);
    expect(pay && pay.t === 'pay' && pay.reason).toContain('old money');
    expect(r.state.fund).toBe(80);
  });

  it('takes 20% off the court settlement', () => {
    const s = edit(withTokens(['crown', 'rocket'], true), (x) => {
      x.players[0].inCourt = true;
      x.players[0].pos = 9;
    });
    const r = act(s, { type: 'PAY_BAIL' });
    expect(r.state.players[0].cash).toBe(1600 - 40);
    expect(r.state.fund).toBe(40);
  });

  it('charges others in full', () => {
    const r = act(withTokens(['rocket', 'crown'], true, [[2, 2]]), { type: 'ROLL' });
    expect(r.state.fund).toBe(100);
  });
});
