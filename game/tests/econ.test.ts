import { describe, it, expect } from 'vitest';
import { SPACES, GROUPS } from '../src/engine/board';
import { demandQ, elasticityAt, piMaxOf, surplus } from '../src/engine/econ';
import { nextRandom } from '../src/engine/rng';

describe('board', () => {
  it('has 36 spaces: 20 properties, 4 networks, 2 utilities', () => {
    expect(SPACES).toHaveLength(36);
    expect(SPACES.filter((s) => s.kind === 'property')).toHaveLength(20);
    expect(SPACES.filter((s) => s.kind === 'network')).toHaveLength(4);
    expect(SPACES.filter((s) => s.kind === 'utility')).toHaveLength(2);
    SPACES.forEach((s, i) => expect(s.index).toBe(i));
  });

  it('puts the four corners at 0, 9, 18 and 27', () => {
    expect(SPACES[0].kind).toBe('start');
    expect(SPACES[9].kind).toBe('court');
    expect(SPACES[18].kind).toBe('park');
    expect(SPACES[27].kind).toBe('raid');
  });

  it('lists each group members in board order with matching group ids', () => {
    expect(GROUPS.street.members).toEqual([1, 3]);
    expect(GROUPS.health.members).toEqual([15, 16, 17]);
    expect(GROUPS.luxury.members).toEqual([28, 30, 33]);
    for (const g of Object.values(GROUPS)) {
      for (const m of g.members) expect(SPACES[m].group).toBe(g.id);
    }
  });

  it('copies spec prices and competitive rents', () => {
    expect(SPACES[17]).toMatchObject({ name: 'BioLab', price: 200, rent: 16 });
    expect(SPACES[33]).toMatchObject({ name: 'Penthouse Tower', price: 350, rent: 35 });
    expect(SPACES[1]).toMatchObject({ name: 'Taco Truck', price: 60, rent: 4 });
  });
});

describe('econ math', () => {
  it('derives the choke price index from the monopoly index', () => {
    expect(piMaxOf(2.1)).toBeCloseTo(3.2, 10);
    expect(piMaxOf(1.25)).toBeCloseTo(1.5, 10);
  });

  it('uses linear demand normalised to 1 at the competitive price', () => {
    expect(demandQ(3.2, 1)).toBe(1);
    expect(demandQ(3.2, 2.1)).toBeCloseTo(0.5, 10);
    expect(demandQ(3.2, 3.2)).toBe(0);
    expect(demandQ(3.2, 5)).toBe(0);
  });

  it('computes point elasticity', () => {
    expect(elasticityAt(1.5, 1)).toBeCloseTo(-2.0, 6);
    expect(elasticityAt(3.2, 1)).toBeCloseTo(-0.4545, 4);
  });

  it('splits surplus into consumer, producer and deadweight loss', () => {
    expect(surplus(2, 1)).toEqual({ q: 1, cs: 0.5, ps: 0, dwl: 0 });
    const s = surplus(2, 1.5);
    expect(s.q).toBeCloseTo(0.5, 10);
    expect(s.ps).toBeCloseTo(0.25, 10);
    expect(s.dwl).toBeCloseTo(0.125, 10);
    expect(s.cs).toBeCloseTo(0.125, 10);
  });
});

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const run = () => {
      let st = 42;
      const out: number[] = [];
      for (let i = 0; i < 5; i++) {
        const [v, n] = nextRandom(st);
        out.push(v);
        st = n;
      }
      return out;
    };
    expect(run()).toEqual(run());
    expect(run().every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

import { simulateThrow, topFace, toThreeQuat, faceFix } from '../src/three/diceSim';
import { Quaternion } from 'three';

describe('dice physics', () => {
  it('records impacts inside the throw and can show any wanted face on top', () => {
    const thr = simulateThrow(1234);
    expect(thr.impacts.length).toBeGreaterThan(0);
    for (const hit of thr.impacts) {
      expect(hit.t).toBeGreaterThanOrEqual(0);
      expect(hit.t).toBeLessThanOrEqual(thr.seconds + 0.05);
    }
    const last = toThreeQuat(thr.rot[thr.rot.length - 1][0]);
    const landed = topFace(last);
    for (let want = 1; want <= 6; want++) {
      const shown = last.clone().multiply(faceFix(landed, want));
      expect(topFace(new Quaternion().copy(shown))).toBe(want);
    }
  });
});
