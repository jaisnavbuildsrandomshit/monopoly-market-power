import { describe, expect, it } from 'vitest';
import { ADS, DAY_TICKS, DISTRICTS, MARKETS, PATENT_COST, PATENT_DAYS, PERMIT_COST_MULT, PERMIT_DAYS, RECAP_TICKS, SIZES, START_CASH } from '../src/city/sim/config';
import { apply, checkCommand, createCity, demandShare, effectivePrice, hhi, monopolyPrice, netWorth, standings, step } from '../src/city/sim/sim';
import type { AdLevel, BotId, CityState, Command, Flow, Ledger, MarketId, Shop, ShopSize, Walkaway } from '../src/city/sim/types';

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

/** A changed copy of the state (test setup). */
function edit(s: CityState, fn: (x: CityState) => void): CityState {
  const next = structuredClone(s);
  fn(next);
  return next;
}

/** Apply a command and fail loudly if it was refused. */
function ok(s: CityState, cmd: Command): CityState {
  const r = apply(s, cmd);
  if (r.error) throw new Error(`${cmd.type} refused: ${r.error}`);
  return r.state;
}

const open = (company: number, plot: number, market: MarketId, size: ShopSize = 1): Command => ({ type: 'OPEN', company, plot, market, size });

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

describe('commands', () => {
  it('opening a shop spends openCost x size and prices it at the monopoly price when alone', () => {
    const r = apply(newCity(), open(0, 0, 'coffee', 2));
    expect(r.error).toBeUndefined();
    const s = r.state;
    expect(s.companies[0].cash).toBe(START_CASH - 2 * MARKETS.coffee.openCost);
    expect(s.shops).toHaveLength(1);
    expect(s.shops[0]).toMatchObject({ plot: 0, owner: 0, market: 'coffee', size: 2, price: 5, ads: 0, salesToday: 0, revenueToday: 0 });
    expect(r.news.some((n) => n.kind === 'open' && n.plot === 0 && n.company === 0)).toBe(true);
    expect(s.news.at(-1)?.text).toBe('Ana opened a coffee shop in Old Town.');
    // Rounded to the nearest 0.5.
    expect(ok(s, open(0, 1, 'groceries')).shops[1].price).toBe(21);
    expect(ok(s, open(1, 2, 'pharmacy')).shops[1].price).toBe(37.5);
    expect(ok(s, open(1, 3, 'cinema')).shops[1].price).toBe(11.5);
  });

  it('a shop opening next to a rival starts at the lowest rival price', () => {
    let s = ok(newCity([null, null, null]), open(0, 0, 'coffee'));
    s = ok(s, { type: 'PRICE', company: 0, shop: s.shops[0].id, price: 3.2 });
    s = ok(s, open(2, 2, 'coffee'));
    s = ok(s, { type: 'PRICE', company: 2, shop: s.shops[1].id, price: 4.1 });
    s = ok(s, open(1, 1, 'coffee'));
    expect(s.shops[2].price).toBe(3.2);
    // Alone in another district: the monopoly price again.
    s = ok(s, open(1, 9, 'coffee'));
    expect(s.shops[3].price).toBe(5);
  });

  it('refuses a taken plot, a short purse and things that do not exist', () => {
    const s = ok(newCity(), open(0, 0, 'coffee'));
    const taken = apply(s, open(1, 0, 'food'));
    expect(taken.error).toBe('That plot is taken.');
    expect(taken.state).toBe(s);
    expect(taken.news).toEqual([]);
    const poor = edit(s, (x) => {
      x.companies[1].cash = MARKETS.coffee.openCost - 1;
    });
    expect(apply(poor, open(1, 1, 'coffee')).error).toBe('Not enough cash.');
    expect(apply(s, open(1, 1, 'cinema', 3)).error).toBe('Not enough cash.');
    expect(apply(s, open(1, 32, 'coffee')).error).toBe('There is no such plot.');
    expect(apply(s, open(1, -1, 'coffee')).error).toBe('There is no such plot.');
    expect(apply(s, open(1, 1, 'bakery' as MarketId)).error).toBe('There is no such market.');
    expect(apply(s, open(1, 1, 'coffee', 4 as ShopSize)).error).toBe('Pick a size from 1 to 3.');
    expect(apply(s, open(5, 1, 'coffee')).error).toBe('There is no such company.');
    // checkCommand gives the same answer without applying anything.
    expect(checkCommand(s, open(1, 0, 'food'))).toBe('That plot is taken.');
    expect(checkCommand(s, open(1, 1, 'food'))).toBeNull();
  });

  it('closing a shop refunds 40% of what it cost to open', () => {
    let s = ok(newCity(), open(0, 0, 'groceries', 2));
    const id = s.shops[0].id;
    s = ok(s, { type: 'CLOSE', company: 0, shop: id });
    expect(s.shops).toEqual([]);
    expect(s.companies[0].cash).toBe(START_CASH - 1000 + 400);
    expect(apply(s, { type: 'CLOSE', company: 0, shop: id }).error).toBe('That shop has closed.');
  });

  it('every command for a shop checks that the shop is yours', () => {
    const s = ok(newCity(), open(0, 0, 'coffee'));
    const id = s.shops[0].id;
    const tries: Command[] = [
      { type: 'CLOSE', company: 1, shop: id },
      { type: 'PRICE', company: 1, shop: id, price: 2 },
      { type: 'ADS', company: 1, shop: id, level: 2 },
      { type: 'SIZE', company: 1, shop: id, size: 2 },
    ];
    for (const cmd of tries) expect(apply(s, cmd).error).toBe('That is not your shop.');
  });

  it('prices are held between 0 and twice the maximum', () => {
    let s = ok(newCity(), open(0, 0, 'coffee'));
    const id = s.shops[0].id;
    s = ok(s, { type: 'PRICE', company: 0, shop: id, price: -4 });
    expect(s.shops[0].price).toBe(0);
    s = ok(s, { type: 'PRICE', company: 0, shop: id, price: 1000 });
    expect(s.shops[0].price).toBe(2 * MARKETS.coffee.pmax);
    s = ok(s, { type: 'PRICE', company: 0, shop: id, price: 3.456 });
    expect(s.shops[0].price).toBe(3.46);
    expect(apply(s, { type: 'PRICE', company: 0, shop: id, price: Number.NaN }).error).toBe('Enter a price.');
    expect(apply(s, { type: 'PRICE', company: 0, shop: id, price: '4' as unknown as number }).error).toBe('Enter a price.');
  });

  it('ads run from 0 to 3, and a bigger shop pays the difference in open cost', () => {
    let s = ok(newCity(), open(0, 0, 'food'));
    const id = s.shops[0].id;
    s = ok(s, { type: 'ADS', company: 0, shop: id, level: 3 });
    expect(s.shops[0].ads).toBe(3);
    expect(apply(s, { type: 'ADS', company: 0, shop: id, level: 4 as AdLevel }).error).toBe('Pick an ad level from 0 to 3.');
    const before = s.companies[0].cash;
    s = ok(s, { type: 'SIZE', company: 0, shop: id, size: 3 });
    expect(s.shops[0].size).toBe(3);
    expect(s.companies[0].cash).toBe(before - 2 * MARKETS.food.openCost);
    expect(apply(s, { type: 'SIZE', company: 0, shop: id, size: 2 }).error).toBe('Pick a bigger size.');
    const poor = edit(ok(newCity(), open(0, 0, 'food')), (x) => {
      x.companies[0].cash = 100;
    });
    expect(apply(poor, { type: 'SIZE', company: 0, shop: poor.shops[0].id, size: 2 }).error).toBe('Not enough cash.');
  });

  it('a permit keeps rivals out of a market in one district', () => {
    let s = ok(newCity(), { type: 'PERMIT', company: 0, district: 0, market: 'coffee' });
    expect(s.companies[0].cash).toBe(START_CASH - MARKETS.coffee.openCost * PERMIT_COST_MULT);
    expect(s.permits).toEqual([{ district: 0, market: 'coffee', owner: 0, until: 1 + PERMIT_DAYS }]);
    expect(apply(s, open(1, 3, 'coffee')).error).toBe('Ana holds the coffee permit in Old Town.');
    expect(apply(s, { type: 'PERMIT', company: 1, district: 0, market: 'coffee' }).error).toBe('Ana holds the coffee permit in Old Town.');
    expect(apply(s, { type: 'PERMIT', company: 0, district: 0, market: 'coffee' }).error).toBe('You already hold that permit.');
    expect(apply(s, { type: 'PERMIT', company: 1, district: 4 as 0, market: 'coffee' }).error).toBe('There is no such district.');
    // The holder may open there, and rivals may open elsewhere or in other markets.
    s = ok(s, open(0, 3, 'coffee'));
    s = ok(s, open(1, 9, 'coffee'));
    s = ok(s, open(1, 4, 'food'));
    expect(s.shops).toHaveLength(3);
    const poor = edit(newCity(), (x) => {
      x.companies[1].cash = 100;
    });
    expect(apply(poor, { type: 'PERMIT', company: 1, district: 2, market: 'cinema' }).error).toBe('Not enough cash.');
  });

  it('a patent shuts rival pharmacies', () => {
    let s = ok(newCity(), open(0, 0, 'pharmacy'));
    s = ok(s, open(1, 1, 'pharmacy', 3));
    s = ok(s, { type: 'PRICE', company: 1, shop: s.shops[1].id, price: 20 });
    s = ok(s, { type: 'PATENT', company: 0 });
    expect(s.patent).toEqual({ owner: 0, until: 1 + PATENT_DAYS });
    expect(s.companies[0].cash).toBe(START_CASH - MARKETS.pharmacy.openCost - PATENT_COST);
    expect(apply(s, open(1, 2, 'pharmacy')).error).toBe('Ana holds the pharmacy patent.');
    expect(apply(s, { type: 'PATENT', company: 1 }).error).toBe('Ana holds the pharmacy patent.');
    expect(apply(s, { type: 'PATENT', company: 0 }).error).toBe('You already hold the pharmacy patent.');
    // The rival is cheaper, yet sells nothing while the patent holds.
    const end = step(s, 300).state;
    expect(end.shops[1].salesToday).toBe(0);
    expect(end.shops[0].salesToday).toBeGreaterThan(0);
  });

  it('a price agreement locks both companies at the agreed price', () => {
    let s = ok(newCity([null, null, null]), open(0, 0, 'coffee'));
    s = ok(s, open(1, 1, 'coffee'));
    s = ok(s, open(2, 2, 'coffee'));
    s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: 6 });
    expect(s.proposals).toHaveLength(1);
    const offer = s.proposals[0];
    expect(offer).toMatchObject({ from: 0, to: 1, market: 'coffee', price: 6 });
    expect(s.news.at(-1)?.who).toEqual([1]);
    expect(apply(s, { type: 'RESPOND', company: 2, proposal: offer.id, accept: true }).error).toBe('That offer is not for you.');
    s = ok(s, { type: 'RESPOND', company: 1, proposal: offer.id, accept: true });
    expect(s.proposals).toEqual([]);
    expect(s.agreements).toHaveLength(1);
    expect(s.agreements[0]).toMatchObject({ market: 'coffee', members: [0, 1], price: 6, until: 4 });
    expect(s.shops[0].price).toBe(6);
    expect(s.shops[1].price).toBe(6);
    expect(effectivePrice(s, s.shops[1])).toBe(6);
    expect(apply(s, { type: 'PRICE', company: 0, shop: s.shops[0].id, price: 4 }).error).toBe('Locked by your price agreement.');
    expect(apply(s, { type: 'PRICE', company: 1, shop: s.shops[1].id, price: 7 }).error).toBe('Locked by your price agreement.');
    // An outsider is free, and a member's new shop in that market joins the agreed price.
    s = ok(s, { type: 'PRICE', company: 2, shop: s.shops[2].id, price: 3 });
    s = ok(s, open(0, 9, 'coffee'));
    expect(s.shops[3].price).toBe(6);
    // One agreement per company and market.
    expect(apply(s, { type: 'PROPOSE', company: 2, to: 0, market: 'coffee', price: 6 }).error).toBe('Ana already has a price agreement on coffee.');
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 2, market: 'coffee', price: 6 }).error).toBe('You already have a price agreement on coffee.');
  });

  it('offers: no offer to yourself, one open offer per rival and market, and a refusal is final for the day', () => {
    let s = ok(newCity(), open(0, 0, 'food'));
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 0, market: 'food', price: 9 }).error).toBe('Pick a rival to make the offer to.');
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 3, market: 'food', price: 9 }).error).toBe('Pick a rival to make the offer to.');
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: Number.NaN }).error).toBe('Enter a price.');
    s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: 9 });
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: 10 }).error).toBe('You already have an offer out to Ben on street food.');
    s = ok(s, { type: 'RESPOND', company: 1, proposal: s.proposals[0].id, accept: false });
    expect(s.proposals).toEqual([]);
    expect(s.agreements).toEqual([]);
    expect(s.news.at(-1)).toMatchObject({ kind: 'refused', who: [0] });
    expect(apply(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: 9 }).error).toBe('You made Ben that offer today.');
    // A different price is a new offer.
    s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: 8 });
    expect(apply(s, { type: 'RESPOND', company: 1, proposal: 999, accept: true }).error).toBe('That offer has expired.');
  });

  it('the regulator cap refuses prices above it', () => {
    let s = ok(newCity(), open(0, 0, 'coffee'));
    s = edit(s, (x) => {
      x.caps.push({ district: 0, market: 'coffee', price: 2.4, until: 3 });
    });
    const id = s.shops[0].id;
    expect(effectivePrice(s, s.shops[0])).toBe(2.4);
    expect(apply(s, { type: 'PRICE', company: 0, shop: id, price: 3 }).error).toBe('Capped at $2.40 by the regulator.');
    s = ok(s, { type: 'PRICE', company: 0, shop: id, price: 2 });
    expect(effectivePrice(s, s.shops[0])).toBe(2);
    // A new shop under the cap starts at or below it.
    expect(ok(s, open(1, 1, 'coffee')).shops[1].price).toBeLessThanOrEqual(2.4);
  });

  it('commands are refused after the game, for companies that are out, and Next day waits for the recap', () => {
    const s = newCity();
    expect(apply(s, { type: 'NEXT_DAY', company: 0 }).error).toBe('The day is still running.');
    const over = edit(s, (x) => {
      x.phase = 'over';
    });
    expect(apply(over, open(0, 0, 'coffee')).error).toBe('The game is over.');
    const out = edit(s, (x) => {
      x.companies[1].out = true;
    });
    expect(apply(out, open(1, 0, 'coffee')).error).toBe('You are out of the game.');
    expect(apply(out, { type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: 5 }).error).toBe('Ben is out of the game.');
  });
});

/** Step until the given day's trading has begun. */
function toDay(s: CityState, day: number): CityState {
  let t = s;
  for (let guard = 0; guard < 400 && !(t.day === day && t.phase === 'trading'); guard++) t = step(t, 50).state;
  expect(t.day).toBe(day);
  return t;
}

describe('day end, regulator, collusion, bankruptcy and the winner', () => {
  it('day end charges fixed and ad costs', () => {
    // Priced above the maximum, nothing sells, so the day costs exactly its fixed costs and ads.
    let s = newCity();
    s = ok(s, open(0, 0, 'coffee', 2));
    s = ok(s, open(0, 1, 'pharmacy'));
    s = ok(s, open(0, 2, 'groceries'));
    for (const sh of s.shops) s = ok(s, { type: 'PRICE', company: 0, shop: sh.id, price: 2 * MARKETS[sh.market].pmax });
    s = ok(s, { type: 'ADS', company: 0, shop: s.shops[0].id, level: 2 });
    const before = s.companies[0].cash;
    const end = step(s, DAY_TICKS).state;
    expect(end.phase).toBe('recap');
    // Fixed cost: SIZES fixed x openCost / 500.
    const fixed = SIZES[2].fixed * (300 / 500) + SIZES[1].fixed * (800 / 500) + SIZES[1].fixed * (500 / 500);
    expect(fixed).toBeCloseTo(158, 9);
    expect(end.companies[0].cash).toBeCloseTo(before - fixed - ADS[2].cost, 2);
    expect(end.history).toHaveLength(1);
    expect(end.history[0].day).toBe(1);
    expect(end.history[0].profit[0]).toBeCloseTo(-fixed - ADS[2].cost, 2);
    expect(end.history[0].profit[1]).toBe(0);

    // With sales: the day's profit is producer surplus less fixed costs and ads, and the books reset.
    let t = ok(newCity(), open(0, 0, 'coffee'));
    t = ok(t, { type: 'ADS', company: 0, shop: t.shops[0].id, level: 1 });
    const day = step(t, DAY_TICKS).state;
    const entry = day.history[0];
    expect(entry.markets.coffee.sales).toBeGreaterThan(0);
    expect(entry.profit[0]).toBeCloseTo(entry.markets.coffee.ps - 24 - ADS[1].cost, 1);
    expect(day.companies[0].cash).toBeCloseTo(START_CASH - 300 + entry.profit[0], 1);
    expect(day.today.coffee).toEqual({ sales: 0, revenue: 0, cs: 0, ps: 0, dwl: 0, pricedOut: 0 });
    expect(day.shops[0].salesToday).toBe(0);
    expect(day.shops[0].revenueToday).toBe(0);
    expect(entry.worth[0]).toBeCloseTo(netWorth(day, 0), 6);
  });

  it('a monopoly gouging past the threshold can be capped', () => {
    let capped: CityState | null = null;
    let fairCapped = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = ok(newCity([null, null], { seed }), open(0, 0, 'coffee'));
      s = ok(s, { type: 'PRICE', company: 0, shop: s.shops[0].id, price: 7 });
      // A fair monopoly in the next district is never investigated.
      s = ok(s, open(1, 9, 'coffee'));
      s = ok(s, { type: 'PRICE', company: 1, shop: s.shops[1].id, price: 2 });
      const end = step(s, DAY_TICKS).state;
      if (end.caps.some((c) => c.district === 1)) fairCapped++;
      if (!capped && end.caps.some((c) => c.district === 0)) capped = end;
    }
    expect(fairCapped).toBe(0);
    expect(capped).not.toBeNull();
    const s = capped!;
    expect(s.caps).toEqual([{ district: 0, market: 'coffee', price: 2.4, until: 4 }]);
    expect(effectivePrice(s, s.shops[0])).toBe(2.4);
    expect(s.news.some((n) => n.kind === 'cap')).toBe(true);
    expect(apply(s, { type: 'PRICE', company: 0, shop: s.shops[0].id, price: 5 }).error).toBe('Capped at $2.40 by the regulator.');
    // Three trading days under the cap, then it lifts.
    expect(toDay(s, 4).caps).toHaveLength(1);
    const lifted = toDay(s, 5);
    expect(lifted.caps).toEqual([]);
    expect(lifted.news.some((n) => n.kind === 'expired')).toBe(true);
  });

  it('an agreement locks prices and detection can fine both members', () => {
    let found = false;
    for (let seed = 1; seed <= 10 && !found; seed++) {
      let s = ok(newCity([null, null], { seed }), open(0, 0, 'coffee'));
      s = ok(s, open(1, 1, 'coffee'));
      s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: 6 });
      s = ok(s, { type: 'RESPOND', company: 1, proposal: s.proposals[0].id, accept: true });
      expect(s.shops.map((sh) => effectivePrice(s, sh))).toEqual([6, 6]);
      const before = step(s, DAY_TICKS - 1).state;
      expect(before.agreements).toHaveLength(1);
      const r = step(before, 1);
      if (!r.news.some((n) => n.kind === 'fine')) {
        expect(r.state.agreements).toHaveLength(1);
        continue;
      }
      found = true;
      expect(r.state.agreements).toEqual([]);
      // Each member pays 20% of the cash it had once the day's costs were settled.
      for (const c of [0, 1]) {
        const shop = before.shops.find((sh) => sh.owner === c)!;
        const lastSales = r.flows.filter((f) => f.shop === shop.id).reduce((a, f) => a + f.n, 0);
        const sales = shop.salesToday + lastSales;
        const afterCosts = before.companies[c].cash + lastSales * 6 - sales * MARKETS.coffee.mc - 24;
        expect(r.state.companies[c].cash).toBeCloseTo(afterCosts * 0.8, 1);
      }
      expect(r.state.history[0].profit[0]).toBeLessThan(r.state.history[0].markets.coffee.ps);
      // The agreement is over, so prices are free again.
      expect(apply(r.state, { type: 'PRICE', company: 0, shop: r.state.shops[0].id, price: 2 }).error).toBeUndefined();
    }
    expect(found).toBe(true);
  });

  it('proposals expire at day end', () => {
    let s = ok(newCity(), open(0, 0, 'coffee'));
    s = ok(s, open(1, 1, 'coffee'));
    s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: 6 });
    const id = s.proposals[0].id;
    const recap = step(s, DAY_TICKS).state;
    expect(recap.phase).toBe('recap');
    expect(recap.proposals).toEqual([]);
    const late = apply(recap, { type: 'RESPOND', company: 1, proposal: id, accept: true });
    expect(late.error).toBe('That offer has expired.');
    expect(late.state.agreements).toEqual([]);
    // The same offer may be made again after the day.
    expect(checkCommand(recap, { type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: 6 })).toBeNull();
  });

  it('bankruptcy removes shops and can end the game', () => {
    // Three companies: one sells a shop and survives, one goes out, and the game goes on.
    let s = newCity([null, null, null]);
    s = ok(s, open(0, 0, 'food'));
    s = ok(s, open(1, 9, 'coffee'));
    s = ok(s, open(1, 10, 'coffee'));
    s = ok(s, open(2, 18, 'cinema'));
    s = ok(s, { type: 'PERMIT', company: 2, district: 3, market: 'groceries' });
    for (const sh of s.shops) s = ok(s, { type: 'PRICE', company: sh.owner, shop: sh.id, price: 2 * MARKETS[sh.market].pmax });
    s = step(s, DAY_TICKS - 1).state;
    s = edit(s, (x) => {
      x.companies[1].cash = 48 - 100;
      x.companies[2].cash = -5000;
    });
    const r = step(s, 1);
    const end = r.state;
    // Company 1: two days' fixed costs (2 x 24) leave it at -100; one coffee shop sold at half its cost (150) clears it.
    expect(end.companies[1].out).toBe(false);
    expect(end.shops.filter((sh) => sh.owner === 1)).toHaveLength(1);
    expect(end.companies[1].cash).toBeCloseTo(50, 6);
    // Company 2 cannot cover its debts: it is out, with no shops and no permits.
    expect(end.companies[2].out).toBe(true);
    expect(end.shops.some((sh) => sh.owner === 2)).toBe(false);
    expect(end.permits.some((p) => p.owner === 2)).toBe(false);
    expect(r.news.some((n) => n.kind === 'sold' && n.company === 1)).toBe(true);
    expect(r.news.some((n) => n.kind === 'broke' && n.company === 2)).toBe(true);
    expect(apply(end, open(2, 20, 'coffee')).error).toBe('You are out of the game.');
    const next = step(end, RECAP_TICKS).state;
    expect(next.phase).toBe('trading');
    expect(next.day).toBe(2);

    // Two companies: when one goes out the game ends after the recap, and the survivor wins.
    let t = ok(newCity(), open(0, 0, 'coffee'));
    t = ok(t, open(1, 9, 'cinema'));
    t = step(t, DAY_TICKS - 1).state;
    t = edit(t, (x) => {
      x.companies[1].cash = -10000;
    });
    t = step(t, 1).state;
    expect(t.companies[1].out).toBe(true);
    expect(t.shops.map((sh) => sh.owner)).toEqual([0]);
    expect(t.phase).toBe('recap');
    const over = step(t, RECAP_TICKS).state;
    expect(over.phase).toBe('over');
    expect(over.winner).toBe(0);
    expect(over.news.some((n) => n.kind === 'winner' && n.company === 0)).toBe(true);
    // Nothing moves once the game is over.
    expect(step(over, 50).state).toBe(over);
  });

  it('the richest company wins after the last day', () => {
    let s = ok(newCity([null, null], { maxDays: 2 }), open(1, 0, 'coffee'));
    // Ana gives cinema tickets away; Ben sells coffee.
    s = ok(s, open(0, 9, 'cinema'));
    s = ok(s, { type: 'PRICE', company: 0, shop: s.shops[1].id, price: 0 });
    for (let guard = 0; guard < 100 && s.phase !== 'over'; guard++) s = step(s, 100).state;
    expect(s.phase).toBe('over');
    expect(s.day).toBe(2);
    expect(s.history.map((h) => h.day)).toEqual([1, 2]);
    expect(s.winner).toBe(1);
    expect(netWorth(s, 1)).toBeGreaterThan(netWorth(s, 0));
    expect(standings(s)).toEqual([1, 0]);
  });

  it('measures concentration by sales (or shops) and net worth by cash, shops and permits', () => {
    let s = newCity([null, null, null]);
    s = ok(s, open(0, 0, 'coffee', 2));
    s = ok(s, open(0, 1, 'coffee'));
    s = ok(s, open(1, 2, 'coffee'));
    // No sales yet: shares by shop count, 2 of 3 and 1 of 3.
    expect(hhi(s, 0, 'coffee')).toBeCloseTo((200 / 3) ** 2 + (100 / 3) ** 2, 6);
    expect(hhi(s, 1, 'coffee')).toBe(0);
    const sold = edit(s, (x) => {
      x.shops[0].salesToday = 20;
      x.shops[1].salesToday = 10;
      x.shops[2].salesToday = 10;
    });
    expect(hhi(sold, 0, 'coffee')).toBeCloseTo(75 ** 2 + 25 ** 2, 6);
    expect(hhi(edit(s, (x) => void (x.shops = x.shops.filter((sh) => sh.owner === 0))), 0, 'coffee')).toBe(10000);
    const w = ok(s, { type: 'PERMIT', company: 1, district: 2, market: 'food' });
    expect(netWorth(w, 0)).toBeCloseTo(w.companies[0].cash + 0.6 * (600 + 300), 6);
    expect(netWorth(w, 1)).toBeCloseTo(w.companies[1].cash + 0.6 * 300 + 2 * MARKETS.food.openCost, 6);
    // A permit loses value as its days run out.
    const later = edit(w, (x) => void (x.day = 3));
    expect(netWorth(later, 1)).toBeCloseTo(later.companies[1].cash + 0.6 * 300 + 2 * MARKETS.food.openCost * (2 / 4), 6);
  });

  it('the next day starts early once every person has pressed Next day', () => {
    let s = step(newCity([null, null, 'balanced']), DAY_TICKS).state;
    expect(s.phase).toBe('recap');
    s = ok(s, { type: 'NEXT_DAY', company: 0 });
    expect(s.phase).toBe('recap');
    expect(s.ready).toEqual([0]);
    s = ok(s, { type: 'NEXT_DAY', company: 0 });
    s = ok(s, { type: 'NEXT_DAY', company: 1 });
    expect(s.phase).toBe('trading');
    expect(s.day).toBe(2);
    expect(s.phaseTicks).toBe(0);
    expect(s.ready).toEqual([]);
    // With nobody at the table, the recap runs its full length.
    let bots = step(newCity(['balanced', 'undercutter']), DAY_TICKS + RECAP_TICKS - 1).state;
    expect(bots.phase).toBe('recap');
    bots = step(bots, 1).state;
    expect(bots.phase).toBe('trading');
    expect(bots.day).toBe(2);
  });

  it('permits, patents, caps and agreements end after their last day', () => {
    let s = newCity([null, null]);
    s = ok(s, open(0, 0, 'pharmacy'));
    s = ok(s, open(1, 1, 'pharmacy'));
    s = ok(s, { type: 'PERMIT', company: 0, district: 1, market: 'coffee' });
    s = ok(s, { type: 'PATENT', company: 1 });
    // An agreement at a price of 0 is never worth the regulator's attention.
    s = ok(s, { type: 'PROPOSE', company: 0, to: 1, market: 'food', price: 0 });
    s = ok(s, { type: 'RESPOND', company: 1, proposal: s.proposals[0].id, accept: true });
    s = edit(s, (x) => void x.caps.push({ district: 2, market: 'cinema', price: 4.8, until: 2 }));
    expect(s.permits[0].until).toBe(5);
    expect(s.patent?.until).toBe(4);
    expect(s.agreements[0].until).toBe(4);
    expect(toDay(s, 2).caps).toHaveLength(1);
    const d3 = toDay(s, 3);
    expect(d3.caps).toEqual([]);
    const d4 = toDay(d3, 4);
    expect(d4.patent).not.toBeNull();
    expect(d4.agreements).toHaveLength(1);
    const d5 = toDay(d4, 5);
    expect(d5.patent).toBeNull();
    expect(d5.agreements).toEqual([]);
    expect(d5.permits).toHaveLength(1);
    const d6 = toDay(d5, 6);
    expect(d6.permits).toEqual([]);
    expect(d6.news.filter((n) => n.kind === 'expired').length).toBeGreaterThanOrEqual(4);
  });
});
