import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { GROUPS, SPACES } from '../src/engine/board';
import { applyAction, canBuild, canMortgage, canSell, createGame, netWorth, plantCostFor, plantRefund, rentFor } from '../src/engine/engine';
import { COLLECTION_MULT, FROZEN_SHARE, LEVY, prototypeCost, PROTOTYPE_DISCOUNT, rechargeOf, skillBlock, SKILL_FIRST_ROUND, SKILLS, SLEIGHT_CASH } from '../src/engine/skills';
import { HAND_MAX, handOf, takeoverTargets } from '../src/engine/tricks';
import type { Action, GameConfig, GameEvent, GameState, TokenKind } from '../src/engine/types';
import { PEER_PREFIX, seatMayAct } from '../src/net/protocol';
import { loadGame, SAVE_KEY, type StorageLike } from '../src/store/persist';
import { playBotGame, TOKENS } from './botgame';
import { act, edit, kinds, own, seat } from './helpers';

/** Seat i gets tokens[i]; player 0 is up, and everybody's skill is ready. */
function table(tokens: TokenKind[], extra: Partial<GameConfig> = {}, dice: [number, number][] = []): GameState {
  const s = createGame({ seats: tokens.map((token, i) => ({ ...seat(`P${i}`), token })), seed: 7, maxRounds: 25, perks: true, dice, ...extra });
  return edit(s, (x) => {
    x.round = SKILL_FIRST_ROUND;
  });
}
const tricky = (tokens: TokenKind[]) => table(tokens, { deal: true, dynamic: true });
/** Nobody owns anything. */
const empty = (s: GameState) =>
  edit(s, (x) => {
    for (const i of Object.keys(x.props)) x.props[+i] = { owner: null, level: 0, mortgaged: false };
  });
const use = (s: GameState, a: Omit<Extract<Action, { type: 'SKILL' }>, 'type'> = {}) => act(s, { type: 'SKILL', ...a });
const skillEvent = (events: GameEvent[]) => events.find((e) => e.t === 'skill') as Extract<GameEvent, { t: 'skill' }>;
const payOf = (events: GameEvent[]) => events.find((e) => e.t === 'pay') as Extract<GameEvent, { t: 'pay' }>;
/** Hand the turn on from the current player. */
const endTurn = (s: GameState) =>
  act(
    edit(s, (x) => {
      x.phase = 'postRoll';
      x.pending = null;
      x.extraRoll = false;
    }),
    { type: 'END_TURN' },
  ).state;

const [A, B, C] = GROUPS.street.members.length >= 3 ? GROUPS.street.members : GROUPS.coffee.members;
const GROUP = SPACES[A].group!;
/** Farmers Market: rent 10 at cost, landed on by a 6 and 6 from the start. */
const MARKET = 12;

describe('signature skills: the rules they share', () => {
  it('exist only with perks', () => {
    const plain = createGame({ seats: TOKENS.slice(0, 3).map((token, i) => ({ ...seat(`P${i}`), token })), seed: 7 });
    expect(plain.skills).toBeUndefined();
    const s = edit(plain, (x) => {
      x.round = 5;
      x.phase = 'postRoll';
    });
    expect(skillBlock(s, 0)).toBeTruthy();
    expect(applyAction(s, { type: 'SKILL' }).error).toBeTruthy();
  });

  it('have one short plain line each', () => {
    for (const t of TOKENS) {
      expect(SKILLS[t].token).toBe(t);
      expect(SKILLS[t].text.length).toBeLessThan(90);
    }
  });

  it('start in round 2 and then recharge', () => {
    const start = edit(table(['crown', 'bars']), (x) => {
      x.round = 1;
    });
    expect(start.skills).toEqual({ ready: [SKILL_FIRST_ROUND, SKILL_FIRST_ROUND], active: [] });
    expect(skillBlock(start, 0)).toBe('Recharging: ready in 1 round.');
    const s = table(['crown', 'bars']);
    const used = use(s).state;
    expect(used.skills!.ready[0]).toBe(s.round + SKILLS.crown.calm);
    expect(skillBlock(used, 0)).toBe(`Recharging: ready in ${SKILLS.crown.calm} rounds.`);
    const later = edit(used, (x) => {
      x.round = used.skills!.ready[0];
    });
    expect(skillBlock(later, 0)).toBeNull();
  });

  it('recharge after these many rounds, at a fast table and at a calm one', () => {
    expect(Object.fromEntries(TOKENS.map((t) => [t, [SKILLS[t].recharge, SKILLS[t].calm]]))).toEqual({ rocket: [3, 4], diamond: [4, 3], bars: [4, 2], gear: [3, 6], piggy: [2, 1], crown: [3, 6] });
  });

  it('recharge by their own count at a calm table: one without both table events and the opening deal', () => {
    /** Rounds Vik and Odile wait after their skill at a table set up like this. */
    const waits = (extra: Partial<GameConfig>) =>
      (['gear', 'piggy'] as const).map((token) => {
        const s = edit(empty(table([token, 'bars'], extra)), (x) => {
          x.props[A] = { owner: 0, level: 0, mortgaged: false };
          x.props[MARKET] = { owner: 1, level: 0, mortgaged: false };
        });
        const used = use(s, token === 'gear' ? { space: A } : { player: 1 }).state;
        expect(used.skills!.ready[0]).toBe(s.round + rechargeOf(s, 0));
        return used.skills!.ready[0] - s.round;
      });
    expect(waits({ dynamic: true, deal: true })).toEqual([3, 2]);
    for (const calm of [{}, { dynamic: true }, { deal: true }]) expect(waits(calm)).toEqual([6, 1]);
  });

  it('are for your own turn, with nothing to decide, out of court and still in the game', () => {
    const s = table(['crown', 'crown']);
    expect(skillBlock(s, 1)).toBe('Use your skill on your own turn.');
    expect(skillBlock(edit(s, (x) => { x.phase = 'buy'; x.pending = { kind: 'buy', space: MARKET }; }), 0)).toBeTruthy();
    expect(skillBlock(edit(s, (x) => { x.players[0].inCourt = true; }), 0)).toBe('Not while you are in court.');
    expect(skillBlock(edit(s, (x) => { x.players[0].bankrupt = true; }), 0)).toBeTruthy();
    expect(skillBlock(edit(s, (x) => { x.phase = 'postRoll'; }), 0)).toBeNull();
    expect(seatMayAct(s, 1, { type: 'SKILL' })).toBe(false);
    expect(seatMayAct(s, 0, { type: 'SKILL', player: 1 })).toBe(true);
    expect(PEER_PREFIX).toBe('market-power-econ4-');
  });

  it('do not use up the trick of the turn, and a lawyer does not stop them', () => {
    let s = empty(tricky(['diamond', 'rocket']));
    s = edit(s, (x) => { x.tricks!.hands = [['lunch'], ['lawyer']]; });
    const r = use(s, { player: 1 });
    expect(skillEvent(r.events).trick).toBe('lawyer');
    expect(applyAction(r.state, { type: 'TRICK', trick: 'lunch' }).error).toBeUndefined();
  });

  it('leave the dice and decks as they were until somebody uses one', () => {
    const make = (perks: boolean) => createGame({ seats: TOKENS.slice(0, 3).map((token, i) => ({ ...seat(`P${i}`), token })), seed: 99, perks, deal: true, dynamic: true });
    const a = make(true);
    const b = make(false);
    expect(a.rng).toBe(b.rng);
    expect(a.decks).toEqual(b.decks);
    expect(a.tricks).toEqual(b.tricks);
    const s = use(table(['crown', 'bars'])).state;
    expect(s.rng).toBe(table(['crown', 'bars']).rng);
  });
});

describe('Second flight', () => {
  it('rolls and moves once more, only after the roll', () => {
    const s = empty(table(['rocket', 'bars'], {}, [[6, 6], [1, 2]]));
    expect(skillBlock(s, 0)).toBe('Roll first, then fly again.');
    let t = act(s, { type: 'ROLL' }).state;
    // Doubles still owe a roll: the phase is preRoll, so not yet.
    expect(skillBlock(t, 0)).toBeTruthy();
    t = act(t, { type: 'DECLINE' }).state;
    t = edit(t, (x) => { x.phase = 'postRoll'; x.pending = null; x.doublesInRow = 2; });
    const r = use(t);
    expect(r.state.phase).toBe('preRoll');
    expect(r.state.doublesInRow).toBe(0);
    expect(r.state.extraRoll).toBe(false);
    expect(r.state.turn).toBe(t.turn);
    const again = act(r.state, { type: 'ROLL' });
    expect(again.state.players[0].pos).toBe(t.players[0].pos + 3);
  });

  it('lands rent-free for the rest of the turn, without using up a free lunch', () => {
    const s = edit(empty(table(['rocket', 'bars'], {}, [[6, 6]])), (x) => {
      x.props[MARKET] = { owner: 1, level: 2, mortgaged: false };
      x.tricks = { rng: 1, hands: [[], []], covered: [true, false], playedTurn: 0 };
      x.phase = 'postRoll';
    });
    const flying = use(s).state;
    const r = act(flying, { type: 'ROLL' });
    expect(r.events.find((e) => e.t === 'lunch')).toMatchObject({ player: 0, space: MARKET, saved: rentFor(s, MARKET, 12, 0), flight: true });
    expect(kinds(r.events)).not.toContain('pay');
    expect(r.state.tricks!.covered[0]).toBe(true);
    // Next time round she pays like everybody else.
    expect(endTurn(endTurn(r.state)).skills!.active).toEqual([]);
  });

  it('is grounded in court', () => {
    const s = edit(table(['rocket', 'bars']), (x) => { x.phase = 'postRoll'; x.players[0].inCourt = true; });
    expect(skillBlock(s, 0)).toBe('Not while you are in court.');
  });
});

describe('Sleight of hand', () => {
  const base = () => edit(empty(tricky(['diamond', 'rocket', 'bars'])), (x) => { x.tricks!.hands = [['lunch'], ['jet', 'audit'], []]; });

  it('lifts a random card with the tricks’ own chance, and the target remembers', () => {
    const s = base();
    const r = use(s, { player: 1 });
    const e = skillEvent(r.events);
    expect(['jet', 'audit']).toContain(e.trick);
    expect(handOf(r.state, 0)).toEqual(['lunch', e.trick]);
    expect(handOf(r.state, 1)).toHaveLength(1);
    expect(r.state.rng).toBe(s.rng);
    expect(r.state.tricks!.rng).not.toBe(s.tricks!.rng);
    expect(r.state.players[1].memory['snub:0']).toBe(String(s.round + 2));
    expect(kinds(r.events)).not.toContain('pay');
  });

  it('takes cash from a rival without cards', () => {
    const r = use(base(), { player: 2 });
    expect(skillEvent(r.events)).toMatchObject({ amount: SLEIGHT_CASH, target: 2 });
    expect(kinds(r.events)).toEqual(['skill', 'pay']);
    expect(r.state.players[2].cash).toBe(base().players[2].cash - SLEIGHT_CASH);
  });

  it('takes cash when her own hand is full, and only what there is', () => {
    let s = edit(base(), (x) => {
      x.tricks!.hands[0] = Array(HAND_MAX).fill('lunch');
      x.players[1].cash = 20;
    });
    const r = use(s, { player: 1 });
    expect(skillEvent(r.events).amount).toBe(20);
    expect(r.state.players[1].cash).toBe(0);
    expect(handOf(r.state, 1)).toHaveLength(2);
    s = edit(s, (x) => { x.players[1].cash = 0; });
    expect(applyAction(s, { type: 'SKILL', player: 1 }).error).toBeTruthy();
  });

  it('takes cash at a table without tricks, and needs somebody to aim at', () => {
    const s = table(['diamond', 'rocket']);
    expect(skillEvent(use(s, { player: 1 }).events).amount).toBe(SLEIGHT_CASH);
    expect(applyAction(s, { type: 'SKILL' }).error).toBeTruthy();
    expect(applyAction(s, { type: 'SKILL', player: 0 }).error).toBeTruthy();
    expect(skillBlock(edit(s, (x) => { x.players[1].cash = 0; }), 0)).toBeTruthy();
  });
});

describe('Collection day', () => {
  /** Player 0 is Brick with Farmers Market at plant level 2 (rent 90, 99 with his perk). */
  const base = (dice: [number, number][] = [[6, 6]]) =>
    edit(empty(table(['bars', 'rocket'], {}, dice)), (x) => { x.props[MARKET] = { owner: 0, level: 2, mortgaged: false }; });

  it('multiplies his rents until his next turn starts, and says so', () => {
    const s = base();
    const before = rentFor(s, MARKET, 7, 1);
    const on = use(s).state;
    expect(rentFor(on, MARKET, 7, 1)).toBe(Math.round(90 * 1.1 * COLLECTION_MULT));
    const theirs = endTurn(on);
    expect(theirs.skills!.active).toHaveLength(1);
    const r = act(theirs, { type: 'ROLL' });
    expect(payOf(r.events)).toMatchObject({ to: 0, amount: Math.round(90 * 1.1 * COLLECTION_MULT), reason: 'Rent at Farmers Market (muscle, collection day)' });
    // Still on at the very end of the rival's turn, gone as his own begins.
    const rival = edit(r.state, (x) => { x.phase = 'postRoll'; x.pending = null; x.extraRoll = false; });
    expect(rentFor(rival, MARKET, 7, 1)).toBeGreaterThan(before);
    const mine = act(rival, { type: 'END_TURN' }).state;
    expect(mine.current).toBe(0);
    expect(mine.skills!.active).toEqual([]);
    expect(rentFor(mine, MARKET, 7, 1)).toBe(before);
  });

  it('is still capped by a price freeze and still doubled in the last round', () => {
    const on = use(edit(base(), (x) => { x.dynamic = true; })).state;
    const plain = rentFor(on, MARKET, 7, 1);
    const finale = edit(on, (x) => { x.round = x.maxRounds!; });
    expect(rentFor(finale, MARKET, 7, 1)).toBe(plain * 2);
    const frozen = edit(on, (x) => { x.wheel = { round: x.round, slot: 0, event: 'freeze', group: null }; });
    expect(rentFor(frozen, MARKET, 7, 1)).toBeLessThan(plain);
  });

  it('ends when he goes bankrupt', () => {
    const on = use(base()).state;
    const broke = edit(on, (x) => { x.phase = 'debt'; x.pending = { kind: 'debt', amount: 9999, to: 'bank', reason: 'test' }; });
    const three = edit(broke, (x) => { x.players.push({ ...x.players[1], id: 2 }); x.skills!.ready.push(2); });
    expect(act(three, { type: 'BANKRUPT' }).state.skills!.active).toEqual([]);
  });
});

describe('Frozen assets', () => {
  /** Player 0 is Odile; player 1 owns Farmers Market; player 2 will walk onto it. */
  const base = (dice: [number, number][] = [[6, 6]]) =>
    edit(empty(table(['piggy', 'rocket', 'diamond'], {}, dice)), (x) => { x.props[MARKET] = { owner: 1, level: 2, mortgaged: false }; });
  const atThird = (s: GameState) => endTurn(edit(endTurn(s), (x) => { x.players[1].pos = 1; }));

  it('takes half of every rent the frozen rival collects, statistics included', () => {
    const on = use(base(), { player: 1 }).state;
    expect(on.players[1].memory['snub:0']).toBe(String(on.round + 2));
    const s = atThird(on);
    const r = act(s, { type: 'ROLL' });
    const half = Math.floor(72 * FROZEN_SHARE);
    const pays = r.events.filter((e) => e.t === 'pay');
    expect(pays[0]).toMatchObject({ from: 2, to: 1, amount: 72, reason: 'Rent at Farmers Market (charm)' });
    expect(pays[1]).toMatchObject({ from: 1, to: 0, amount: half });
    expect(r.state.players[0].stats.rentEarned).toBe(half);
    expect(r.state.players[1].stats.rentEarned).toBe(72 - half);
    expect(r.state.players[1].cash).toBe(s.players[1].cash + 72 - half);
    // The visitor pays what they always pay.
    expect(r.state.players[2].cash).toBe(s.players[2].cash - 72);
  });

  it('gives Odile half back when she lands there herself', () => {
    const on = use(base(), { player: 1 }).state;
    const r = act(on, { type: 'ROLL' });
    expect(r.state.players[0].cash).toBe(on.players[0].cash - 90 + Math.floor(90 * FROZEN_SHARE));
  });

  it('takes her half once a visitor who could not pay has raised the money', () => {
    const s = edit(atThird(use(base(), { player: 1 }).state), (x) => { x.players[2].cash = 5; });
    const r = act(s, { type: 'ROLL' });
    expect(r.state.pending).toMatchObject({ kind: 'debt', to: 1, amount: 72 });
    const paid = act(edit(r.state, (x) => { x.players[2].cash = 500; }), { type: 'PAY_DEBT' });
    expect(paid.events.filter((e) => e.t === 'pay').map((e) => (e.t === 'pay' ? [e.from, e.to] : null))).toEqual([[2, 1], [1, 0]]);
  });

  it('still lets a free lunch be used up first', () => {
    const s = edit(atThird(use(base(), { player: 1 }).state), (x) => { x.tricks = { rng: 1, hands: [[], [], []], covered: [false, false, true], playedTurn: 0 }; });
    const r = act(s, { type: 'ROLL' });
    expect(kinds(r.events)).toContain('lunch');
    expect(kinds(r.events)).not.toContain('pay');
  });

  it('ends at the start of her next turn, or when the target is gone', () => {
    const on = use(base(), { player: 1 }).state;
    const third = endTurn(endTurn(on));
    expect(third.current).toBe(2);
    expect(third.skills!.active).toHaveLength(1);
    expect(endTurn(third).skills!.active).toEqual([]);
    const debt = edit(endTurn(on), (x) => { x.phase = 'debt'; x.pending = { kind: 'debt', amount: 9999, to: 'bank', reason: 'test' }; });
    expect(act(debt, { type: 'BANKRUPT' }).state.skills!.active).toEqual([]);
  });

  it('needs a rival with a firm that earns', () => {
    const s = edit(base(), (x) => { x.props[MARKET].mortgaged = true; });
    expect(skillBlock(s, 0)).toBe('No rival has a firm that earns rent.');
    expect(applyAction(base(), { type: 'SKILL', player: 2 }).error).toBeTruthy();
  });
});

describe('Royal levy', () => {
  it('collects from every rival still in the game, or all they have', () => {
    const s = edit(table(['crown', 'bars', 'gear', 'piggy']), (x) => {
      x.players[1].cash = 20;
      x.players[2].bankrupt = true;
    });
    const r = use(s);
    expect(skillEvent(r.events).amount).toBe(20 + LEVY);
    expect(kinds(r.events)).toEqual(['skill', 'pay', 'pay']);
    expect(r.state.players[0].cash).toBe(s.players[0].cash + 20 + LEVY);
    expect(r.state.players[1].cash).toBe(0);
    expect(r.state.players[2].cash).toBe(s.players[2].cash);
    expect(r.state.players.every((p) => !Object.keys(p.memory).some((k) => k.startsWith('snub:')))).toBe(true);
    expect(skillBlock(edit(s, (x) => { x.players[1].cash = 0; x.players[3].cash = 0; }), 0)).toBeTruthy();
  });
});

describe('Prototype', () => {
  /** Vik owns one firm of an industry; a rival owns the rest. */
  const base = () => own(own(empty(table(['gear', 'rocket', 'bars'])), 0, A), 1, B, C);

  it('builds without the set at half of his price', () => {
    const s = base();
    expect(canBuild(s, 0, A)).toBeTruthy();
    const cost = Math.round(plantCostFor(s, 0, GROUP) * (1 - PROTOTYPE_DISCOUNT));
    expect(prototypeCost(s, 0, A)).toBe(cost);
    const rent = rentFor(s, A, 7, 1);
    const r = use(s, { space: A });
    expect(kinds(r.events).slice(0, 3)).toEqual(['skill', 'pay', 'build']);
    expect(r.state.props[A].level).toBe(1);
    expect(r.state.players[0].cash).toBe(s.players[0].cash - cost);
    expect(rentFor(r.state, A, 7, 1)).toBeGreaterThan(rent);
    expect(netWorth(r.state, 0)).toBeGreaterThan(netWorth(s, 0));
  });

  it('ignores the build-evenly rule, up to the top level, on your own open firms only', () => {
    const set = own(empty(table(['gear', 'rocket'])), 0, A, B, C);
    const one = use(set, { space: A }).state;
    const two = use(edit(one, (x) => { x.skills!.ready[0] = 0; }), { space: A }).state;
    expect(two.props[A].level).toBe(2);
    expect(canSell(two, 0, B)).toBeTruthy();
    expect(canSell(two, 0, A)).toBeNull();
    expect(canBuild(two, 0, A)).toBe('Build evenly across the group.');
    for (const bad of [
      edit(base(), (x) => { x.props[A].mortgaged = true; }),
      edit(base(), (x) => { x.props[A].level = 5; }),
    ]) expect(applyAction(bad, { type: 'SKILL', space: A }).error).toBeTruthy();
    expect(applyAction(base(), { type: 'SKILL', space: B }).error).toBeTruthy();
    expect(skillBlock(edit(base(), (x) => { x.players[0].cash = 1; }), 0)).toContain('A prototype costs');
    expect(skillBlock(empty(base()), 0)).toBeTruthy();
  });

  it('locks only Vik’s own firms in that industry', () => {
    const on = use(own(base(), 0, A), { space: A }).state;
    expect(canMortgage(on, 0, A)).toBe('Sell the plants in this group first.');
    // The rival can still borrow against, trade and lose their firms there.
    expect(canMortgage(on, 1, B)).toBeNull();
    const rivalTurn = endTurn(on);
    const trade = { from: 1, to: 2, give: { spaces: [B], cash: 0, legal: 0 }, get: { spaces: [], cash: 10, legal: 0 } };
    expect(applyAction(rivalTurn, { type: 'PROPOSE_TRADE', offer: trade }).error).toBeUndefined();
    const mine = { from: 0, to: 1, give: { spaces: [A], cash: 0, legal: 0 }, get: { spaces: [], cash: 10, legal: 0 } };
    expect(applyAction(on, { type: 'PROPOSE_TRADE', offer: mine }).error).toContain('Sell the plants');
    const taker = edit(on, (x) => { x.tricks = { rng: 1, hands: [[], [], []], covered: [false, false, false], playedTurn: 0 }; });
    expect(takeoverTargets(taker, 2)).toEqual(expect.arrayContaining([B, C]));
    expect(takeoverTargets(taker, 2)).not.toContain(A);
  });

  it('can always be sold to pay a debt', () => {
    const on = use(base(), { space: A }).state;
    const debt = edit(on, (x) => {
      x.players[0].cash = 0;
      x.phase = 'debt';
      x.pending = { kind: 'debt', amount: 20, to: 'bank', reason: 'test' };
    });
    expect(canSell(debt, 0, A)).toBeNull();
    const bot = botAction(edit(debt, (x) => { x.players[0].bot = 'ada'; }), 0);
    expect(bot).toEqual({ type: 'SELL', space: A });
    const sold = act(debt, { type: 'SELL', space: A }).state;
    expect(sold.players[0].cash).toBe(plantRefund(debt, 0, GROUP));
    expect(sold.props[A].level).toBe(0);
    expect(act(sold, { type: 'PAY_DEBT' }).state.pending).toBeNull();
  });
});

describe('signature skills: saves and computer players', () => {
  const storage = (raw: string): StorageLike => ({ getItem: (k) => (k === SAVE_KEY ? raw : null), setItem: () => {}, removeItem: () => {} });

  it('gives an old save with perks a skill that is ready next round', () => {
    const old = edit(table(['crown', 'bars']), (x) => { delete x.skills; x.round = 6; });
    expect(loadGame(storage(JSON.stringify(old)))!.skills).toEqual({ ready: [7, 7], active: [] });
    const plain = edit(old, (x) => { x.perks = false; });
    expect(loadGame(storage(JSON.stringify(plain)))!.skills).toBeUndefined();
  });

  it('are all used, always legally, and the same seed plays the same game', () => {
    const used = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      // playBotGame throws if a bot ever asks for something the engine turns down.
      const { state } = playBotGame(seed, ['ada', 'rex', 'penny', 'vera'], 25, seed % 2 === 0, true, undefined, true, true);
      for (const l of state.log) {
        if (l.text.includes('second flight')) used.add('flight');
        if (l.text.includes('lifts a trick card') || l.text.includes('pocket')) used.add('sleight');
        if (l.text.startsWith('Collection day')) used.add('collection');
        if (l.text.includes('prototype plant')) used.add('prototype');
        if (l.text.includes('freezes')) used.add('frozen');
        if (l.text.includes('royal levy')) used.add('levy');
      }
    }
    expect([...used].sort()).toEqual(['collection', 'flight', 'frozen', 'levy', 'prototype', 'sleight']);
    const run = () => playBotGame(5, ['ada', 'rex', 'otto', 'vera'], 25, false, true, undefined, true, true).state;
    expect(run()).toEqual(run());
  }, 120_000);
});
