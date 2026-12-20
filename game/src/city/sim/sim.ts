// The city tycoon simulation: pure functions over plain CityState data. The store steps it at
// TICKS_PER_SEC on whichever device runs the game (the host, online); everything random draws from
// the seeded generator in the state, so a seed and a list of commands replay exactly.

import { nextRandom, seedFrom } from '../../engine/rng';
import { ADS, DAY_TICKS, DISTRICTS, MARKET_IDS, MARKETS, MAX_DAYS, NEWS_KEEP, SIZES, START_CASH, TICKS_PER_SEC, WALK } from './config';
import type { Agreement, Cap, CityConfig, CityState, DistrictId, Flow, Ledger, MarketId, NewsItem, Plot, Shop, StepResult, Walkaway } from './types';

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

/** What customers pay at this shop: the asking price held to [0, 2 x pmax], then any agreement, then any cap. */
export function effectivePrice(state: CityState, shop: Shop): number {
  const pmax = MARKETS[shop.market].pmax;
  let p = Number.isNaN(shop.price) ? 2 * pmax : Math.min(2 * pmax, Math.max(0, shop.price));
  const deal = agreementFor(state, shop.owner, shop.market);
  if (deal) p = deal.price;
  const cap = capFor(state, shopDistrict(state, shop), shop.market);
  if (cap && p > cap.price) p = cap.price;
  return p;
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

function endDay(s: CityState, _news: NewsItem[]) {
  s.phase = 'recap';
  s.phaseTicks = 0;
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
    }
  }
  commitNews(s, news);
  return { state: s, flows: tally.flows, walkaways: tally.walkaways, news };
}
