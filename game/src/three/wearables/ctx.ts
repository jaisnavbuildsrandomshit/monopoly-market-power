import { Group, type Object3D, type Vector3 } from 'three';
import { Build, Parts } from './kit';
import { skullOf, type Fit, type Skull } from './fit';
import type { Wearable } from './types';

/** What every builder gets: the head measurements, the skull model, the accent colour and a build in progress. */
export interface Ctx {
  fit: Fit;
  s: Skull;
  accent: string;
  b: Build;
  /** A friendly size unit: a quarter of the head radius. */
  u: number;
  /** Inflated skull half sizes (skull plus hair). */
  a: number;
  bb: number;
  c: number;
  /** Centre of the skull (hats are built relative to it). */
  pivot: Group;
  /** Parts that do not tilt with the hat (straps, elastic). */
  fixed: Parts;
}

export function makeCtx(fit: Fit, accent: string): Ctx {
  const s = skullOf(fit);
  const b = new Build();
  const pivot = new Group();
  pivot.position.set(s.cx, s.cy, s.cz);
  b.group.add(pivot);
  const m = s.R * 0.02;
  return { fit, s, accent, b, u: s.R / 4, a: s.rx + s.hair + m, bb: s.ry + s.hair + m, c: s.rz + s.hair + s.backPad / 2 + m, pivot, fixed: new Parts() };
}

/** Skull cross-section half width at height dy above the skull centre (inflated by hair). */
export const snugX = (c: Ctx, dy: number) => c.a * Math.sqrt(Math.max(0, 1 - (dy / c.bb) ** 2));
export const snugZ = (c: Ctx, dy: number) => c.c * Math.sqrt(Math.max(0, 1 - (dy / c.bb) ** 2));

/** Finishes the build into the pivot and makes the Wearable. */
export function wrap(c: Ctx, extra: Partial<Wearable> = {}, into: Object3D = c.pivot): Wearable {
  c.b.finish(into);
  for (const m of c.fixed.build()) c.pivot.add(m);
  const b = c.b;
  return { object: b.group, update: b.updaters.length ? (dt: number, t: number, sway: Vector3) => b.update(dt, t, sway) : undefined, dispose: () => b.dispose(), ...extra };
}
