import { afterEach, describe, expect, it } from 'vitest';
import { SEAT_ANGLE, seatPlayers, sideOf } from '../src/three/seating';

afterEach(() => void seatPlayers(4));

describe('seating', () => {
  it('puts two players face to face', () => {
    expect(seatPlayers(2)).toBe('duel');
    expect(sideOf(0)).toBe(0);
    expect(sideOf(1)).toBe(2);
    expect(Math.abs(SEAT_ANGLE[1] - SEAT_ANGLE[0])).toBeCloseTo(Math.PI);
  });
  it('goes round the table with three or four', () => {
    for (const n of [3, 4]) {
      expect(seatPlayers(n)).toBe('round');
      expect([0, 1, 2, 3].map(sideOf)).toEqual([0, 1, 2, 3]);
    }
  });
  it('never puts two seats on one side', () => {
    for (const n of [2, 3, 4]) {
      seatPlayers(n);
      expect(new Set([0, 1, 2, 3].map(sideOf)).size).toBe(4);
    }
  });
});
