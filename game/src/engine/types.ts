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
  largestInvoice?: { amount: number; round: number; reason: string };
  bestSaving?: { amount: number; round: number; firm: string };
  taxesPaid: number;
  dividends: number;
  defections: number;
  cartelRounds: number;
  dwl: number;
  bought: number;
  auctionsWon: number;
  trades: number;
  /** Standoffs: promises kept and broken, and what they won or lost in all. */
  wordsKept?: number;
  wordsBroken?: number;
  standoffs?: number;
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
  | { id: number; card: string; kind: 'priceWar'; rounds: number }
  /** A power cut: the firm earns nothing. `player` cut the power. */
  | { id: number; card: string; kind: 'closed'; space: number; player: number; rounds: number };

/** One-use cards (tricks.ts). */
export type TrickId = 'lunch' | 'jet' | 'blackout' | 'takeover' | 'hype' | 'audit' | 'lawyer';

export interface TrickState {
  rng: number;
  hands: TrickId[][];
  /** The next rent of these players is on the house. */
  covered: boolean[];
  /** The turn a trick was last played (one a turn). */
  playedTurn: number;
}

/** Signature skills (skills.ts), one per character. */
export type SkillId = 'flight' | 'sleight' | 'collection' | 'prototype' | 'frozen' | 'levy';

export interface SkillState {
  /** The first round in which each player may use their skill. */
  ready: number[];
  /** Effects still running; each ends when its owner's next turn begins. */
  active: { player: number; skill: SkillId; target?: number }[];
}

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

export type Phase = 'preRoll' | 'postRoll' | 'buy' | 'auction' | 'card' | 'debt' | 'trade' | 'standoff' | 'gameOver';

/** Standoffs: short games of secret choice for the whole table (standoffs.ts). */
export type StandoffId = 'pot' | 'fund' | 'guess' | 'undercut' | 'crowd' | 'band' | 'deal' | 'tab';

/** What a standoff is played for. The rules of each game turn these into choices and winnings. */
export interface StandoffTable {
  id: StandoffId;
  /** The players in it, in table order. */
  seats: number[];
  /** The money unit of this hand in dollars: every amount in it is a multiple of this. It grows with the game. */
  unit: number;
  /** A number in [0, 1) drawn for this hand, for games that need one. */
  draw: number;
}

export interface StandoffState {
  /** The round that opens with the next standoff instead of a spin of the wheel. */
  next: number;
  /** Rounds from one to the next. */
  every: number;
  /** Their own stream of chance, so dice and cards stay as they were for a seed. */
  rng: number;
  /** The running order: none comes back before all have been played. */
  order: StandoffId[];
  at: number;
}

export type Pending =
  | { kind: 'buy'; space: number }
  | { kind: 'auction'; space: number; bidders: number[]; bids: Record<number, number> }
  | { kind: 'card'; deck: Deck; card: string }
  | { kind: 'debt'; amount: number; to: number | 'bank' | 'fund'; reason: string; move?: number }
  | { kind: 'trade'; offer: TradeOffer; back: 'preRoll' | 'postRoll' }
  /** `words`: what each player has announced (the choice they promise). `picks`: what they really chose, secret until all are in. */
  | ({ kind: 'standoff'; words: Record<number, number>; picks: Record<number, number> } & StandoffTable)
  | null;

export interface LogEntry {
  turn: number;
  round: number;
  player: number | null;
  text: string;
}

/** What the Market Wheel can land on. */
export type WheelId = 'boom' | 'sale' | 'freeze' | 'stimulus' | 'subsidy' | 'grant' | 'windfall' | 'bonus';

/** The result of the last spin. It counts only during `round`. */
export interface WheelState {
  round: number;
  /** The pocket the ball stopped in (index into WHEEL_SLOTS). */
  slot: number;
  event: WheelId;
  /** The industry it is about ('boom' only). */
  group: GroupId | null;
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
  /** Table events: the Market Wheel spins every round, the leader has a bounty, rents double in the last round. */
  dynamic?: boolean;
  /** The last spin of the Market Wheel (null before the first). */
  wheel?: WheelState | null;
  bounty?: BountyState | null;
  /** Tricks up everybody's sleeve (only at tables that play with them). */
  tricks?: TrickState;
  /** Signature skills (only at tables that play with perks). */
  skills?: SkillState;
  /** Standoffs (only at tables that play with them). */
  standoffs?: StandoffState;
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
  /** Standoffs every few rounds: all of them in turn, or only these. */
  standoffs?: boolean | StandoffId[];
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
  | { type: 'EXPAND' }
  /** Play a trick. What it is aimed at depends on the card: a space, a player, an industry or a dice total. */
  | { type: 'TRICK'; trick: TrickId; space?: number; player?: number; group?: GroupId; total?: number }
  /** A secret choice in a standoff (an index into its choices). */
  | { type: 'PICK'; player: number; choice: number }
  /** Announce a choice before making it. Nobody has to keep their word. */
  | { type: 'SAY'; player: number; choice: number }
  /** Use your signature skill. `player` is the rival aimed at, `space` the firm. */
  | { type: 'SKILL'; player?: number; space?: number }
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
  /** Somebody plays a trick. `blocked`: the target's lawyer stopped it. */
  | { t: 'trick'; player: number; trick: TrickId; target?: number; space?: number; group?: GroupId; blocked?: boolean }
  /** Somebody uses their signature skill. `trick` is the card lifted, `amount` the money that moves. */
  | { t: 'skill'; player: number; skill: SkillId; target?: number; space?: number; trick?: TrickId; amount?: number }
  /** Cards drawn, or a free lunch used up. */
  | { t: 'draw'; player: number; tricks: TrickId[] }
  /** `flight`: no card was needed, the pilot was on a second flight. */
  | { t: 'lunch'; player: number; space: number; saved: number; flight?: true }
  /** The Market Wheel spins at the start of a round and the ball stops in `slot`. */
  | { t: 'wheel'; slot: number; event: WheelId; group: GroupId | null; round: number }
  /** A bounty on the leader is set or grows (claimedBy null), or is claimed. */
  | { t: 'bounty'; player: number; amount: number; claimedBy: number | null; grown?: boolean }
  /** The last round begins: every rent is doubled. */
  | { t: 'finale'; round: number }
  | { t: 'deal'; player: number; space: number }
  /** The bell rings: the whole table plays a standoff. */
  | ({ t: 'standoff'; round: number; words: Record<number, number> } & StandoffTable)
  /** All choices are turned over. `gains` is what each player wins or loses, `line` what happened, `lesson` the idea behind it. */
  | ({ t: 'reveal'; words: Record<number, number>; picks: Record<number, number>; gains: Record<number, number>; line: string; lesson: string } & StandoffTable)
  | { t: 'gameOver'; winner: number | null; reason: string };

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
  error?: string;
}
