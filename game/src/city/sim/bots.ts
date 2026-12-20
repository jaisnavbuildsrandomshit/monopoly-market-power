// Bot companies. botCommands is a pure function of the state: it reads the city and returns the
// commands a bot wants this turn (the store asks every BOT_EVERY ticks and applies them in order).
// Bots pass every command through the same rules as people, and check them first, so they never
// try something the rules refuse.

import { DAY_SECONDS, MARKET_IDS, MARKETS, PATENT_COST, PERMIT_COST_MULT, SIZES, TICKS_PER_SEC } from './config';
import { accruedCosts, agreementFor, capFor, checkCommand, demandShare, effectivePrice, fixedCost, monopolyPrice, permitFor, shopDistrict, unitCost } from './sim';
import type { BotId, CityState, Command, MarketId, Proposal, Shop, ShopSize } from './types';

/** Bots think every two seconds of game time. */
export const BOT_EVERY = 2 * TICKS_PER_SEC;

/** Bots open a shop only while they hold more than this many times its cost. */
const OPEN_RESERVE = 1.5;
/** A bot keeps at most this many shops in one market in one district. */
const MAX_STACK = 2;

const cents = (x: number) => Math.round(x * 100) / 100;
const centsUp = (x: number) => Math.ceil(x * 100 - 1e-6) / 100;

/** Daily profit of a lone size-1 shop at the monopoly price, per dollar it costs to open. */
function promise(m: MarketId): number {
  const def = MARKETS[m];
  const pm = monopolyPrice(m);
  const daily = def.demand * demandShare(m, pm) * (pm - def.mc) * DAY_SECONDS - fixedCost({ market: m, size: 1 });
  return daily / def.openCost;
}
const PROMISE: Record<MarketId, number> = Object.fromEntries(MARKET_IDS.map((m) => [m, promise(m)])) as Record<MarketId, number>;

function rivalsHere(s: CityState, shop: Shop): Shop[] {
  const d = shopDistrict(s, shop);
  return s.shops.filter((x) => x.market === shop.market && x.owner !== shop.owner && shopDistrict(s, x) === d);
}

/** The price this personality wants for one of its shops. */
export function botPrice(s: CityState, shop: Shop, bot: BotId): number {
  const def = MARKETS[shop.market];
  const pm = monopolyPrice(shop.market);
  const rivals = rivalsHere(s, shop);
  const lowest = rivals.length ? Math.min(...rivals.map((x) => effectivePrice(s, x))) : null;
  const floor = centsUp(unitCost(shop));
  let p: number;
  switch (bot) {
    case 'undercutter':
      p = lowest === null ? pm : Math.max(floor, lowest - 0.5);
      break;
    case 'monopolist':
      p = lowest === null ? pm : Math.max(floor, lowest);
      break;
    case 'colluder':
      p = pm;
      break;
    case 'balanced':
    default:
      p = (def.mc + pm) / 2;
      break;
  }
  const cap = capFor(s, shopDistrict(s, shop), shop.market);
  if (cap) p = Math.min(p, cap.price);
  return cents(Math.min(2 * def.pmax, Math.max(0, p)));
}

/** Cash a bot can spend: what it holds less what tonight's settlement will take for today. */
const freeCash = (s: CityState, me: number) => s.companies[me].cash - accruedCosts(s, me);

/** Whether this personality signs a proposed price agreement. */
function accepts(s: CityState, me: number, bot: BotId, p: Proposal): boolean {
  if (bot !== 'colluder' && bot !== 'monopolist') return false;
  const mine = s.shops.filter((sh) => sh.owner === me && sh.market === p.market);
  if (!mine.length) return false;
  if (agreementFor(s, me, p.market) || agreementFor(s, p.from, p.market)) return false;
  if (s.companies[p.from]?.out !== false) return false;
  // One agreement at a time: every extra one is another chance for the regulator to fine it.
  if (s.agreements.some((a) => a.members.includes(me))) return false;
  const lowest = Math.min(...mine.map((sh) => effectivePrice(s, sh)));
  // The colluder signs at or above its own price. The monopolist signs only at the monopoly price or
  // better, and only when a rival has dragged it into a price fight.
  if (bot === 'colluder') return p.price >= lowest - 1e-9;
  return p.price >= monopolyPrice(p.market) - 1e-9 && lowest < monopolyPrice(p.market) - 0.5;
}

/** Where a bot would open next: a district market nobody serves, else the one with the fewest rivals. */
function chooseOpening(s: CityState, me: number): Command | null {
  const cash = freeCash(s, me);
  const mine = s.shops.filter((sh) => sh.owner === me).length;
  const players = s.companies.filter((x) => !x.out).length;
  // A fair share of the plots, reached a little more each day.
  if (mine >= Math.min(Math.floor(s.plots.length / Math.max(1, players)), 2 + s.day)) return null;
  let best: { key: number[]; cmd: Command } | null = null;
  for (let d = 0; d < 4; d++) {
    const free = s.plots.find((p) => p.district === d && !s.shops.some((sh) => sh.plot === p.index));
    if (!free) continue;
    for (const m of MARKET_IDS) {
      if (cash <= OPEN_RESERVE * MARKETS[m].openCost) continue;
      let total = 0;
      let rivals = 0;
      let own = 0;
      for (const sh of s.shops) {
        if (sh.market !== m || shopDistrict(s, sh) !== d) continue;
        total++;
        if (sh.owner === me) own++;
        else rivals++;
      }
      if (own >= MAX_STACK) continue;
      const cmd: Command = { type: 'OPEN', company: me, plot: free.index, market: m, size: 1 };
      if (checkCommand(s, cmd) !== null) continue;
      const key = [total > 0 ? 1 : 0, rivals, own, -PROMISE[m], d];
      if (!best || lexLess(key, best.key)) best = { key, cmd };
    }
  }
  return best?.cmd ?? null;
}

function lexLess(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** A shop that has sold at nearly its capacity all day gets bigger. */
function chooseUpgrade(s: CityState, me: number): Command | null {
  if (s.phase !== 'trading' || s.phaseTicks < 10 * TICKS_PER_SEC) return null;
  const seconds = s.phaseTicks / TICKS_PER_SEC;
  const cash = freeCash(s, me);
  for (const sh of s.shops) {
    if (sh.owner !== me || sh.size >= 3) continue;
    if (cash <= 2 * MARKETS[sh.market].openCost) continue;
    if (sh.salesToday < 0.9 * SIZES[sh.size].cap * seconds) continue;
    const cmd: Command = { type: 'SIZE', company: me, shop: sh.id, size: (sh.size + 1) as ShopSize };
    if (checkCommand(s, cmd) === null) return cmd;
  }
  return null;
}

/** The monopolist guards the markets it has to itself with permits, and its pharmacies with the patent. */
function chooseDefence(s: CityState, me: number): Command | null {
  const cash = freeCash(s, me);
  if (!s.patent && cash > 3 * PATENT_COST && s.shops.some((sh) => sh.owner === me && sh.market === 'pharmacy')) return { type: 'PATENT', company: me };
  let best: { score: number; cmd: Command } | null = null;
  for (const sh of s.shops) {
    if (sh.owner !== me) continue;
    const d = shopDistrict(s, sh);
    if (permitFor(s, d, sh.market) || rivalsHere(s, sh).length) continue;
    if (cash <= 3 * MARKETS[sh.market].openCost * PERMIT_COST_MULT) continue;
    const cmd: Command = { type: 'PERMIT', company: me, district: d, market: sh.market };
    if (checkCommand(s, cmd) !== null) continue;
    if (!best || PROMISE[sh.market] > best.score) best = { score: PROMISE[sh.market], cmd };
  }
  return best?.cmd ?? null;
}

/** The colluder offers the monopoly price to a rival it shares a market with, one deal at a time. */
function chooseOffer(s: CityState, me: number, skip: Set<MarketId>): Command | null {
  if (skip.size || s.agreements.some((a) => a.members.includes(me)) || s.proposals.some((p) => p.from === me)) return null;
  for (const m of MARKET_IDS) {
    if (skip.has(m) || agreementFor(s, me, m)) continue;
    if (!s.shops.some((sh) => sh.owner === me && sh.market === m)) continue;
    for (const rival of s.companies) {
      if (rival.id === me || rival.out) continue;
      if (!s.shops.some((sh) => sh.owner === rival.id && sh.market === m)) continue;
      const cmd: Command = { type: 'PROPOSE', company: me, to: rival.id, market: m, price: cents(monopolyPrice(m)) };
      if (checkCommand(s, cmd) === null) return cmd;
    }
  }
  return null;
}

/** What a bot company does this turn. Empty for people, for companies that are out, and after the game. */
export function botCommands(state: CityState, company: number): Command[] {
  const me = state.companies[company];
  if (!me || me.out || !me.bot || state.phase === 'over') return [];
  const bot = me.bot;
  const out: Command[] = [];

  // Answer offers first. Signing one locks that market, and clears the other offers in it.
  const signed = new Set<MarketId>();
  for (const p of state.proposals) {
    if (p.to !== company || signed.has(p.market)) continue;
    const yes = accepts(state, company, bot, p);
    if (yes) signed.add(p.market);
    out.push({ type: 'RESPOND', company, proposal: p.id, accept: yes });
  }

  for (const sh of state.shops) {
    if (sh.owner !== company || signed.has(sh.market) || agreementFor(state, company, sh.market)) continue;
    const price = botPrice(state, sh, bot);
    if (Math.abs(price - sh.price) > 0.005) out.push({ type: 'PRICE', company, shop: sh.id, price });
  }

  // At most one purchase a turn.
  const buy = chooseOpening(state, company) ?? chooseUpgrade(state, company) ?? (bot === 'monopolist' ? chooseDefence(state, company) : null);
  if (buy) out.push(buy);

  if (bot === 'colluder') {
    const offer = chooseOffer(state, company, signed);
    if (offer) out.push(offer);
  }
  return out;
}
