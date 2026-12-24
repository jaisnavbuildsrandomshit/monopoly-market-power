import { BufferAttribute, type BufferGeometry, Color, Euler, type Material, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../../cosmetics/types';
import type { Shared } from './materials';
import type { Pose } from './model';

// The control rig: a tree of plain Object3D "bones" that the gestures pose. Arms are posed by two-bone IK
// so hands land exactly where a gesture puts them (on the felt, on a chip, on a cage bar), and loose
// things (hair, earrings) ride on damped springs that lag and settle behind every move. model.ts makes the
// sculpted body follow it. The Builder below merges simple shapes for chairs and props.

export type BoneName =
  | 'root'
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'browL'
  | 'browR'
  | 'lidL'
  | 'lidR'
  | 'eyeL'
  | 'eyeR'
  | 'pupilL'
  | 'pupilR'
  | 'mouth'
  | 'smile'
  | 'teeth'
  | 'shoulderL'
  | 'shoulderR'
  | 'armL'
  | 'armR'
  | 'foreL'
  | 'foreR'
  | 'handL'
  | 'handR'
  | 'thighL'
  | 'thighR'
  | 'shinL'
  | 'shinR';

export interface Jiggle {
  bone: Object3D;
  /** How far it swings per unit of acceleration, its stiffness and damping, and its limit (radians). */
  gain: number;
  k: number;
  c: number;
  limit: number;
  ax: number;
  az: number;
  vx: number;
  vz: number;
  prev: Vector3;
  vel: Vector3;
  rest: Quaternion;
  ready: boolean;
}

export interface Rig {
  root: Object3D;
  bones: Record<BoneName, Object3D>;
  jiggles: Jiggle[];
  /** Spring bones by name (hair, earrings, a ponytail). */
  springs: Record<string, Object3D>;
  /** Upper and lower arm lengths. */
  l1: { L: number; R: number };
  l2: { L: number; R: number };
  /** Where the hips and the mouth are when seated. */
  hips: Vector3;
  headAt: Vector3;
  mouthAt: Vector3;
  /** How much bigger than life the head is: hands that touch it stay outside. */
  grown: number;
  /** A shoulder in the bind pose. */
  shoulderAt: Vector3;
  /** Named props the gags show and hide (a phone, a lorgnette, a coin...). */
  props: Record<string, Object3D>;
  materials: Material[];
  /** Meshes hidden when this is the viewer's own character (head, body: everything but the arms). */
  firstPersonHidden: Object3D[];
  /** True while the viewer sits in this seat. */
  firstPerson?: boolean;
  /** What the actor asks of the visible body this frame, beyond the control bones. */
  pose: Pose;
  /** Moves the visible body to match the control bones and the pose (null until the model has loaded). */
  drive: (() => void) | null;
  /** A last world transform for the visible body, on top of the pose (see lens.ts). */
  lens?: Matrix4 | null;
  /** The sculpted body, once attached. */
  model?: { shared: Shared; groups: Record<'head' | 'body' | 'arm', Object3D[]>; body: Object3D; restyle: (look: Look) => void };
  /** Dithered fade, 0 to 1. */
  fade: (opacity: number) => void;
  dispose: () => void;
}

/** Records shapes per bone and material and merges them. */
export class Builder {
  private parts = new Map<Object3D, Map<Material, BufferGeometry[]>>();
  readonly bones = {} as Record<BoneName, Object3D>;
  readonly materials = new Set<Material>();

  bone(name: BoneName, parent: Object3D | null, x = 0, y = 0, z = 0): Object3D {
    const b = new Object3D();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    this.bones[name] = b;
    return b;
  }

  /** Adds a shape to a bone. The geometry is consumed (transformed in place). */
  add(bone: Object3D, geo: BufferGeometry, mat: Material, opts: { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] | number; c?: string } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (opts.s !== undefined) {
      const s = typeof opts.s === 'number' ? [opts.s, opts.s, opts.s] : opts.s;
      g.scale(s[0], s[1], s[2]);
    }
    if (opts.r) {
      g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(opts.r[0], opts.r[1], opts.r[2])));
    }
    if (opts.p) g.translate(opts.p[0], opts.p[1], opts.p[2]);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    const col = new Color(opts.c ?? '#ffffff');
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new BufferAttribute(arr, 3));
    let byMat = this.parts.get(bone);
    if (!byMat) {
      byMat = new Map();
      this.parts.set(bone, byMat);
    }
    const list = byMat.get(mat) ?? [];
    list.push(g);
    byMat.set(mat, list);
    this.materials.add(mat);
    return this;
  }

  /** Merges the recorded shapes into one mesh per bone and material. */
  build(): Map<Object3D, Mesh[]> {
    const out = new Map<Object3D, Mesh[]>();
    for (const [bone, byMat] of this.parts) {
      const meshes: Mesh[] = [];
      for (const [mat, list] of byMat) {
        const geo = mergeGeometries(list);
        if (!geo) continue;
        geo.computeBoundingSphere();
        const m = new Mesh(geo, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        bone.add(m);
        meshes.push(m);
      }
      out.set(bone, meshes);
    }
    return out;
  }
}

export function makeJiggle(bone: Object3D, gain: number, k = 90, c = 7, limit = 0.5): Jiggle {
  return { bone, gain, k, c, limit, ax: 0, az: 0, vx: 0, vz: 0, prev: new Vector3(), vel: new Vector3(), rest: bone.quaternion.clone(), ready: false };
}

const tw = new Vector3();
const tv = new Vector3();
const ta = new Vector3();
const tq = new Quaternion();
const tq2 = new Quaternion();
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** Damped springs: each jiggle bone swings against the acceleration of its origin, then settles. */
export function stepJiggles(list: Jiggle[], dt: number) {
  if (dt <= 0) return;
  for (const j of list) {
    j.bone.getWorldPosition(tw);
    if (!j.ready) {
      j.prev.copy(tw);
      j.vel.set(0, 0, 0);
      j.ready = true;
      continue;
    }
    tv.subVectors(tw, j.prev).divideScalar(dt);
    ta.subVectors(tv, j.vel).divideScalar(dt);
    j.prev.copy(tw);
    j.vel.copy(tv);
    // Acceleration in the parent's frame: lag behind it.
    if (j.bone.parent) {
      j.bone.parent.getWorldQuaternion(tq).invert();
      ta.applyQuaternion(tq);
    }
    ta.clampLength(0, 4000);
    const tx = MathClamp(ta.z * j.gain * 0.0004, j.limit);
    const tz = MathClamp(-ta.x * j.gain * 0.0004, j.limit);
    const tyBounce = MathClamp(ta.y * j.gain * 0.0002, j.limit * 0.5);
    j.vx += ((tx - tyBounce) - j.ax) * j.k * dt - j.vx * j.c * dt;
    j.vz += (tz - j.az) * j.k * dt - j.vz * j.c * dt;
    j.ax = MathClamp(j.ax + j.vx * dt, j.limit);
    j.az = MathClamp(j.az + j.vz * dt, j.limit);
    tq.setFromAxisAngle(X, j.ax);
    tq2.setFromAxisAngle(Z, j.az);
    j.bone.quaternion.copy(j.rest).multiply(tq).multiply(tq2);
  }
}

function MathClamp(v: number, lim: number) {
  return v < -lim ? -lim : v > lim ? lim : v;
}

// ---------------------------------------------------------------------------
// Two-bone IK for the arms.
// ---------------------------------------------------------------------------

const S = new Vector3();
const E = new Vector3();
const dir = new Vector3();
const bend = new Vector3();
const yAxis = new Vector3();
const xAxis = new Vector3();
const zAxis = new Vector3();
const basis = new Matrix4();
const qWorld = new Quaternion();
const qParent = new Quaternion();

/**
 * Points `upper` (whose child `lower` sits at (0, -l1, 0)) so the end of `lower` (at (0, -l2, 0)) reaches
 * `target` (world), with the elbow bending toward `pole` (world). Bones hang along their local −y.
 */
export function solveArm(upper: Object3D, lower: Object3D, l1: number, l2: number, target: Vector3, pole: Vector3) {
  upper.parent!.updateWorldMatrix(true, false);
  upper.getWorldPosition(S);
  dir.subVectors(target, S);
  let d = dir.length();
  const max = (l1 + l2) * 0.999;
  d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(max, d));
  dir.normalize();
  // The bend direction: the pole, made perpendicular to the reach.
  bend.subVectors(pole, S);
  bend.addScaledVector(dir, -bend.dot(dir));
  if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0).addScaledVector(dir, -dir.y);
  bend.normalize();
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)));
  E.copy(S).addScaledVector(dir, Math.cos(a) * l1).addScaledVector(bend, Math.sin(a) * l1);
  // Upper arm: −y toward the elbow, z toward the bend side.
  orient(upper, S, E, bend);
  upper.updateWorldMatrix(false, false);
  const T = tv.copy(S).addScaledVector(dir, d);
  orient(lower, E, T, bend);
}

/** Where the elbow of such an arm would be, without moving anything. */
export function elbowOf(from: Vector3, l1: number, l2: number, target: Vector3, pole: Vector3, out: Vector3): Vector3 {
  dir.subVectors(target, from);
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min((l1 + l2) * 0.999, dir.length()));
  dir.normalize();
  bend.subVectors(pole, from);
  bend.addScaledVector(dir, -bend.dot(dir));
  if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0).addScaledVector(dir, -dir.y);
  bend.normalize();
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return out.copy(from).addScaledVector(dir, Math.cos(a) * l1).addScaledVector(bend, Math.sin(a) * l1);
}

function orient(bone: Object3D, from: Vector3, to: Vector3, side: Vector3) {
  yAxis.subVectors(from, to).normalize();
  xAxis.crossVectors(yAxis, side);
  if (xAxis.lengthSq() < 1e-8) xAxis.set(1, 0, 0);
  xAxis.normalize();
  zAxis.crossVectors(xAxis, yAxis).normalize();
  basis.makeBasis(xAxis, yAxis, zAxis);
  qWorld.setFromRotationMatrix(basis);
  bone.parent!.getWorldQuaternion(qParent).invert();
  bone.quaternion.copy(qParent.multiply(qWorld));
}
