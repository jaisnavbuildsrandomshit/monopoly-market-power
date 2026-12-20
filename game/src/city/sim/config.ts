import type { GroupId } from '../../engine/types';
import type { BotId, MarketId } from './types';

export interface MarketDef {
  label: string;
  /** Highest willingness to pay: nobody buys above it (the demand line's choke price). */
  pmax: number;
  /** Marginal cost of one sale for a size-1 shop. */
  mc: number;
  /** Customers per second per district at a price of 0. */
  demand: number;
  /** Cost to open a size-1 shop; size n costs n times this. */
  openCost: number;
  /** Which model-city building style the shop uses. */
  style: GroupId;
}

export const MARKETS: Record<MarketId, MarketDef> = {
  coffee: { label: 'Coffee', pmax: 8, mc: 1.5, demand: 6, openCost: 300, style: 'coffee' },
  groceries: { label: 'Groceries', pmax: 30, mc: 12, demand: 4, openCost: 500, style: 'fresh' },
  food: { label: 'Street food', pmax: 14, mc: 4, demand: 5, openCost: 350, style: 'street' },
  pharmacy: { label: 'Pharmacy', pmax: 60, mc: 15, demand: 1.5, openCost: 800, style: 'health' },
  cinema: { label: 'Cinema', pmax: 20, mc: 3, demand: 2, openCost: 900, style: 'fun' },
};

/** Markets in a fixed order: CityState.carry and menus use it. */
export const MARKET_IDS: readonly MarketId[] = ['coffee', 'groceries', 'food', 'pharmacy', 'cinema'];

/** What one shop of a market is called in sentences ("opened a food stall"). */
export const SHOP_NOUN: Record<MarketId, string> = {
  coffee: 'coffee shop',
  groceries: 'grocery',
  food: 'food stall',
  pharmacy: 'pharmacy',
  cinema: 'cinema',
};

/** cap: sales per second; mcMult: multiplies the market's marginal cost; fixed: cost per day (times openCost / 500). */
export const SIZES = {
  1: { cap: 3, mcMult: 1, fixed: 40 },
  2: { cap: 6, mcMult: 0.9, fixed: 90 },
  3: { cap: 10, mcMult: 0.8, fixed: 160 },
} as const;

/** Advertising levels: cost per day, and pull as a fraction of pmax added to a customer's utility. */
export const ADS = [
  { cost: 0, pull: 0 },
  { cost: 50, pull: 0.05 },
  { cost: 120, pull: 0.1 },
  { cost: 220, pull: 0.15 },
] as const;

export const DISTRICTS = ['Old Town', 'Riverside', 'Uptown', 'Harbor'] as const;

export const TICKS_PER_SEC = 10;
export const DAY_SECONDS = 45;
export const RECAP_SECONDS = 8;
export const MAX_DAYS = 12;
export const START_CASH = 2500;
export const PERMIT_COST_MULT = 2;
export const PERMIT_DAYS = 4;
export const PATENT_COST = 1500;
export const PATENT_DAYS = 3;
/** Walking cost as a fraction of pmax by district distance: same, adjacent, opposite. */
export const WALK = [0, 0.15, 0.3] as const;

export const DAY_TICKS = DAY_SECONDS * TICKS_PER_SEC;
export const RECAP_TICKS = RECAP_SECONDS * TICKS_PER_SEC;

/** Regulator and market rules. */
export const CLOSE_REFUND = 0.4;
export const FIRE_SALE = 0.5;
export const SHOP_VALUE = 0.6;
export const AGREEMENT_DAYS = 3;
export const FINE_SHARE = 0.2;
export const INVESTIGATE_HHI = 5000;
export const INVESTIGATE_MARKUP = 1.5;
export const INVESTIGATE_CHANCE = 0.5;
export const CAP_MARKUP = 1.6;
export const CAP_DAYS = 3;
/** How many news items a CityState keeps. */
export const NEWS_KEEP = 60;

/** Bot companies: names and one-line descriptions for the setup screen. */
export const BOTS: Record<BotId, { name: string; title: string; blurb: string }> = {
  undercutter: { name: 'Lowball & Co', title: 'The undercutter', blurb: 'Always a little cheaper than you. Starts price wars.' },
  monopolist: { name: 'Crown Holdings', title: 'The monopolist', blurb: 'Hunts for markets it can own, then raises prices and buys permits.' },
  colluder: { name: 'Velvet Group', title: 'The colluder', blurb: 'Would rather agree on prices than fight. Watch for its offers.' },
  balanced: { name: 'Fairway Trading', title: 'The steady one', blurb: 'Prices halfway between cost and the monopoly price, and plays it straight.' },
};

export const BOT_IDS: readonly BotId[] = ['undercutter', 'monopolist', 'colluder', 'balanced'];
