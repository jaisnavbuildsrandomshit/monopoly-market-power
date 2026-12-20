// The city tycoon simulation: pure functions over plain CityState data. The store steps it at
// TICKS_PER_SEC on whichever device runs the game (the host, online); everything random draws from
// the seeded generator in the state, so a seed and a list of commands replay exactly.

import { nextRandom, seedFrom } from '../../engine/rng';
import { DISTRICTS, MARKET_IDS, MAX_DAYS, START_CASH } from './config';
import type { CityConfig, CityState, DistrictId, Ledger, MarketId, Plot } from './types';

const BOARD_SPACES = 36;
const SIDE = 9;

export const emptyLedger = (): Ledger => ({ sales: 0, revenue: 0, cs: 0, ps: 0, dwl: 0, pricedOut: 0 });

export function emptyLedgers(): Record<MarketId, Ledger> {
  const out = {} as Record<MarketId, Ledger>;
  for (const m of MARKET_IDS) out[m] = emptyLedger();
  return out;
}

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
  for (let d = 0; d < DISTRICTS.length; d++) {
    const row: number[] = [];
    for (let m = 0; m < MARKET_IDS.length; m++) {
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
