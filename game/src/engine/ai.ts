import { priceOf } from './wheel';
import { BAIL, GROUPS, GROUP_IDS, MIN_BID, OWNABLE, SPACES } from './board';
import {
  applyAction,
  canBuild,
  canMortgage,
  canSell,
  ownersOf,
  ownsGroup,
  plantCostFor,
  repayCost,
  structureOf,
  strategyOf,
} from './engine';
import type { Action, GameState, GroupId, PersonalityId, Player, Strategy, TradeOffer } from './types';
import { tradeDelta, valueOf } from './valuation';

export type CartelPlay = 'tit-for-tat' | 'always-defect' | 'always-collude' | 'grim-trigger' | 'coin-flip';

export interface Personality {
  id: PersonalityId;
  name: string;
  title: string;
  blurb: string;
  /** Cash the bot tries to keep on hand. */
  reserve: number;
  /** Bids value × this (truthful bidding is 1). */
  bidMult: number;
  /** Extra cash kept after building a plant. */
  buildCushion: number;
  /** Where to price a monopoly, from 0 (P = MC) to 1 (choke price); 0.5 is MR = MC. */
  priceTarget: number;
  /** Above this heat, cut prices and stop colluding. */
  heatCaution: number;
  cartel: CartelPlay;
  /** Minimum gain before accepting a trade. */
  tradeMargin: number;
}

export const PERSONALITIES: Record<PersonalityId, Personality> = {
  ada: {
    id: 'ada', name: 'Ada', title: 'The Optimizer',
    blurb: 'Prices exactly where marginal revenue meets marginal cost and plays tit-for-tat in cartels.',
    reserve: 150, bidMult: 1, buildCushion: 40, priceTarget: 0.5, heatCaution: 60, cartel: 'tit-for-tat', tradeMargin: 40,
  },
  rex: {
    id: 'rex', name: 'Rex', title: 'The Rent-Seeker',
    blurb: 'Prices high, buys everything, and always cheats on a cartel.',
    reserve: 60, bidMult: 1.1, buildCushion: 20, priceTarget: 0.8, heatCaution: 85, cartel: 'always-defect', tradeMargin: 80,
  },
  penny: {
    id: 'penny', name: 'Penny', title: 'The Saver',
    blurb: 'Keeps a big cash buffer, prices gently, and trusts every cartel partner.',
    reserve: 300, bidMult: 0.85, buildCushion: 100, priceTarget: 0.3, heatCaution: 40, cartel: 'always-collude', tradeMargin: 20,
  },
  vera: {
    id: 'vera', name: 'Vera', title: 'The Enforcer',
    blurb: 'Builds hard and cooperates until betrayed once, then never again (grim trigger).',
    reserve: 120, bidMult: 1, buildCushion: 20, priceTarget: 0.55, heatCaution: 65, cartel: 'grim-trigger', tradeMargin: 50,
  },
  otto: {
    id: 'otto', name: 'Otto', title: 'The Opportunist',
    blurb: 'Buys on impulse and flips a coin on every cartel.',
    reserve: 80, bidMult: 1.05, buildCushion: 30, priceTarget: 0.65, heatCaution: 75, cartel: 'coin-flip', tradeMargin: 30,
  },
};

const personalityOf = (p: Player) => PERSONALITIES[p.bot ?? 'ada'];

/** Deterministic pseudo-random choice so bots stay pure functions of the state. */
const coin = (...xs: number[]) => {
  let h = 2166136261;
  for (const x of xs) h = Math.imul(h ^ x, 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

/** The next action a bot takes, or null when it is not this bot's move. */
export function botAction(s: GameState, player: number): Action | null {
  const me = s.players[player];
  if (!me || me.bankrupt || s.phase === 'gameOver') return null;
  const p = s.pending;

  if (s.phase === 'auction' && p?.kind === 'auction') {
    if (!p.bidders.includes(player) || p.bids[player] !== undefined) return null;
    return { type: 'BID', player, amount: auctionBid(s, me, p.space) };
  }
  if (s.phase === 'trade' && p?.kind === 'trade') {
    if (p.offer.to !== player) return null;
    return { type: 'RESPOND_TRADE', accept: acceptsTrade(s, p.offer, me) };
  }
  if (s.current !== player) return null;

  switch (s.phase) {
    case 'buy':
      return p?.kind === 'buy' && wantsToBuy(s, me, p.space) ? { type: 'BUY' } : { type: 'DECLINE' };
    case 'card':
      return { type: 'ACK_CARD' };
    case 'duel':
      return p?.kind === 'duel' ? { type: 'DUEL', accept: gambles(s, me, p.rent) } : null;
    case 'debt':
      return raiseCash(s, me);
    case 'preRoll':
      if (me.inCourt) {
        if (me.legal > 0) return { type: 'USE_LEGAL' };
        if (s.round <= 12 && me.cash >= personalityOf(me).reserve + BAIL) return { type: 'PAY_BAIL' };
      }
      return manage(s, me, false) ?? sideBetFor(s, me) ?? { type: 'ROLL' };
    case 'postRoll':
      return manage(s, me, true) ?? { type: 'END_TURN' };
    default:
      return null;
  }
}

/**
 * Rex and Otto sometimes take a small side bet when comfortable, about one roll in five.
 * Rex chases rents and big swings; Otto buys on impulse and is erratic. The other three
 * (Ada, Penny, Vera) know the house always wins and never bet. Deterministic from the state.
 */
function sideBetFor(s: GameState, me: Player): Action | null {
  if (me.bot !== 'rex' && me.bot !== 'otto') return null;
  if (s.sideBet || me.inCourt || me.cash < personalityOf(me).reserve + 500) return null;
  if (coin(s.turn, me.id, s.doublesInRow, 77) >= 0.2) return null;
  const pick = coin(s.turn, me.id, s.doublesInRow, 78);
  const bet = pick < 0.4 ? 'under' : pick < 0.8 ? 'over' : 'seven';
  return { type: 'SIDE_BET', bet, stake: 20 };
}

/**
 * Double or nothing is a fair bet, so it is all about nerve. Anyone who cannot pay in cash gambles.
 * Otherwise Rex does on rents that are small to him, Otto flips a coin, Vera dares now and then,
 * and Ada and Penny would rather know what they pay.
 */
function gambles(s: GameState, me: Player, rent: number): boolean {
  if (me.cash < rent) return true;
  const toss = coin(s.turn, me.id, s.doublesInRow, 91);
  // A fair bet costs nothing on average, so how often they take it is a matter of taste for risk.
  if (me.bot === 'rex') return rent < me.cash * 0.25;
  if (me.bot === 'otto') return toss < 0.55;
  if (me.bot === 'ada') return rent < me.cash * 0.05 && toss < 0.5;
  if (me.bot === 'vera') return toss < 0.25;
  return false;
}

function wantsToBuy(s: GameState, me: Player, i: number): boolean {
  const price = priceOf(s, i);
  if (me.cash < price) return false;
  const value = valueOf(s, me.id, i);
  if (value >= price * 1.5) return true; // completes or blocks a group: worth dipping into the reserve
  return me.cash - price >= personalityOf(me).reserve;
}

function auctionBid(s: GameState, me: Player, i: number): number {
  const pers = personalityOf(me);
  const cap = me.cash - Math.round(pers.reserve / 2);
  const bid = Math.floor(Math.min(cap, valueOf(s, me.id, i) * pers.bidMult) / 5) * 5;
  return bid >= MIN_BID ? bid : 0;
}

function acceptsTrade(s: GameState, offer: TradeOffer, me: Player): boolean {
  const delta = tradeDelta(s, offer, me.id);
  const size = offer.give.cash + offer.get.cash + [...offer.give.spaces, ...offer.get.spaces].reduce((t, i) => t + (SPACES[i].price ?? 0), 0);
  return delta >= Math.max(personalityOf(me).tradeMargin, size * 0.08);
}

/** Sell plants first (they hurt least to rebuild), then mortgage the least valuable firms. */
function raiseCash(s: GameState, me: Player): Action {
  const d = s.pending;
  if (d?.kind !== 'debt') return { type: 'BANKRUPT' };
  if (me.cash >= d.amount) return { type: 'PAY_DEBT' };
  const mineSpaces = OWNABLE.filter((i) => s.props[i].owner === me.id);
  const sellable = mineSpaces.filter((i) => !canSell(s, me.id, i));
  if (sellable.length) {
    sellable.sort((a, b) => (SPACES[a].rent ?? 0) - (SPACES[b].rent ?? 0));
    return { type: 'SELL', space: sellable[0] };
  }
  const mortgageable = mineSpaces.filter((i) => !canMortgage(s, me.id, i));
  if (mortgageable.length) {
    mortgageable.sort((a, b) => valueOf(s, me.id, a) - valueOf(s, me.id, b));
    return { type: 'MORTGAGE', space: mortgageable[0] };
  }
  return { type: 'BANKRUPT' };
}

/**
 * What to sell and mortgage to cover the debt in hand, gentlest first (for the "Raise it for me" button):
 * plants, then loans against the least valuable firms. Null when that is not enough.
 */
export function coverPlan(s: GameState): Action[] | null {
  if (s.pending?.kind !== 'debt') return null;
  const plan: Action[] = [];
  let now = s;
  for (let k = 0; k < 200; k++) {
    const next = raiseCash(now, now.players[now.current]);
    if (next.type === 'PAY_DEBT') return plan;
    if (next.type === 'BANKRUPT') return null;
    const r = applyAction(now, next);
    if (r.error) return null;
    plan.push(next);
    now = r.state;
  }
  return null;
}

/** One management step per call; null when there is nothing left worth doing. */
function manage(s: GameState, me: Player, afterRoll: boolean): Action | null {
  const pers = personalityOf(me);

  for (const g of GROUP_IDS) {
    if (structureOf(s, g) === 'monopoly' && ownsGroup(s, me.id, g)) {
      const target = targetPrice(g, me, pers);
      if (Math.abs(s.groups[g].price - target) > 0.02) return { type: 'SET_PRICE', group: g, price: target };
    }
    if (!s.simple && structureOf(s, g) === 'oligopoly' && ownersOf(s, g).includes(me.id)) {
      const want = cartelChoice(s, g, me, pers);
      if (strategyOf(s, g, me.id) !== want || s.groups[g].strategy[me.id] === undefined) {
        return { type: 'SET_STRATEGY', group: g, strategy: want };
      }
    }
  }
  if (!afterRoll) return null;

  // Repay loans when comfortably liquid, most valuable first.
  const mortgaged = OWNABLE.filter((i) => s.props[i].owner === me.id && s.props[i].mortgaged);
  mortgaged.sort((a, b) => valueOf(s, me.id, b) - valueOf(s, me.id, a));
  for (const i of mortgaged) {
    if (me.cash - repayCost(i) >= pers.reserve + 150) return { type: 'UNMORTGAGE', space: i };
  }

  // Build capacity on monopolies, cheapest marginal rent per dollar first.
  const options: { space: number; score: number }[] = [];
  for (const g of GROUP_IDS) {
    if (!ownsGroup(s, me.id, g)) continue;
    for (const m of GROUPS[g].members) {
      if (canBuild(s, me.id, m)) continue;
      const cost = plantCostFor(s, me.id, g);
      if (me.cash - cost < pers.reserve + pers.buildCushion) continue;
      options.push({ space: m, score: (SPACES[m].rent ?? 0) / cost - s.props[m].level * 0.01 });
    }
  }
  if (options.length) {
    options.sort((a, b) => b.score - a.score);
    return { type: 'BUILD', space: options[0].space };
  }

  return proposeTrade(s, me, pers);
}

function targetPrice(g: GroupId, me: Player, pers: Personality): number {
  const { piMax } = GROUPS[g];
  let x = pers.priceTarget;
  if (me.heat > pers.heatCaution) x = Math.min(x, 0.3);
  return Math.round((1 + x * (piMax - 1)) * 100) / 100;
}

function cartelChoice(s: GameState, g: GroupId, me: Player, pers: Personality): Strategy {
  if (me.heat > pers.heatCaution) return 'compete';
  const rivals = ownersOf(s, g).filter((o) => o !== me.id);
  // Unset rivals are treated as cooperative, so nice strategies open by colluding.
  const rivalsCollude = rivals.every((o) => (s.groups[g].strategy[o] ?? 'collude') === 'collude');
  switch (pers.cartel) {
    case 'always-defect':
      return 'compete';
    case 'always-collude':
      return 'collude';
    case 'grim-trigger':
      return me.memory[`betrayed:${g}`] ? 'compete' : 'collude';
    case 'coin-flip':
      return coin(s.round, me.id, GROUP_IDS.indexOf(g)) < 0.5 ? 'collude' : 'compete';
    default:
      return rivalsCollude ? 'collude' : 'compete';
  }
}

const roundUp10 = (x: number) => Math.ceil(x / 10) * 10;

/** The smallest margin a counterparty is likely to need before saying yes. */
function marginFor(s: GameState, who: number, size: number): number {
  const p = s.players[who];
  return Math.max(p.bot ? PERSONALITIES[p.bot].tradeMargin : 60, size * 0.08);
}

const offerSize = (o: TradeOffer) =>
  o.give.cash + o.get.cash + [...o.give.spaces, ...o.get.spaces].reduce((t, i) => t + (SPACES[i].price ?? 0), 0);

/**
 * Chase the last missing piece of a group, at most once every eight turns per property:
 * first a swap that completes a group for both sides (gains from trade), topped up with
 * cash if needed, otherwise a cash buyout priced at what the owner would accept.
 */
function proposeTrade(s: GameState, me: Player, pers: Personality): Action | null {
  for (const g of GROUP_IDS) {
    const members = GROUPS[g].members;
    const missing = members.filter((m) => s.props[m].owner !== me.id);
    if (missing.length !== 1) continue;
    const target = missing[0];
    const owner = s.props[target].owner;
    if (owner === null || owner === me.id || s.players[owner].bankrupt) continue;
    if (members.some((m) => s.props[m].level > 0)) continue;
    const last = Number(me.memory[`offer:${target}`] ?? -99);
    if (s.turn - last < 5) continue;

    const make = (spaces: number[], cash: number): TradeOffer => ({
      from: me.id,
      to: owner,
      give: { spaces, cash, legal: 0 },
      get: { spaces: [target], cash: 0, legal: 0 },
    });
    const affordable = (cash: number) => cash <= me.cash && me.cash - cash >= pers.reserve * 0.6;

    for (const h of GROUP_IDS) {
      if (h === g) continue;
      const hMissing = GROUPS[h].members.filter((m) => s.props[m].owner !== owner);
      if (hMissing.length !== 1 || s.props[hMissing[0]].owner !== me.id) continue;
      if (GROUPS[h].members.some((m) => s.props[m].level > 0)) continue;
      const swap = make([hMissing[0]], 0);
      const mine = tradeDelta(s, swap, me.id);
      const theirs = tradeDelta(s, swap, owner);
      const need = marginFor(s, owner, offerSize(swap));
      const topUp = theirs >= need ? 0 : roundUp10(need - theirs + 10);
      if (mine - topUp >= pers.tradeMargin && affordable(topUp)) return { type: 'PROPOSE_TRADE', offer: make([hMissing[0]], topUp) };
    }

    const owed = -tradeDelta(s, make([], 0), owner);
    let cash = roundUp10(owed + 10);
    cash = roundUp10(owed + marginFor(s, owner, cash + (SPACES[target].price ?? 0)) + 10);
    const buyout = make([], cash);
    if (tradeDelta(s, buyout, me.id) >= pers.tradeMargin && affordable(cash)) return { type: 'PROPOSE_TRADE', offer: buyout };
  }
  return null;
}
