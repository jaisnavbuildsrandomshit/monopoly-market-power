import type { Look } from '../cosmetics/types';
// Plain-JSON game model. Nothing in the engine touches the DOM, React or three.js,
// so the whole game state can be saved, restored and replayed deterministically.

export type GroupId = 'street' | 'coffee' | 'fresh' | 'health' | 'fun' | 'tech' | 'luxury';

export type SpaceKind =
  | 'start'
  | 'court'
  | 'park'
  | 'raid'
  | 'property'
  | 'network'
  | 'utility'
  | 'policy'
  | 'shock'
  | 'salesTax'
  | 'carbonTax';

export interface SpaceDef {
  index: number;
  name: string;
  kind: SpaceKind;
  group?: GroupId;
  /** List price (ownable spaces). */
  price?: number;
  /** Competitive price c: base rent and marginal cost (properties). */
  rent?: number;
}

export type GoodKind = 'inferior' | 'habit' | 'necessity' | 'essential' | 'discretionary' | 'lock-in' | 'luxury';

export interface GroupDef {
  id: GroupId;
  name: string;
  color: string;
  plantCost: number;
  /** Price index P/c where MR = MC. */
  piM: number;
  /** Choke price index (Q = 0), 2·piM − 1. */
  piMax: number;
  members: number[];
  good: GoodKind;
  story: string;
  polluting: boolean;
}

export type TokenKind = 'rocket' | 'diamond' | 'bars' | 'gear' | 'piggy' | 'crown';
export type PersonalityId = 'ada' | 'rex' | 'penny' | 'vera' | 'otto';
export type Strategy = 'collude' | 'compete';
export type Structure = 'open' | 'oligopoly' | 'monopoly';
export type Deck = 'shock' | 'policy';

export interface PlayerStats {
  rentPaid: number;
  rentEarned: number;
  taxesPaid: number;
  dividends: number;
  defections: number;
  cartelRounds: number;
  dwl: number;
  bought: number;
  auctionsWon: number;
  trades: number;
}

export interface Player {
  id: number;
  name: string;
  color: string;
  token: TokenKind;
  bot: PersonalityId | null;
  cash: number;
  pos: number;
  inCourt: boolean;
  courtTries: number;
  bankrupt: boolean;
  /** Regulatory heat, 0–100. */
  heat: number;
  /** Turns left under an antitrust consent decree (prices forced to P = MC). */
  decree: number;
  /** Legal Team cards held. */
  legal: number;
  /** Net worth at the end of each round. */
  history: number[];
  stats: PlayerStats;
  /** Bot memory: betrayals in oligopolies (grim trigger) and recent trade offers. */
  memory: Record<string, string>;
  /** How the player dressed their character and pieces. Carried along for the scene; the rules ignore it. */
  look?: Look;
}

export interface PropState {
  owner: number | null;
  level: number;
  mortgaged: boolean;
}

export interface GroupState {
  /** Monopoly price index chosen by the owner (defaults to piM). */
  price: number;
  /** Oligopoly strategy per owner id. */
  strategy: Record<number, Strategy>;
}

export type Effect =
  | { id: number; card: string; kind: 'mult'; target: GroupId | 'networks'; rentMult: number; divMult: number; rounds: number }
  | { id: number; card: string; kind: 'ceiling'; target: GroupId; rounds: number }
  | { id: number; card: string; kind: 'gouge'; rounds: number }
  | { id: number; card: string; kind: 'patent'; space: number; player: number; rounds: number }
  | { id: number; card: string; kind: 'priceWar'; rounds: number };

export interface TradeSide {
  spaces: number[];
  cash: number;
  legal: number;
}

export interface TradeOffer {
  from: number;
  to: number;
  give: TradeSide;
  get: TradeSide;
}

export type Phase = 'preRoll' | 'postRoll' | 'buy' | 'auction' | 'card' | 'debt' | 'trade' | 'duel' | 'gameOver';

export type Pending =
  | { kind: 'buy'; space: number }
  | { kind: 'auction'; space: number; bidders: number[]; bids: Record<number, number> }
  | { kind: 'card'; deck: Deck; card: string }
  | { kind: 'debt'; amount: number; to: number | 'bank' | 'fund'; reason: string; move?: number }
  | { kind: 'trade'; offer: TradeOffer; back: 'preRoll' | 'postRoll' }
  /** Rent is due and the visitor may pay it or roll the owner for double or nothing. */
  | { kind: 'duel'; space: number; owner: number; rent: number }
  | null;

export interface LogEntry {
  turn: number;
  round: number;
  player: number | null;
  text: string;
}

export interface SideBet {
  player: number;
  bet: 'under' | 'seven' | 'over';
  stake: number;
}

/** What the Market Wheel can land on. */
export type WheelId = 'boom' | 'sale' | 'freeze' | 'stimulus' | 'subsidy' | 'jackpot' | 'windfall' | 'bonus';

/** The result of the last spin. It counts only during `round`. */
export interface WheelState {
  round: number;
  /** The pocket the ball stopped in (index into WHEEL_SLOTS). */
  slot: number;
  event: WheelId;
  /** The industry it is about ('boom' only). */
  group: GroupId | null;
  /** The jackpot has been won. */
  claimed?: boolean;
}

/** A reward for whoever makes the leader pay rent first. */
export interface BountyState {
  /** The leader with the price on their head. */
  player: number;
  amount: number;
}

export interface GameState {
  v: 1;
  seed: number;
  rng: number;
  players: Player[];
  props: Record<number, PropState>;
  groups: Record<GroupId, GroupState>;
  current: number;
  phase: Phase;
  pending: Pending;
  doublesInRow: number;
  /** The last roll was doubles: roll again once this landing resolves. */
  extraRoll: boolean;
  lastRoll: [number, number] | null;
  round: number;
  maxRounds: number | null;
  fund: number;
  decks: Record<Deck, { order: string[]; i: number }>;
  effects: Effect[];
  nextEffectId: number;
  concepts: string[];
  log: LogEntry[];
  winner: number | null;
  turn: number;
  tips: boolean;
  /** Simple rules: no regulatory heat or antitrust raids, no cartel choices. */
  simple?: boolean;
  /** High-roller perks: each character plays a little differently. */
  perks?: boolean;
  /** Table events: the Market Wheel spins every round, rent can go double or nothing, the leader has a bounty, rents double in the last round. */
  dynamic?: boolean;
  /** The last spin of the Market Wheel (null before the first). */
  wheel?: WheelState | null;
  bounty?: BountyState | null;
  /** The current player's side bet on their next roll. */
  sideBet?: SideBet | null;
  /** Test hook: forced dice, consumed in order. */
  forcedDice: [number, number][];
}

export interface SeatConfig {
  name: string;
  color: string;
  token: TokenKind;
  bot: PersonalityId | null;
  look?: Look;
}

export interface GameConfig {
  seats: SeatConfig[];
  seed?: number;
  maxRounds?: number | null;
  tips?: boolean;
  startCash?: number;
  dice?: [number, number][];
  simple?: boolean;
  perks?: boolean;
  dynamic?: boolean;
  /** Start with the opening deal: two firms each, on the house. */
  deal?: boolean;
}

export type Action =
  | { type: 'ROLL' }
  | { type: 'BUY' }
  | { type: 'DECLINE' }
  | { type: 'BID'; player: number; amount: number }
  | { type: 'ACK_CARD' }
  | { type: 'PAY_BAIL' }
  | { type: 'USE_LEGAL' }
  | { type: 'BUILD'; space: number }
  | { type: 'SELL'; space: number }
  | { type: 'MORTGAGE'; space: number }
  | { type: 'UNMORTGAGE'; space: number }
  | { type: 'SET_PRICE'; group: GroupId; price: number }
  | { type: 'SET_STRATEGY'; group: GroupId; strategy: Strategy }
  | { type: 'PROPOSE_TRADE'; offer: TradeOffer }
  | { type: 'RESPOND_TRADE'; accept: boolean }
  | { type: 'PAY_DEBT' }
  | { type: 'BANKRUPT' }
  | { type: 'SIDE_BET'; bet: 'under' | 'seven' | 'over'; stake: number }
  /** Answer to a pending duel: roll for double or nothing, or just pay. */
  | { type: 'DUEL'; accept: boolean }
  | { type: 'END_TURN' };

export type Party = number | 'bank' | 'fund';

export interface PaydayItem {
  label: string;
  amount: number;
}

export interface PaydayBreakdown {
  wage: number;
  items: PaydayItem[];
  costs: number;
  net: number;
}

export type GameEvent =
  | { t: 'turn'; player: number; round: number }
  | { t: 'dice'; player: number; d: [number, number] }
  | { t: 'move'; player: number; path: number[]; kind: 'walk' | 'jump' }
  | ({ t: 'payday'; player: number } & PaydayBreakdown)
  | { t: 'pay'; from: Party; to: Party; amount: number; reason: string; space?: number }
  | { t: 'sidebet'; player: number; bet: 'under' | 'seven' | 'over'; stake: number; won: boolean; payout: number }
  | { t: 'buy'; player: number; space: number; price: number }
  | { t: 'auction'; space: number; bids: Record<number, number>; winner: number | null; price: number }
  | { t: 'build'; player: number; space: number; level: number }
  | { t: 'sell'; player: number; space: number; level: number }
  | { t: 'mortgage'; player: number; space: number; mortgaged: boolean }
  | { t: 'card'; player: number; deck: Deck; card: string }
  | { t: 'court'; player: number; reason: string }
  | { t: 'release'; player: number; how: string }
  | { t: 'monopoly'; player: number; group: GroupId }
  | { t: 'price'; player: number; group: GroupId; price: number }
  | { t: 'strategy'; player: number; group: GroupId; strategy: Strategy }
  | { t: 'heat'; player: number; heat: number; delta: number }
  | { t: 'antitrust'; player: number; fine: number }
  | { t: 'park'; amount: number; each: number }
  | { t: 'trade'; offer: TradeOffer; accepted: boolean; note: string }
  | { t: 'bankrupt'; player: number; creditor: Party }
  | { t: 'concept'; id: string }
  | { t: 'insight'; text: string; concept?: string }
  | { t: 'effect'; text: string }
  /** The Market Wheel spins at the start of a round and the ball stops in `slot`. */
  | { t: 'wheel'; slot: number; event: WheelId; group: GroupId | null; round: number }
  /** Double or nothing: the visitor rolled d[0], the owner d[1]. */
  | { t: 'duel'; player: number; owner: number; d: [number, number]; rent: number; result: 'win' | 'tie' | 'lose' }
  /** A bounty on the leader is set or grows (claimedBy null), or is claimed. */
  | { t: 'bounty'; player: number; amount: number; claimedBy: number | null; grown?: boolean }
  /** The last round begins: every rent is doubled. */
  | { t: 'finale'; round: number }
  | { t: 'deal'; player: number; space: number }
  | { t: 'gameOver'; winner: number | null; reason: string };

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
  error?: string;
}
