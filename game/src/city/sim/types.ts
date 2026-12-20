// Plain-data model of the city tycoon. Nothing here touches React, three.js or the DOM, and a
// CityState holds no class instances or functions, so it can be cloned, saved and sent to guests
// over the network as it is.

export type MarketId = 'coffee' | 'groceries' | 'food' | 'pharmacy' | 'cinema';
export type DistrictId = 0 | 1 | 2 | 3;
export type BotId = 'undercutter' | 'monopolist' | 'colluder' | 'balanced';
export type ShopSize = 1 | 2 | 3;
export type AdLevel = 0 | 1 | 2 | 3;

export interface Company {
  /** Its index in CityState.companies; commands name companies by it. */
  id: number;
  name: string;
  color: string;
  bot: BotId | null;
  cash: number;
  /** Went broke: no shops, no commands, out of the running. */
  out: boolean;
}

export interface Plot {
  /** Its index in CityState.plots (0..31). */
  index: number;
  district: DistrictId;
  /** The board space it stands on (the 32 non-corner spaces). */
  space: number;
}

export interface Shop {
  id: number;
  /** Plot index. */
  plot: number;
  /** Company index. */
  owner: number;
  market: MarketId;
  size: ShopSize;
  /** The owner's asking price; customers pay effectivePrice (agreements and caps applied). */
  price: number;
  ads: AdLevel;
  salesToday: number;
  revenueToday: number;
  /** Sales it can still make right now: refills at SIZES[size].cap per second, holds at most one second's worth. */
  capLeft: number;
}

/** A district licence for one market: rivals cannot open that market there until it ends. */
export interface Permit {
  district: DistrictId;
  market: MarketId;
  owner: number;
  /** Last day it is in force. */
  until: number;
}

/** Two companies hold every shop of theirs in one market at an agreed price. */
export interface Agreement {
  id: number;
  market: MarketId;
  members: [number, number];
  price: number;
  /** Last day it is in force. */
  until: number;
}

/** An open offer of a price agreement; every proposal expires at day end. */
export interface Proposal {
  id: number;
  from: number;
  to: number;
  market: MarketId;
  price: number;
}

/** A regulator's price cap on one market in one district. */
export interface Cap {
  district: DistrictId;
  market: MarketId;
  price: number;
  /** Last day it is in force. */
  until: number;
}

/** One market's running totals for a day. */
export interface Ledger {
  sales: number;
  revenue: number;
  /** Consumer surplus: sum of (willingness to pay - price) over buyers. */
  cs: number;
  /** Producer surplus: sum of (price - unit cost) over sales. */
  ps: number;
  /** Deadweight loss ("lost value"): value of customers priced out above the cheapest reachable cost. */
  dwl: number;
  /** Customers who walked away because no shop was worth it to them. */
  pricedOut: number;
}

export type NewsKind =
  | 'open'
  | 'close'
  | 'expand'
  | 'permit'
  | 'patent'
  | 'offer'
  | 'deal'
  | 'refused'
  | 'fine'
  | 'cap'
  | 'sold'
  | 'broke'
  | 'monopoly'
  | 'expired'
  | 'winner';

export interface NewsItem {
  id: number;
  day: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
  /** What happened, for effects and sounds. */
  kind?: NewsKind;
  /** The company it is about. */
  company?: number;
  /** Where it happened, when it happened at a plot. */
  plot?: number;
  /** Only these companies should see it (private offers and deals); absent means everyone. */
  who?: number[];
}

export interface HistoryEntry {
  day: number;
  markets: Record<MarketId, Ledger>;
  /** Per company: revenue minus unit costs, fixed costs, ads and fines for the day. */
  profit: number[];
  /** Per company: net worth once the day was settled. */
  worth: number[];
}

export interface CityState {
  seed: number;
  /** mulberry32 state (engine/rng.ts). */
  rng: number;
  /** Ticks since the game began (trading and recap). */
  tick: number;
  day: number;
  maxDays: number;
  phase: 'trading' | 'recap' | 'over';
  /** Ticks spent in the current phase. */
  phaseTicks: number;
  companies: Company[];
  plots: Plot[];
  shops: Shop[];
  permits: Permit[];
  patent: { owner: number; until: number } | null;
  agreements: Agreement[];
  proposals: Proposal[];
  caps: Cap[];
  today: Record<MarketId, Ledger>;
  history: HistoryEntry[];
  /** Newest last, trimmed to the most recent items. */
  news: NewsItem[];
  /** Fractional customers waiting to appear, per [district][market index in MARKET_IDS]. */
  carry: number[][];
  nextId: number;
  winner: number | null;
  /** Companies that pressed "Next day" during this recap. */
  ready: number[];
  /** Price agreements offered today: one offer per rival, market and price each day. */
  offers: { from: number; to: number; market: MarketId; price: number }[];
}

export interface CityConfig {
  companies: { name: string; color: string; bot: BotId | null }[];
  seed?: number;
  maxDays?: number;
}

export type Command =
  | { type: 'OPEN'; company: number; plot: number; market: MarketId; size: ShopSize }
  | { type: 'CLOSE'; company: number; shop: number }
  | { type: 'PRICE'; company: number; shop: number; price: number }
  | { type: 'ADS'; company: number; shop: number; level: AdLevel }
  | { type: 'SIZE'; company: number; shop: number; size: ShopSize }
  | { type: 'PERMIT'; company: number; district: DistrictId; market: MarketId }
  | { type: 'PATENT'; company: number }
  | { type: 'PROPOSE'; company: number; to: number; market: MarketId; price: number }
  | { type: 'RESPOND'; company: number; proposal: number; accept: boolean }
  | { type: 'NEXT_DAY'; company: number };

export type CommandType = Command['type'];

/** Customers from one district who bought at one shop during a step. */
export interface Flow {
  shop: number;
  district: DistrictId;
  n: number;
}

/** Customers from one district who left a market without buying during a step. */
export interface Walkaway {
  district: DistrictId;
  market: MarketId;
  n: number;
  /** The shop they wanted but found full (a queue there); null when they were priced out. */
  shop: number | null;
}

export interface StepResult {
  state: CityState;
  flows: Flow[];
  walkaways: Walkaway[];
  news: NewsItem[];
}

export interface ApplyResult {
  state: CityState;
  error?: string;
  news: NewsItem[];
}
