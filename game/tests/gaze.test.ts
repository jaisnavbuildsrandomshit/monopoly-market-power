import { describe, expect, it } from 'vitest';
import { gazeChanged, toSeatGaze } from '../src/three/characters/gaze';

const SEAT_ANGLE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];

describe('online gaze', () => {
  it('reads straight ahead as zero yaw from every seat', () => {
    // Each seat faces the table centre: seat 0 looks along −z, seat 1 along +x, seat 2 along +z, seat 3 along −x.
    const ahead = [
      [0, 0, -1],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
    ];
    ahead.forEach(([x, y, z], seat) => {
      const g = toSeatGaze(x, y, z, SEAT_ANGLE[seat]);
      expect(g.yaw).toBeCloseTo(0, 6);
      expect(g.pitch).toBeCloseTo(0, 6);
    });
  });

  it('turns left as positive yaw and looking down as negative pitch', () => {
    // From seat 0 (facing −z), left is −x.
    const left = toSeatGaze(-1, 0, -1, SEAT_ANGLE[0]);
    expect(left.yaw).toBeCloseTo(Math.PI / 4, 6);
    const down = toSeatGaze(0, -1, -1, SEAT_ANGLE[0]);
    expect(down.pitch).toBeCloseTo(-Math.PI / 4, 6);
  });

  it('only sends a gaze when it moved enough', () => {
    expect(gazeChanged(null, { yaw: 0, pitch: 0 })).toBe(true);
    expect(gazeChanged({ yaw: 0, pitch: 0 }, { yaw: 0.01, pitch: 0.01 })).toBe(false);
    expect(gazeChanged({ yaw: 0, pitch: 0 }, { yaw: 0.2, pitch: 0 })).toBe(true);
  });
});
