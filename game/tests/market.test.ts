import { describe, it, expect } from 'vitest';
import { applyAction, effectivePi, firmDividend, hhi, oligopolyPayoff, paydayFor, rentFor, structureOf } from '../src/engine/engine';
import { act, edit, kinds, newGame, own } from './helpers';

const healthMonopoly = (players = 3) =>
  edit(own(newGame([], {}, players), 0, 15, 16, 17), (s) => (s.phase = 'postRoll'));

describe('market structure', () => {
  it('reads open, oligopoly and monopoly from ownership', () => {
    expect(structureOf(own(newGame(), 0, 15), 'health')).toBe('open');
    expect(structureOf(own(own(newGame(), 0, 15, 16), 1, 17), 'health')).toBe('oligopoly');
    expect(structureOf(healthMonopoly(), 'health')).toBe('monopoly');
  });

  it('computes HHI from ownership shares', () => {
    expect(hhi(newGame(), 'health')).toBe(0);
    expect(hhi(own(newGame(), 0, 15), 'health')).toBe(1111);
    expect(hhi(own(own(newGame(), 0, 15, 16), 1, 17), 'health')).toBe(5556);
    expect(hhi(healthMonopoly(), 'health')).toBe(10000);
  });

  it('prices an open market competitively and a monopoly at MR = MC by default', () => {
    expect(effectivePi(own(newGame(), 0, 15), 'health')).toBe(1);
    expect(effectivePi(healthMonopoly(), 'health')).toBeCloseTo(2.1, 10);
  });

  it('announces a monopoly and resets its price when a purchase completes the group', () => {
    let s = edit(own(newGame([[2, 3]]), 0, 15, 16), (x) => {
      x.players[0].pos = 12;
      x.groups.health.price = 3;
    });
    s = act(s, { type: 'ROLL' }).state;
    const { state, events } = act(s, { type: 'BUY' });
    expect(kinds(events)).toContain('monopoly');
    expect(state.groups.health.price).toBeCloseTo(2.1, 10);
  });
});

describe('pricing panel', () => {
  it('clamps a monopoly price to [1, choke price]', () => {
    let s = act(healthMonopoly(), { type: 'SET_PRICE', group: 'health', price: 5 }).state;
    expect(s.groups.health.price).toBeCloseTo(3.2, 10);
    s = act(s, { type: 'SET_PRICE', group: 'health', price: 0.4 }).state;
    expect(s.groups.health.price).toBe(1);
  });

  it('refuses price setting without a monopoly', () => {
    const s = edit(own(newGame(), 0, 15, 16), (x) => (x.phase = 'postRoll'));
    expect(applyAction(s, { type: 'SET_PRICE', group: 'health', price: 2 }).error).toBeTruthy();
  });

  it('scales rent by price index and plant level', () => {
    const s = healthMonopoly();
    expect(rentFor(s, 17, 7)).toBe(34);
    const built = edit(s, (x) => (x.props[17].level = 3));
    expect(rentFor(built, 17, 7)).toBe(806);
  });

  it('pays a monopoly market dividend that is zero in competition', () => {
    const s = healthMonopoly();
    expect(firmDividend(s, 17)).toBe(26);
    const item = paydayFor(s, 0).items.find((i) => i.label.includes('Health Hub'));
    expect(item?.amount).toBe(72);
    expect(firmDividend(own(newGame(), 0, 17), 17)).toBe(0);
  });

  it('loses dividend when pricing above MR = MC', () => {
    const atMax = edit(healthMonopoly(), (x) => (x.groups.health.price = 3.2));
    expect(firmDividend(atMax, 17)).toBe(0);
  });
});

describe('oligopoly prisoner’s dilemma', () => {
  const coffee = (a: 'collude' | 'compete', b: 'collude' | 'compete') =>
    edit(own(own(newGame(), 0, 6, 7), 1, 8), (s) => {
      s.groups.coffee.strategy = { 0: a, 1: b };
    });

  it('splits monopoly profit when both collude', () => {
    const s = coffee('collude', 'collude');
    expect([oligopolyPayoff(s, 'coffee', 0), oligopolyPayoff(s, 'coffee', 1)]).toEqual([10, 5]);
  });

  it('rewards the lone defector and punishes the loyal colluder', () => {
    const s = coffee('compete', 'collude');
    expect([oligopolyPayoff(s, 'coffee', 0), oligopolyPayoff(s, 'coffee', 1)]).toEqual([11, 0]);
  });

  it('pays nothing (not NaN) to a lone defector whose firms are all mortgaged', () => {
    const s = edit(coffee('collude', 'compete'), (x) => (x.props[8].mortgaged = true));
    expect(oligopolyPayoff(s, 'coffee', 1)).toBe(0);
    expect(Number.isFinite(oligopolyPayoff(s, 'coffee', 0))).toBe(true);
  });

  it('leaves both with little when both compete', () => {
    const s = coffee('compete', 'compete');
    expect([oligopolyPayoff(s, 'coffee', 0), oligopolyPayoff(s, 'coffee', 1)]).toEqual([3, 2]);
  });

  it('charges the cartel price only while every owner colludes', () => {
    expect(rentFor(coffee('collude', 'collude'), 8, 7)).toBe(12);
    expect(rentFor(coffee('collude', 'compete'), 8, 7)).toBe(8);
  });

  it('lets an owner pick a strategy only in an oligopoly', () => {
    const s = edit(coffee('compete', 'compete'), (x) => (x.phase = 'postRoll'));
    const { state } = act(s, { type: 'SET_STRATEGY', group: 'coffee', strategy: 'collude' });
    expect(state.groups.coffee.strategy[0]).toBe('collude');
    expect(applyAction(s, { type: 'SET_STRATEGY', group: 'health', strategy: 'collude' }).error).toBeTruthy();
  });
});

describe('regulatory heat', () => {
  // Ben ends his turn; Ana's turn starts and her heat is assessed.
  const toAna = (fn: (s: ReturnType<typeof newGame>) => void) =>
    edit(own(newGame([], {}, 2), 0, 15, 16, 17), (s) => {
      s.current = 1;
      s.phase = 'postRoll';
      fn(s);
    });

  it('holds steady at the monopoly price (+4 heat, −4 decay)', () => {
    const { state } = act(toAna((s) => (s.players[0].heat = 50)), { type: 'END_TURN' });
    expect(state.players[0].heat).toBe(50);
  });

  it('climbs when pricing at the choke price', () => {
    const { state } = act(
      toAna((s) => {
        s.players[0].heat = 50;
        s.groups.health.price = 3.2;
      }),
      { type: 'END_TURN' },
    );
    expect(state.players[0].heat).toBe(60);
  });

  it('triggers antitrust action at 100: fine, court, consent decree, heat 30', () => {
    const { state, events } = act(
      toAna((s) => {
        s.players[0].heat = 98;
        s.groups.health.price = 3.2;
      }),
      { type: 'END_TURN' },
    );
    const ana = state.players[0];
    expect(ana.cash).toBe(1350);
    expect(ana.inCourt).toBe(true);
    expect(ana.decree).toBe(3);
    expect(ana.heat).toBe(30);
    expect(kinds(events)).toContain('antitrust');
    expect(effectivePi(state, 'health')).toBe(1);
  });
});

describe('simple rules', () => {
  it('never builds regulatory heat or triggers antitrust', () => {
    const s = edit(own(newGame([], { simple: true }, 2), 0, 15, 16, 17), (x) => {
      x.current = 1;
      x.phase = 'postRoll';
      x.players[0].heat = 98;
      x.groups.health.price = 3.2;
    });
    const { state } = act(s, { type: 'END_TURN' });
    expect(state.players[0].inCourt).toBe(false);
    expect(state.players[0].heat).toBeLessThan(100);
  });

  it('has no cartel choices', () => {
    const s = edit(own(own(newGame([], { simple: true }), 0, 6, 7), 1, 8), (x) => (x.phase = 'postRoll'));
    expect(applyAction(s, { type: 'SET_STRATEGY', group: 'coffee', strategy: 'collude' }).error).toBeTruthy();
  });

  it('leaves the heat cards out of the policy deck', () => {
    const s = newGame([], { simple: true });
    expect(s.decks.policy.order).toHaveLength(12);
    expect(s.decks.policy.order).not.toContain('antitrust-probe');
    expect(s.decks.policy.order).not.toContain('deregulation');
  });
});
