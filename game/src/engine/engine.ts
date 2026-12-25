import {
  BAIL,
  BOARD_SIZE,
  CAP_DIV,
  CAP_MULT,
  DIVIDEND_K,
  MAX_LEVEL,
  NETWORK_DIVIDEND,
  UTILITY_DIVIDEND,
  MIN_BID,
  MORTGAGE_RATE,
  NETWORKS,
  NETWORK_RENT,
  UNMORTGAGE_RATE,
  UTILITIES,
  UTILITY_MULT,
  CARBON_BASE,
  CARBON_PER_PLANT,
  COURT_INDEX,
  GROUPS,
  GROUP_IDS,
  MAINTENANCE_RATE,
  OWNABLE,
  SALES_TAX,
  SPACES,
  START_CASH,
  WAGE,
} from './board';
import { cardById, deckIds, type CardDef, type CardEffect } from './cards';
import { demandQ, surplus } from './econ';
import { fineFor, hasVolatileWage, interestFor, plantCostFor as perkPlantCost, rentPerk, startBonus, volatileWage } from './perks';
import {
  BOUNTY_AMOUNT,
  BOUNTY_FROM_ROUND,
  BOUNTY_LEAD,
  BOUNTY_MAX,
  BOUNTY_STEP,
  FINALE_MULT,
  isFinale,
  priceOf,
  STIMULUS,
  WHEEL_INFO,
  WHEEL_SLOTS,
  WINDFALL_MAX,
  WINDFALL_RATE,
  wheelPlantCost,
  wheelRentCap,
  wheelRentMult,
  wheelWageMult,
} from './wheel';
import { dealFirms } from './deal';
import { COLLECTION_MULT, collectionMult, FROZEN_SHARE, frozenBy, frozenTargets, isFlying, LEVY, levyTargets, prototypeCost, prototypeTargets, SKILL_FIRST_ROUND, skillBlock, rechargeOf, skillOf, SLEIGHT_CASH, sleightTakesCard, sleightTargets } from './skills';
import { ATTACKS, AUDIT_TAKE, auditTargets, blackoutTargets, diceFor, drawTrick, HAND_MAX, handOf, hasPlants, hasTricks, HYPE_MULT, hypeTargets, isClosed, OPENING_HAND, takeoverPrice, takeoverTargets, trickBlock, TRICKS } from './tricks';
import { dealStandoffs, judgeWords, openingWords, standoffDue, STANDOFFS, unitFor } from './standoffs';
import { nextInt, nextRandom, shuffled } from './rng';
import type {
  TrickId,
  Action,
  ActionResult,
  Deck,
  GameConfig,
  GameEvent,
  GameState,
  GroupId,
  Party,
  PaydayBreakdown,
  Player,
  PlayerStats,
  Strategy,
  Structure,
  TradeOffer,
} from './types';

// ---------------------------------------------------------------------------
// Context: every action runs against a private copy of the state and collects
// events for the UI to replay. Returning a string from a handler rejects it.
// ---------------------------------------------------------------------------

export interface Ctx {
  s: GameState;
  ev: GameEvent[];
}

const emptyStats = (): PlayerStats => ({
  rentPaid: 0,
  rentEarned: 0,
  taxesPaid: 0,
  dividends: 0,
  defections: 0,
  cartelRounds: 0,
  dwl: 0,
  bought: 0,
  auctionsWon: 0,
  trades: 0,
});

/** Cards that only make sense with regulatory heat, left out of simple-rules games. */
const SIMPLE_SKIPS = new Set(['antitrust-probe', 'deregulation']);

export function createGame(cfg: GameConfig): GameState {
  if (cfg.seats.length < 2 || cfg.seats.length > 4) throw new Error('Market Power needs 2 to 4 seats');
  const seed = (cfg.seed ?? 1) >>> 0;
  const players: Player[] = cfg.seats.map((seat, id) => ({
    id,
    name: seat.name,
    color: seat.color,
    token: seat.token,
    bot: seat.bot,
    cash: (cfg.startCash ?? START_CASH) + startBonus(cfg.perks, seat.token),
    pos: 0,
    inCourt: false,
    courtTries: 0,
    bankrupt: false,
    heat: 0,
    decree: 0,
    legal: 0,
    history: [],
    stats: emptyStats(),
    memory: {},
    ...(seat.look ? { look: seat.look } : {}),
  }));
  const props: GameState['props'] = {};
  for (const i of OWNABLE) props[i] = { owner: null, level: 0, mortgaged: false };
  const groups = {} as GameState['groups'];
  for (const g of GROUP_IDS) groups[g] = { price: GROUPS[g].piM, strategy: {} };
  const s: GameState = {
    v: 1,
    seed,
    rng: seed,
    players,
    props,
    groups,
    current: 0,
    phase: 'preRoll',
    pending: null,
    doublesInRow: 0,
    extraRoll: false,
    lastRoll: null,
    round: 1,
    maxRounds: cfg.maxRounds === undefined ? 25 : cfg.maxRounds,
    fund: 0,
    decks: { shock: { order: [], i: 0 }, policy: { order: [], i: 0 } },
    effects: [],
    nextEffectId: 1,
    concepts: [],
    log: [],
    winner: null,
    turn: 1,
    tips: cfg.tips ?? true,
    simple: cfg.simple ?? false,
    perks: cfg.perks ?? false,
    dynamic: cfg.dynamic ?? false,
    wheel: null,
    bounty: null,
    forcedDice: cfg.dice ? cfg.dice.map((d) => [d[0], d[1]] as [number, number]) : [],
  };
  if (s.perks) s.skills = { ready: players.map(() => SKILL_FIRST_ROUND), active: [] };
  if (cfg.standoffs) s.standoffs = dealStandoffs(seed, players.length, Array.isArray(cfg.standoffs) ? cfg.standoffs : undefined);
  for (const d of ['shock', 'policy'] as const) {
    const ids = deckIds(d).filter((id) => !(s.simple && SIMPLE_SKIPS.has(id)));
    [s.decks[d].order, s.rng] = shuffled(s.rng, ids);
  }
  if (cfg.deal) {
    dealFirms(s);
    s.concepts.push('endowment');
    if (s.dynamic) {
      s.tricks = { rng: (seed ^ 0x5bd1e995) >>> 0, hands: players.map(() => []), covered: players.map(() => false), playedTurn: 0 };
      for (const p of players) while (s.tricks.hands[p.id].length < OPENING_HAND) {
        const t = drawTrick(s);
        if (!s.tricks.hands[p.id].includes(t)) s.tricks.hands[p.id].push(t);
      }
    }
  }
  return s;
}

export function applyAction(state: GameState, action: Action): ActionResult {
  if (state.phase === 'gameOver') return { state, events: [], error: 'The game is over.' };
  const ctx: Ctx = { s: structuredClone(state), ev: [] };
  const error = handle(ctx, action);
  if (error) return { state, events: [], error };
  return { state: ctx.s, events: ctx.ev };
}

function handle(ctx: Ctx, a: Action): string | void {
  const { s } = ctx;
  const me = s.players[s.current];
  switch (a.type) {
    case 'EXPAND': {
      const offer = expansionFor(s);
      if (!offer) return 'There is no expansion charter available.';
      if (me.cash < offer.price) return 'Keep enough cash for the expansion.';
      me.memory.charter = 'used';
      transfer(ctx, me.id, 'bank', offer.price, 'Expansion charter', offer.space);
      takeOwnership(ctx, me.id, offer.space);
      me.stats.bought++;
      ctx.ev.push({ t: 'buy', player: me.id, ...offer });
      log(s, me.id, `${me.name} expanded into ${SPACES[offer.space].name} for $${offer.price}.`);
      return;
    }
    case 'TRICK':
      return playTrick(ctx, me, a);
    case 'SKILL':
      return playSkill(ctx, me, a);
    case 'PICK':
      return pickCard(ctx, a.player, a.choice);
    case 'SAY':
      return sayCard(ctx, a.player, a.choice);
    case 'ROLL':
      if (s.phase !== 'preRoll' || s.pending) return 'You cannot roll right now.';
      return me.inCourt ? rollInCourt(ctx) : rollAndMove(ctx);
    case 'PAY_BAIL':
      if (s.phase !== 'preRoll' || !me.inCourt) return 'You are not in Antitrust Court.';
      if (me.cash < fineFor(s, me.id, BAIL)) return 'You cannot afford the settlement.';
      transfer(ctx, me.id, 'fund', fineFor(s, me.id, BAIL), 'Court settlement');
      release(ctx, me, 'paid the settlement');
      return;
    case 'END_TURN':
      if (s.phase !== 'postRoll' || s.pending) return 'Finish your turn first.';
      return endTurn(ctx);
    case 'BUY':
      return buy(ctx);
    case 'DECLINE':
      return decline(ctx);
    case 'BID':
      return bid(ctx, a.player, a.amount);
    case 'BUILD':
      return build(ctx, a.space);
    case 'SELL':
      return sell(ctx, a.space);
    case 'MORTGAGE':
      return mortgage(ctx, a.space);
    case 'UNMORTGAGE':
      return unmortgage(ctx, a.space);
    case 'PAY_DEBT':
      return payDebt(ctx);
    case 'ACK_CARD':
      return ackCard(ctx);
    case 'USE_LEGAL':
      if (s.phase !== 'preRoll' || !me.inCourt) return 'You are not in Antitrust Court.';
      if (me.legal <= 0) return 'You have no Legal Team card.';
      me.legal -= 1;
      release(ctx, me, 'used a Legal Team card');
      return;
    case 'PROPOSE_TRADE':
      return proposeTrade(ctx, a.offer);
    case 'RESPOND_TRADE':
      return respondTrade(ctx, a.accept);
    case 'SET_PRICE':
      return setPrice(ctx, a.group, a.price);
    case 'SET_STRATEGY':
      return setStrategy(ctx, a.group, a.strategy);
    case 'BANKRUPT':
      if (s.phase !== 'debt') return 'Bankruptcy is only for unpaid debts.';
      bankrupt(ctx, me);
      return;
    default:
      return `Unknown action ${(a as Action).type}.`;
  }
}

// ---------------------------------------------------------------------------
// Dice, movement and landing
// ---------------------------------------------------------------------------

function rollDice(ctx: Ctx): [number, number] {
  const { s } = ctx;
  let d: [number, number];
  if (s.forcedDice.length) {
    d = s.forcedDice.shift()!;
  } else {
    let a: number, b: number;
    [a, s.rng] = nextInt(s.rng, 6);
    [b, s.rng] = nextInt(s.rng, 6);
    d = [a + 1, b + 1];
  }
  s.lastRoll = d;
  ctx.ev.push({ t: 'dice', player: s.current, d });
  return d;
}

function rollAndMove(ctx: Ctx): string | void {
  const { s } = ctx;
  const me = s.players[s.current];
  const [a, b] = rollDice(ctx);
  const doubles = a === b;
  if (doubles) {
    s.doublesInRow += 1;
    if (s.doublesInRow >= 3) {
      log(s, me.id, `${me.name} rolled doubles three times in a row.`);
      sendToCourt(ctx, me, 'three doubles in a row');
      return continueTurn(ctx);
    }
  } else {
    s.doublesInRow = 0;
  }
  s.extraRoll = doubles;
  moveBy(ctx, me, a + b);
  land(ctx);
  if (!s.pending) continueTurn(ctx);
}

function rollInCourt(ctx: Ctx): string | void {
  const { s } = ctx;
  const me = s.players[s.current];
  const [a, b] = rollDice(ctx);
  s.extraRoll = false;
  if (a === b) {
    release(ctx, me, 'rolled doubles');
  } else {
    me.courtTries += 1;
    if (me.courtTries < 3) {
      log(s, me.id, `${me.name} stays in Antitrust Court.`);
      s.phase = 'postRoll';
      return;
    }
    // Third failure: pay the settlement and move.
    release(ctx, me, 'served three turns');
    charge(ctx, me, 'fund', BAIL, 'Court settlement');
    if (s.pending?.kind === 'debt') {
      s.pending.move = a + b;
      return;
    }
  }
  moveBy(ctx, me, a + b);
  land(ctx);
  if (!s.pending) continueTurn(ctx);
}

export function moveBy(ctx: Ctx, me: Player, steps: number) {
  const path: number[] = [];
  let passedStart = false;
  for (let k = 1; k <= steps; k++) {
    const i = (me.pos + k) % BOARD_SIZE;
    path.push(i);
    if (i === 0) passedStart = true;
  }
  me.pos = path[path.length - 1];
  ctx.ev.push({ t: 'move', player: me.id, path, kind: 'walk' });
  if (passedStart) payday(ctx, me);
}

/** Move forward to a target space (used by cards); collects payday if it passes Opening Bell. */
export function advanceTo(ctx: Ctx, me: Player, target: number) {
  const steps = (target - me.pos + BOARD_SIZE) % BOARD_SIZE;
  if (steps > 0) moveBy(ctx, me, steps);
}

export function land(ctx: Ctx) {
  const { s } = ctx;
  const me = s.players[s.current];
  const space = SPACES[me.pos];
  switch (space.kind) {
    case 'park':
      parkPayout(ctx);
      learn(ctx, 'public-goods');
      return;
    case 'policy':
      drawCard(ctx, 'policy');
      return;
    case 'shock':
      drawCard(ctx, 'shock');
      return;
    case 'raid':
      sendToCourt(ctx, me, 'Regulator Raid');
      return;
    case 'salesTax':
      charge(ctx, me, 'fund', SALES_TAX, 'Sales Tax');
      learn(ctx, 'tax-incidence');
      return;
    case 'carbonTax':
      charge(ctx, me, 'fund', CARBON_BASE + CARBON_PER_PLANT * plantsOf(s, me.id), 'Carbon Tax');
      learn(ctx, 'externalities');
      return;
    case 'property':
    case 'network':
    case 'utility':
      landOnOwnable(ctx, me, space.index);
      return;
    default:
      return;
  }
}

function landOnOwnable(ctx: Ctx, me: Player, i: number) {
  const { s } = ctx;
  const pr = s.props[i];
  if (pr.owner === null) {
    s.pending = { kind: 'buy', space: i };
    s.phase = 'buy';
    return;
  }
  if (pr.owner === me.id) return;
  if (pr.mortgaged) {
    log(s, me.id, `${SPACES[i].name} is mortgaged, so ${me.name} pays no rent.`);
    return;
  }
  const dice = s.lastRoll ? s.lastRoll[0] + s.lastRoll[1] : 7;
  if (isClosed(s, i)) {
    log(s, me.id, `${SPACES[i].name} has no power, so ${me.name} pays no rent.`);
    return;
  }
  const rent = rentFor(s, i, dice, me.id);
  if (rent > 0 && isFlying(s, me.id)) {
    ctx.ev.push({ t: 'lunch', player: me.id, space: i, saved: rent, flight: true });
    log(s, me.id, `${me.name} only touches down at ${SPACES[i].name}: no rent, $${rent} saved.`);
    return;
  }
  if (rent > 0 && s.tricks?.covered[me.id]) {
    s.tricks.covered[me.id] = false;
    ctx.ev.push({ t: 'lunch', player: me.id, space: i, saved: rent });
    log(s, me.id, `Free lunch: ${me.name} pays nothing at ${SPACES[i].name} and saves $${rent}.`);
    return;
  }
  const perkTags = s.perks ? rentPerk(s, pr.owner, me.id).tags : [];
  if (collectionMult(s, pr.owner) !== 1) perkTags.push('collection day');
  const kind = SPACES[i].kind;
  if (kind === 'network') learn(ctx, 'network-effects');
  else if (kind === 'utility') learn(ctx, 'natural-monopoly');
  else learn(ctx, structureOf(s, SPACES[i].group!) === 'open' ? 'supply-demand' : 'monopoly');
  const owner = s.players[pr.owner];
  log(s, me.id, `${me.name} owes ${owner.name} $${rent} at ${SPACES[i].name}.`);
  charge(ctx, me, owner.id, rent, rentReason(i, perkTags));
}

const rentReason = (space: number, tags: string[]) => `Rent at ${SPACES[space].name}${tags.length ? ` (${tags.join(', ')})` : ''}`;

/**
 * What a visitor pays on space i (before checking mortgages), perks included. The payer
 * defaults to the player whose turn it is, so the numbers the interface shows are the real ones.
 */
export function rentFor(s: GameState, i: number, diceTotal: number, payer: number | null = s.current): number {
  const pr = s.props[i];
  if (pr.owner === null || isClosed(s, i)) return 0;
  const perk = s.perks ? rentPerk(s, pr.owner, payer).mult : 1;
  // A price freeze caps the final rent, perks and collection day included.
  return Math.min(wheelRentCap(s), roundMoney(baseRent(s, i, diceTotal) * perk * collectionMult(s, pr.owner)) * (isFinale(s) ? FINALE_MULT : 1));
}

function baseRent(s: GameState, i: number, diceTotal: number): number {
  const sp = SPACES[i];
  const pr = s.props[i];
  if (sp.kind === 'network') {
    const n = NETWORKS.filter((k) => s.props[k].owner === pr.owner).length;
    return NETWORK_RENT[Math.max(0, n - 1)] * rentMultFor(s, 'networks');
  }
  if (sp.kind === 'utility') {
    const n = UTILITIES.filter((k) => s.props[k].owner === pr.owner).length;
    return diceTotal * UTILITY_MULT[Math.max(0, n - 1)];
  }
  const g = sp.group!;
  let pi = effectivePi(s, g);
  if (s.effects.some((e) => e.kind === 'patent' && e.space === i && e.player === pr.owner)) pi = Math.max(pi, GROUPS[g].piM);
  return (sp.rent ?? 0) * pi * (s.dynamic && s.concepts.includes('endowment') && pr.level ? 1.15 : 1) * CAP_MULT[pr.level] * rentMultFor(s, g) * wheelRentMult(s, g);
}

export function rentMultFor(s: GameState, target: GroupId | 'networks'): number {
  return s.effects.reduce((m, e) => (e.kind === 'mult' && e.target === target ? m * e.rentMult : m), 1);
}

export function divMultFor(s: GameState, target: GroupId | 'networks'): number {
  return s.effects.reduce((m, e) => (e.kind === 'mult' && e.target === target ? m * e.divMult : m), 1);
}

/** After a landing resolves: roll again on doubles, otherwise the turn moves to management. */
export function continueTurn(ctx: Ctx) {
  const { s } = ctx;
  const me = s.players[s.current];
  s.pending = null;
  if (s.extraRoll && !me.inCourt && !me.bankrupt) {
    s.phase = 'preRoll';
  } else {
    s.extraRoll = false;
    s.phase = 'postRoll';
  }
}

export function sendToCourt(ctx: Ctx, me: Player, reason: string) {
  const { s } = ctx;
  me.pos = COURT_INDEX;
  me.inCourt = true;
  me.courtTries = 0;
  s.doublesInRow = 0;
  s.extraRoll = false;
  ctx.ev.push({ t: 'move', player: me.id, path: [COURT_INDEX], kind: 'jump' });
  ctx.ev.push({ t: 'court', player: me.id, reason });
  learn(ctx, 'antitrust');
  log(s, me.id, `${me.name} was sent to Antitrust Court (${reason}).`);
}

export function release(ctx: Ctx, me: Player, how: string) {
  me.inCourt = false;
  me.courtTries = 0;
  ctx.ev.push({ t: 'release', player: me.id, how });
  log(ctx.s, me.id, `${me.name} left Antitrust Court (${how}).`);
}

function parkPayout(ctx: Ctx) {
  const { s } = ctx;
  const active = s.players.filter((p) => !p.bankrupt);
  const each = Math.floor(s.fund / active.length);
  if (each <= 0) {
    ctx.ev.push({ t: 'park', amount: 0, each: 0 });
    return;
  }
  for (const p of active) {
    p.cash += each;
    ctx.ev.push({ t: 'pay', from: 'fund', to: p.id, amount: each, reason: 'Public Park dividend' });
  }
  s.fund -= each * active.length;
  ctx.ev.push({ t: 'park', amount: each * active.length, each });
  log(s, s.current, `The Public Fund paid $${each} to every player.`);
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

export function transfer(ctx: Ctx, from: Party, to: Party, amount: number, reason: string, space?: number) {
  if (amount <= 0) return;
  const { s } = ctx;
  if (typeof from === 'number') s.players[from].cash -= amount;
  else if (from === 'fund') s.fund -= amount;
  if (typeof to === 'number') s.players[to].cash += amount;
  else if (to === 'fund') s.fund += amount;
  const e: GameEvent = { t: 'pay', from, to, amount, reason };
  if (space !== undefined) e.space = space;
  ctx.ev.push(e);
}

/** Charge the current player; if they cannot pay, open a debt they must settle. */
export function charge(ctx: Ctx, me: Player, to: Party, amount: number, reason: string) {
  const { s } = ctx;
  if (to === 'fund' && s.perks) {
    const less = fineFor(s, me.id, amount);
    if (less !== amount) {
      amount = less;
      reason += ' (old money)';
    }
  }
  if (amount <= 0) return;
  if (me.cash >= amount) {
    settle(ctx, me, to, amount, reason);
    return;
  }
  s.pending = { kind: 'debt', amount, to, reason };
  s.phase = 'debt';
  log(s, me.id, `${me.name} owes $${amount} for ${reason} and must raise cash.`);
}

function settle(ctx: Ctx, me: Player, to: Party, amount: number, reason: string) {
  transfer(ctx, me.id, to, amount, reason);
  if (to === 'fund') me.stats.taxesPaid += amount;
  if (typeof to === 'number') {
    me.stats.rentPaid += amount;
    const owner = ctx.s.players[to];
    // Frozen assets: whoever froze the owner takes a share of what they collect.
    const freezer = frozenBy(ctx.s, to);
    const share = freezer === null ? 0 : Math.floor(amount * FROZEN_SHARE);
    if (freezer !== null && share > 0) {
      transfer(ctx, to, freezer, share, 'Frozen assets: half the rent');
      ctx.s.players[freezer].stats.rentEarned += share;
      log(ctx.s, freezer, `${ctx.s.players[freezer].name} takes $${share} of ${owner.name}’s frozen rent.`);
    }
    owner.stats.rentEarned += amount - share;
    if (amount > (owner.stats.largestInvoice?.amount ?? 0)) owner.stats.largestInvoice = { amount, reason, round: ctx.s.round };
    // A second different visitor in the same round earns a single volume bonus.
    if (ctx.s.dynamic && ctx.s.concepts.includes('endowment')) {
      const m = owner.memory;
      if (m.salesRound !== String(ctx.s.round)) {
        m.salesRound = String(ctx.s.round);
        m.visitor = String(me.id);
      } else if (m.visitor !== String(me.id) && m.volumeRound !== m.salesRound) {
        m.volumeRound = m.salesRound;
        transfer(ctx, 'bank', to, 35, 'Volume bonus');
        const text = `${owner.name} served two rivals this round. Volume bonus +$35.`;
        ctx.ev.push({ t: 'effect', text });
        log(ctx.s, to, text);
      }
    }
    claimBounty(ctx, me, to);
  }
}

export function plantsOf(s: GameState, player: number): number {
  let n = 0;
  for (const i of OWNABLE) if (s.props[i].owner === player) n += s.props[i].level;
  return n;
}

export function paydayFor(s: GameState, player: number): PaydayBreakdown {
  let costs = 0;
  for (const i of OWNABLE) {
    const pr = s.props[i];
    const g = SPACES[i].group;
    if (pr.owner === player && g && pr.level > 0) costs += pr.level * GROUPS[g].plantCost * MAINTENANCE_RATE;
  }
  const items: PaydayBreakdown['items'] = [];
  const interest = interestFor(s, player);
  if (interest > 0) items.push({ label: 'Compound interest', amount: interest });
  for (const g of GROUP_IDS) {
    const st = structureOf(s, g);
    if (st === 'monopoly' && s.props[GROUPS[g].members[0]].owner === player) {
      const amount = GROUPS[g].members.reduce((t, m) => t + firmDividend(s, m), 0);
      items.push({ label: `${GROUPS[g].name} monopoly profit`, amount });
    } else if (st === 'oligopoly' && GROUPS[g].members.some((m) => s.props[m].owner === player)) {
      const cartel = isCartel(s, g);
      items.push({ label: `${GROUPS[g].name} ${cartel ? 'cartel share' : 'oligopoly profit'}`, amount: oligopolyPayoff(s, g, player) });
    }
  }
  const nets = NETWORKS.filter((k) => s.props[k].owner === player && !s.props[k].mortgaged).length;
  if (nets > 0) items.push({ label: `Network effects (${nets} network${nets > 1 ? 's' : ''})`, amount: roundMoney(NETWORK_DIVIDEND * nets * nets * divMultFor(s, 'networks')) });
  const utils = UTILITIES.filter((k) => s.props[k].owner === player && !s.props[k].mortgaged).length;
  if (utils > 0) items.push({ label: 'Regulated utility return', amount: UTILITY_DIVIDEND * utils });
  const wage = WAGE * wheelWageMult(s);
  const net = wage + items.reduce((t, x) => t + x.amount, 0) - costs;
  return { wage, items, costs, net };
}

function payday(ctx: Ctx, me: Player) {
  const { s } = ctx;
  const b = paydayFor(s, me.id);
  if (hasVolatileWage(s, me.id)) {
    let r: number;
    [r, s.rng] = nextRandom(s.rng);
    const wage = volatileWage(r) * wheelWageMult(s);
    b.net += wage - b.wage;
    b.wage = wage;
  }
  const income = b.wage + b.items.reduce((t, x) => t + x.amount, 0);
  if (me.cash + income < b.costs) {
    // Upkeep beyond what the firm can pay is written off rather than opening a debt mid-move.
    b.costs = me.cash + income;
    b.net = income - b.costs;
  }
  ctx.ev.push({ t: 'payday', player: me.id, ...b });
  drawTricks(ctx, me);
  me.cash += b.net;
  me.stats.dividends += b.items.reduce((t, x) => (x.label === 'Compound interest' ? t : t + x.amount), 0);
  if (b.items.some((x) => x.amount > 0 && x.label !== 'Compound interest')) learn(ctx, 'economic-profit');
  if (b.costs > 0) learn(ctx, 'fixed-variable-costs');
  if (b.items.some((x) => x.label === 'Compound interest')) learn(ctx, 'interest');
  if (GROUP_IDS.some((g) => structureOf(s, g) === 'open' && GROUPS[g].members.some((m) => s.props[m].owner === me.id))) {
    learn(ctx, 'perfect-competition');
  }
  for (const g of GROUP_IDS) {
    const st = structureOf(s, g);
    if (st === 'monopoly' && s.props[GROUPS[g].members[0]].owner === me.id) {
      const pi = effectivePi(s, g);
      for (const m of GROUPS[g].members) {
        const c = SPACES[m].rent ?? 0;
        me.stats.dwl += c * DIVIDEND_K * surplus(GROUPS[g].piMax, pi).dwl * CAP_DIV[s.props[m].level];
      }
    } else if (st === 'oligopoly' && s.groups[g].strategy[me.id]) {
      const mineS = strategyOf(s, g, me.id);
      const rivals = ownersOf(s, g).filter((o) => o !== me.id);
      if (mineS === 'collude') {
        me.stats.cartelRounds += 1;
        if (rivals.some((o) => strategyOf(s, g, o) === 'compete')) me.memory[`betrayed:${g}`] = 'yes';
      } else if (rivals.every((o) => strategyOf(s, g, o) === 'collude')) {
        me.stats.defections += 1;
      }
    }
  }
  log(ctx.s, me.id, `${me.name} collected payday: ${b.net >= 0 ? '+' : '−'}$${Math.abs(b.net)}.`);
}

// ---------------------------------------------------------------------------
// Turns and rounds
// ---------------------------------------------------------------------------

export function activePlayers(s: GameState) {
  return s.players.filter((p) => !p.bankrupt);
}

export function netWorth(s: GameState, player: number): number {
  const p = s.players[player];
  if (p.bankrupt) return 0;
  let w = p.cash;
  for (const i of OWNABLE) {
    const pr = s.props[i];
    if (pr.owner !== player) continue;
    const price = SPACES[i].price ?? 0;
    w += pr.mortgaged ? price / 2 : price;
    const g = SPACES[i].group;
    if (g) w += pr.level * GROUPS[g].plantCost;
  }
  return Math.round(w);
}

function endTurn(ctx: Ctx): string | void {
  const { s } = ctx;
  const n = s.players.length;
  let next = s.current;
  let wrapped = false;
  for (let k = 0; k < n; k++) {
    next = (next + 1) % n;
    if (next <= s.current) wrapped = true;
    if (!s.players[next].bankrupt) break;
  }
  s.current = next;
  s.doublesInRow = 0;
  s.extraRoll = false;
  s.turn += 1;
  if (wrapped) endRound(ctx);
  if (s.phase === 'gameOver') return;
  s.phase = 'preRoll';
  s.pending = null;
  if (wrapped && standoffDue(s) && activePlayers(s).length >= 2) {
    if (isFinale(s)) announceFinale(ctx);
    openStandoff(ctx);
    return; // the turn begins when all cards are on the table
  }
  if (wrapped && s.dynamic) {
    if (s.round % 3 === 0 && s.concepts.includes('endowment')) {
      // Announce the same contract to all seats, then settle after everyone has had a turn.
      const text = 'Public contract · Own active firms in three industries at round end for $60.';
      ctx.ev.push({ t: 'effect', text });
      log(s, null, text);
    }
    if (isFinale(s)) announceFinale(ctx);
    spinWheel(ctx);
    checkBounty(ctx);
  }
  beginTurn(ctx);
}

function announceFinale(ctx: Ctx) {
  ctx.ev.push({ t: 'finale', round: ctx.s.round });
  log(ctx.s, null, 'The last round: every rent is doubled. The richest player at the end wins.');
  learn(ctx, 'last-period');
}

function beginTurn(ctx: Ctx) {
  ctx.ev.push({ t: 'turn', player: ctx.s.current, round: ctx.s.round });
  startTurn(ctx);
}

// ---------------------------------------------------------------------------
// Standoffs: the whole table chooses in secret, then all cards are turned over
// ---------------------------------------------------------------------------

function openStandoff(ctx: Ctx) {
  const { s } = ctx;
  const o = s.standoffs!;
  let draw: number;
  [draw, o.rng] = nextRandom(o.rng);
  const seats = activePlayers(s).map((p) => p.id);
  // The next one on the list that this many players can play.
  let id = o.order[o.at % o.order.length];
  for (let k = 0; k < o.order.length && STANDOFFS[id].min > seats.length; k++) id = o.order[(o.at += 1) % o.order.length];
  o.at += 1;
  o.next = s.round + o.every;
  const t = { id, seats, unit: unitFor(s.round), draw };
  const words = openingWords(s, t);
  s.pending = { kind: 'standoff', ...t, words, picks: {} };
  s.phase = 'standoff';
  ctx.ev.push({ t: 'standoff', round: s.round, ...t, words: { ...words } });
  log(s, null, `Standoff: ${STANDOFFS[id].name}. ${STANDOFFS[id].rule(t)}`);
}

function sayCard(ctx: Ctx, player: number, choice: number): string | void {
  const p = ctx.s.pending;
  if (p?.kind !== 'standoff' || !p.seats.includes(player)) return 'There is no standoff to talk about.';
  if (p.picks[player] !== undefined) return 'Your card is already on the table.';
  if (STANDOFFS[p.id].nice === null) return 'There is nothing to promise in this one.';
  if (!Number.isInteger(choice) || !STANDOFFS[p.id].choices(p)[choice]) return 'Pick one of the cards.';
  p.words[player] = choice;
}

function pickCard(ctx: Ctx, player: number, choice: number): string | void {
  const { s } = ctx;
  const p = s.pending;
  if (p?.kind !== 'standoff' || !p.seats.includes(player)) return 'There is no standoff to play.';
  if (p.picks[player] !== undefined) return 'Your card is already on the table.';
  if (!Number.isInteger(choice) || !STANDOFFS[p.id].choices(p)[choice]) return 'Pick one of the cards.';
  p.picks[player] = choice;
  if (p.seats.some((x) => p.picks[x] === undefined)) return;

  const def = STANDOFFS[p.id];
  const t = { id: p.id, seats: p.seats, unit: p.unit, draw: p.draw };
  const picks = p.seats.map((x) => p.picks[x]);
  const won = def.pay(t, picks);
  const tale = def.tell(t, picks, (x) => s.players[x].name);
  const gains: Record<number, number> = {};
  // Nobody pays more than they have.
  p.seats.forEach((x, k) => (gains[x] = Math.max(-s.players[x].cash, won[k])));
  ctx.ev.push({ t: 'reveal', ...t, words: { ...p.words }, picks: { ...p.picks }, gains, ...tale });
  log(s, null, `${def.name}: ${tale.line}`);
  for (const x of p.seats) {
    if (gains[x] > 0) transfer(ctx, 'bank', x, gains[x], def.name);
    else if (gains[x] < 0) transfer(ctx, x, 'bank', -gains[x], def.name);
    s.players[x].stats.standoffs = (s.players[x].stats.standoffs ?? 0) + gains[x];
  }
  judgeWords(s, p.words, p.picks);
  learn(ctx, def.concept);
  s.pending = null;
  s.phase = 'preRoll';
  if (s.dynamic) checkBounty(ctx);
  beginTurn(ctx);
}

// ---------------------------------------------------------------------------
// Table events: the Market Wheel and the bounty on the leader
// ---------------------------------------------------------------------------

/** Spin at the start of a round. Never the same event twice running, never a boom with nothing to boom, never a price freeze in the finale. */
function spinWheel(ctx: Ctx) {
  const { s } = ctx;
  let first: number;
  [first, s.rng] = nextInt(s.rng, WHEEL_SLOTS.length);
  const last = s.wheel?.event;
  const booming = GROUP_IDS.filter((g) => GROUPS[g].members.some((m) => s.props[m].owner !== null));
  let slot = first;
  for (let k = 0; k < WHEEL_SLOTS.length; k++) {
    slot = (first + k) % WHEEL_SLOTS.length;
    const e = WHEEL_SLOTS[slot];
    if (e !== last && (e !== 'boom' || booming.length) && (e !== 'freeze' || !isFinale(s))) break;
  }
  const event = WHEEL_SLOTS[slot];
  let group: GroupId | null = null;
  if (event === 'boom') {
    let k: number;
    [k, s.rng] = nextInt(s.rng, booming.length);
    group = booming[k];
  }
  s.wheel = { round: s.round, slot, event, group };
  ctx.ev.push({ t: 'wheel', slot, event, group, round: s.round });
  log(s, null, `The Market Wheel: ${WHEEL_INFO[event].name}. ${WHEEL_INFO[event].text(group)}`);

  if (event === 'stimulus') {
    for (const p of activePlayers(s)) transfer(ctx, 'bank', p.id, STIMULUS, WHEEL_INFO.stimulus.name);
    log(s, null, `The bank paid every player $${STIMULUS}.`);
  } else if (event === 'grant') {
    const living = activePlayers(s);
    const lowest = Math.min(...living.map(p => netWorth(s, p.id)));
    for (const p of living.filter(p => netWorth(s, p.id) === lowest)) {
      transfer(ctx, 'bank', p.id, 100, WHEEL_INFO.grant.name);
      log(s, p.id, `${p.name} receives a $100 small-business grant.`);
    }
  } else if (event === 'windfall') {
    windfallTax(ctx);
  }
  const concept = { boom: 'demand-shift', sale: 'supply-demand', freeze: 'price-ceiling', stimulus: 'demand-shift', subsidy: 'subsidy', grant: 'subsidy', windfall: null, bonus: 'supply-demand' }[event];
  if (concept) learn(ctx, concept);
}

/** The richest player in cash pays a tenth of it (capped), shared equally by the others. */
function windfallTax(ctx: Ctx) {
  const { s } = ctx;
  const living = activePlayers(s);
  const rich = living.reduce((a, b) => (b.cash > a.cash ? b : a));
  const others = living.filter((p) => p !== rich);
  let due = Math.min(WINDFALL_MAX, Math.floor(rich.cash * WINDFALL_RATE));
  due -= others.length ? due % others.length : 0;
  if (others.length < 2 || due <= 0) {
    log(s, null, 'No windfall tax this time: there is nothing to share out.');
    return;
  }
  for (const p of others) transfer(ctx, rich.id, p.id, due / others.length, WHEEL_INFO.windfall.name);
  rich.stats.taxesPaid += due;
  const text = `${rich.name} pays $${due} windfall tax, shared by the others.`;
  ctx.ev.push({ t: 'effect', text });
  log(s, rich.id, text);
}

/** At the start of a round: put a price on a clear leader. Every round they stay out of reach it grows, and it moves on or lapses with the lead. */
function checkBounty(ctx: Ctx) {
  const { s } = ctx;
  if (s.round < BOUNTY_FROM_ROUND) return;
  const ranked = activePlayers(s)
    .map((p) => ({ p, worth: netWorth(s, p.id) }))
    .sort((a, b) => b.worth - a.worth);
  if (ranked.length < 2) return;
  const [top, second] = ranked;
  const clear = top.worth > second.worth && top.worth >= second.worth * (1 + BOUNTY_LEAD) - 1e-9;
  if (s.bounty) {
    const b = s.bounty;
    const same = ranked.some((r) => r.p.id === b.player && r.worth === top.worth);
    if (!clear) {
      if (!same) s.bounty = null;
      return;
    }
    const amount = same ? Math.min(BOUNTY_MAX, b.amount + BOUNTY_STEP) : b.amount;
    if (same && amount === b.amount) return;
    s.bounty = { player: top.p.id, amount };
    ctx.ev.push({ t: 'bounty', player: top.p.id, amount, claimedBy: null, ...(same ? { grown: true } : {}) });
    log(s, top.p.id, same ? `Nobody caught ${top.p.name}: the bounty grows to $${amount}.` : `${top.p.name} takes the lead, and the $${amount} bounty with it.`);
    return;
  }
  if (!clear) return;
  s.bounty = { player: top.p.id, amount: BOUNTY_AMOUNT };
  ctx.ev.push({ t: 'bounty', player: top.p.id, amount: BOUNTY_AMOUNT, claimedBy: null });
  log(s, top.p.id, `There is a $${BOUNTY_AMOUNT} bounty on ${top.p.name}: the first rival to collect rent from them wins it.`);
}

/** The first rent the leader pays earns its collector the bounty. */
function claimBounty(ctx: Ctx, payer: Player, collector: number) {
  const { s } = ctx;
  const b = s.bounty;
  if (!b || b.player !== payer.id || collector === payer.id) return;
  s.bounty = null;
  transfer(ctx, 'bank', collector, b.amount, `Bounty on ${payer.name}`);
  ctx.ev.push({ t: 'bounty', player: payer.id, amount: b.amount, claimedBy: collector });
  log(s, collector, `${s.players[collector].name} claims the $${b.amount} bounty on ${payer.name}.`);
}

/** Start-of-turn bookkeeping: consent decrees run down, regulators assess heat. */
function startTurn(ctx: Ctx) {
  const { s } = ctx;
  const me = s.players[s.current];
  // What a skill set running lasts until its owner is up again.
  if (s.skills) s.skills.active = s.skills.active.filter((a) => a.player !== me.id);
  if (me.decree > 0) me.decree -= 1;
  if (s.simple) return; // no regulator in simple rules
  const gain = heatGain(s, me.id);
  const before = me.heat;
  me.heat = Math.max(0, Math.round((me.heat + gain - HEAT_DECAY) * 10) / 10);
  if (me.heat !== before) ctx.ev.push({ t: 'heat', player: me.id, heat: me.heat, delta: me.heat - before });
  if (me.heat >= 70) learn(ctx, 'antitrust');
  if (me.heat >= 100) antitrustAction(ctx, me);
}

export const HEAT_DECAY = 4;
export const HEAT_CARTEL = 6;

export function heatGain(s: GameState, player: number): number {
  if (s.simple) return 0;
  let gain = 0;
  for (const g of GROUP_IDS) {
    const st = structureOf(s, g);
    if (st === 'monopoly' && s.props[GROUPS[g].members[0]].owner === player) {
      const x = (s.groups[g].price - 1) / (GROUPS[g].piMax - 1);
      gain += 20 * Math.max(0, x - 0.3);
    } else if (st === 'oligopoly' && strategyOf(s, g, player) === 'collude' && ownersOf(s, g).includes(player)) {
      gain += HEAT_CARTEL;
    }
  }
  return Math.round(gain * 10) / 10;
}

function antitrustAction(ctx: Ctx, me: Player) {
  const { s } = ctx;
  const fine = fineFor(s, me.id, Math.max(50, Math.round(me.cash * 0.1)));
  const paid = Math.min(fine, me.cash);
  transfer(ctx, me.id, 'fund', paid, 'Antitrust fine');
  me.stats.taxesPaid += paid;
  ctx.ev.push({ t: 'antitrust', player: me.id, fine: paid });
  sendToCourt(ctx, me, 'antitrust action');
  me.decree = 3;
  me.heat = 30;
  log(s, me.id, `Regulators fined ${me.name} $${paid} and imposed a consent decree: prices at P = MC for 3 turns.`);
}

export function contractProgress(s: GameState, id: number) {
  if (!s.dynamic || !s.concepts.includes('endowment') || s.round % 3 !== 0) return null;
  return GROUP_IDS.filter(g => GROUPS[g].members.some(i => s.props[i].owner === id && !s.props[i].mortgaged)).length;
}

function endRound(ctx: Ctx) {
  const { s } = ctx;
  if (s.dynamic && s.concepts.includes('endowment') && s.round % 3 === 0) {
    for (const p of activePlayers(s)) {
      if ((contractProgress(s, p.id) ?? 0) < 3) continue;
      transfer(ctx, 'bank', p.id, 60, 'Public contract');
      log(s, p.id, `${p.name} earns $60 for supplying three industries.`);
    }
  }
  for (const p of s.players) p.history.push(netWorth(s, p.id));
  for (const e of s.effects) e.rounds -= 1;
  s.effects = s.effects.filter((e) => e.rounds > 0);
  s.round += 1;
  if (s.maxRounds !== null && s.round > s.maxRounds) finishGame(ctx, 'The final round is over.');
}

export function finishGame(ctx: Ctx, reason: string) {
  const { s } = ctx;
  const ranked = activePlayers(s).sort((a, b) => netWorth(s, b.id) - netWorth(s, a.id));
  s.winner = ranked[0]?.id ?? null;
  s.phase = 'gameOver';
  s.pending = null;
  ctx.ev.push({ t: 'gameOver', winner: s.winner, reason });
  log(s, s.winner, `${ranked[0]?.name ?? 'Nobody'} wins. ${reason}`);
}

export function log(s: GameState, player: number | null, text: string) {
  s.log.push({ turn: s.turn, round: s.round, player, text });
  if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
}

export const groupOf = (space: number): GroupId | undefined => SPACES[space]?.group;

// ---------------------------------------------------------------------------
// Tricks
// ---------------------------------------------------------------------------

/** Payday brings a new trick; whoever is last gets two. */
function drawTricks(ctx: Ctx, me: Player) {
  const { s } = ctx;
  if (!hasTricks(s)) return;
  const worth = (p: Player) => netWorth(s, p.id);
  const last = activePlayers(s).every((p) => p.id === me.id || worth(p) > worth(me));
  const hand = s.tricks!.hands[me.id];
  const drawn: TrickId[] = [];
  for (let k = 0; k < (last ? 2 : 1) && hand.length < HAND_MAX; k++) {
    const t = drawTrick(s);
    hand.push(t);
    drawn.push(t);
  }
  if (drawn.length) ctx.ev.push({ t: 'draw', player: me.id, tricks: drawn });
}

function playTrick(ctx: Ctx, me: Player, a: Extract<Action, { type: 'TRICK' }>): string | void {
  const { s } = ctx;
  const no = trickBlock(s, me.id, a.trick);
  if (no) return no;
  // Check the aim before anything changes hands.
  let target: number | undefined;
  if (a.trick === 'blackout' || a.trick === 'takeover') {
    const list = a.trick === 'blackout' ? blackoutTargets(s, me.id) : takeoverTargets(s, me.id);
    if (a.space === undefined || !list.includes(a.space)) return 'Pick one of the firms on offer.';
    target = s.props[a.space].owner!;
  } else if (a.trick === 'audit') {
    if (a.player === undefined || !auditTargets(s, me.id).includes(a.player)) return 'Pick a rival with cash.';
    target = a.player;
  } else if (a.trick === 'hype') {
    if (!a.group || !hypeTargets(s, me.id).includes(a.group)) return 'Pick one of your industries.';
  } else if (a.trick === 'jet') {
    if (!Number.isInteger(a.total) || a.total! < 2 || a.total! > 12) return 'Pick a roll from 2 to 12.';
  }
  const t = s.tricks!;
  const hand = t.hands[me.id];
  hand.splice(hand.indexOf(a.trick), 1);
  t.playedTurn = s.turn;
  const name = TRICKS[a.trick].name;
  const at = { ...(target !== undefined ? { target } : {}), ...(a.space !== undefined && target !== undefined ? { space: a.space } : {}), ...(a.trick === 'hype' ? { group: a.group } : {}) };

  if (target !== undefined && ATTACKS.has(a.trick)) {
    // Nobody forgets a trick: rivals ask more of you in trades for a while, and aim back.
    s.players[target].memory[`snub:${me.id}`] = String(s.round + 2);
    const theirs = handOf(s, target);
    if (theirs.includes('lawyer')) {
      theirs.splice(theirs.indexOf('lawyer'), 1);
      ctx.ev.push({ t: 'trick', player: me.id, trick: a.trick, ...at, blocked: true });
      log(s, target, `${s.players[target].name}’s lawyer stopped ${me.name}’s ${name.toLowerCase()}.`);
      return;
    }
  }
  ctx.ev.push({ t: 'trick', player: me.id, trick: a.trick, ...at });
  switch (a.trick) {
    case 'lunch':
      t.covered[me.id] = true;
      log(s, me.id, `${me.name} plays ${name}: the next rent is on the house.`);
      return;
    case 'jet':
      s.forcedDice.unshift(diceFor(a.total!));
      log(s, me.id, `${me.name} takes the private jet.`);
      return;
    case 'hype':
      s.effects.push({ id: s.nextEffectId++, card: 'trick-hype', kind: 'mult', target: a.group!, rentMult: HYPE_MULT, divMult: 1, rounds: 2 });
      learn(ctx, 'demand-shift');
      log(s, me.id, `${me.name} advertises ${GROUPS[a.group!].name}: rents there are ${HYPE_MULT}× until the end of next round.`);
      return;
    case 'blackout':
      s.effects.push({ id: s.nextEffectId++, card: 'trick-blackout', kind: 'closed', space: a.space!, player: me.id, rounds: 2 });
      log(s, me.id, `${me.name} cuts the power at ${SPACES[a.space!].name}.`);
      return;
    case 'audit': {
      const them = s.players[target!];
      const take = Math.min(AUDIT_TAKE, them.cash);
      transfer(ctx, them.id, me.id, take, name);
      log(s, me.id, `${me.name} has ${them.name} audited and takes $${take}.`);
      return;
    }
    case 'takeover': {
      const price = takeoverPrice(a.space!);
      transfer(ctx, me.id, target!, price, `${name}: ${SPACES[a.space!].name}`, a.space);
      takeOwnership(ctx, me.id, a.space!);
      ctx.ev.push({ t: 'buy', player: me.id, space: a.space!, price });
      log(s, me.id, `${me.name} takes over ${SPACES[a.space!].name} from ${s.players[target!].name} for $${price}.`);
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Signature skills
// ---------------------------------------------------------------------------

function playSkill(ctx: Ctx, me: Player, a: Extract<Action, { type: 'SKILL' }>): string | void {
  const { s } = ctx;
  const no = skillBlock(s, me.id);
  if (no) return no;
  const def = skillOf(s, me.id);
  const skill = def.id;
  // Check the aim before anything changes hands.
  if (skill === 'sleight' && (a.player === undefined || !sleightTargets(s, me.id).includes(a.player))) return 'Pick a rival with a card or some cash.';
  if (skill === 'frozen' && (a.player === undefined || !frozenTargets(s, me.id).includes(a.player))) return 'Pick a rival with a firm.';
  if (skill === 'prototype' && (a.space === undefined || !prototypeTargets(s, me.id).includes(a.space))) return 'Pick one of your firms on offer.';
  const skills = s.skills!;
  skills.ready[me.id] = s.round + rechargeOf(s, me.id);
  const head = { t: 'skill' as const, player: me.id, skill };
  const target = def.aim === 'rival' ? s.players[a.player!] : null;
  // Aimed at somebody, so they remember it, the same as a trick.
  if (target) target.memory[`snub:${me.id}`] = String(s.round + 2);
  switch (skill) {
    case 'flight':
      ctx.ev.push(head);
      skills.active.push({ player: me.id, skill });
      s.phase = 'preRoll';
      s.doublesInRow = 0;
      s.extraRoll = false;
      log(s, me.id, `${me.name} takes off for a second flight and lands rent-free.`);
      return;
    case 'sleight': {
      if (sleightTakesCard(s, me.id, target!.id)) {
        const t = s.tricks!;
        const theirs = t.hands[target!.id];
        let r: number;
        [r, t.rng] = nextRandom(t.rng);
        const [card] = theirs.splice(Math.floor(r * theirs.length), 1);
        t.hands[me.id].push(card);
        ctx.ev.push({ ...head, target: target!.id, trick: card });
        log(s, me.id, `${me.name} lifts a trick card from ${target!.name}.`);
        return;
      }
      const take = Math.min(SLEIGHT_CASH, target!.cash);
      ctx.ev.push({ ...head, target: target!.id, amount: take });
      transfer(ctx, target!.id, me.id, take, def.name);
      log(s, me.id, `${me.name} picks ${target!.name}’s pocket and takes $${take}.`);
      return;
    }
    case 'collection':
      ctx.ev.push(head);
      skills.active.push({ player: me.id, skill });
      learn(ctx, 'monopoly');
      log(s, me.id, `Collection day: rents paid to ${me.name} are ${COLLECTION_MULT}× until ${me.name}’s next turn.`);
      return;
    case 'prototype': {
      const i = a.space!;
      const cost = prototypeCost(s, me.id, i);
      ctx.ev.push({ ...head, space: i, amount: cost });
      transfer(ctx, me.id, 'bank', cost, `Prototype at ${SPACES[i].name}`, i);
      s.props[i].level += 1;
      ctx.ev.push({ t: 'build', player: me.id, space: i, level: s.props[i].level });
      learn(ctx, 'marginal');
      log(s, me.id, `${me.name} builds a prototype plant at ${SPACES[i].name} for $${cost}.`);
      return;
    }
    case 'frozen':
      ctx.ev.push({ ...head, target: target!.id });
      skills.active.push({ player: me.id, skill, target: target!.id });
      log(s, me.id, `${me.name} freezes ${target!.name}’s assets: half of ${target!.name}’s rents go to ${me.name}.`);
      return;
    case 'levy': {
      const payers = levyTargets(s, me.id);
      const total = payers.reduce((n, p) => n + Math.min(LEVY, s.players[p].cash), 0);
      ctx.ev.push({ ...head, amount: total });
      for (const p of payers) transfer(ctx, p, me.id, Math.min(LEVY, s.players[p].cash), def.name);
      log(s, me.id, `${me.name} raises a royal levy and collects $${total}.`);
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Buying and the Vickrey auction
// ---------------------------------------------------------------------------

/** One expansion per player in dealt markets. Rivals can buy the missing firm first. */
export function expansionFor(s: GameState) {
  const me = s.players[s.current];
  if (s.phase !== 'preRoll' || s.pending || me.inCourt || me.bankrupt || !s.dynamic ||
      !s.concepts.includes('endowment') || me.memory.charter || s.round < 2 || s.round > 4) return null;
  // Prefer completing a group, then the least expensive option.
  let best: { space: number; price: number; completes: boolean } | null = null;
  for (const g of GROUP_IDS) {
    const members = GROUPS[g].members;
    if (!members.some(i => s.props[i].owner === me.id && !s.props[i].mortgaged)) continue;
    for (const space of members) {
      if (s.props[space].owner !== null) continue;
      const completes = members.every(i => i === space || s.props[i].owner === me.id);
      const price = priceOf(s, space);
      if (!best || (completes && !best.completes) || (completes === best.completes && price < best.price)) best = { space, price, completes };
    }
  }
  return best;
}

function buy(ctx: Ctx): string | void {
  const { s } = ctx;
  if (s.phase !== 'buy' || s.pending?.kind !== 'buy') return 'Nothing to buy.';
  const me = s.players[s.current];
  const i = s.pending.space;
  const price = priceOf(s, i);
  if (me.cash < price) return `You need $${price - me.cash} more. Mortgage something or decline.`;
  transfer(ctx, me.id, 'bank', price, `Bought ${SPACES[i].name}`, i);
  takeOwnership(ctx, me.id, i);
  me.stats.bought += 1;
  ctx.ev.push({ t: 'buy', player: me.id, space: i, price });
  learn(ctx, 'opportunity-cost');
  log(s, me.id, `${me.name} bought ${SPACES[i].name} for $${price}.`);
  continueTurn(ctx);
}

function decline(ctx: Ctx): string | void {
  const { s } = ctx;
  if (s.phase !== 'buy' || s.pending?.kind !== 'buy') return 'Nothing to decline.';
  const n = s.players.length;
  const bidders: number[] = [];
  for (let k = 0; k < n; k++) {
    const id = (s.current + k) % n;
    if (!s.players[id].bankrupt) bidders.push(id);
  }
  s.pending = { kind: 'auction', space: s.pending.space, bidders, bids: {} };
  s.phase = 'auction';
  learn(ctx, 'auctions');
  log(s, s.current, `${SPACES[s.pending.space].name} goes to a sealed-bid auction.`);
}

function bid(ctx: Ctx, player: number, amount: number): string | void {
  const { s } = ctx;
  const p = s.pending;
  if (s.phase !== 'auction' || p?.kind !== 'auction') return 'There is no auction.';
  if (!p.bidders.includes(player)) return 'That player is not bidding.';
  if (p.bids[player] !== undefined) return 'Sealed bids are final.';
  if (!Number.isInteger(amount) || amount < 0) return 'Bids are whole dollars.';
  if (amount > 0 && amount < MIN_BID) return `The minimum bid is $${MIN_BID}.`;
  if (amount > s.players[player].cash) return 'You cannot bid more cash than you have.';
  p.bids[player] = amount;
  if (Object.keys(p.bids).length < p.bidders.length) return;

  const ranked = p.bidders.map((id) => ({ id, amount: p.bids[id] })).sort((x, y) => y.amount - x.amount);
  const top = ranked[0];
  if (top.amount <= 0) {
    ctx.ev.push({ t: 'auction', space: p.space, bids: { ...p.bids }, winner: null, price: 0 });
    log(s, null, `Nobody bid for ${SPACES[p.space].name}.`);
    continueTurn(ctx);
    return;
  }
  const price = Math.max(MIN_BID, ranked[1]?.amount ?? 0);
  const winner = s.players[top.id];
  transfer(ctx, winner.id, 'bank', price, `Won ${SPACES[p.space].name} at auction`, p.space);
  takeOwnership(ctx, winner.id, p.space);
  winner.stats.auctionsWon += 1;
  const saving = (SPACES[p.space].price ?? 0) - price;
  if (saving > (winner.stats.bestSaving?.amount ?? 0)) {
    winner.stats.bestSaving = { amount: saving, round: s.round, firm: SPACES[p.space].name };
  }
  ctx.ev.push({ t: 'auction', space: p.space, bids: { ...p.bids }, winner: winner.id, price });
  log(s, winner.id, `${winner.name} won ${SPACES[p.space].name} with a $${top.amount} bid and paid $${price}.`);
  continueTurn(ctx);
}

/** Record a new owner. Later systems hook in here (monopoly detection, strategies). */
export function takeOwnership(ctx: Ctx, player: number, i: number) {
  const { s } = ctx;
  s.props[i].owner = player;
  const g = SPACES[i].group;
  if (g && ownsGroup(s, player, g)) {
    s.groups[g].price = GROUPS[g].piM;
    ctx.ev.push({ t: 'monopoly', player, group: g });
    learn(ctx, 'monopoly');
    learn(ctx, 'elasticity');
    log(s, player, `${s.players[player].name} now owns all of ${GROUPS[g].name}: a monopoly.`);
  } else if (g && structureOf(s, g) === 'oligopoly') {
    learn(ctx, 'oligopoly');
  }
}

// ---------------------------------------------------------------------------
// Plants (capacity) and collateralised loans
// ---------------------------------------------------------------------------

const MANAGE_PHASES = ['preRoll', 'postRoll', 'buy', 'debt'];

function mine(s: GameState, i: number): boolean {
  return s.props[i]?.owner === s.current;
}

export function ownsGroup(s: GameState, player: number, g: GroupId): boolean {
  return GROUPS[g].members.every((m) => s.props[m].owner === player);
}

/** What a plant in group g really costs this player (perks included). */
export function plantCostFor(s: GameState, player: number, g: GroupId): number {
  return wheelPlantCost(s, s.perks ? perkPlantCost(s, player, GROUPS[g].plantCost) : GROUPS[g].plantCost);
}

/** What a sold plant brings back: half its list cost, but never more than it costs to build right now (a prototype costs less, so selling one of Vik’s can bring back a few dollars more). */
export function plantRefund(s: GameState, player: number, g: GroupId): number {
  return Math.min(GROUPS[g].plantCost / 2, plantCostFor(s, player, g));
}

export function canBuild(s: GameState, player: number, i: number): string | null {
  const g = SPACES[i].group;
  if (!g || s.props[i]?.owner !== player) return 'You can only build on your own industry properties.';
  if (!ownsGroup(s, player, g)) return `Own all of ${GROUPS[g].name} first.`;
  const members = GROUPS[g].members.map((m) => s.props[m]);
  if (members.some((m) => m.mortgaged)) return 'Repay the loans in this group first.';
  const pr = s.props[i];
  if (pr.level >= MAX_LEVEL) return 'This firm already has its flagship.';
  if (pr.level > Math.min(...members.map((m) => m.level))) return 'Build evenly across the group.';
  if (s.players[player].cash < plantCostFor(s, player, g)) return `A plant costs $${plantCostFor(s, player, g)}.`;
  return null;
}

function build(ctx: Ctx, i: number): string | void {
  const { s } = ctx;
  if (!['preRoll', 'postRoll'].includes(s.phase)) return 'Build on your turn, outside other decisions.';
  const why = canBuild(s, s.current, i);
  if (why) return why;
  const g = SPACES[i].group!;
  const me = s.players[s.current];
  transfer(ctx, me.id, 'bank', plantCostFor(s, me.id, g), `Plant at ${SPACES[i].name}`, i);
  s.props[i].level += 1;
  ctx.ev.push({ t: 'build', player: me.id, space: i, level: s.props[i].level });
  learn(ctx, 'marginal');
  if (s.props[i].level >= 4) learn(ctx, 'diminishing-returns');
  log(s, me.id, `${me.name} built plant ${s.props[i].level} at ${SPACES[i].name}.`);
}

export function canSell(s: GameState, player: number, i: number): string | null {
  const g = SPACES[i].group;
  const pr = s.props[i];
  if (!g || pr?.owner !== player || pr.level === 0) return 'No plant to sell here.';
  // Evenly across your own firms there: a prototype can stand in a set you do not own.
  const max = Math.max(...GROUPS[g].members.filter((m) => s.props[m].owner === player).map((m) => s.props[m].level));
  if (pr.level < max) return 'Sell evenly across the group.';
  return null;
}

function sell(ctx: Ctx, i: number): string | void {
  const { s } = ctx;
  if (!MANAGE_PHASES.includes(s.phase)) return 'You cannot sell right now.';
  const why = canSell(s, s.current, i);
  if (why) return why;
  const g = SPACES[i].group!;
  const me = s.players[s.current];
  s.props[i].level -= 1;
  const refund = plantRefund(s, me.id, g);
  transfer(ctx, 'bank', me.id, refund, `Sold a plant at ${SPACES[i].name}`, i);
  ctx.ev.push({ t: 'sell', player: me.id, space: i, level: s.props[i].level });
  learn(ctx, 'sunk-cost');
  log(s, me.id, `${me.name} sold a plant at ${SPACES[i].name} for $${refund}.`);
}

export function canMortgage(s: GameState, player: number, i: number): string | null {
  const pr = s.props[i];
  if (pr?.owner !== player) return 'Not yours to mortgage.';
  if (pr.mortgaged) return 'Already mortgaged.';
  const g = SPACES[i].group;
  if (g && hasPlants(s, player, g)) return 'Sell the plants in this group first.';
  return null;
}

function mortgage(ctx: Ctx, i: number): string | void {
  const { s } = ctx;
  if (!MANAGE_PHASES.includes(s.phase)) return 'You cannot borrow right now.';
  const why = canMortgage(s, s.current, i);
  if (why) return why;
  const me = s.players[s.current];
  s.props[i].mortgaged = true;
  const loan = Math.round((SPACES[i].price ?? 0) * MORTGAGE_RATE);
  transfer(ctx, 'bank', me.id, loan, `Loan against ${SPACES[i].name}`, i);
  ctx.ev.push({ t: 'mortgage', player: me.id, space: i, mortgaged: true });
  learn(ctx, 'interest');
  log(s, me.id, `${me.name} borrowed $${loan} against ${SPACES[i].name}.`);
}

export const repayCost = (i: number) => Math.ceil((SPACES[i].price ?? 0) * UNMORTGAGE_RATE);

function unmortgage(ctx: Ctx, i: number): string | void {
  const { s } = ctx;
  if (!['preRoll', 'postRoll'].includes(s.phase)) return 'Repay loans on your turn.';
  if (!mine(s, i) || !s.props[i].mortgaged) return 'No loan to repay here.';
  const me = s.players[s.current];
  const cost = repayCost(i);
  if (me.cash < cost) return `Repaying costs $${cost}.`;
  s.props[i].mortgaged = false;
  transfer(ctx, me.id, 'bank', cost, `Repaid the loan on ${SPACES[i].name}`, i);
  ctx.ev.push({ t: 'mortgage', player: me.id, space: i, mortgaged: false });
  log(s, me.id, `${me.name} repaid the loan on ${SPACES[i].name} ($${cost} with interest).`);
}

// ---------------------------------------------------------------------------
// Debt and bankruptcy
// ---------------------------------------------------------------------------

function payDebt(ctx: Ctx): string | void {
  const { s } = ctx;
  const d = s.pending;
  if (s.phase !== 'debt' || d?.kind !== 'debt') return 'You do not owe anything.';
  const me = s.players[s.current];
  if (me.cash < d.amount) return `You still need $${d.amount - me.cash}.`;
  settle(ctx, me, d.to, d.amount, d.reason);
  s.pending = null;
  if (d.move) {
    moveBy(ctx, me, d.move);
    land(ctx);
    if (s.pending) return;
  }
  continueTurn(ctx);
}

export function bankrupt(ctx: Ctx, me: Player) {
  const { s } = ctx;
  const creditor: Party = s.pending?.kind === 'debt' ? s.pending.to : 'bank';
  let cash = me.cash;
  for (const i of OWNABLE) {
    const pr = s.props[i];
    if (pr.owner !== me.id) continue;
    const g = SPACES[i].group;
    if (g && pr.level > 0) cash += (pr.level * GROUPS[g].plantCost) / 2;
    pr.level = 0;
    if (typeof creditor === 'number') {
      pr.owner = creditor;
    } else {
      pr.owner = null;
      pr.mortgaged = false;
    }
  }
  me.cash = 0;
  if (cash > 0) {
    if (typeof creditor === 'number') s.players[creditor].cash += cash;
    else if (creditor === 'fund') s.fund += cash;
    ctx.ev.push({ t: 'pay', from: me.id, to: creditor, amount: cash, reason: 'Bankruptcy settlement' });
  }
  for (const g of GROUP_IDS) delete s.groups[g].strategy[me.id];
  me.bankrupt = true;
  if (s.skills) s.skills.active = s.skills.active.filter((a) => a.player !== me.id && a.target !== me.id);
  if (s.bounty?.player === me.id) s.bounty = null;
  me.inCourt = false;
  s.pending = null;
  ctx.ev.push({ t: 'bankrupt', player: me.id, creditor });
  log(s, me.id, `${me.name} is bankrupt.`);
  const left = activePlayers(s);
  if (left.length <= 1) {
    finishGame(ctx, `${left[0]?.name ?? 'Nobody'} is the last firm standing.`);
    return;
  }
  if (me.id === s.current) {
    s.phase = 'postRoll';
    endTurn(ctx);
  }
}

// ---------------------------------------------------------------------------
// Market structure, pricing and the oligopoly game
// ---------------------------------------------------------------------------

export function ownersOf(s: GameState, g: GroupId): number[] {
  const out: number[] = [];
  for (const m of GROUPS[g].members) {
    const o = s.props[m].owner;
    if (o !== null && !out.includes(o)) out.push(o);
  }
  return out;
}

export function structureOf(s: GameState, g: GroupId): Structure {
  const owners = GROUPS[g].members.map((m) => s.props[m].owner);
  if (owners.some((o) => o === null)) return 'open';
  return owners.every((o) => o === owners[0]) ? 'monopoly' : 'oligopoly';
}

/** Herfindahl–Hirschman index from each owner's share of the group (unowned = fringe, ~0). */
export function hhi(s: GameState, g: GroupId): number {
  const n = GROUPS[g].members.length;
  let sum = 0;
  for (const o of ownersOf(s, g)) {
    const share = (GROUPS[g].members.filter((m) => s.props[m].owner === o).length / n) * 100;
    sum += share * share;
  }
  return Math.round(sum);
}

export function strategyOf(s: GameState, g: GroupId, player: number): Strategy {
  return s.groups[g].strategy[player] ?? 'compete';
}

export function isCartel(s: GameState, g: GroupId): boolean {
  if (structureOf(s, g) !== 'oligopoly') return false;
  if (s.effects.some((e) => e.kind === 'priceWar')) return false;
  return ownersOf(s, g).every((o) => strategyOf(s, g, o) === 'collude' && s.players[o].decree === 0);
}

/** The price index visitors actually face in group g. */
export function effectivePi(s: GameState, g: GroupId): number {
  if (s.effects.some((e) => e.kind === 'ceiling' && e.target === g)) return 1;
  const st = structureOf(s, g);
  if (st === 'monopoly') {
    const owner = s.props[GROUPS[g].members[0]].owner!;
    if (s.players[owner].decree > 0) return 1;
    const price = s.groups[g].price;
    return s.effects.some((e) => e.kind === 'gouge') ? Math.min(price, GROUPS[g].piM) : price;
  }
  if (st === 'oligopoly' && isCartel(s, g)) return GROUPS[g].piM;
  return 1;
}

/** Economic profit a monopoly firm earns from the wider market each payday. */
export function firmDividend(s: GameState, i: number): number {
  const g = SPACES[i].group;
  const pr = s.props[i];
  if (!g || pr.owner === null || pr.mortgaged || structureOf(s, g) !== 'monopoly') return 0;
  const pi = effectivePi(s, g);
  const c = SPACES[i].rent ?? 0;
  return roundMoney(c * DIVIDEND_K * (pi - 1) * demandQ(GROUPS[g].piMax, pi) * CAP_DIV[pr.level] * divMultFor(s, g));
}

/** Joint monopoly profit of an oligopoly group (all firms at the monopoly price, no plants). */
export function cartelProfit(s: GameState, g: GroupId): number {
  const { piM, members } = GROUPS[g];
  const base = members.filter((m) => !s.props[m].mortgaged).reduce((t, m) => t + (SPACES[m].rent ?? 0) * DIVIDEND_K * (piM - 1) * 0.5, 0);
  return base * divMultFor(s, g);
}

/** Prisoner's dilemma payoff for one owner: collude together (R), defect alone (T), sucker (S), all defect (P). */
export function oligopolyPayoff(s: GameState, g: GroupId, player: number): number {
  if (structureOf(s, g) !== 'oligopoly') return 0;
  const members = GROUPS[g].members.filter((m) => !s.props[m].mortgaged);
  const owners = ownersOf(s, g);
  if (!owners.includes(player) || members.length === 0) return 0;
  const shareOf = (o: number) => members.filter((m) => s.props[m].owner === o).length / members.length;
  if (shareOf(player) === 0) return 0; // every firm of theirs here is mortgaged: no output, no profit
  const dm = cartelProfit(s, g);
  const plays = (o: number) => (s.players[o].decree > 0 ? 'compete' : strategyOf(s, g, o));
  const defectors = owners.filter((o) => plays(o) === 'compete');
  let value: number;
  if (defectors.length === 0) value = shareOf(player) * dm;
  else if (defectors.length === owners.length) value = shareOf(player) * 0.3 * dm;
  else if (plays(player) === 'collude') value = 0;
  else {
    const defShare = defectors.reduce((t, o) => t + shareOf(o), 0);
    value = (shareOf(player) / defShare) * 0.75 * dm;
  }
  return roundMoney(value);
}

/** Round to whole dollars, nudging past float noise so 1.4999999 (really 1.5) rounds up. */
export const roundMoney = (x: number) => Math.round(x + 1e-9);

function setPrice(ctx: Ctx, g: GroupId, price: number): string | void {
  const { s } = ctx;
  if (!['preRoll', 'postRoll'].includes(s.phase)) return 'Set prices on your turn.';
  if (!GROUPS[g] || !ownsGroup(s, s.current, g)) return 'Only a monopolist sets the market price.';
  if (!Number.isFinite(price)) return 'Pick a price.';
  const clamped = Math.min(GROUPS[g].piMax, Math.max(1, Math.round(price * 100) / 100));
  s.groups[g].price = clamped;
  ctx.ev.push({ t: 'price', player: s.current, group: g, price: clamped });
  learn(ctx, 'surplus');
  learn(ctx, 'deadweight-loss');
}

function setStrategy(ctx: Ctx, g: GroupId, strategy: Strategy): string | void {
  const { s } = ctx;
  if (s.simple) return 'Cartels are switched off in simple rules.';
  if (!['preRoll', 'postRoll'].includes(s.phase)) return 'Choose a strategy on your turn.';
  if (!GROUPS[g] || structureOf(s, g) !== 'oligopoly' || !ownersOf(s, g).includes(s.current)) {
    return 'Strategies apply to oligopolies you are part of.';
  }
  if (strategy !== 'collude' && strategy !== 'compete') return 'Collude or compete.';
  s.groups[g].strategy[s.current] = strategy;
  ctx.ev.push({ t: 'strategy', player: s.current, group: g, strategy });
  if (strategy === 'collude') learn(ctx, 'cartels');
}

// ---------------------------------------------------------------------------
// Cards and the Econ Codex
// ---------------------------------------------------------------------------

export function learn(ctx: Ctx, id: string) {
  if (ctx.s.concepts.includes(id)) return;
  ctx.s.concepts.push(id);
  ctx.ev.push({ t: 'concept', id });
}

function drawCard(ctx: Ctx, deck: Deck) {
  const { s } = ctx;
  const d = s.decks[deck];
  if (d.order.length === 0) return;
  const card = d.order[d.i];
  d.i += 1;
  if (d.i >= d.order.length) {
    [d.order, s.rng] = shuffled(s.rng, d.order);
    d.i = 0;
  }
  s.pending = { kind: 'card', deck, card };
  s.phase = 'card';
  ctx.ev.push({ t: 'card', player: s.current, deck, card });
  learn(ctx, cardById(card).concept);
  log(s, s.current, `${s.players[s.current].name} drew “${cardById(card).title}”.`);
}

function ackCard(ctx: Ctx): string | void {
  const { s } = ctx;
  if (s.phase !== 'card' || s.pending?.kind !== 'card') return 'No card to acknowledge.';
  const card = cardById(s.pending.card);
  const me = s.players[s.current];
  s.pending = null;
  for (const eff of card.effects) {
    applyCardEffect(ctx, me, eff, card);
    if (s.pending || (s.phase as string) === 'gameOver') return;
  }
  continueTurn(ctx);
}

function addEffect(s: GameState, e: Record<string, unknown>) {
  s.effects.push({ ...(e as object), id: s.nextEffectId++ } as GameState['effects'][number]);
}

function applyCardEffect(ctx: Ctx, me: Player, eff: CardEffect, card: CardDef) {
  const { s } = ctx;
  const firms = OWNABLE.filter((i) => s.props[i].owner === me.id);
  switch (eff.kind) {
    case 'cash':
      if (eff.amount >= 0) transfer(ctx, 'bank', me.id, eff.amount, card.title);
      else charge(ctx, me, eff.to ?? 'bank', -eff.amount, card.title);
      return;
    case 'cashPerPlant': {
      const amount = Math.abs(eff.amount) * plantsOf(s, me.id);
      if (eff.amount >= 0) transfer(ctx, 'bank', me.id, amount, card.title);
      else charge(ctx, me, eff.to ?? 'bank', amount, card.title);
      return;
    }
    case 'cashPerFirm':
      transfer(ctx, 'bank', me.id, eff.amount * firms.length, card.title);
      return;
    case 'allCollect':
      for (const p of activePlayers(s)) transfer(ctx, 'bank', p.id, eff.amount, card.title);
      return;
    case 'fundLevy':
      for (const p of activePlayers(s)) {
        const paid = Math.min(p.cash, fineFor(s, p.id, eff.amount));
        transfer(ctx, p.id, 'fund', paid, card.title);
        p.stats.taxesPaid += paid;
      }
      return;
    case 'polluterTax': {
      let plants = 0;
      for (const i of firms) {
        const g = SPACES[i].group;
        if (g && GROUPS[g].polluting) plants += s.props[i].level;
      }
      const nets = firms.filter((i) => SPACES[i].kind === 'network').length;
      charge(ctx, me, 'fund', plants * eff.perPlant + nets * eff.perNetwork, card.title);
      return;
    }
    case 'heat': {
      const before = me.heat;
      me.heat = Math.max(0, Math.min(100, me.heat + eff.delta));
      ctx.ev.push({ t: 'heat', player: me.id, heat: me.heat, delta: me.heat - before });
      if (me.heat >= 100) antitrustAction(ctx, me);
      return;
    }
    case 'legal':
      me.legal += 1;
      return;
    case 'group':
      addEffect(s, { card: card.id, kind: 'mult', target: eff.target, rentMult: eff.rentMult, divMult: eff.divMult, rounds: eff.rounds });
      return;
    case 'rentControl': {
      let best: GroupId | null = null;
      let bestRent = 0;
      for (const g of GROUP_IDS) {
        const total = GROUPS[g].members.reduce((t, m) => t + rentFor(s, m, 7), 0);
        if (total > bestRent) {
          bestRent = total;
          best = g;
        }
      }
      if (best) {
        addEffect(s, { card: card.id, kind: 'ceiling', target: best, rounds: eff.rounds });
        ctx.ev.push({ t: 'effect', text: `Rent control: ${GROUPS[best].name} is capped at the competitive price.` });
      } else {
        ctx.ev.push({ t: 'effect', text: 'No market has rents worth capping yet.' });
      }
      return;
    }
    case 'priceGouge':
      addEffect(s, { card: card.id, kind: 'gouge', rounds: eff.rounds });
      return;
    case 'patent': {
      const props = firms.filter((i) => SPACES[i].kind === 'property');
      if (!props.length) {
        ctx.ev.push({ t: 'effect', text: 'You own no firm to patent yet.' });
        return;
      }
      const best = props.reduce((a, b) => ((SPACES[b].rent ?? 0) > (SPACES[a].rent ?? 0) ? b : a));
      addEffect(s, { card: card.id, kind: 'patent', space: best, player: me.id, rounds: eff.rounds });
      ctx.ev.push({ t: 'effect', text: `${SPACES[best].name} is protected by a patent.` });
      return;
    }
    case 'priceWar':
      addEffect(s, { card: card.id, kind: 'priceWar', rounds: eff.rounds });
      return;
  }
}

// ---------------------------------------------------------------------------
// Trades
// ---------------------------------------------------------------------------

function tradeProblem(s: GameState, offer: TradeOffer): string | null {
  const { from, to, give, get } = offer;
  if (from !== s.current) return 'Only the player whose turn it is can propose a trade.';
  if (to === from || !s.players[to] || s.players[to].bankrupt) return 'Pick another active player.';
  const sides: [number, TradeOffer['give']][] = [[from, give], [to, get]];
  for (const [who, side] of sides) {
    if (!Number.isInteger(side.cash) || side.cash < 0 || side.cash > s.players[who].cash) return 'Cash in a trade must be cash you have.';
    if (!Number.isInteger(side.legal) || side.legal < 0 || side.legal > s.players[who].legal) return 'Not enough Legal Team cards.';
    for (const i of side.spaces) {
      if (s.props[i]?.owner !== who) return `${SPACES[i]?.name ?? 'That space'} is not theirs to trade.`;
      const g = SPACES[i].group;
      if (g && hasPlants(s, who, g)) return `Sell the plants in ${GROUPS[g].name} before trading it.`;
    }
  }
  const empty = (x: TradeOffer['give']) => !x.spaces.length && !x.cash && !x.legal;
  if (empty(give) && empty(get)) return 'An empty trade changes nothing.';
  return null;
}

function proposeTrade(ctx: Ctx, offer: TradeOffer): string | void {
  const { s } = ctx;
  if (s.phase !== 'preRoll' && s.phase !== 'postRoll') return 'Propose trades on your turn.';
  const clean: TradeOffer = {
    from: offer.from,
    to: offer.to,
    give: { spaces: [...new Set(offer.give.spaces)], cash: offer.give.cash, legal: offer.give.legal },
    get: { spaces: [...new Set(offer.get.spaces)], cash: offer.get.cash, legal: offer.get.legal },
  };
  const why = tradeProblem(s, clean);
  if (why) return why;
  const me = s.players[s.current];
  for (const i of clean.get.spaces) me.memory[`offer:${i}`] = String(s.turn);
  s.pending = { kind: 'trade', offer: clean, back: s.phase };
  s.phase = 'trade';
  log(s, me.id, `${me.name} proposed a trade to ${s.players[clean.to].name}.`);
}

function respondTrade(ctx: Ctx, accept: boolean): string | void {
  const { s } = ctx;
  const p = s.pending;
  if (s.phase !== 'trade' || p?.kind !== 'trade') return 'There is no trade to answer.';
  const { offer } = p;
  const from = s.players[offer.from];
  const to = s.players[offer.to];
  if (s.dynamic) {
    const key = `snub:${to.id}`;
    if (accept) delete from.memory[key];
    else from.memory[key] = String(s.round + 2);
  }
  if (accept) {
    from.cash += offer.get.cash - offer.give.cash;
    to.cash += offer.give.cash - offer.get.cash;
    from.legal += offer.get.legal - offer.give.legal;
    to.legal += offer.give.legal - offer.get.legal;
    if (offer.give.cash) ctx.ev.push({ t: 'pay', from: from.id, to: to.id, amount: offer.give.cash, reason: 'Trade' });
    if (offer.get.cash) ctx.ev.push({ t: 'pay', from: to.id, to: from.id, amount: offer.get.cash, reason: 'Trade' });
    for (const i of offer.give.spaces) takeOwnership(ctx, to.id, i);
    for (const i of offer.get.spaces) takeOwnership(ctx, from.id, i);
    from.stats.trades += 1;
    to.stats.trades += 1;
    learn(ctx, 'gains-from-trade');
    log(s, from.id, `${from.name} and ${to.name} agreed a trade.`);
  } else {
    log(s, to.id, `${to.name} turned down ${from.name}’s offer.`);
  }
  ctx.ev.push({ t: 'trade', offer, accepted: accept, note: accept ? 'accepted' : 'declined' });
  s.pending = null;
  s.phase = p.back;
}
