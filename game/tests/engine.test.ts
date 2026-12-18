import { describe, it, expect } from 'vitest';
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
