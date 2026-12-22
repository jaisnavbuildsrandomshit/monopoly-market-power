import { describe, expect, it } from 'vitest';
import { DIE, simulateThrow } from '../src/three/diceSim';

describe('simulateThrow', () => {
  it('always ends with the two dice lying side by side', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const t = simulateThrow(seed * 7919);
      const [a, b] = t.pos[t.pos.length - 1];
      expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(DIE * 1.3);
      expect(a[1]).toBeCloseTo(b[1], 5);
    }
  });

  it('gives the same throw for the same seed', () => {
    expect(simulateThrow(42)).toEqual(simulateThrow(42));
  });

  it('does the same for a throw made by hand', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const t = simulateThrow(seed, { x: 3, z: 4, vx: -6, vz: -9 });
      const [a, b] = t.pos[t.pos.length - 1];
      expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(DIE * 1.3);
    }
  });
});
