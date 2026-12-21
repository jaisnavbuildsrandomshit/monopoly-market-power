import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { AXES, COURT, DIE, faceFix, simulateThrow, topFace, toThreeQuat, type Gesture } from '../src/three/diceSim';
import { SURFACE_Y } from '../src/three/layout';
import { nextRandom } from '../src/engine/rng';

function randomGesture(seed: number): Gesture {
  let s = seed;
  const r = () => {
    const [v, n] = nextRandom(s);
    s = n;
    return v;
  };
  const a = r() * Math.PI * 2;
  // From a stroke too gentle to count up to a hard flick, from anywhere over the table.
  const speed = r() < 0.2 ? r() * 3 : 3 + r() * 40;
  return { x: (r() - 0.5) * 12, z: (r() - 0.5) * 12, vx: Math.cos(a) * speed, vz: Math.sin(a) * speed };
}

describe('thrown dice', () => {
  it('the default throw is deterministic', () => {
    expect(simulateThrow(99).pos).toEqual(simulateThrow(99).pos);
    const g = { x: 1, z: 2, vx: 5, vz: -9 };
    const a = simulateThrow(7, g);
    const b = simulateThrow(7, g);
    expect(a.rot).toEqual(b.rot);
    expect(a.seconds).toBe(b.seconds);
  });

  it('300 random throws settle flat inside the square in time and can show any face', () => {
    for (let n = 0; n < 300; n++) {
      const thr = simulateThrow(1000 + n, randomGesture(n * 7 + 1));
      expect(thr.seconds).toBeLessThanOrEqual(3.7);
      const lastPos = thr.pos[thr.pos.length - 1];
      const lastRot = thr.rot[thr.rot.length - 1];
      // Nothing ever leaves the kerb, at any moment.
      for (const frame of thr.pos) for (const [x, y, z] of frame) {
        expect(Number.isFinite(x + y + z)).toBe(true);
        expect(Math.abs(x)).toBeLessThanOrEqual(COURT);
        expect(Math.abs(z)).toBeLessThanOrEqual(COURT);
        expect(y).toBeGreaterThan(SURFACE_Y);
      }
      for (let k = 0; k < 2; k++) {
        const [x, y, z] = lastPos[k];
        expect(Math.abs(x)).toBeLessThan(COURT - DIE / 2 + 0.01);
        expect(Math.abs(z)).toBeLessThan(COURT - DIE / 2 + 0.01);
        expect(y).toBeCloseTo(SURFACE_Y + DIE / 2, 1);
        const q = toThreeQuat(lastRot[k]);
        // Flat: one face points straight up, so no die stands on an edge.
        const up = Math.max(...AXES.map((ax) => ax.clone().applyQuaternion(q).y));
        expect(up).toBeGreaterThan(0.995);
        const landed = topFace(q);
        for (let want = 1; want <= 6; want++) {
          const shown = q.clone().multiply(faceFix(landed, want));
          expect(topFace(new Quaternion().copy(shown))).toBe(want);
        }
      }
      // The two dice never overlap.
      const d = new Vector3(...lastPos[0]).distanceTo(new Vector3(...lastPos[1]));
      expect(d).toBeGreaterThan(DIE * 0.9);
    }
  }, 120_000);

  it('a harder flick throws farther than a gentle toss', () => {
    const far = (v: number) => {
      const t = simulateThrow(5, { x: 0, z: 4, vx: 0, vz: -v });
      const p = t.pos[t.pos.length - 1][0];
      return 4 - p[2];
    };
    expect(far(16)).toBeGreaterThan(far(4));
  });
});
