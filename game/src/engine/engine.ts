import {
  BAIL,
  BOARD_SIZE,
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
    if (s.pending) return;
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
    default:
      return;
  }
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
    transfer(ctx, me.id, to, amount, reason);
    if (to === 'fund') me.stats.taxesPaid += amount;
    return;
  }
  s.pending = { kind: 'debt', amount, to, reason };
  s.phase = 'debt';
  log(s, me.id, `${me.name} owes $${amount} for ${reason} and must raise cash.`);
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
