import {
  BAIL,
  BOARD_SIZE,
  CAP_MULT,
  MAX_LEVEL,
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
import { nextInt } from './rng';
import type {
  Action,
  ActionResult,
  GameConfig,
  GameEvent,
  GameState,
  GroupId,
  Party,
  PaydayBreakdown,
  Player,
  PlayerStats,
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

export function createGame(cfg: GameConfig): GameState {
  if (cfg.seats.length < 2 || cfg.seats.length > 4) throw new Error('Market Power needs 2 to 4 seats');
  const seed = (cfg.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
  const players: Player[] = cfg.seats.map((seat, id) => ({
    id,
    name: seat.name,
    color: seat.color,
    token: seat.token,
    bot: seat.bot,
    cash: cfg.startCash ?? START_CASH,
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
    forcedDice: cfg.dice ? cfg.dice.map((d) => [d[0], d[1]] as [number, number]) : [],
  };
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
    case 'ROLL':
      if (s.phase !== 'preRoll' || s.pending) return 'You cannot roll right now.';
      return me.inCourt ? rollInCourt(ctx) : rollAndMove(ctx);
    case 'PAY_BAIL':
      if (s.phase !== 'preRoll' || !me.inCourt) return 'You are not in Antitrust Court.';
      if (me.cash < BAIL) return 'You cannot afford the settlement.';
      transfer(ctx, me.id, 'fund', BAIL, 'Court settlement');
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
      return;
    case 'raid':
      sendToCourt(ctx, me, 'Regulator Raid');
      return;
    case 'salesTax':
      charge(ctx, me, 'fund', SALES_TAX, 'Sales Tax');
      return;
    case 'carbonTax':
      charge(ctx, me, 'fund', CARBON_BASE + CARBON_PER_PLANT * plantsOf(s, me.id), 'Carbon Tax');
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
  const rent = rentFor(s, i, dice);
  const owner = s.players[pr.owner];
  log(s, me.id, `${me.name} owes ${owner.name} $${rent} at ${SPACES[i].name}.`);
  charge(ctx, me, owner.id, rent, `Rent at ${SPACES[i].name}`);
}

/** What a visitor pays on space i (before checking mortgages). */
export function rentFor(s: GameState, i: number, diceTotal: number): number {
  const sp = SPACES[i];
  const pr = s.props[i];
  if (pr.owner === null) return 0;
  if (sp.kind === 'network') {
    const n = NETWORKS.filter((k) => s.props[k].owner === pr.owner).length;
    return NETWORK_RENT[Math.max(0, n - 1)];
  }
  if (sp.kind === 'utility') {
    const n = UTILITIES.filter((k) => s.props[k].owner === pr.owner).length;
    return diceTotal * UTILITY_MULT[Math.max(0, n - 1)];
  }
  return Math.round((sp.rent ?? 0) * CAP_MULT[pr.level]);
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
    ctx.s.players[to].stats.rentEarned += amount;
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
  const net = WAGE + items.reduce((t, x) => t + x.amount, 0) - costs;
  return { wage: WAGE, items, costs, net };
}

function payday(ctx: Ctx, me: Player) {
  const b = paydayFor(ctx.s, me.id);
  ctx.ev.push({ t: 'payday', player: me.id, ...b });
  me.cash += b.net;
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
  ctx.ev.push({ t: 'turn', player: s.current, round: s.round });
}

function endRound(ctx: Ctx) {
  const { s } = ctx;
  for (const p of s.players) p.history.push(netWorth(s, p.id));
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
// Buying and the Vickrey auction
// ---------------------------------------------------------------------------

function buy(ctx: Ctx): string | void {
  const { s } = ctx;
  if (s.phase !== 'buy' || s.pending?.kind !== 'buy') return 'Nothing to buy.';
  const me = s.players[s.current];
  const i = s.pending.space;
  const price = SPACES[i].price ?? 0;
  if (me.cash < price) return `You need $${price - me.cash} more. Mortgage something or decline.`;
  transfer(ctx, me.id, 'bank', price, `Bought ${SPACES[i].name}`, i);
  takeOwnership(ctx, me.id, i);
  me.stats.bought += 1;
  ctx.ev.push({ t: 'buy', player: me.id, space: i, price });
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
  ctx.ev.push({ t: 'auction', space: p.space, bids: { ...p.bids }, winner: winner.id, price });
  log(s, winner.id, `${winner.name} won ${SPACES[p.space].name} with a $${top.amount} bid and paid $${price}.`);
  continueTurn(ctx);
}

/** Record a new owner. Later systems hook in here (monopoly detection, strategies). */
export function takeOwnership(ctx: Ctx, player: number, i: number) {
  const pr = ctx.s.props[i];
  pr.owner = player;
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

export function canBuild(s: GameState, player: number, i: number): string | null {
  const g = SPACES[i].group;
  if (!g || s.props[i]?.owner !== player) return 'You can only build on your own industry properties.';
  if (!ownsGroup(s, player, g)) return `Own all of ${GROUPS[g].name} first.`;
  const members = GROUPS[g].members.map((m) => s.props[m]);
  if (members.some((m) => m.mortgaged)) return 'Repay the loans in this group first.';
  const pr = s.props[i];
  if (pr.level >= MAX_LEVEL) return 'This firm already has its flagship.';
  if (pr.level > Math.min(...members.map((m) => m.level))) return 'Build evenly across the group.';
  if (s.players[player].cash < GROUPS[g].plantCost) return `A plant costs $${GROUPS[g].plantCost}.`;
  return null;
}

function build(ctx: Ctx, i: number): string | void {
  const { s } = ctx;
  if (!['preRoll', 'postRoll'].includes(s.phase)) return 'Build on your turn, outside other decisions.';
  const why = canBuild(s, s.current, i);
  if (why) return why;
  const g = SPACES[i].group!;
  const me = s.players[s.current];
  transfer(ctx, me.id, 'bank', GROUPS[g].plantCost, `Plant at ${SPACES[i].name}`, i);
  s.props[i].level += 1;
  ctx.ev.push({ t: 'build', player: me.id, space: i, level: s.props[i].level });
  log(s, me.id, `${me.name} built plant ${s.props[i].level} at ${SPACES[i].name}.`);
}

export function canSell(s: GameState, player: number, i: number): string | null {
  const g = SPACES[i].group;
  const pr = s.props[i];
  if (!g || pr?.owner !== player || pr.level === 0) return 'No plant to sell here.';
  const max = Math.max(...GROUPS[g].members.map((m) => s.props[m].level));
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
  const refund = GROUPS[g].plantCost / 2;
  transfer(ctx, 'bank', me.id, refund, `Sold a plant at ${SPACES[i].name}`, i);
  ctx.ev.push({ t: 'sell', player: me.id, space: i, level: s.props[i].level });
  log(s, me.id, `${me.name} sold a plant at ${SPACES[i].name} for $${refund}.`);
}

export function canMortgage(s: GameState, player: number, i: number): string | null {
  const pr = s.props[i];
  if (pr?.owner !== player) return 'Not yours to mortgage.';
  if (pr.mortgaged) return 'Already mortgaged.';
  const g = SPACES[i].group;
  if (g && GROUPS[g].members.some((m) => s.props[m].level > 0)) return 'Sell the plants in this group first.';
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
