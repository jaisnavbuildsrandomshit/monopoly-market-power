import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { BOARD_SIZE, GROUPS, SPACES } from '../src/engine/board';
import { createGame, netWorth, paydayFor, plantCostFor, plantRefund, rentFor } from '../src/engine/engine';
import type { GameEvent, GameState, PersonalityId, WheelId } from '../src/engine/types';
import { BOUNTY_MAX, FINALE_MULT, FREEZE_CAP, isFinale, priceOf, WHEEL_SLOTS, wheelNow } from '../src/engine/wheel';
import { playBotGame } from './botgame';
import { act, edit, kinds, newGame, own } from './helpers';

const STREET = GROUPS.street.members;
const LUXURY = GROUPS.luxury.members;

const table = (dice: [number, number][] = [], players = 3) => newGame(dice, { dynamic: true }, players);

/** A state with the given event counting right now. */
const withWheel = (s: GameState, event: WheelId, group: keyof typeof GROUPS | null = null) =>
  edit(s, (x) => {
    x.wheel = { round: x.round, slot: WHEEL_SLOTS.indexOf(event), event, group };
  });

/** The last player ends their turn, so a new round starts. */
function nextRound(s: GameState) {
  return act(edit(s, (x) => {
    x.current = x.players.length - 1;
    x.phase = 'postRoll';
    x.pending = null;
  }), { type: 'END_TURN' });
}

/** Seeds until the wheel lands on `event` at the next round start. */
function spinTo(base: GameState, event: WheelId) {
  for (let rng = 1; rng < 4000; rng++) {
    const r = nextRound(edit(base, (x) => void (x.rng = rng)));
    if (r.state.wheel?.event === event) return r;
  }
  throw new Error(`never landed on ${event}`);
}

const pays = (events: GameEvent[]) => events.filter((e) => e.t === 'pay') as Extract<GameEvent, { t: 'pay' }>[];

describe('the Market Wheel', () => {
  it('stays still when table events are off', () => {
    const r = nextRound(newGame());
    expect(kinds(r.events)).not.toContain('wheel');
    expect(r.state.wheel ?? null).toBe(null);
  });

  it('spins from round 2 and counts only during that round', () => {
    const r = nextRound(table());
    expect(r.state.wheel?.round).toBe(2);
    expect(wheelNow(r.state)).toBeTruthy();
    expect(wheelNow(edit(r.state, (x) => void (x.round = 3)))).toBe(null);
  });

  it('does not spin when the game is over', () => {
    const r = nextRound(edit(table(), (x) => void (x.maxRounds = 1)));
    expect(r.state.phase).toBe('gameOver');
    expect(kinds(r.events)).not.toContain('wheel');
  });

  it('orders wheel, its effects, bounty, then turn', () => {
    const base = edit(own(table(), 1, ...LUXURY), (x) => void (x.round = 2));
    const r = spinTo(base, 'stimulus');
    const order = kinds(r.events).filter((k) => k !== 'concept' && k !== 'heat');
    expect(order).toEqual(['wheel', 'pay', 'pay', 'pay', 'bounty', 'turn']);
  });

  it('never lands on the same event twice in a row', () => {
    let s = table();
    let last: WheelId | undefined;
    for (let k = 0; k < 60; k++) {
      s = nextRound(edit(s, (x) => void (x.maxRounds = null))).state;
      expect(s.wheel!.event).not.toBe(last);
      expect(WHEEL_SLOTS[s.wheel!.slot]).toBe(s.wheel!.event);
      last = s.wheel!.event;
    }
  });

  it('booms only an industry somebody owns a firm in', () => {
    let s = table();
    for (let k = 0; k < 60; k++) {
      s = nextRound(edit(s, (x) => void (x.maxRounds = null))).state;
      expect(s.wheel!.event).not.toBe('boom');
    }
    const r = spinTo(own(table(), 1, STREET[0]), 'boom');
    expect(r.state.wheel!.group).toBe('street');
  });

  it('boom doubles rents in the group only', () => {
    const s = own(table(), 1, STREET[0], LUXURY[0]);
    const boom = withWheel(s, 'boom', 'street');
    expect(rentFor(boom, STREET[0], 7)).toBe(2 * rentFor(s, STREET[0], 7));
    expect(rentFor(boom, LUXURY[0], 7)).toBe(rentFor(s, LUXURY[0], 7));
  });

  it('freeze caps the final rent', () => {
    const s = edit(own(table(), 1, ...LUXURY), (x) => {
      for (const i of LUXURY) x.props[i].level = 5;
    });
    expect(rentFor(s, LUXURY[0], 7)).toBeGreaterThan(FREEZE_CAP);
    expect(rentFor(withWheel(s, 'freeze'), LUXURY[0], 7)).toBe(FREEZE_CAP);
  });

  it('sale takes 30% off unowned firms, not net worth', () => {
    const i = LUXURY[0];
    const list = SPACES[i].price!;
    const s = withWheel(table(), 'sale');
    expect(priceOf(s, i)).toBe(Math.round(list * 0.7));
    expect(priceOf(own(s, 1, i), i)).toBe(list);
    const at = edit(s, (x) => {
      x.phase = 'buy';
      x.pending = { kind: 'buy', space: i };
    });
    const r = act(at, { type: 'BUY' });
    expect(r.state.players[0].cash).toBe(s.players[0].cash - Math.round(list * 0.7));
    expect(netWorth(r.state, 0)).toBe(netWorth(s, 0) + list - Math.round(list * 0.7));
  });

  it('subsidy halves plant costs, with no money from selling straight back', () => {
    const s = own(table(), 0, ...LUXURY);
    const cost = GROUPS.luxury.plantCost;
    const sub = withWheel(s, 'subsidy');
    expect(plantCostFor(sub, 0, 'luxury')).toBe(Math.round(cost * 0.5));
    let r = act(sub, { type: 'BUILD', space: LUXURY[0] });
    expect(r.state.players[0].cash).toBe(sub.players[0].cash - Math.round(cost * 0.5));
    r = act(r.state, { type: 'SELL', space: LUXURY[0] });
    expect(r.state.players[0].cash).toBe(sub.players[0].cash);
    const tinker = edit(sub, (x) => {
      x.perks = true;
      x.players[0].token = 'gear';
    });
    expect(plantCostFor(tinker, 0, 'luxury')).toBe(Math.round(Math.round(cost * 0.8) * 0.5));
    expect(plantRefund(tinker, 0, 'luxury')).toBe(plantCostFor(tinker, 0, 'luxury'));
  });

  it('bonus doubles the wage, the volatile one too', () => {
    const s = table([[3, 4]]);
    const bonus = withWheel(s, 'bonus');
    expect(paydayFor(bonus, 0).wage).toBe(400);
    expect(paydayFor(bonus, 0).net).toBe(paydayFor(s, 0).net + 200);
    const go = (start: GameState) => act(edit(start, (x) => void (x.players[0].pos = BOARD_SIZE - 2)), { type: 'ROLL' }).events.find((e) => e.t === 'payday') as Extract<GameEvent, { t: 'payday' }>;
    expect(go(bonus).wage).toBe(400);
    const jet = edit(bonus, (x) => void (x.perks = true));
    const plain = edit(s, (x) => void (x.perks = true));
    expect(go(jet).wage).toBe(2 * go(plain).wage);
    expect(go(jet).net).toBe(go(jet).wage);
  });

  it('stimulus pays every living player', () => {
    const base = edit(table(), (x) => void (x.players[1].bankrupt = true));
    const r = spinTo(base, 'stimulus');
    expect(r.state.players.map((p) => p.cash - base.players[p.id].cash)).toEqual([60, 0, 60]);
  });

  it('windfall tax moves cash from the richest to the others', () => {
    const base = edit(table([], 4), (x) => void (x.players[2].cash = 2005));
    const r = spinTo(base, 'windfall');
    // 10% of 2005 is capped at 150.
    expect(r.state.players.map((p) => p.cash - base.players[p.id].cash)).toEqual([50, 50, -150, 50]);
    const two = spinTo(table([], 2), 'windfall');
    expect(pays(two.events)).toEqual([]);
    const tie = spinTo(edit(table(), (x) => void x.players.forEach((p) => (p.cash = 995))), 'windfall');
    expect(tie.state.players.map((p) => p.cash)).toEqual([897, 1044, 1044]);
  });

  it('targets the lowest net worth, including ties, without taxing the fund', () => {
    const s = edit(table(), x => { x.players[1].cash += 500 });
    const r = spinTo(s, 'grant');
    expect(pays(r.events).filter(e => e.reason === 'Small-business grant').map(e => [e.to,e.amount])).toEqual([[0,100],[2,100]]);
    expect(r.state.fund).toBe(s.fund);
  });
});

describe('the bounty on the leader', () => {
  const leading = (round = 2) => edit(own(table(), 1, ...LUXURY), (x) => void (x.round = round));
  const bounties = (events: GameEvent[]) => events.filter((e) => e.t === 'bounty');

  it('is set on a clear leader from round 3', () => {
    expect(nextRound(leading(1)).state.bounty ?? null).toBe(null);
    const r = nextRound(leading());
    expect(r.state.bounty).toEqual({ player: 1, amount: 100 });
    expect(bounties(r.events)).toEqual([{ t: 'bounty', player: 1, amount: 100, claimedBy: null }]);
    const close = nextRound(edit(table(), (x) => {
      x.round = 2;
      x.players[1].cash = 1600;
    }));
    expect(close.state.bounty ?? null).toBe(null);
  });

  it('grows every round nobody collects it, up to the cap', () => {
    let s = nextRound(leading()).state;
    const seen: number[] = [];
    for (let k = 0; k < 8; k++) {
      const r = nextRound(edit(s, (x) => void (x.wheel = null)));
      for (const e of bounties(r.events)) {
        expect(e).toMatchObject({ player: 1, claimedBy: null, grown: true });
        seen.push((e as { amount: number }).amount);
      }
      s = r.state;
    }
    expect(seen).toEqual([150, 200, 250, 300, 350, 400]);
    expect(s.bounty).toEqual({ player: 1, amount: BOUNTY_MAX });
  });

  it('moves with the lead and lapses when nobody is clear', () => {
    const open = nextRound(leading()).state;
    const moved = nextRound(edit(open, (x) => void (x.players[2].cash = 9000)));
    expect(moved.state.bounty).toEqual({ player: 2, amount: 100 });
    expect(bounties(moved.events)).toEqual([{ t: 'bounty', player: 2, amount: 100, claimedBy: null }]);
    const level = nextRound(edit(open, (x) => {
      for (const i of LUXURY) x.props[i].owner = null;
      x.wheel = null;
      x.players[2].cash = x.players[0].cash + 200;
    }));
    expect(level.state.bounty).toBe(null);
  });

  it('goes to the first rival who collects rent from the leader', () => {
    const s = edit(own(table([[1, 2]]), 2, STREET[0]), (x) => {
      x.current = 1;
      x.players[1].pos = STREET[0] - 3 + BOARD_SIZE;
      x.bounty = { player: 1, amount: 100 };
    });
    const r = act(s, { type: 'ROLL' });
    const rent = rentFor(s, STREET[0], 3, 1);
    expect(bounties(r.events)).toEqual([{ t: 'bounty', player: 1, amount: 100, claimedBy: 2 }]);
    expect(pays(r.events).map((e) => [e.from, e.to, e.amount, e.reason])).toContainEqual(['bank', 2, 100, 'Bounty on Ben']);
    // The payday on the way costs nothing here, so the collector gets exactly rent plus bounty.
    expect(r.state.players[2].cash).toBe(s.players[2].cash + rent + 100);
    expect(r.state.bounty).toBe(null);
  });

  it('is claimed immediately on a large invoice', () => {
    const s = edit(own(table([[1, 2], [6, 1]]), 1, ...LUXURY), (x) => {
      for (const m of LUXURY) x.props[m].level = 3;
      x.players[0].pos = LUXURY[0] - 3;
      x.bounty = { player: 0, amount: 100 };
    });
    const r = act(s, { type: 'ROLL' });
    expect(r.state.bounty).toBeNull();
    expect(r.state.players[1].cash - s.players[1].cash).toBe(100 + rentFor(s, LUXURY[0], 3));
  });
});

describe('the last round', () => {
  /** A table whose next round is its last. */
  const nearlyOver = () => edit(table(), (x) => {
    x.maxRounds = 6;
    x.round = 5;
  });

  it('doubles every rent, and says so before the wheel spins', () => {
    const before = own(nearlyOver(), 1, ...STREET);
    const usual = rentFor(before, STREET[0], 7, 0);
    expect(usual).toBeGreaterThan(0);
    const r = nextRound(before);
    expect(isFinale(r.state)).toBe(true);
    const order = kinds(r.events);
    expect(order.indexOf('finale')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('finale')).toBeLessThan(order.indexOf('wheel'));
    const quiet = edit(r.state, (x) => void (x.wheel = null));
    expect(rentFor(quiet, STREET[0], 7, 0)).toBe(usual * FINALE_MULT);
  });

  it('is announced once', () => {
    const first = nextRound(nearlyOver());
    let s = first.state;
    let again = 0;
    for (let k = 0; k < 2; k++) {
      const r = act(edit(s, (x) => {
        x.phase = 'postRoll';
        x.pending = null;
      }), { type: 'END_TURN' });
      again += kinds(r.events).filter((t) => t === 'finale').length;
      s = r.state;
    }
    expect(again).toBe(0);
  });

  it('never comes with a price freeze', () => {
    for (let rng = 1; rng < 400; rng++) {
      const r = nextRound(edit(nearlyOver(), (x) => void (x.rng = rng)));
      expect(r.state.wheel?.event).not.toBe('freeze');
    }
  });

  it('is only for games with table events and a set, not too short, length', () => {
    const at = (x: Partial<GameState>) => isFinale({ ...table(), ...x } as GameState);
    expect(at({ maxRounds: 6, round: 6 })).toBe(true);
    expect(at({ maxRounds: 6, round: 5 })).toBe(false);
    expect(at({ maxRounds: 3, round: 3 })).toBe(false);
    expect(at({ maxRounds: null, round: 30 })).toBe(false);
    expect(at({ maxRounds: 6, round: 6, dynamic: false })).toBe(false);
  });
});

describe('table events in whole games', () => {
  it('the same seed gives the same game', () => {
    const bots: PersonalityId[] = ['rex', 'vera', 'otto', 'penny'];
    const a = playBotGame(11, bots, 25, false, true, undefined, true);
    const b = playBotGame(11, bots, 25, false, true, undefined, true);
    expect(a.state).toEqual(b.state);
  });

  it('a hundred bot games finish cleanly', () => {
    const all: PersonalityId[] = ['ada', 'rex', 'penny', 'vera', 'otto'];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const bots = Array.from({ length: 2 + (seed % 3) }, (_, k) => all[(seed + k) % all.length]);
      const { state } = playBotGame(seed, bots, 20, seed % 2 === 0, seed % 3 !== 0, undefined, true);
      expect(state.phase).toBe('gameOver');
      for (const l of state.log) {
        if (l.text.startsWith('The Market Wheel')) seen.add('wheel');
        if (l.text.includes('claims the')) seen.add('bounty');
      }
    }
    expect([...seen].sort()).toEqual(['bounty', 'wheel']);
  }, 60000);

  it('old saves without the new fields still play', () => {
    let s = createGame({ seats: (['rex', 'ada'] as const).map((b) => ({ name: b, bot: b, color: '#fff', token: 'gear' as const })), seed: 3, maxRounds: 8 });
    const old = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    delete old.dynamic;
    delete old.wheel;
    delete old.bounty;
    s = old as unknown as GameState;
    for (let k = 0; k < 2000 && s.phase !== 'gameOver'; k++) {
      const p = s.pending;
      const who = p?.kind === 'auction' ? p.bidders.find((b) => p.bids[b] === undefined)! : p?.kind === 'trade' ? p.offer.to : s.current;
      s = act(s, botAction(s, who)!).state;
    }
    expect(s.phase).toBe('gameOver');
    expect(s.wheel).toBeUndefined();
  });
});
