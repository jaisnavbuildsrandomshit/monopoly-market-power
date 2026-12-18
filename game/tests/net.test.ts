import { describe, it, expect } from 'vitest';
import { makeRoomCode, seatMayAct, ROOM_ALPHABET } from '../src/net/protocol';
import { act, edit, newGame, own } from './helpers';

describe('online protocol', () => {
  it('makes five-character room codes without look-alike letters', () => {
    for (let k = 0; k < 50; k++) {
      const c = makeRoomCode();
      expect(c).toMatch(/^[A-Z2-9]{5}$/);
      for (const ch of c) expect(ROOM_ALPHABET).toContain(ch);
    }
    expect(ROOM_ALPHABET).not.toMatch(/[01IO]/);
  });

  it('lets only the current player take turn actions', () => {
    const g = newGame([[3, 4]]);
    expect(seatMayAct(g, 0, { type: 'ROLL' })).toBe(true);
    expect(seatMayAct(g, 1, { type: 'ROLL' })).toBe(false);
  });

  it('lets each bidder seal only their own bid', () => {
    const s = act(act(newGame([[3, 4]]), { type: 'ROLL' }).state, { type: 'DECLINE' }).state;
    expect(seatMayAct(s, 2, { type: 'BID', player: 2, amount: 50 })).toBe(true);
    expect(seatMayAct(s, 2, { type: 'BID', player: 1, amount: 50 })).toBe(false);
  });

  it('lets only the recipient answer a trade', () => {
    let s = edit(own(newGame(), 1, 6), (x) => (x.phase = 'postRoll'));
    s = act(s, { type: 'PROPOSE_TRADE', offer: { from: 0, to: 1, give: { spaces: [], cash: 300, legal: 0 }, get: { spaces: [6], cash: 0, legal: 0 } } }).state;
    expect(seatMayAct(s, 1, { type: 'RESPOND_TRADE', accept: true })).toBe(true);
    expect(seatMayAct(s, 0, { type: 'RESPOND_TRADE', accept: true })).toBe(false);
  });
});
