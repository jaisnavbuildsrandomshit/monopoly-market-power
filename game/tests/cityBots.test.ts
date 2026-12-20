import { describe, expect, it } from 'vitest';
import { BOT_EVERY, botCommands } from '../src/city/sim/bots';
import { BOT_IDS, BOTS, MARKETS } from '../src/city/sim/config';
import { apply, createCity, effectivePrice, monopolyPrice, shopDistrict, step } from '../src/city/sim/sim';
import type { BotId, CityState, Command, MarketId } from '../src/city/sim/types';

function city(seats: (BotId | null)[], seed = 5): CityState {
  return createCity({ companies: seats.map((bot, k) => ({ name: bot ? BOTS[bot].name : `Person ${k + 1}`, color: '#ffffff', bot })), seed });
}

function ok(s: CityState, cmd: Command): CityState {
  const r = apply(s, cmd);
  if (r.error) throw new Error(`${cmd.type} refused: ${r.error}`);
  return r.state;
}

/** Let every bot act once, as the store does every BOT_EVERY ticks. */
function botsAct(s: CityState, log?: { refused: string[]; kinds: Set<string> }): CityState {
  let state = s;
  for (const c of state.companies) {
    if (c.out || !c.bot) continue;
    for (const cmd of botCommands(state, c.id)) {
      log?.kinds.add(cmd.type);
      const r = apply(state, cmd);
      if (r.error) log?.refused.push(`${c.bot} ${cmd.type}: ${r.error}`);
      else state = r.state;
    }
  }
  return state;
}

const priceCmd = (cmds: Command[], shop: number) => cmds.find((c): c is Extract<Command, { type: 'PRICE' }> => c.type === 'PRICE' && c.shop === shop);

describe('bots', () => {
  it('a four-bot game runs 12 days to a winner with every price in [0, 2 x pmax] and no NaN cash', () => {
    let s = city([...BOT_IDS], 11);
    const log = { refused: [] as string[], kinds: new Set<string>() };
    let badPrice = 0;
    let badCash = 0;
    let mostShops = 0;
    for (let t = 0; t < 20000 && s.phase !== 'over'; t++) {
      s = step(s, 1).state;
      if (s.tick % BOT_EVERY === 0) s = botsAct(s, log);
      for (const sh of s.shops) {
        const max = 2 * MARKETS[sh.market].pmax;
        const eff = effectivePrice(s, sh);
        if (!(sh.price >= 0 && sh.price <= max && eff >= 0 && eff <= max)) badPrice++;
      }
      for (const a of s.agreements) if (!(a.price >= 0 && a.price <= 2 * MARKETS[a.market].pmax)) badPrice++;
      for (const c of s.companies) if (!Number.isFinite(c.cash)) badCash++;
      mostShops = Math.max(mostShops, s.shops.length);
    }
    expect(s.phase).toBe('over');
    expect(s.day).toBe(12);
    expect(s.history).toHaveLength(12);
    expect(s.winner).not.toBeNull();
    expect(s.companies[s.winner!].out).toBe(false);
    expect(badPrice).toBe(0);
    expect(badCash).toBe(0);
    for (const h of s.history) for (const v of [...h.profit, ...h.worth]) expect(Number.isFinite(v)).toBe(true);
    // The bots really played: they opened shops, priced them, and dealt with each other.
    expect(mostShops).toBeGreaterThan(8);
    for (const kind of ['OPEN', 'PRICE', 'PROPOSE', 'RESPOND']) expect(log.kinds.has(kind)).toBe(true);
    // And never sent a command the rules refuse.
    expect(log.refused).toEqual([]);
  });

  it('open in markets nobody serves yet, spread across the city, at a steady pace', () => {
    let s = city(['undercutter', 'monopolist', 'balanced']);
    s = botsAct(step(s, BOT_EVERY).state);
    expect(s.shops).toHaveLength(3);
    const spots = new Set(s.shops.map((sh) => `${shopDistrict(s, sh)}:${sh.market}`));
    expect(spots.size).toBe(3);
    expect(new Set(s.shops.map((sh) => sh.owner))).toEqual(new Set([0, 1, 2]));
    // Day 1 allows each bot three shops, so the city is not bought up before people can act.
    for (let k = 0; k < 10; k++) s = botsAct(step(s, BOT_EVERY).state);
    for (const c of s.companies) expect(s.shops.filter((sh) => sh.owner === c.id).length).toBeLessThanOrEqual(3);
  });

  it('each personality prices its own way', () => {
    const priceWith = (bot: BotId, rival: number | null): number => {
      let s = ok(city([bot, null]), { type: 'OPEN', company: 0, plot: 0, market: 'coffee', size: 1 });
      if (rival !== null) {
        s = ok(s, { type: 'OPEN', company: 1, plot: 1, market: 'coffee', size: 1 });
        s = ok(s, { type: 'PRICE', company: 1, shop: s.shops[1].id, price: rival });
      }
      const cmd = priceCmd(botCommands(s, 0), s.shops[0].id);
      return cmd ? cmd.price : s.shops[0].price;
    };
    const pm = monopolyPrice('coffee');
    expect(priceWith('undercutter', 4)).toBe(3.5);
    expect(priceWith('undercutter', null)).toBe(pm);
    // Never below its own unit cost.
    expect(priceWith('undercutter', 1.6)).toBe(MARKETS.coffee.mc);
    expect(priceWith('monopolist', null)).toBe(pm);
    expect(priceWith('monopolist', 4)).toBe(4);
    expect(priceWith('colluder', 4)).toBe(pm);
    expect(priceWith('balanced', 4)).toBeCloseTo((MARKETS.coffee.mc + pm) / 2, 2);
    expect(priceWith('balanced', null)).toBeCloseTo((MARKETS.coffee.mc + pm) / 2, 2);
  });

  it('prices that need no change send no command', () => {
    let s = ok(city(['monopolist', null]), { type: 'OPEN', company: 0, plot: 0, market: 'coffee', size: 1 });
    s = botsAct(s);
    expect(priceCmd(botCommands(s, 0), s.shops[0].id)).toBeUndefined();
  });

  it('the colluder offers deals to rivals in shared markets and keeps to its price; others refuse', () => {
    let s = ok(city(['colluder', null]), { type: 'OPEN', company: 0, plot: 0, market: 'coffee', size: 1 });
    s = ok(s, { type: 'OPEN', company: 1, plot: 9, market: 'coffee', size: 1 });
    const offer = botCommands(s, 0).find((c) => c.type === 'PROPOSE');
    expect(offer).toEqual({ type: 'PROPOSE', company: 0, to: 1, market: 'coffee', price: monopolyPrice('coffee') });
    s = ok(s, offer!);
    s = ok(s, { type: 'RESPOND', company: 1, proposal: s.proposals[0].id, accept: false });
    // Turned down: it does not pester the same rival again that day.
    expect(botCommands(s, 0).some((c) => c.type === 'PROPOSE')).toBe(false);

    /** A person proposes to the bot; `fight` puts the person's shop next door at a low price first. */
    const answer = (bot: BotId, market: MarketId, price: number, fight = false): boolean | undefined => {
      let t = ok(city([bot, null]), { type: 'OPEN', company: 0, plot: 0, market, size: 1 });
      t = ok(t, { type: 'OPEN', company: 1, plot: fight ? 1 : 9, market, size: 1 });
      if (fight) t = ok(t, { type: 'PRICE', company: 1, shop: t.shops[1].id, price: 3 });
      t = botsAct(t); // settle its own price first
      t = ok(t, { type: 'PROPOSE', company: 1, to: 0, market, price });
      const r = botCommands(t, 0).find((c): c is Extract<Command, { type: 'RESPOND' }> => c.type === 'RESPOND');
      return r?.accept;
    };
    const pm = monopolyPrice('coffee');
    expect(answer('colluder', 'coffee', pm + 0.5)).toBe(true);
    expect(answer('colluder', 'coffee', pm)).toBe(true);
    expect(answer('colluder', 'coffee', pm - 1)).toBe(false);
    // The monopolist only signs at the monopoly price, and only when a rival has it in a price fight.
    expect(answer('monopolist', 'coffee', pm, true)).toBe(true);
    expect(answer('monopolist', 'coffee', pm - 1, true)).toBe(false);
    expect(answer('monopolist', 'coffee', pm)).toBe(false);
    expect(answer('undercutter', 'coffee', pm + 1)).toBe(false);
    expect(answer('undercutter', 'coffee', pm + 1, true)).toBe(false);
    expect(answer('balanced', 'coffee', pm + 1)).toBe(false);
  });

  it('the colluder keeps one deal at a time, and bots spend only cash that tonight will not claim', () => {
    // Shares two markets with a person: it offers one deal, not two.
    let s = ok(city(['colluder', null]), { type: 'OPEN', company: 0, plot: 0, market: 'coffee', size: 1 });
    s = ok(s, { type: 'OPEN', company: 0, plot: 1, market: 'food', size: 1 });
    s = ok(s, { type: 'OPEN', company: 1, plot: 9, market: 'coffee', size: 1 });
    s = ok(s, { type: 'OPEN', company: 1, plot: 10, market: 'food', size: 1 });
    s = botsAct(s);
    expect(s.proposals).toHaveLength(1);
    s = ok(s, { type: 'RESPOND', company: 1, proposal: s.proposals[0].id, accept: true });
    expect(botCommands(s, 0).some((c) => c.type === 'PROPOSE')).toBe(false);
    // Cash that tonight's costs will claim is not spent: a bot that looks rich but owes most of it stays put.
    let t = city(['balanced', null]);
    t = structuredClone(t);
    t.companies[0].cash = 1000;
    t = ok(t, { type: 'OPEN', company: 0, plot: 0, market: 'coffee', size: 1 });
    t = structuredClone(t);
    t.shops[0].salesToday = 400; // 400 sales at a unit cost of 1.5 owe 600 tonight
    expect(botCommands(t, 0).some((c) => c.type === 'OPEN')).toBe(false);
  });

  it('people and companies that are out get no bot commands, and nothing happens after the game', () => {
    const s = city(['balanced', null]);
    expect(botCommands(s, 1)).toEqual([]);
    const out = structuredClone(s);
    out.companies[0].out = true;
    expect(botCommands(out, 0)).toEqual([]);
    const over = structuredClone(s);
    over.phase = 'over';
    expect(botCommands(over, 0)).toEqual([]);
  });
});
