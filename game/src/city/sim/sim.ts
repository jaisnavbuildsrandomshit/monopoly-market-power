// The city tycoon simulation: pure functions over plain CityState data. The store steps it at
// TICKS_PER_SEC on whichever device runs the game (the host, online); everything random draws from
// the seeded generator in the state, so a seed and a list of commands replay exactly.

import { nextRandom, seedFrom } from '../../engine/rng';
import {
  ADS,
  AGREEMENT_DAYS,
  CAP_DAYS,
  CAP_MARKUP,
  CLOSE_REFUND,
  DAY_TICKS,
  DISTRICTS,
  FINE_SHARE,
  FIRE_SALE,
  INVESTIGATE_CHANCE,
  INVESTIGATE_HHI,
  INVESTIGATE_MARKUP,
  MARKET_IDS,
  MARKETS,
  MAX_DAYS,
  NEWS_KEEP,
  PATENT_COST,
  PATENT_DAYS,
  PERMIT_COST_MULT,
  PERMIT_DAYS,
  RECAP_TICKS,
  SHOP_NOUN,
  SHOP_VALUE,
  SIZES,
  START_CASH,
  TICKS_PER_SEC,
  WALK,
} from './config';
import type {
  Agreement,
  ApplyResult,
  Cap,
  CityConfig,
  CityState,
  Command,
  DistrictId,
  Flow,
  Ledger,
  MarketId,
  NewsItem,
  Permit,
  Plot,
  Shop,
  ShopSize,
  StepResult,
  Walkaway,
} from './types';

const BOARD_SPACES = 36;
const SIDE = 9;
const N_DISTRICTS = DISTRICTS.length;
const N_MARKETS = MARKET_IDS.length;
const EPS = 1e-9;

// ---------------------------------------------------------------------------------------------
// Small helpers the UI can use as well.

export const emptyLedger = (): Ledger => ({ sales: 0, revenue: 0, cs: 0, ps: 0, dwl: 0, pricedOut: 0 });

export function emptyLedgers(): Record<MarketId, Ledger> {
  const out = {} as Record<MarketId, Ledger>;
  for (const m of MARKET_IDS) out[m] = emptyLedger();
  return out;
}

/** Share of a district's customers whose willingness to pay reaches `price`: 1 - price / pmax, clamped. */
export function demandShare(market: MarketId, price: number): number {
  const v = 1 - price / MARKETS[market].pmax;
  if (Number.isNaN(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

/** The price a lone shop with straight-line demand picks: where marginal revenue meets marginal cost. */
export const monopolyPrice = (market: MarketId): number => (MARKETS[market].pmax + MARKETS[market].mc) / 2;

/** Marginal cost of one sale at this shop. */
export const unitCost = (shop: Pick<Shop, 'market' | 'size'>): number => MARKETS[shop.market].mc * SIZES[shop.size].mcMult;

/** District of a plot index. */
export const plotDistrict = (state: CityState, plot: number): DistrictId => state.plots[plot].district;

export const shopDistrict = (state: CityState, shop: Pick<Shop, 'plot'>): DistrictId => state.plots[shop.plot].district;

/** 0 for the same district, 1 for a neighbour (index differs by 1 around the ring), 2 for the opposite one. */
export function districtDistance(a: number, b: number): 0 | 1 | 2 {
  const d = (((a - b) % N_DISTRICTS) + N_DISTRICTS) % N_DISTRICTS;
  return d === 0 ? 0 : d === 2 ? 2 : 1;
}

export const agreementFor = (state: CityState, company: number, market: MarketId): Agreement | undefined =>
  state.agreements.find((a) => a.market === market && (a.members[0] === company || a.members[1] === company));

export const capFor = (state: CityState, district: number, market: MarketId): Cap | undefined =>
  state.caps.find((c) => c.district === district && c.market === market);

/** A rival holds the pharmacy patent, so this shop sells nothing. */
export const patentBlocks = (state: CityState, shop: Pick<Shop, 'market' | 'owner'>): boolean =>
  shop.market === 'pharmacy' && state.patent !== null && state.patent.owner !== shop.owner;

export const permitFor = (state: CityState, district: number, market: MarketId): Permit | undefined =>
  state.permits.find((p) => p.district === district && p.market === market);

/** What it cost to open this shop at its size (upgrades pay the difference, so it is openCost x size). */
export const openValue = (shop: Pick<Shop, 'market' | 'size'>): number => MARKETS[shop.market].openCost * shop.size;

/** A price held to [0, 2 x pmax]; anything that is not a number counts as the top of the range. */
export function clampPrice(market: MarketId, price: number): number {
  const pmax = MARKETS[market].pmax;
  return Number.isNaN(price) ? 2 * pmax : Math.min(2 * pmax, Math.max(0, price));
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** What customers pay at this shop: the asking price held to [0, 2 x pmax], then any agreement, then any cap. */
export function effectivePrice(state: CityState, shop: Shop): number {
  let p = clampPrice(shop.market, shop.price);
  const deal = agreementFor(state, shop.owner, shop.market);
  if (deal) p = deal.price;
  const cap = capFor(state, shopDistrict(state, shop), shop.market);
  if (cap && p > cap.price) p = cap.price;
  return p;
}

/** Fixed cost per day: SIZES fixed, scaled by the market's open cost (openCost / 500). */
export const fixedCost = (shop: Pick<Shop, 'market' | 'size'>): number => (SIZES[shop.size].fixed * MARKETS[shop.market].openCost) / 500;

/** What one shop will be charged at day end for today so far: unit costs of its sales, its fixed cost and its ads. */
export const shopCosts = (shop: Shop): number => shop.salesToday * unitCost(shop) + fixedCost(shop) + ADS[shop.ads].cost;

/** What a company owes for today, charged at day end (its cash already holds today's takings). */
export function accruedCosts(state: CityState, company: number): number {
  let owed = 0;
  for (const sh of state.shops) if (sh.owner === company) owed += shopCosts(sh);
  return owed;
}

/** What is left of a permit: its price, shrinking day by day to nothing on its last day. */
export const permitValue = (state: CityState, p: Permit): number =>
  (MARKETS[p.market].openCost * PERMIT_COST_MULT * Math.max(0, Math.min(PERMIT_DAYS, p.until - state.day))) / PERMIT_DAYS;

/** Cash, plus 60% of what its shops cost to open, plus what is left of its permits. */
export function netWorth(state: CityState, company: number): number {
  const c = state.companies[company];
  if (!c) return 0;
  let worth = c.cash;
  for (const sh of state.shops) if (sh.owner === company) worth += SHOP_VALUE * openValue(sh);
  for (const p of state.permits) if (p.owner === company) worth += permitValue(state, p);
  return worth;
}

/**
 * Herfindahl-Hirschman index of one market in one district, 0..10000: the sum of squared company
 * shares (in percent) of today's sales there, or of shop counts while nothing has sold.
 */
export function hhi(state: CityState, district: number, market: MarketId): number {
  const sales = new Map<number, number>();
  const shops = new Map<number, number>();
  let totalSales = 0;
  let totalShops = 0;
  for (const sh of state.shops) {
    if (sh.market !== market || shopDistrict(state, sh) !== district) continue;
    sales.set(sh.owner, (sales.get(sh.owner) ?? 0) + sh.salesToday);
    shops.set(sh.owner, (shops.get(sh.owner) ?? 0) + 1);
    totalSales += sh.salesToday;
    totalShops++;
  }
  if (totalShops === 0) return 0;
  const [by, total] = totalSales > 0 ? [sales, totalSales] : [shops, totalShops];
  let h = 0;
  for (const v of by.values()) {
    const share = (v / total) * 100;
    h += share * share;
  }
  return h;
}

/** Company ids in finishing order: companies still in first, then by net worth, then cash. */
export function standings(state: CityState): number[] {
  return state.companies
    .map((c) => ({ id: c.id, out: c.out, worth: netWorth(state, c.id), cash: c.cash }))
    .sort((a, b) => Number(a.out) - Number(b.out) || b.worth - a.worth || b.cash - a.cash || a.id - b.id)
    .map((c) => c.id);
}

// ---------------------------------------------------------------------------------------------
// A new city.

/** The 32 non-corner board spaces, in board order; a plot's district is its side of the board. */
function makePlots(): Plot[] {
  const plots: Plot[] = [];
  for (let space = 0; space < BOARD_SPACES; space++) {
    if (space % SIDE === 0) continue;
    plots.push({ index: plots.length, district: Math.floor(space / SIDE) as DistrictId, space });
  }
  return plots;
}

export function createCity(cfg: CityConfig): CityState {
  const seed = cfg.seed ?? Math.floor(Math.random() * 2 ** 31);
  let rng = seedFrom(seed);
  // Start each district's customers at a different point in their arrival cycle so the city
  // does not fill in lockstep.
  const carry: number[][] = [];
  for (let d = 0; d < N_DISTRICTS; d++) {
    const row: number[] = [];
    for (let m = 0; m < N_MARKETS; m++) {
      let r: number;
      [r, rng] = nextRandom(rng);
      row.push(r);
    }
    carry.push(row);
  }
  return {
    seed,
    rng,
    tick: 0,
    day: 1,
    maxDays: Math.max(1, Math.floor(cfg.maxDays ?? MAX_DAYS)),
    phase: 'trading',
    phaseTicks: 0,
    companies: cfg.companies.map((c, id) => ({ id, name: c.name, color: c.color, bot: c.bot, cash: START_CASH, out: false })),
    plots: makePlots(),
    shops: [],
    permits: [],
    patent: null,
    agreements: [],
    proposals: [],
    caps: [],
    today: emptyLedgers(),
    history: [],
    news: [],
    carry,
    nextId: 1,
    winner: null,
    ready: [],
    offers: [],
  };
}

// ---------------------------------------------------------------------------------------------
// News.

function addNews(s: CityState, list: NewsItem[], text: string, tone: NewsItem['tone'], extra: Omit<NewsItem, 'id' | 'day' | 'text' | 'tone'> = {}) {
  list.push({ id: s.nextId++, day: s.day, text, tone, ...extra });
}

function commitNews(s: CityState, list: NewsItem[]) {
  if (!list.length) return;
  s.news.push(...list);
  if (s.news.length > NEWS_KEEP) s.news.splice(0, s.news.length - NEWS_KEEP);
}

// ---------------------------------------------------------------------------------------------
// Customers. Shop prices cannot change inside one step call (commands land between calls), so the
// order in which each district's customers rank the shops of a market is worked out once per call
// into flat arrays; the per-customer loop then only reads numbers and spends shop capacity.

interface Cell {
  /** Shops that can sell to this district (price at most pmax, no rival patent): indices into s.shops, best first. */
  sellers: number[];
  /** Utility of each seller before willingness to pay: -price - walk + ad pull. */
  offsets: number[];
  /** For each seller position, where its run of equally good sellers ends (ties take turns). */
  groupEnd: number[];
  /** Cheapest way to serve a customer here (unit cost plus walk) over every shop not shut by a patent. */
  minCost: number;
  /** Some shop of this market is open to these customers, so they come out at all. */
  active: boolean;
}

interface Cache {
  cells: Cell[];
  price: number[];
  unit: number[];
  capRate: number[];
  capMax: number[];
}

function buildCache(s: CityState): Cache {
  const n = s.shops.length;
  const price: number[] = new Array(n);
  const unit: number[] = new Array(n);
  const capRate: number[] = new Array(n);
  const capMax: number[] = new Array(n);
  const district: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const sh = s.shops[i];
    price[i] = effectivePrice(s, sh);
    unit[i] = unitCost(sh);
    capMax[i] = SIZES[sh.size].cap;
    capRate[i] = capMax[i] / TICKS_PER_SEC;
    district[i] = shopDistrict(s, sh);
  }
  const cells: Cell[] = new Array(N_DISTRICTS * N_MARKETS);
  for (let mi = 0; mi < N_MARKETS; mi++) {
    const m = MARKET_IDS[mi];
    const { pmax } = MARKETS[m];
    const open: number[] = [];
    for (let i = 0; i < n; i++) if (s.shops[i].market === m && !patentBlocks(s, s.shops[i])) open.push(i);
    for (let d = 0; d < N_DISTRICTS; d++) {
      const ranked: { i: number; o: number }[] = [];
      let minCost = Infinity;
      for (const i of open) {
        const walk = WALK[districtDistance(d, district[i])] * pmax;
        minCost = Math.min(minCost, unit[i] + walk);
        if (price[i] > pmax) continue; // nothing sells above the maximum, whatever the advertising
        ranked.push({ i, o: -price[i] - walk + ADS[s.shops[i].ads].pull * pmax });
      }
      ranked.sort((a, b) => b.o - a.o || s.shops[a.i].id - s.shops[b.i].id);
      const groupEnd: number[] = new Array(ranked.length);
      for (let k = ranked.length - 1; k >= 0; k--) {
        groupEnd[k] = k + 1 < ranked.length && Math.abs(ranked[k + 1].o - ranked[k].o) < EPS ? groupEnd[k + 1] : k + 1;
      }
      cells[d * N_MARKETS + mi] = { sellers: ranked.map((r) => r.i), offsets: ranked.map((r) => r.o), groupEnd, minCost, active: open.length > 0 };
    }
  }
  return { cells, price, unit, capRate, capMax };
}

/** Collects flows and walkaways over one step call, merged by shop and district. */
class Tally {
  flows: Flow[] = [];
  walkaways: Walkaway[] = [];
  private flowAt = new Map<number, number>();
  private walkAt = new Map<number, number>();

  flow(shop: number, district: DistrictId) {
    const key = shop * N_DISTRICTS + district;
    const at = this.flowAt.get(key);
    if (at === undefined) {
      this.flowAt.set(key, this.flows.length);
      this.flows.push({ shop, district, n: 1 });
    } else this.flows[at].n++;
  }

  walk(district: DistrictId, mi: number, shop: number | null) {
    const key = ((shop ?? -1) + 1) * N_DISTRICTS * N_MARKETS + district * N_MARKETS + mi;
    const at = this.walkAt.get(key);
    if (at === undefined) {
      this.walkAt.set(key, this.walkaways.length);
      this.walkaways.push({ district, market: MARKET_IDS[mi], n: 1, shop });
    } else this.walkaways[at].n++;
  }
}

function tradeTick(s: CityState, cache: Cache, tally: Tally) {
  const shops = s.shops;
  for (let i = 0; i < shops.length; i++) shops[i].capLeft = Math.min(cache.capMax[i], shops[i].capLeft + cache.capRate[i]);
  // Districts take turns going first, so a shop that runs short does not always fail the same one.
  const first = s.tick % N_DISTRICTS;
  for (let dd = 0; dd < N_DISTRICTS; dd++) {
    const d = ((first + dd) % N_DISTRICTS) as DistrictId;
    for (let mi = 0; mi < N_MARKETS; mi++) {
      const def = MARKETS[MARKET_IDS[mi]];
      const waiting = s.carry[d][mi] + def.demand / TICKS_PER_SEC;
      const count = Math.floor(waiting);
      s.carry[d][mi] = waiting - count;
      if (count === 0) continue;
      const cell = cache.cells[d * N_MARKETS + mi];
      if (!cell.active) continue;
      const ledger = s.today[MARKET_IDS[mi]];
      const { sellers, offsets, groupEnd } = cell;
      for (let c = 0; c < count; c++) {
        let r: number;
        [r, s.rng] = nextRandom(s.rng);
        const wtp = r * def.pmax;
        if (sellers.length === 0 || wtp + offsets[0] <= 0) {
          ledger.pricedOut++;
          if (wtp > cell.minCost) ledger.dwl += wtp - cell.minCost;
          tally.walk(d, mi, null);
          continue;
        }
        // The best shop with room; equally good shops take turns.
        let bought = -1;
        let tie = -1;
        for (let k = 0; k < sellers.length && bought < 0; ) {
          if (wtp + offsets[k] <= 0) break;
          const end = groupEnd[k];
          const size = end - k;
          let start = 0;
          if (size > 1) {
            if (tie < 0) [tie, s.rng] = nextRandom(s.rng);
            start = Math.floor(tie * size);
          }
          for (let j = 0; j < size; j++) {
            const idx = sellers[k + ((start + j) % size)];
            if (shops[idx].capLeft >= 1) {
              bought = idx;
              break;
            }
          }
          k = end;
        }
        if (bought < 0) {
          tally.walk(d, mi, shops[sellers[0]].id);
          continue;
        }
        const sh = shops[bought];
        const price = cache.price[bought];
        sh.capLeft -= 1;
        sh.salesToday++;
        sh.revenueToday += price;
        s.companies[sh.owner].cash += price;
        ledger.sales++;
        ledger.revenue += price;
        ledger.cs += wtp - price;
        ledger.ps += price - cache.unit[bought];
        tally.flow(sh.id, d);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The clock.

const money0 = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;

/** Day end: settle costs, let the regulator look at today's sales, book the day, then deal with debts. */
function endDay(s: CityState, news: NewsItem[]) {
  const profit: number[] = s.companies.map(() => 0);
  const shopProfit = new Map<number, number>();
  for (const sh of s.shops) {
    const cost = shopCosts(sh);
    s.companies[sh.owner].cash -= cost;
    profit[sh.owner] += sh.revenueToday - cost;
    shopProfit.set(sh.id, sh.revenueToday - cost);
  }
  catchCartels(s, profit, news);
  investigate(s, news);
  const entry = { day: s.day, markets: s.today, profit: profit.map(round2), worth: [] as number[] };
  s.history.push(entry);
  s.today = emptyLedgers();
  for (const sh of s.shops) {
    sh.salesToday = 0;
    sh.revenueToday = 0;
  }
  s.proposals = [];
  s.offers = [];
  settleDebts(s, shopProfit, news);
  for (const c of s.companies) c.cash = round2(c.cash);
  entry.worth = s.companies.map((c) => round2(netWorth(s, c.id)));
  s.phase = 'recap';
  s.phaseTicks = 0;
  s.ready = [];
}

/** Each agreement risks discovery: likelier the further its price sits above cost and the more concentrated its market. */
function catchCartels(s: CityState, profit: number[], news: NewsItem[]) {
  for (const deal of s.agreements.slice()) {
    const { mc } = MARKETS[deal.market];
    const markup = Math.min(1, (deal.price - mc) / mc);
    let concentration = 0;
    for (let d = 0; d < N_DISTRICTS; d++) {
      const theirs = s.shops.some((sh) => sh.market === deal.market && shopDistrict(s, sh) === d && deal.members.includes(sh.owner));
      if (theirs) concentration = Math.max(concentration, hhi(s, d, deal.market));
    }
    const chance = Math.min(0.9, Math.max(0, 0.1 + 0.5 * markup + (0.3 * concentration) / 10000));
    let r: number;
    [r, s.rng] = nextRandom(s.rng);
    if (r >= chance) continue;
    const fines = deal.members.map((c) => {
      const fine = round2(FINE_SHARE * Math.max(0, s.companies[c].cash));
      s.companies[c].cash -= fine;
      profit[c] -= fine;
      return fine;
    });
    s.agreements = s.agreements.filter((a) => a.id !== deal.id);
    const [a, b] = deal.members.map((c) => s.companies[c].name);
    addNews(s, news, `The regulator caught ${a} and ${b} fixing ${marketWord(deal.market)} prices: fines of ${money0(fines[0])} and ${money0(fines[1])}.`, 'bad', {
      kind: 'fine',
      company: deal.members[0],
    });
  }
}

/** A concentrated market with a high average markup may be investigated and capped for a few days. */
function investigate(s: CityState, news: NewsItem[]) {
  for (let d = 0; d < N_DISTRICTS; d++) {
    for (const m of MARKET_IDS) {
      if (capFor(s, d, m)) continue;
      const here = s.shops.filter((sh) => sh.market === m && shopDistrict(s, sh) === d);
      if (!here.length) continue;
      const { mc } = MARKETS[m];
      const markup = here.reduce((sum, sh) => sum + (effectivePrice(s, sh) - mc) / mc, 0) / here.length;
      if (hhi(s, d, m) <= INVESTIGATE_HHI || markup <= INVESTIGATE_MARKUP) continue;
      let r: number;
      [r, s.rng] = nextRandom(s.rng);
      if (r >= INVESTIGATE_CHANCE) continue;
      const price = round2(mc * CAP_MARKUP);
      const until = s.day + CAP_DAYS;
      s.caps.push({ district: d as DistrictId, market: m, price, until });
      for (const sh of here) if (sh.price > price) sh.price = price;
      const owners = ownersIn(s, d, m);
      addNews(s, news, `The regulator capped ${marketWord(m)} prices in ${DISTRICTS[d]} at ${money(price)} until day ${until}.`, 'bad', {
        kind: 'cap',
        ...(owners.size === 1 ? { company: [...owners][0] } : {}),
      });
    }
  }
}

/** Companies in debt sell shops at half their cost, worst first, until solvent; failing that, they are out. */
function settleDebts(s: CityState, shopProfit: Map<number, number>, news: NewsItem[]) {
  for (const c of s.companies) {
    if (c.out || c.cash >= 0) continue;
    const mine = s.shops.filter((sh) => sh.owner === c.id).sort((a, b) => (shopProfit.get(a.id) ?? 0) - (shopProfit.get(b.id) ?? 0) || a.id - b.id);
    for (const sh of mine) {
      if (c.cash >= 0) break;
      const d = shopDistrict(s, sh);
      const before = ownersIn(s, d, sh.market);
      c.cash += FIRE_SALE * openValue(sh);
      s.shops = s.shops.filter((x) => x.id !== sh.id);
      addNews(s, news, `${c.name} sold its ${SHOP_NOUN[sh.market]} in ${DISTRICTS[d]} to pay its debts.`, 'bad', { kind: 'sold', company: c.id, plot: sh.plot });
      monopolyNews(s, d, sh.market, before, news);
    }
    if (c.cash >= 0) continue;
    c.out = true;
    s.permits = s.permits.filter((p) => p.owner !== c.id);
    if (s.patent?.owner === c.id) s.patent = null;
    s.agreements = s.agreements.filter((a) => !a.members.includes(c.id));
    s.proposals = s.proposals.filter((p) => p.from !== c.id && p.to !== c.id);
    addNews(s, news, `${c.name} went broke and is out of the game.`, 'bad', { kind: 'broke', company: c.id });
  }
}

/** Every person still playing has pressed Next day (a table of bots waits out the recap). */
function everyoneReady(s: CityState): boolean {
  const people = s.companies.filter((c) => !c.bot && !c.out);
  return people.length > 0 && people.every((c) => s.ready.includes(c.id));
}

/** End of the recap: the next day begins, or the game ends after the last day or with one company left. */
function startNextDay(s: CityState, news: NewsItem[]) {
  if (s.day >= s.maxDays || s.companies.filter((c) => !c.out).length <= 1) {
    s.phase = 'over';
    s.phaseTicks = 0;
    s.ready = [];
    s.winner = s.companies.length ? standings(s)[0] : null;
    if (s.winner !== null) {
      const w = s.companies[s.winner];
      addNews(s, news, `${w.name} wins with a net worth of ${money0(netWorth(s, w.id))}.`, 'good', { kind: 'winner', company: w.id });
    }
    return;
  }
  s.day++;
  s.phase = 'trading';
  s.phaseTicks = 0;
  s.ready = [];
  for (const p of s.permits) {
    if (p.until < s.day) addNews(s, news, `The ${marketWord(p.market)} permit in ${DISTRICTS[p.district]} has run out.`, 'info', { kind: 'expired', company: p.owner });
  }
  s.permits = s.permits.filter((p) => p.until >= s.day);
  if (s.patent && s.patent.until < s.day) {
    addNews(s, news, 'The pharmacy patent has run out: every pharmacy may sell again.', 'info', { kind: 'expired', company: s.patent.owner });
    s.patent = null;
  }
  for (const c of s.caps) {
    if (c.until < s.day) addNews(s, news, `The price cap on ${marketWord(c.market)} in ${DISTRICTS[c.district]} has been lifted.`, 'info', { kind: 'expired' });
  }
  s.caps = s.caps.filter((c) => c.until >= s.day);
  for (const a of s.agreements) {
    if (a.until >= s.day) continue;
    const [x, y] = a.members.map((c) => s.companies[c].name);
    addNews(s, news, `The ${marketWord(a.market)} price agreement between ${x} and ${y} has ended.`, 'info', { kind: 'expired', who: a.members.slice() });
  }
  s.agreements = s.agreements.filter((a) => a.until >= s.day);
}

/** Advance the city by whole ticks. Never changes `state`; returns the new state and what happened. */
export function step(state: CityState, ticks: number): StepResult {
  const n = Math.floor(ticks);
  if (!(n > 0) || state.phase === 'over') return { state, flows: [], walkaways: [], news: [] };
  const s = structuredClone(state);
  const tally = new Tally();
  const news: NewsItem[] = [];
  let cache: Cache | null = null;
  for (let k = 0; k < n && s.phase !== 'over'; k++) {
    if (s.phase === 'trading') {
      cache ??= buildCache(s);
      tradeTick(s, cache, tally);
      s.tick++;
      s.phaseTicks++;
      if (s.phaseTicks >= DAY_TICKS) {
        endDay(s, news);
        cache = null;
      }
    } else {
      s.tick++;
      s.phaseTicks++;
      if (s.phaseTicks >= RECAP_TICKS) startNextDay(s, news);
    }
  }
  commitNews(s, news);
  return { state: s, flows: tally.flows, walkaways: tally.walkaways, news };
}

// ---------------------------------------------------------------------------------------------
// Commands. checkCommand is pure, so panels can grey out a button with the reason and the host can
// screen a guest's command before applying it.

const money = (x: number) => `$${x.toFixed(2)}`;
const marketWord = (m: MarketId) => MARKETS[m].label.toLowerCase();
const isMarket = (m: unknown): m is MarketId => typeof m === 'string' && Object.prototype.hasOwnProperty.call(MARKETS, m);
const isSize = (n: unknown): n is ShopSize => n === 1 || n === 2 || n === 3;
const isDistrict = (n: unknown): n is DistrictId => n === 0 || n === 1 || n === 2 || n === 3;
const isPrice = (n: unknown): n is number => typeof n === 'number' && !Number.isNaN(n);

/** Companies with a shop of this market in this district. */
function ownersIn(s: CityState, district: number, market: MarketId): Set<number> {
  const owners = new Set<number>();
  for (const sh of s.shops) if (sh.market === market && shopDistrict(s, sh) === district) owners.add(sh.owner);
  return owners;
}

/** After shops leave a district market: if a contested market now has one owner, that is news. */
function monopolyNews(s: CityState, district: number, market: MarketId, before: Set<number>, news: NewsItem[]) {
  if (before.size < 2) return;
  const after = ownersIn(s, district, market);
  if (after.size !== 1) return;
  const [owner] = after;
  addNews(s, news, `${s.companies[owner].name} now has every ${SHOP_NOUN[market]} in ${DISTRICTS[district]}: a monopoly.`, 'info', { kind: 'monopoly', company: owner });
}

/** The price a new shop starts at: the monopoly price (to the nearest 0.5) when no rival sells that market in the district, else the lowest rival price; an agreement or a cap still applies. */
export function openingPrice(state: CityState, company: number, plot: number, market: MarketId): number {
  const d = plotDistrict(state, plot);
  let lowest = Infinity;
  for (const sh of state.shops) {
    if (sh.market === market && sh.owner !== company && shopDistrict(state, sh) === d) lowest = Math.min(lowest, effectivePrice(state, sh));
  }
  let p = Number.isFinite(lowest) ? lowest : Math.round(monopolyPrice(market) * 2) / 2;
  const deal = agreementFor(state, company, market);
  if (deal) p = deal.price;
  const cap = capFor(state, d, market);
  if (cap && p > cap.price) p = cap.price;
  return p;
}

/** Why this command would be refused, or null if it can be applied. Never changes `state`. */
export function checkCommand(state: CityState, cmd: Command): string | null {
  if (!cmd || typeof cmd !== 'object') return 'Unknown command.';
  if (state.phase === 'over') return 'The game is over.';
  const who = Number.isInteger(cmd.company) ? state.companies[cmd.company] : undefined;
  if (!who) return 'There is no such company.';
  if (who.out) return 'You are out of the game.';
  const nameOf = (c: number) => state.companies[c]?.name ?? 'A rival';
  switch (cmd.type) {
    case 'OPEN': {
      if (!Number.isInteger(cmd.plot) || !state.plots[cmd.plot]) return 'There is no such plot.';
      if (!isMarket(cmd.market)) return 'There is no such market.';
      if (!isSize(cmd.size)) return 'Pick a size from 1 to 3.';
      if (state.shops.some((sh) => sh.plot === cmd.plot)) return 'That plot is taken.';
      const d = plotDistrict(state, cmd.plot);
      const permit = permitFor(state, d, cmd.market);
      if (permit && permit.owner !== cmd.company) return `${nameOf(permit.owner)} holds the ${marketWord(cmd.market)} permit in ${DISTRICTS[d]}.`;
      if (cmd.market === 'pharmacy' && state.patent && state.patent.owner !== cmd.company) return `${nameOf(state.patent.owner)} holds the pharmacy patent.`;
      if (who.cash < MARKETS[cmd.market].openCost * cmd.size) return 'Not enough cash.';
      return null;
    }
    case 'CLOSE':
    case 'PRICE':
    case 'ADS':
    case 'SIZE': {
      const shop = state.shops.find((sh) => sh.id === cmd.shop);
      if (!shop) return 'That shop has closed.';
      if (shop.owner !== cmd.company) return 'That is not your shop.';
      if (cmd.type === 'PRICE') {
        if (!isPrice(cmd.price)) return 'Enter a price.';
        if (agreementFor(state, cmd.company, shop.market)) return 'Locked by your price agreement.';
        const cap = capFor(state, shopDistrict(state, shop), shop.market);
        if (cap && round2(clampPrice(shop.market, cmd.price)) > cap.price + EPS) return `Capped at ${money(cap.price)} by the regulator.`;
      } else if (cmd.type === 'ADS') {
        if (!(cmd.level === 0 || cmd.level === 1 || cmd.level === 2 || cmd.level === 3)) return 'Pick an ad level from 0 to 3.';
      } else if (cmd.type === 'SIZE') {
        if (!isSize(cmd.size)) return 'Pick a size from 1 to 3.';
        if (cmd.size <= shop.size) return 'Pick a bigger size.';
        if (who.cash < (cmd.size - shop.size) * MARKETS[shop.market].openCost) return 'Not enough cash.';
      }
      return null;
    }
    case 'PERMIT': {
      if (!isDistrict(cmd.district)) return 'There is no such district.';
      if (!isMarket(cmd.market)) return 'There is no such market.';
      const held = permitFor(state, cmd.district, cmd.market);
      if (held) return held.owner === cmd.company ? 'You already hold that permit.' : `${nameOf(held.owner)} holds the ${marketWord(cmd.market)} permit in ${DISTRICTS[cmd.district]}.`;
      if (who.cash < MARKETS[cmd.market].openCost * PERMIT_COST_MULT) return 'Not enough cash.';
      return null;
    }
    case 'PATENT': {
      if (state.patent) return state.patent.owner === cmd.company ? 'You already hold the pharmacy patent.' : `${nameOf(state.patent.owner)} holds the pharmacy patent.`;
      if (who.cash < PATENT_COST) return 'Not enough cash.';
      return null;
    }
    case 'PROPOSE': {
      const to = Number.isInteger(cmd.to) ? state.companies[cmd.to] : undefined;
      if (!to || cmd.to === cmd.company) return 'Pick a rival to make the offer to.';
      if (to.out) return `${to.name} is out of the game.`;
      if (!isMarket(cmd.market)) return 'There is no such market.';
      if (!isPrice(cmd.price)) return 'Enter a price.';
      const word = marketWord(cmd.market);
      if (agreementFor(state, cmd.company, cmd.market)) return `You already have a price agreement on ${word}.`;
      if (agreementFor(state, cmd.to, cmd.market)) return `${to.name} already has a price agreement on ${word}.`;
      if (state.proposals.some((p) => p.from === cmd.company && p.to === cmd.to && p.market === cmd.market)) return `You already have an offer out to ${to.name} on ${word}.`;
      const price = round2(clampPrice(cmd.market, cmd.price));
      if (state.offers.some((o) => o.from === cmd.company && o.to === cmd.to && o.market === cmd.market && Math.abs(o.price - price) < EPS)) return `You made ${to.name} that offer today.`;
      return null;
    }
    case 'RESPOND': {
      const offer = state.proposals.find((p) => p.id === cmd.proposal);
      if (!offer) return 'That offer has expired.';
      if (offer.to !== cmd.company) return 'That offer is not for you.';
      if (typeof cmd.accept !== 'boolean') return 'Answer yes or no.';
      if (cmd.accept) {
        const from = state.companies[offer.from];
        if (!from || from.out) return `${nameOf(offer.from)} is out of the game.`;
        if (agreementFor(state, offer.from, offer.market) || agreementFor(state, offer.to, offer.market)) return `One of you already has a price agreement on ${marketWord(offer.market)}.`;
      }
      return null;
    }
    case 'NEXT_DAY':
      return state.phase === 'recap' ? null : 'The day is still running.';
    default:
      return 'Unknown command.';
  }
}

/** Apply one command. A refused command returns the same state, the reason, and no news. */
export function apply(state: CityState, cmd: Command): ApplyResult {
  const error = checkCommand(state, cmd);
  if (error) return { state, error, news: [] };
  const s = structuredClone(state);
  const news: NewsItem[] = [];
  execute(s, cmd, news);
  commitNews(s, news);
  return { state: s, news };
}

function execute(s: CityState, cmd: Command, news: NewsItem[]) {
  const who = s.companies[cmd.company];
  switch (cmd.type) {
    case 'OPEN': {
      const price = openingPrice(s, cmd.company, cmd.plot, cmd.market);
      who.cash -= MARKETS[cmd.market].openCost * cmd.size;
      s.shops.push({ id: s.nextId++, plot: cmd.plot, owner: cmd.company, market: cmd.market, size: cmd.size, price, ads: 0, salesToday: 0, revenueToday: 0, capLeft: 0 });
      addNews(s, news, `${who.name} opened a ${SHOP_NOUN[cmd.market]} in ${DISTRICTS[plotDistrict(s, cmd.plot)]}.`, 'info', { kind: 'open', company: cmd.company, plot: cmd.plot });
      return;
    }
    case 'CLOSE': {
      const i = s.shops.findIndex((sh) => sh.id === cmd.shop);
      const shop = s.shops[i];
      const d = shopDistrict(s, shop);
      const before = ownersIn(s, d, shop.market);
      who.cash += CLOSE_REFUND * openValue(shop);
      s.shops.splice(i, 1);
      addNews(s, news, `${who.name} closed its ${SHOP_NOUN[shop.market]} in ${DISTRICTS[d]}.`, 'info', { kind: 'close', company: cmd.company, plot: shop.plot });
      monopolyNews(s, d, shop.market, before, news);
      return;
    }
    case 'PRICE': {
      const shop = s.shops.find((sh) => sh.id === cmd.shop)!;
      shop.price = round2(clampPrice(shop.market, cmd.price));
      return;
    }
    case 'ADS': {
      s.shops.find((sh) => sh.id === cmd.shop)!.ads = cmd.level;
      return;
    }
    case 'SIZE': {
      const shop = s.shops.find((sh) => sh.id === cmd.shop)!;
      who.cash -= (cmd.size - shop.size) * MARKETS[shop.market].openCost;
      shop.size = cmd.size;
      addNews(s, news, `${who.name} enlarged its ${SHOP_NOUN[shop.market]} in ${DISTRICTS[shopDistrict(s, shop)]}.`, 'info', { kind: 'expand', company: cmd.company, plot: shop.plot });
      return;
    }
    case 'PERMIT': {
      who.cash -= MARKETS[cmd.market].openCost * PERMIT_COST_MULT;
      const until = s.day + PERMIT_DAYS;
      s.permits.push({ district: cmd.district, market: cmd.market, owner: cmd.company, until });
      addNews(s, news, `${who.name} bought the ${marketWord(cmd.market)} permit in ${DISTRICTS[cmd.district]} until day ${until}.`, 'info', { kind: 'permit', company: cmd.company });
      return;
    }
    case 'PATENT': {
      who.cash -= PATENT_COST;
      const until = s.day + PATENT_DAYS;
      s.patent = { owner: cmd.company, until };
      addNews(s, news, `${who.name} patented a medicine: rival pharmacies sell nothing until day ${until}.`, 'info', { kind: 'patent', company: cmd.company });
      return;
    }
    case 'PROPOSE': {
      const price = round2(clampPrice(cmd.market, cmd.price));
      s.proposals.push({ id: s.nextId++, from: cmd.company, to: cmd.to, market: cmd.market, price });
      s.offers.push({ from: cmd.company, to: cmd.to, market: cmd.market, price });
      addNews(s, news, `${who.name} offers to hold ${marketWord(cmd.market)} at ${money(price)}.`, 'info', { kind: 'offer', company: cmd.company, who: [cmd.to] });
      return;
    }
    case 'RESPOND': {
      const offer = s.proposals.find((p) => p.id === cmd.proposal)!;
      s.proposals = s.proposals.filter((p) => p.id !== offer.id);
      const from = s.companies[offer.from];
      const word = marketWord(offer.market);
      if (!cmd.accept) {
        addNews(s, news, `${who.name} turned down your ${word} price agreement.`, 'bad', { kind: 'refused', company: cmd.company, who: [offer.from] });
        return;
      }
      const members: [number, number] = [offer.from, offer.to];
      const until = s.day + AGREEMENT_DAYS;
      s.agreements.push({ id: s.nextId++, market: offer.market, members, price: offer.price, until });
      for (const sh of s.shops) if (sh.market === offer.market && members.includes(sh.owner)) sh.price = offer.price;
      // Other open offers in this market involving either member could no longer be honoured.
      s.proposals = s.proposals.filter((p) => !(p.market === offer.market && (members.includes(p.from) || members.includes(p.to))));
      addNews(s, news, `${from.name} and ${who.name} agreed to hold ${word} at ${money(offer.price)} until day ${until}.`, 'good', { kind: 'deal', company: offer.from, who: members.slice() });
      return;
    }
    case 'NEXT_DAY': {
      if (!s.ready.includes(cmd.company)) s.ready.push(cmd.company);
      if (everyoneReady(s)) startNextDay(s, news);
      return;
    }
  }
}
