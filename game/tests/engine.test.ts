import { describe, it, expect } from 'vitest';
import { coverPlan } from '../src/engine/ai';
import { applyAction } from '../src/engine/engine';
import { act, edit, kinds, newGame, own } from './helpers';

describe('turn flow', () => {
  it('rolls and walks the token, emitting dice then move', () => {
    const { state, events } = act(newGame([[3, 4]]), { type: 'ROLL' });
    expect(state.players[0].pos).toBe(7);
    expect(kinds(events).slice(0, 2)).toEqual(['dice', 'move']);
    const move = events.find((e) => e.t === 'move');
    expect(move && move.t === 'move' && move.path).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('pays the $200 wage when passing Opening Bell', () => {
    const start = edit(newGame([[1, 2]]), (s) => {
      s.players[0].pos = 34;
    });
    const { state, events } = act(start, { type: 'ROLL' });
    expect(state.players[0].pos).toBe(1);
    expect(state.players[0].cash).toBe(1700);
    const payday = events.find((e) => e.t === 'payday');
    expect(payday && payday.t === 'payday' && payday.wage).toBe(200);
  });

  it('sends a player who lands on Regulator Raid to Antitrust Court', () => {
    const start = edit(newGame([[2, 3]]), (s) => {
      s.players[0].pos = 22;
    });
    const { state, events } = act(start, { type: 'ROLL' });
    expect(state.players[0].pos).toBe(9);
    expect(state.players[0].inCourt).toBe(true);
    expect(state.phase).toBe('postRoll');
    expect(kinds(events)).toContain('court');
  });

  it('lets a player roll again after doubles, and charges Sales Tax into the fund', () => {
    const { state } = act(newGame([[2, 2]]), { type: 'ROLL' });
    expect(state.players[0].pos).toBe(4);
    expect(state.players[0].cash).toBe(1400);
    expect(state.fund).toBe(100);
    expect(state.phase).toBe('preRoll');
  });

  it('sends a player to court on a third doubles in a row', () => {
    let s = own(newGame([[2, 2], [2, 2], [1, 1]]), 0, 8);
    s = act(s, { type: 'ROLL' }).state; // 4 Sales Tax
    s = act(s, { type: 'ROLL' }).state; // 8 own Bakery Loft
    const { state } = act(s, { type: 'ROLL' });
    expect(state.players[0].pos).toBe(9);
    expect(state.players[0].inCourt).toBe(true);
    expect(state.phase).toBe('postRoll');
  });

  it('charges Carbon Tax at $50 plus $10 per plant', () => {
    let s = own(newGame([[1, 3]]), 0, 1, 3);
    s = edit(s, (x) => {
      x.players[0].pos = 30;
      x.props[1].level = 2;
      x.props[3].level = 1;
    });
    const { state } = act(s, { type: 'ROLL' });
    expect(state.players[0].pos).toBe(34);
    expect(state.players[0].cash).toBe(1420);
    expect(state.fund).toBe(80);
  });

  it('splits the Public Fund equally when anyone lands on Public Park', () => {
    const s = edit(newGame([[2, 3]]), (x) => {
      x.players[0].pos = 13;
      x.fund = 300;
    });
    const { state, events } = act(s, { type: 'ROLL' });
    expect(state.players.map((p) => p.cash)).toEqual([1600, 1600, 1600]);
    expect(state.fund).toBe(0);
    expect(kinds(events)).toContain('park');
  });

  it('refuses to end a turn before rolling', () => {
    const r = applyAction(newGame(), { type: 'END_TURN' });
    expect(r.error).toBeTruthy();
    expect(r.state.current).toBe(0);
  });

  it('starts a new round when the last player ends their turn', () => {
    let s = newGame([[1, 3], [1, 3], [1, 3]]);
    for (let i = 0; i < 3; i++) {
      s = act(s, { type: 'ROLL' }).state;
      s = act(s, { type: 'END_TURN' }).state;
    }
    expect(s.round).toBe(2);
    expect(s.current).toBe(0);
    expect(s.players.every((p) => p.history.length === 1)).toBe(true);
  });
});

describe('antitrust court', () => {
  const inCourt = (dice: [number, number][], tries = 0) =>
    edit(newGame(dice), (s) => {
      s.players[0].pos = 9;
      s.players[0].inCourt = true;
      s.players[0].courtTries = tries;
    });

  it('releases a player who pays the $50 settlement', () => {
    const { state } = act(inCourt([[1, 3]]), { type: 'PAY_BAIL' });
    expect(state.players[0].inCourt).toBe(false);
    expect(state.players[0].cash).toBe(1450);
    expect(state.phase).toBe('preRoll');
    const after = act(state, { type: 'ROLL' }).state;
    expect(after.players[0].pos).toBe(13);
  });

  it('releases on doubles without an extra roll', () => {
    const { state } = act(inCourt([[3, 3]]), { type: 'ROLL' });
    expect(state.players[0].inCourt).toBe(false);
    expect(state.players[0].pos).toBe(15);
    expect(state.extraRoll).toBe(false);
  });

  it('keeps a player in court after a failed roll', () => {
    const { state } = act(inCourt([[1, 2]]), { type: 'ROLL' });
    expect(state.players[0].inCourt).toBe(true);
    expect(state.players[0].pos).toBe(9);
    expect(state.phase).toBe('postRoll');
  });

  it('charges $50 and moves on the third failed roll', () => {
    const { state } = act(inCourt([[1, 2]], 2), { type: 'ROLL' });
    expect(state.players[0].inCourt).toBe(false);
    expect(state.players[0].cash).toBe(1450);
    expect(state.players[0].pos).toBe(12);
  });
});

describe('ownership', () => {
  const onEspresso = () => act(newGame([[3, 4]]), { type: 'ROLL' }).state; // Ana lands on 7, Espresso Lab

  it('offers an unowned property and sells it at list price', () => {
    const s = onEspresso();
    expect(s.phase).toBe('buy');
    const { state, events } = act(s, { type: 'BUY' });
    expect(state.props[7].owner).toBe(0);
    expect(state.players[0].cash).toBe(1400);
    expect(state.phase).toBe('postRoll');
    expect(kinds(events)).toContain('buy');
  });

  it('opens a sealed-bid auction for every active player when the lander declines', () => {
    const { state } = act(onEspresso(), { type: 'DECLINE' });
    expect(state.phase).toBe('auction');
    expect(state.pending).toMatchObject({ kind: 'auction', space: 7, bidders: [0, 1, 2] });
  });

  it('sells to the highest bidder at the second-highest bid (Vickrey)', () => {
    let s = act(onEspresso(), { type: 'DECLINE' }).state;
    s = act(s, { type: 'BID', player: 1, amount: 90 }).state;
    s = act(s, { type: 'BID', player: 2, amount: 0 }).state;
    const { state, events } = act(s, { type: 'BID', player: 0, amount: 120 });
    expect(state.props[7].owner).toBe(0);
    expect(state.players[0].cash).toBe(1410);
    expect(state.phase).toBe('postRoll');
    const a = events.find((e) => e.t === 'auction');
    expect(a && a.t === 'auction' && [a.winner, a.price]).toEqual([0, 90]);
  });

  it('charges a lone bidder the $10 minimum', () => {
    let s = act(onEspresso(), { type: 'DECLINE' }).state;
    s = act(s, { type: 'BID', player: 0, amount: 0 }).state;
    s = act(s, { type: 'BID', player: 1, amount: 75 }).state;
    const { state } = act(s, { type: 'BID', player: 2, amount: 0 });
    expect(state.props[7].owner).toBe(1);
    expect(state.players[1].cash).toBe(1490);
  });

  it('leaves the property unowned when nobody bids', () => {
    let s = act(onEspresso(), { type: 'DECLINE' }).state;
    for (const p of [0, 1, 2]) s = act(s, { type: 'BID', player: p, amount: 0 }).state;
    expect(s.props[7].owner).toBe(null);
    expect(s.phase).toBe('postRoll');
  });

  it('rejects bids above cash, below the minimum, or twice from one player', () => {
    const s = act(onEspresso(), { type: 'DECLINE' }).state;
    expect(applyAction(s, { type: 'BID', player: 1, amount: 5000 }).error).toBeTruthy();
    expect(applyAction(s, { type: 'BID', player: 1, amount: 5 }).error).toBeTruthy();
    const once = act(s, { type: 'BID', player: 1, amount: 50 }).state;
    expect(applyAction(once, { type: 'BID', player: 1, amount: 60 }).error).toBeTruthy();
  });

  it('charges competitive rent, network rent and utility rent to visitors', () => {
    const base = own(newGame([[3, 4]]), 1, 7);
    const r1 = act(base, { type: 'ROLL' }).state;
    expect([r1.players[0].cash, r1.players[1].cash]).toEqual([1494, 1506]);

    const nets = own(newGame([[2, 3]]), 1, 5, 14);
    const r2 = act(nets, { type: 'ROLL' }).state;
    expect(r2.players[0].cash).toBe(1450);

    const util = own(newGame([[5, 6]]), 1, 11);
    const r3 = act(util, { type: 'ROLL' }).state;
    expect(r3.players[0].cash).toBe(1445);
  });

  it('charges no rent on a mortgaged property', () => {
    const s = edit(own(newGame([[3, 4]]), 1, 7), (x) => {
      x.props[7].mortgaged = true;
    });
    const { state } = act(s, { type: 'ROLL' });
    expect(state.players[0].cash).toBe(1500);
  });
});

describe('plants and loans', () => {
  const street = () => edit(own(newGame([[1, 3]]), 0, 1, 3), (s) => (s.phase = 'postRoll'));

  it('builds plants only on a monopoly, evenly, up to the flagship', () => {
    const partial = edit(own(newGame(), 0, 1), (s) => (s.phase = 'postRoll'));
    expect(applyAction(partial, { type: 'BUILD', space: 1 }).error).toBeTruthy();

    let s = act(street(), { type: 'BUILD', space: 1 }).state;
    expect(s.props[1].level).toBe(1);
    expect(s.players[0].cash).toBe(1450);
    expect(applyAction(s, { type: 'BUILD', space: 1 }).error).toBeTruthy(); // uneven
    for (let k = 0; k < 9; k++) s = act(s, { type: 'BUILD', space: k % 2 === 0 ? 3 : 1 }).state;
    expect([s.props[1].level, s.props[3].level]).toEqual([5, 5]);
    expect(applyAction(s, { type: 'BUILD', space: 1 }).error).toBeTruthy(); // max
  });

  it('refuses to build while any property in the group is mortgaged', () => {
    const s = edit(street(), (x) => (x.props[3].mortgaged = true));
    expect(applyAction(s, { type: 'BUILD', space: 1 }).error).toBeTruthy();
  });

  it('sells plants back at half price, evenly', () => {
    let s = act(street(), { type: 'BUILD', space: 1 }).state;
    s = act(s, { type: 'BUILD', space: 3 }).state;
    s = act(s, { type: 'BUILD', space: 1 }).state;
    expect(applyAction(s, { type: 'SELL', space: 3 }).error).toBeTruthy(); // uneven
    const { state } = act(s, { type: 'SELL', space: 1 });
    expect(state.props[1].level).toBe(1);
    expect(state.players[0].cash).toBe(1500 - 150 + 25);
  });

  it('mortgages for 50% and repays 55%, never while the group has plants', () => {
    let s = act(street(), { type: 'MORTGAGE', space: 1 }).state;
    expect(s.props[1].mortgaged).toBe(true);
    expect(s.players[0].cash).toBe(1530);
    s = act(s, { type: 'UNMORTGAGE', space: 1 }).state;
    expect(s.props[1].mortgaged).toBe(false);
    expect(s.players[0].cash).toBe(1497);

    const built = act(street(), { type: 'BUILD', space: 1 }).state;
    expect(applyAction(built, { type: 'MORTGAGE', space: 3 }).error).toBeTruthy();
  });
});

describe('debt and bankruptcy', () => {
  it('plans how to raise the money, plants first, and gives up when it cannot', () => {
    const owing = edit(own(newGame(), 0, 1, 3, 19), (s) => {
      s.props[1].level = 1;
      s.players[0].cash = 10;
      s.phase = 'debt';
      s.pending = { kind: 'debt', amount: 90, to: 1, reason: 'Rent' };
    });
    const plan = coverPlan(owing)!;
    expect(plan[0]).toEqual({ type: 'SELL', space: 1 });
    const after = plan.reduce((s, a) => {
      const r = applyAction(s, a);
      expect(r.error).toBeUndefined();
      return r.state;
    }, owing);
    expect(after.players[0].cash).toBeGreaterThanOrEqual(90);
    expect(applyAction(after, { type: 'PAY_DEBT' }).error).toBeUndefined();
    expect(coverPlan(edit(owing, (s) => void (s.pending = { kind: 'debt', amount: 9000, to: 1, reason: 'Rent' })))).toBe(null);
    expect(coverPlan(newGame())).toBe(null);
  });

  it('debt during doubles returns to preRoll', () => {
    let s = own(own(newGame([[2, 2]]), 1, 5, 14), 0, 28);
    s = edit(s, (x) => {
      x.players[0].pos = 1;
      x.players[0].cash = 20;
    });
    s = act(s, { type: 'ROLL' }).state;
    expect(s.phase).toBe('debt');
    expect(s.pending).toMatchObject({ kind: 'debt', amount: 50, to: 1 });
    expect(applyAction(s, { type: 'PAY_DEBT' }).error).toBeTruthy();
    s = act(s, { type: 'MORTGAGE', space: 28 }).state;
    const { state } = act(s, { type: 'PAY_DEBT' });
    expect(state.players[0].cash).toBe(120);
    expect(state.players[1].cash).toBe(1550);
    expect(state.phase).toBe('preRoll');
  });

  it('moves a broke player after they settle the third-try court fee', () => {
    let s = own(newGame([[1, 2]]), 0, 28);
    s = edit(s, (x) => {
      Object.assign(x.players[0], { pos: 9, inCourt: true, courtTries: 2, cash: 30 });
    });
    s = act(s, { type: 'ROLL' }).state;
    expect(s.phase).toBe('debt');
    expect(s.players[0].pos).toBe(9);
    s = act(s, { type: 'MORTGAGE', space: 28 }).state;
    const { state } = act(s, { type: 'PAY_DEBT' });
    expect(state.players[0].pos).toBe(12);
    expect(state.players[0].cash).toBe(130);
  });

  it('hands a bankrupt player cash and properties (plants sold) to the creditor', () => {
    let s = own(newGame(), 0, 1, 3, 28);
    s = edit(s, (x) => {
      x.players[0].cash = 100;
      x.props[1].level = 1;
      x.props[3].level = 1;
      x.props[28].mortgaged = true;
      x.phase = 'debt';
      x.pending = { kind: 'debt', amount: 500, to: 1, reason: 'Rent' };
    });
    const { state, events } = act(s, { type: 'BANKRUPT' });
    expect(state.players[0].bankrupt).toBe(true);
    expect(state.players[1].cash).toBe(1500 + 150);
    expect([state.props[1].owner, state.props[3].owner, state.props[28].owner]).toEqual([1, 1, 1]);
    expect([state.props[1].level, state.props[28].mortgaged]).toEqual([0, true]);
    expect(state.current).toBe(1);
    expect(state.phase).toBe('preRoll');
    expect(kinds(events)).toContain('bankrupt');
  });

  it('ends the game when only one player is left', () => {
    let s = newGame([], {}, 2);
    s = edit(s, (x) => {
      x.players[0].cash = 10;
      x.phase = 'debt';
      x.pending = { kind: 'debt', amount: 500, to: 'fund', reason: 'Tax' };
    });
    const { state } = act(s, { type: 'BANKRUPT' });
    expect(state.phase).toBe('gameOver');
    expect(state.winner).toBe(1);
  });
});
