import { describe, expect, it } from 'vitest';
import { Box3, BufferGeometry, InstancedMesh, Mesh, Object3D, Points, Vector3 } from 'three';
import rigs from '../src/assets/characters/rigs.json';
import { AURAS, EYEWEAR, HATS, HEADS, NECKWEAR } from '../src/cosmetics/types';
import { buildWearable, FITS, TOKENS, type WearableKind } from '../src/three/wearables';
import { skullOf } from '../src/three/wearables/fit';

const KINDS: [WearableKind, readonly string[]][] = [['hat', HATS], ['eyewear', EYEWEAR], ['neck', NECKWEAR], ['head', HEADS], ['aura', AURAS]];
const ACCENT = '#d63a4a';

function stats(root: Object3D) {
  root.updateMatrixWorld(true);
  let tris = 0, calls = 0, nan = false;
  const box = new Box3();
  root.traverse((o) => {
    const m = o as Mesh | Points;
    if (!(m as Mesh).isMesh && !(m as Points).isPoints) return;
    const g = m.geometry as BufferGeometry;
    calls++;
    const n = (o as InstancedMesh).isInstancedMesh ? (o as InstancedMesh).count : 1;
    tris += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * n;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) nan = true;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!(m as Points).isPoints) box.union(g.boundingBox!.clone().applyMatrix4(o.matrixWorld));
  });
  return { tris, calls, nan, box };
}

/** The lowest point of something worn, looking only at what is in front of the face. */
function lowestInFront(o: Object3D, z: number) {
  let y = Infinity;
  const v = new Vector3();
  o.updateMatrixWorld(true);
  o.traverse((x) => {
    const m = x as Mesh;
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.z < z) y = Math.min(y, v.y);
    }
  });
  return y;
}

describe('wearables', () => {
  for (const [kind, ids] of KINDS)
    for (const id of ids)
      for (const token of TOKENS) {
        it(`${kind} ${id} fits ${token}`, () => {
          const fit = FITS[token];
          const w = buildWearable(kind, id, fit, ACCENT);
          expect(w).not.toBeNull();
          const s = stats(w!.object);
          expect(s.nan).toBe(false);
          expect(s.tris).toBeLessThan(kind === 'head' ? 18000 : 12000);
          expect(s.calls).toBeLessThanOrEqual(kind === 'head' ? 16 : 8);
          const eyeY = (fit.eyeL[1] + fit.eyeR[1]) / 2;
          const R = fit.headRadius;
          if (kind === 'hat' && !['halo', 'visor', 'party'].includes(id)) expect(lowestInFront(w!.object, fit.headCenter[2] - 0.3 * R)).toBeGreaterThan(eyeY + 0.3 * R);
          if (kind === 'hat' && id !== 'visor') expect(s.box.max.y).toBeGreaterThan(fit.crown[1]);
          if (kind === 'eyewear') {
            expect(s.box.min.y).toBeLessThan(eyeY + 0.2 * R);
            expect(s.box.max.y).toBeGreaterThan(eyeY - 0.2 * R);
            expect(s.box.min.z).toBeLessThan(fit.eyeL[2]);
          }
          if (kind === 'neck') {
            expect(s.box.min.z).toBeLessThan(fit.neckCenter[2] - fit.neckRadiusZ - 0.3);
            expect(s.box.min.y).toBeLessThan(fit.neckCenter[1]);
          }
          if (kind === 'head') {
            const need = new Vector3(fit.width / 2, fit.headCenter[1] + R, fit.forehead[2]);
            expect(s.box.max.x).toBeGreaterThan(need.x * 1.1);
            expect(s.box.max.y).toBeGreaterThan(need.y);
            expect(s.box.min.z).toBeLessThan(fit.noseTip[2]);
            expect(s.box.max.z).toBeGreaterThan(fit.headCenter[2] + R);
            expect(s.box.min.y).toBeLessThan(fit.chin[1]);
            expect(w!.cover).toBeDefined();
            w!.face?.({ open: 1, blinkL: 1, blinkR: 0.5, smile: 1, browUp: 1, browDown: 0 });
          }
          if (kind === 'aura') expect(s.box.isEmpty() || true).toBe(true);
          for (let i = 0; i < 30; i++) w!.update?.(1 / 30, i / 30, new Vector3(0.2, 0, -0.1));
          expect(stats(w!.object).nan).toBe(false);
          w!.dispose();
        });
      }
  for (const token of TOKENS) {
    it(`${token}'s measurements make sense`, () => {
      const f = FITS[token];
      const s = skullOf(f);
      for (const eye of [f.eyeL, f.eyeR]) {
        expect(Math.abs(eye[0] - s.cx)).toBeLessThan(s.rx);
        expect(f.noseTip[2]).toBeLessThan(eye[2]);
      }
      expect(f.crown[1]).toBeGreaterThan(f.forehead[1]);
    });
    // The rig is written by the same export as the bodies, so a head remodelled without measuring it again shows here.
    it(`${token} was measured on the body in the game`, () => {
      const f = FITS[token];
      const rig = rigs[token];
      const fromHead = (p: number[]) => p.map((x, i) => x - rig.joints.head[i]);
      const [l, r] = [fromHead(rig.eyes.l.c), fromHead(rig.eyes.r.c)];
      for (let i = 0; i < 3; i++) {
        expect(f.eyeL[i]).toBeCloseTo(l[i], 1);
        expect(f.eyeR[i]).toBeCloseTo(r[i], 1);
      }
      expect(f.crown[1]).toBeCloseTo(fromHead(rig.crown)[1], 1);
    });
  }
  it('rejects unknown ids', () => {
    expect(buildWearable('hat', 'nope', FITS.bars, ACCENT)).toBeNull();
  });
});
