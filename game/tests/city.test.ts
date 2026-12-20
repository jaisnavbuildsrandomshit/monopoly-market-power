import { describe, expect, it } from 'vitest';
import { DAY_TICKS, DISTRICTS, MARKETS, SIZES, START_CASH } from '../src/city/sim/config';
import { createCity, demandShare, effectivePrice, monopolyPrice, step } from '../src/city/sim/sim';
import type { AdLevel, BotId, CityState, Flow, Ledger, MarketId, Shop, ShopSize, Walkaway } from '../src/city/sim/types';

/** A city with the given seats: null is a person, a BotId is a bot. */
function newCity(seats: (BotId | null)[] = [null, null], extra: { seed?: number; maxDays?: number } = {}): CityState {
  const names = ['Ana', 'Ben', 'Cy', 'Dee'];
  return createCity({
    companies: seats.map((bot, k) => ({ name: names[k], color: '#ffffff', bot })),
    seed: extra.seed ?? 7,
    maxDays: extra.maxDays,
  });
}

/** Put a shop straight into a copy of the state (test setup, no command). */
function addShop(s: CityState, o: { owner: number; plot: number; market: MarketId; price: number; size?: ShopSize; ads?: AdLevel }): CityState {
  const next = structuredClone(s);
  next.shops.push({ id: next.nextId++, plot: o.plot, owner: o.owner, market: o.market, size: o.size ?? 1, price: o.price, ads: o.ads ?? 0, salesToday: 0, revenueToday: 0, capLeft: 0 });
  return next;
}

/** Step tick by tick, collecting what the scene would be shown. */
function run(s: CityState, ticks: number) {
  const flows: Flow[] = [];
  const walkaways: Walkaway[] = [];
  let state = s;
  for (let k = 0; k < ticks; k++) {
    const r = step(state, 1);
    state = r.state;
    flows.push(...r.flows);
    walkaways.push(...r.walkaways);
  }
  return { state, flows, walkaways };
}

const unitCost = (sh: Shop) => MARKETS[sh.market].mc * SIZES[sh.size].mcMult;
const profitOf = (sh: Shop) => sh.revenueToday - sh.salesToday * unitCost(sh);
const ledgerValues = (l: Ledger) => [l.sales, l.revenue, l.cs, l.ps, l.dwl, l.pricedOut];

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

describe('customers, choice and the clock', () => {
  it('demand falls along a straight line to the maximum price', () => {
    expect(demandShare('coffee', 0)).toBe(1);
    expect(demandShare('coffee', 4)).toBeCloseTo(0.5);
    expect(demandShare('coffee', 8)).toBe(0);
    expect(demandShare('coffee', 99)).toBe(0);
    expect(demandShare('coffee', -3)).toBe(1);
    expect(monopolyPrice('coffee')).toBeCloseTo(4.75);
    expect(monopolyPrice('pharmacy')).toBeCloseTo(37.5);
  });

  it('a lone coffee shop at the monopoly price earns more over a day than at marginal cost', () => {
    const base = newCity();
    const mc = MARKETS.coffee.mc * SIZES[3].mcMult;
    const atMonopoly = run(addShop(base, { owner: 0, plot: 0, market: 'coffee', size: 3, price: monopolyPrice('coffee') }), DAY_TICKS - 1).state;
    const atCost = run(addShop(base, { owner: 0, plot: 0, market: 'coffee', size: 3, price: mc }), DAY_TICKS - 1).state;
    expect(atMonopoly.phase).toBe('trading');
    const pm = atMonopoly.shops[0];
    const pc = atCost.shops[0];
    expect(profitOf(pm)).toBeGreaterThan(200);
    expect(profitOf(pc)).toBeCloseTo(0, 6);
    expect(profitOf(pm)).toBeGreaterThan(profitOf(pc));
    // Demand answers the price: the cheap shop serves far more customers.
    expect(pc.salesToday).toBeGreaterThan(pm.salesToday * 1.3);
    // Owner cash rises by the price of every sale at once.
    expect(atMonopoly.companies[0].cash).toBeCloseTo(START_CASH + pm.revenueToday, 6);
    expect(atMonopoly.today.coffee.sales).toBe(pm.salesToday);
    expect(atMonopoly.today.coffee.ps).toBeCloseTo(profitOf(pm), 6);
    expect(atMonopoly.today.coffee.cs).toBeGreaterThan(0);
    expect(atMonopoly.today.coffee.dwl).toBeGreaterThan(atCost.today.coffee.dwl);
    expect(atMonopoly.today.coffee.pricedOut).toBeGreaterThan(atCost.today.coffee.pricedOut);
  });

  it('two coffee shops in one district: the cheaper one sells more', () => {
    let s = addShop(newCity(), { owner: 0, plot: 0, market: 'coffee', size: 3, price: 4 });
    s = addShop(s, { owner: 1, plot: 1, market: 'coffee', size: 3, price: 5 });
    const end = run(s, 300).state;
    const [cheap, dear] = end.shops;
    expect(cheap.salesToday).toBeGreaterThan(100);
    expect(cheap.salesToday).toBeGreaterThan(dear.salesToday * 5);
  });

  it('customers from other districts walk over, fewer from further away', () => {
    // At 4 the shop has room for everyone, so only distance decides who comes.
    const s = addShop(newCity(), { owner: 0, plot: 0, market: 'coffee', size: 3, price: 4 });
    const { flows } = run(s, 400);
    const by = [0, 0, 0, 0];
    for (const f of flows) by[f.district] += f.n;
    expect(by[0]).toBeGreaterThan(by[1]);
    expect(by[0]).toBeGreaterThan(by[3]);
    expect(Math.min(by[1], by[3])).toBeGreaterThan(by[2]);
    expect(by[2]).toBeGreaterThan(0);
  });

  it('prices at the extremes', () => {
    const base = newCity();
    // Free coffee: it sells, and the loss is a finite number.
    const free = run(addShop(base, { owner: 0, plot: 0, market: 'coffee', price: 0 }), 300).state;
    expect(free.shops[0].salesToday).toBeGreaterThan(0);
    expect(Number.isFinite(profitOf(free.shops[0]))).toBe(true);
    expect(profitOf(free.shops[0])).toBeLessThan(0);
    // Above the maximum nothing sells, even with the strongest advertising.
    for (const price of [8.01, 8.5, 16, 1e9]) {
      const dear = run(addShop(base, { owner: 1, plot: 9, market: 'coffee', price, ads: 3 }), 300).state;
      expect(dear.shops[0].salesToday).toBe(0);
      expect(dear.today.coffee.sales).toBe(0);
      expect(dear.today.coffee.pricedOut).toBeGreaterThan(0);
      expect(dear.today.coffee.dwl).toBeGreaterThan(0);
      expect(dear.companies[1].cash).toBe(START_CASH);
    }
    // A mix of both: no NaN anywhere.
    let s = addShop(base, { owner: 0, plot: 0, market: 'pharmacy', price: 0, size: 3 });
    s = addShop(s, { owner: 1, plot: 20, market: 'pharmacy', price: 1e6, ads: 3 });
    s = addShop(s, { owner: 1, plot: 2, market: 'cinema', price: -5 });
    const mixed = run(s, 300).state;
    for (const m of Object.keys(mixed.today) as MarketId[]) for (const v of ledgerValues(mixed.today[m])) expect(Number.isFinite(v)).toBe(true);
    for (const c of mixed.companies) expect(Number.isFinite(c.cash)).toBe(true);
    for (const sh of mixed.shops) expect(Number.isFinite(effectivePrice(mixed, sh))).toBe(true);
  });

  it('capacity overflow spills customers to the next shop', () => {
    let s = addShop(newCity(), { owner: 0, plot: 0, market: 'coffee', size: 1, price: 2 });
    s = addShop(s, { owner: 1, plot: 1, market: 'coffee', size: 1, price: 4 });
    const ticks = 300;
    const { state, flows, walkaways } = run(s, ticks);
    const [cheap, dear] = state.shops;
    const capSales = (SIZES[1].cap * ticks) / 10;
    expect(cheap.salesToday).toBeLessThanOrEqual(capSales + 1e-9);
    expect(cheap.salesToday).toBeGreaterThan(capSales * 0.9);
    // Nobody prefers the dearer shop next door: everything it sells is overflow.
    expect(dear.salesToday).toBeGreaterThan(capSales * 0.5);
    // What the scene is told matches the books.
    const sold = (id: number) => flows.filter((f) => f.shop === id).reduce((a, f) => a + f.n, 0);
    expect(sold(cheap.id)).toBe(cheap.salesToday);
    expect(sold(dear.id)).toBe(dear.salesToday);
    expect(walkaways.some((w) => w.shop !== null && w.market === 'coffee')).toBe(true);
    const pricedOut = walkaways.filter((w) => w.shop === null).reduce((a, w) => a + w.n, 0);
    expect(pricedOut).toBe(state.today.coffee.pricedOut);
  });

  it('the trading day lasts DAY_SECONDS, then the recap begins', () => {
    const s = newCity();
    const almost = step(s, DAY_TICKS - 1).state;
    expect(almost.phase).toBe('trading');
    expect(almost.tick).toBe(DAY_TICKS - 1);
    expect(almost.phaseTicks).toBe(DAY_TICKS - 1);
    const done = step(almost, 1).state;
    expect(done.phase).toBe('recap');
    expect(done.phaseTicks).toBe(0);
    expect(done.tick).toBe(DAY_TICKS);
    // The input state is never changed.
    expect(s.tick).toBe(0);
  });

  it('markets without a shop send nobody and cost nothing', () => {
    const { state, flows, walkaways } = run(newCity(), 100);
    expect(flows).toEqual([]);
    expect(walkaways).toEqual([]);
    for (const m of Object.keys(state.today) as MarketId[]) expect(state.today[m].pricedOut).toBe(0);
  });
});
