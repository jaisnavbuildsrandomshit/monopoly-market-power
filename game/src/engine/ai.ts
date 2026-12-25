import { standoffPick } from './standoffs';
import { priceOf } from './wheel';
import { BAIL, GROUPS, GROUP_IDS, MIN_BID, OWNABLE, SPACES } from './board';
import {
  applyAction,
  expansionFor,
  canBuild,
  canMortgage,
  canSell,
  ownersOf,
  ownsGroup,
  netWorth,
  paydayFor,
  rentFor,
  plantCostFor,
  repayCost,
  structureOf,
  strategyOf,
} from './engine';
import type { Action, GameState, GroupId, PersonalityId, Player, Strategy, TradeOffer } from './types';
import { isFlying, frozenTargets, hasSkills, LEVY, levyTargets, prototypeCost, prototypeTargets, skillBlock, skillOf, sleightTakesCard, sleightTargets, SLEIGHT_CASH } from './skills';
import { auditTargets, blackoutTargets, handOf, hasPlants, hasTricks, hypeTargets, takeoverPrice, takeoverTargets, trickBlock } from './tricks';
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
  if (s.phase === 'standoff' && p?.kind === 'standoff') {
    if (!p.seats.includes(player) || p.picks[player] !== undefined) return null;
    return { type: 'PICK', player, choice: standoffPick(s, player, p, p.words) };
  }
  if (s.current !== player) return null;

  switch (s.phase) {
    case 'buy':
      return p?.kind === 'buy' && wantsToBuy(s, me, p.space) ? { type: 'BUY' } : { type: 'DECLINE' };
    case 'card':
      return { type: 'ACK_CARD' };
    case 'debt':
      return raiseCash(s, me);
    case 'preRoll':
      if (me.inCourt) {
        if (me.legal > 0) return { type: 'USE_LEGAL' };
        if (s.round <= 12 && me.cash >= personalityOf(me).reserve + BAIL) return { type: 'PAY_BAIL' };
      }
      const expansion = expansionFor(s);
      if (expansion && me.cash - expansion.price >= personalityOf(me).reserve) return { type: 'EXPAND' };
      return trickFor(s, me) ?? skillFor(s, me) ?? manage(s, me, false) ?? { type: 'ROLL' };
    case 'postRoll':
      return skillFor(s, me) ?? manage(s, me, true) ?? { type: 'END_TURN' };
    default:
      return null;
  }
}

/** Does this rival have a reason to aim at that one? Somebody who played a trick on them, or whoever is winning. */
function scoreToSettle(s: GameState, me: Player, them: number): number {
  const grudge = Number(me.memory[`snub:${them}`]) >= s.round ? 1.6 : 1;
  const others = s.players.filter((p) => !p.bankrupt && p.id !== me.id);
  const lead = others.every((p) => netWorth(s, p.id) <= netWorth(s, them)) ? 1.3 : 1;
  return grudge * lead;
}

/** A rival's trick for this turn, if one is worth playing. They hold back now and then, so it keeps you guessing. */
function trickFor(s: GameState, me: Player): Action | null {
  if (!hasTricks(s) || s.tricks!.playedTurn === s.turn || me.inCourt || s.extraRoll) return null;
  const hand = handOf(s, me.id);
  if (!hand.length || coin(s.seed, s.turn, me.id, 41) > (hand.length > 2 ? 0.75 : 0.45)) return null;
  const reserve = personalityOf(me).reserve;
  const plays: { a: Action; v: number }[] = [];
  const may = (t: Parameters<typeof trickBlock>[2]) => trickBlock(s, me.id, t) === null;
  const landing = (d: number) => (me.pos + d) % SPACES.length;
  const rentAt = (i: number) => (!isFlying(s, me.id) && SPACES[i].price && s.props[i].owner !== null && s.props[i].owner !== me.id && !s.props[i].mortgaged ? rentFor(s, i, 7, me.id) : 0);
  if (may('takeover')) {
    for (const space of takeoverTargets(s, me.id)) {
      const price = takeoverPrice(space);
      if (me.cash - price < reserve) continue;
      plays.push({ a: { type: 'TRICK', trick: 'takeover', space }, v: (valueOf(s, me.id, space) - price) * scoreToSettle(s, me, s.props[space].owner!) });
    }
  }
  if (may('blackout')) for (const space of blackoutTargets(s, me.id)) plays.push({ a: { type: 'TRICK', trick: 'blackout', space }, v: (rentFor(s, space, 7, me.id) - 25) * scoreToSettle(s, me, s.props[space].owner!) });
  if (may('audit')) for (const player of auditTargets(s, me.id)) plays.push({ a: { type: 'TRICK', trick: 'audit', player }, v: (Math.min(100, s.players[player].cash) - 40) * scoreToSettle(s, me, player) });
  if (may('hype')) for (const group of hypeTargets(s, me.id)) plays.push({ a: { type: 'TRICK', trick: 'hype', group }, v: GROUPS[group].members.reduce((t, i) => t + (s.props[i].owner === me.id && !s.props[i].mortgaged ? rentFor(s, i, 7, null) : 0), 0) * 0.7 - 10 });
  if (may('lunch')) {
    let risk = 0;
    for (let d = 2; d <= 12; d++) risk += rentAt(landing(d)) * (6 - Math.abs(7 - d));
    plays.push({ a: { type: 'TRICK', trick: 'lunch' }, v: (risk / 36) * 1.6 - 14 });
  }
  if (may('jet')) {
    for (let total = 2; total <= 12; total++) {
      const i = landing(total);
      const free = SPACES[i].price && s.props[i].owner === null && me.cash - priceOf(s, i) >= reserve;
      plays.push({ a: { type: 'TRICK', trick: 'jet', total }, v: free ? valueOf(s, me.id, i) - priceOf(s, i) - 20 : -rentAt(i) });
    }
  }
  const best = plays.reduce<(typeof plays)[number] | null>((b, p) => (!b || p.v > b.v ? p : b), null);
  return best && best.v > 0 ? best.a : null;
}

/** The chance of rolling each total from 2 to 12. */
const odds = (total: number) => (6 - Math.abs(7 - total)) / 36;

/** The rent somebody at `from` can expect to pay on their next move, on the spaces `due` picks out. */
function rentAhead(s: GameState, payer: number, from: number, due: (owner: number) => boolean): number {
  let sum = 0;
  for (let d = 2; d <= 12; d++) {
    const i = (from + d) % SPACES.length;
    const o = s.props[i]?.owner;
    if (o !== null && o !== undefined && o !== payer && !s.props[i].mortgaged && due(o)) sum += rentFor(s, i, d, payer) * odds(d);
  }
  return sum;
}

/** What one round of everybody else moving is likely to bring in from this owner's firms. */
const takings = (s: GameState, me: number, owner: number) =>
  s.players.filter((p) => p.id !== me && p.id !== owner && !p.bankrupt && !p.inCourt).reduce((t, p) => t + rentAhead(s, p.id, p.pos, (o) => o === owner), 0);

/** A rival's signature skill, if now is a good moment. Now and then they wait, so it is not like clockwork. */
function skillFor(s: GameState, me: Player): Action | null {
  if (!hasSkills(s) || skillBlock(s, me.id) !== null) return null;
  if (coin(s.seed, s.turn, me.id, 53) > 0.85) return null;
  const reserve = personalityOf(me).reserve;
  switch (skillOf(s, me.id).id) {
    case 'flight': {
      // Landing is free, so only taxes and the regulators can spoil it.
      let risk = 0;
      let gain = 0;
      for (let d = 2; d <= 12; d++) {
        const i = (me.pos + d) % SPACES.length;
        const kind = SPACES[i].kind;
        if (kind === 'salesTax' || kind === 'carbonTax') risk += 90 * odds(d);
        if (kind === 'raid') risk += 60 * odds(d);
        if (me.pos + d >= SPACES.length) gain += paydayFor(s, me.id).net * odds(d);
        if (s.props[i]?.owner === null && me.cash - priceOf(s, i) >= reserve / 2) gain += Math.max(0, valueOf(s, me.id, i) - priceOf(s, i) + 40) * odds(d);
      }
      return gain + 15 > risk ? { type: 'SKILL' } : null;
    }
    case 'sleight': {
      const worth = (p: number) => (sleightTakesCard(s, me.id, p) ? 50 + handOf(s, p).length * 10 : Math.min(SLEIGHT_CASH, s.players[p].cash)) * scoreToSettle(s, me, p);
      const player = sleightTargets(s, me.id).reduce((a, b) => (worth(b) > worth(a) ? b : a));
      return { type: 'SKILL', player };
    }
    case 'collection':
      // Wait until the others are within reach of his firms.
      return takings(s, me.id, me.id) >= 9 ? { type: 'SKILL' } : null;
    case 'prototype': {
      let best: { space: number; v: number } | null = null;
      for (const space of prototypeTargets(s, me.id)) {
        const cost = prototypeCost(s, me.id, space);
        if (me.cash - cost < reserve) continue;
        const up: GameState = { ...s, props: { ...s.props, [space]: { ...s.props[space], level: s.props[space].level + 1 } } };
        const v = (rentFor(up, space, 7, null) - rentFor(s, space, 7, null)) / Math.max(1, cost);
        if (!best || v > best.v) best = { space, v };
      }
      return best && best.v > 0 ? { type: 'SKILL', space: best.space } : null;
    }
    case 'frozen': {
      // Whoever is likeliest to collect before her next turn, with old scores counted.
      const value = (p: number) => takings(s, me.id, p) * scoreToSettle(s, me, p);
      const player = frozenTargets(s, me.id).reduce((a, b) => (value(b) > value(a) ? b : a));
      return value(player) >= 14 ? { type: 'SKILL', player } : null;
    }
    case 'levy': {
      // Best when most rivals can pay in full, but it is not worth sitting on for long.
      const payers = levyTargets(s, me.id);
      const full = payers.filter((p) => s.players[p].cash >= LEVY).length;
      return full * 2 >= payers.length || coin(s.seed, s.round, me.id, 59) < 0.4 ? { type: 'SKILL' } : null;
    }
  }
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
  return delta >= tradeThreshold(s, me.id, offer.from, size);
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
export function tradeThreshold(s: GameState, who: number, partner: number, size: number): number {
  const p = s.players[who];
  const wary = p.bot && s.dynamic && Number(p.memory[`snub:${partner}`]) >= s.round;
  return Math.max(p.bot ? PERSONALITIES[p.bot].tradeMargin : 60, size * 0.08) + (wary ? 25 : 0);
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
    if (hasPlants(s, owner, g)) continue;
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
      if (hasPlants(s, me.id, h)) continue;
      const swap = make([hMissing[0]], 0);
      const mine = tradeDelta(s, swap, me.id);
      const theirs = tradeDelta(s, swap, owner);
      const need = tradeThreshold(s, owner, me.id, offerSize(swap));
      const topUp = theirs >= need ? 0 : roundUp10(need - theirs + 10);
      if (mine - topUp >= pers.tradeMargin && affordable(topUp)) return { type: 'PROPOSE_TRADE', offer: make([hMissing[0]], topUp) };
    }

    const owed = -tradeDelta(s, make([], 0), owner);
    let cash = roundUp10(owed + 10);
    cash = roundUp10(owed + tradeThreshold(s, owner, me.id, cash + (SPACES[target].price ?? 0)) + 10);
    const buyout = make([], cash);
    if (tradeDelta(s, buyout, me.id) >= pers.tradeMargin && affordable(cash)) return { type: 'PROPOSE_TRADE', offer: buyout };
  }
  return null;
}
