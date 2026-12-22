import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CharId } from './cast';
import type { Expr } from './motion';

// How each character holds themselves when nothing else is going on: their signature poses. A stance is
// data: where each wrist rests, which way fingers and palm face, how the body and head are held. The actor
// moves between them slowly and lets every gesture play on top.
//
// Seat frame: origin on the floor under the chair, facing −z, the character's right hand is +x. The felt is
// at y ≈ 38.7 and the table's edge at z = −12.

type V3 = [number, number, number];

/** How far a figure is raised to stand. Standing stances are written from the floor up. */
export const STANDING = 20;

export interface Hand {
  /** The wrist, in the seat frame; with `face`, relative to the mouth, so it follows the head. */
  at: V3;
  face?: boolean;
  /** Which way the fingers point and which way the palm faces. */
  f: V3;
  p: V3;
  /** Finger curl: 0 flat, 1.7 a fist. */
  grip?: number;
  /** Where the elbow would like to be. */
  elbow?: V3;
}

export interface Stance {
  R: Hand;
  L: Hand;
  /** Added turns (radians): x leans back (+) or forward (−), y turns, z tilts. */
  chest?: V3;
  head?: V3;
  hips?: V3;
  /** Standing: where the feet go (x, z), right then left. */
  feet?: [number, number, number, number];
  expr?: Expr;
}

export interface StanceSet {
  /** At the table. The first is the attentive one, held while it is this character's turn. */
  table: Stance[];
  /** In an armchair with nothing in front. */
  lounge: Stance[];
  /** On their feet. */
  stand: Stance[];
}

const DOWN: V3 = [0, -1, 0];
/** The same hand on the other side of the body. */
const mirror = (h: Hand): Hand => ({
  ...h,
  at: [-h.at[0], h.at[1], h.at[2]],
  f: [-h.f[0], h.f[1], h.f[2]],
  p: [-h.p[0], h.p[1], h.p[2]],
  ...(h.elbow ? { elbow: [-h.elbow[0], h.elbow[1], h.elbow[2]] as V3 } : {}),
});

/** A hand lying on the felt: how far out, how far in, turned inward by `turn`. */
const flat = (x: number, z: number, turn = 0.1, grip = 0.35, y = 40.2): Hand => ({ at: [x, y, z], f: [-turn * Math.sign(x || 1), 0, -1], p: DOWN, grip });
/** A hand on the arm of the chair. */
const armrest = (side: 1 | -1, z = -8.5, grip = 0.55): Hand => ({ at: [13.8 * side, 31.3, z], f: [0, -0.25, -1], p: DOWN, grip, elbow: [18 * side, 30, 8] });
/** A hand resting on the thigh. */
const thigh = (side: 1 | -1, z = -12.5): Hand => ({ at: [5.6 * side, 32.4, z], f: [-0.25 * side, -0.2, -1], p: DOWN, grip: 0.3 });
/** An arm hanging at the side, standing. */
const hang = (side: 1 | -1, x = 10.6, z = -1.5): Hand => ({ at: [x * side, 44.6, z], f: [-0.05 * side, -1, -0.12], p: [-1 * side, 0, 0], grip: 0.5, elbow: [22 * side, 56, 12] });
/** A hand on the hip, elbow out, standing. */
const onHip = (side: 1 | -1): Hand => ({ at: [9.6 * side, 53.5, 1.2], f: [-0.45 * side, -0.62, -0.6], p: [-0.9 * side, 0, 0.35], grip: 0.4, elbow: [26 * side, 60, 8] });

export const STANCES: Record<CharId, StanceSet> = {
  // The queen of the card room: chin on her hand, fingertips at her temple. Never in a hurry.
  vivienne: {
    table: [
      { R: flat(8.2, -16.8, 0.5), L: flat(-7, -15.4, 0.75, 0.3), chest: [-0.07, 0.06, 0], head: [0, 0, 0.05] },
      {
        R: { at: [1.9, -6.3, 0.4], face: true, f: [-0.88, 0.42, -0.1], p: [-0.35, -0.9, 0.1], grip: 0.75, elbow: [11, 36, -18] },
        L: { at: [-0.5, 40.4, -15.6], f: [1, 0, -0.2], p: DOWN, grip: 0.3, elbow: [-15, 38, -8] },
        chest: [-0.2, 0.05, 0.03],
        head: [0.03, 0, 0.12],
      },
      {
        R: { at: [6.4, -2.2, 3.4], face: true, f: [-0.32, 0.94, 0.05], p: [-0.95, -0.2, 0.2], grip: 0.6, elbow: [17, 38, -10] },
        L: flat(-8.8, -14.6, 0.5),
        chest: [0.0, -0.1, -0.05],
        head: [0.02, 0.04, -0.12],
      },
    ],
    lounge: [
      { R: armrest(1), L: { at: [-1, 33.2, -11], f: [0.9, -0.1, -0.45], p: DOWN, grip: 0.3 }, chest: [0.05, 0.12, 0], head: [0, 0, 0.09] },
      { R: { at: [6.2, -3, 2.6], face: true, f: [-0.3, 0.95, 0.05], p: [-0.95, -0.2, 0.2], grip: 0.6, elbow: [19, 36, 2] }, L: thigh(-1), chest: [0.04, -0.12, -0.12], head: [0, 0, -0.1] },
    ],
    stand: [
      { R: onHip(1), L: hang(-1, 11), chest: [0.03, 0.1, 0.05], head: [0.02, -0.04, 0.07], hips: [0.9, 0, 0], feet: [3.4, -3.2, -3.6, 0.6] },
      { R: { at: [5, -4.4, 2], face: true, f: [-0.45, 0.88, 0.1], p: [-0.9, -0.3, 0.3], grip: 0.6, elbow: [14, 58, -8] }, L: { at: [3.4, 57, -8.4], f: [0.95, 0.1, 0.25], p: [0, -0.4, 0.9], grip: 0.5, elbow: [-14, 56, -4] }, chest: [0.04, -0.08, -0.04], head: [0, 0, -0.08], hips: [-0.9, 0, 0], feet: [3, -1, -3.4, -2.6] },
    ],
  },
  // The crypto hotshot: leans in to a deal, leans back when he is up.
  jet: {
    table: [
      { R: { at: [2.7, 41.3, -17.2], f: [-0.75, 0.05, -0.66], p: [-0.45, -0.88, 0], grip: 0.8, elbow: [14, 38, -8] }, L: { at: [-2.7, 41, -16.8], f: [0.75, 0.05, -0.66], p: [0.45, -0.88, 0], grip: 0.8, elbow: [-14, 38, -8] }, chest: [-0.15, 0, 0] },
      { R: armrest(1, -6), L: flat(-9.5, -14, 0.25, 0.5), chest: [0.16, -0.12, 0.05], head: [-0.06, 0, -0.07] },
      {
        L: { at: [-2.7, -9.6, -0.7], face: true, f: [0.34, 0.93, 0.1], p: [0.5, -0.1, 0.86], grip: 1.25, elbow: [-11, 36, -17] },
        R: { at: [-1.6, 40.6, -14.6], f: [-1, 0, -0.1], p: DOWN, grip: 0.4, elbow: [15, 38, -7] },
        chest: [-0.1, 0.06, 0],
        head: [0.04, 0, -0.06],
      },
    ],
    lounge: [
      { R: armrest(1), L: armrest(-1), chest: [0.1, 0.08, 0.03], head: [-0.03, 0, -0.06] },
      { R: { at: [2.7, -9.6, -0.5], face: true, f: [-0.34, 0.93, 0.1], p: [-0.5, -0.1, 0.86], grip: 1.25, elbow: [18, 34, -2] }, L: thigh(-1), chest: [0.02, 0.05, 0.05], head: [0.03, 0, 0.06] },
    ],
    stand: [
      { R: { at: [9.4, 49, -4.2], f: [-0.25, -0.9, -0.35], p: [-0.9, 0.1, 0.4], grip: 1.1, elbow: [24, 56, 8] }, L: { at: [-9.4, 49, -4.2], f: [0.25, -0.9, -0.35], p: [0.9, 0.1, 0.4], grip: 1.1, elbow: [-24, 56, 8] }, chest: [0.06, 0.1, 0.02], head: [-0.04, -0.05, -0.05], feet: [4.6, -2.4, -4.6, 0.6] },
      { R: { at: [-6.2, 64.5, -7.4], f: [-0.75, 0.25, 0.55], p: [0.3, 0, 0.95], grip: 0.7, elbow: [15, 56, -10] }, L: { at: [6.4, 62, -8.6], f: [0.8, -0.1, 0.5], p: [-0.2, 0, 0.95], grip: 0.7, elbow: [-15, 54, -10] }, chest: [0.08, -0.06, 0], head: [0.02, 0, 0.05], feet: [4.8, 0, -4.8, -1.6] },
    ],
  },
  // The gold magnate: takes up the whole side of the table.
  lou: {
    table: [
      { R: flat(15.4, -13.6, -0.18, 0.3), L: flat(-15.4, -13.6, -0.18, 0.3), chest: [-0.11, 0, 0], head: [0.03, 0, 0] },
      { R: { at: [9.6, 51.5, -14.5], f: [-0.25, 0.94, -0.2], p: [-0.75, 0.05, 0.65], grip: 0.95, elbow: [15, 37, -15] }, L: flat(-14.5, -13.6, 0, 0.4), chest: [-0.02, -0.08, -0.03], head: [0, 0, -0.05] },
      { R: { at: [-6.4, 46.8, -9.6], f: [-0.82, 0.16, 0.5], p: [0.25, 0, 0.95], grip: 0.7, elbow: [17, 41, -11] }, L: { at: [6.4, 44.6, -10.8], f: [0.86, -0.08, 0.45], p: [-0.2, 0, 0.95], grip: 0.7, elbow: [-17, 40, -11] }, chest: [0.1, 0, 0], head: [-0.03, 0, 0] },
    ],
    lounge: [
      { R: armrest(1), L: armrest(-1), chest: [0.08, 0, 0], head: [0.02, 0, 0] },
      { R: { at: [10.5, 47, -11], f: [-0.25, 0.94, -0.2], p: [-0.75, 0.05, 0.65], grip: 0.95, elbow: [17, 30, -3] }, L: armrest(-1), chest: [0.05, -0.08, -0.03], head: [0, 0, -0.05] },
    ],
    stand: [
      { R: { at: [8, 52.5, -5.6], f: [-0.6, -0.55, -0.4], p: [-0.5, 0, 0.85], grip: 0.9, elbow: [26, 58, 4] }, L: hang(-1, 13), chest: [0.05, 0.08, 0], head: [0.03, -0.04, 0], feet: [5.4, -2, -5.4, 0.4] },
      { R: { at: [-6.6, 66, -8.4], f: [-0.82, 0.16, 0.5], p: [0.25, 0, 0.95], grip: 0.7, elbow: [18, 58, -10] }, L: { at: [6.6, 63.5, -9.8], f: [0.86, -0.08, 0.45], p: [-0.2, 0, 0.95], grip: 0.7, elbow: [-18, 57, -10] }, chest: [0.08, 0, 0], head: [-0.02, 0, 0], feet: [5.4, 0, -5.4, 0] },
    ],
  },
  // The maverick inventor: always half out of her chair.
  ida: {
    table: [
      { R: { at: [-3.6, 41.5, -16.8], f: [-1, 0, -0.16], p: DOWN, grip: 0.4, elbow: [14, 38, -9] }, L: { at: [3.6, 40.3, -14.8], f: [1, 0, -0.16], p: DOWN, grip: 0.4, elbow: [-14, 38, -9] }, chest: [-0.24, 0, 0], head: [0.06, 0, 0] },
      {
        L: { at: [-1.4, -6.6, 0], face: true, f: [0.28, 0.93, 0.2], p: [0.5, -0.1, 0.85], grip: 1.6, elbow: [-11, 36, -18] },
        R: flat(8.4, -16, 0.4, 0.45),
        chest: [-0.2, -0.05, 0.02],
        head: [0.03, 0, -0.1],
      },
      { R: { at: [6.6, 0.4, 2.6], face: true, f: [-0.38, 0.9, 0.2], p: [-0.95, -0.25, 0.1], grip: 0.8, elbow: [16, 38, -11] }, L: flat(-8, -15.4, 0.4), chest: [-0.08, 0.1, 0], head: [0.02, 0, 0.12] },
    ],
    lounge: [
      { R: thigh(1), L: armrest(-1), chest: [-0.03, 0.1, 0], head: [0, 0, 0.08] },
      { R: armrest(1), L: { at: [-1.6, -6.6, 0.4], face: true, f: [0.28, 0.93, 0.2], p: [0.5, -0.1, 0.85], grip: 1.6, elbow: [-19, 34, -2] }, chest: [-0.02, -0.05, 0.06], head: [0.03, 0, -0.1] },
    ],
    stand: [
      { R: onHip(1), L: onHip(-1), chest: [0.05, 0.06, 0], head: [0.04, -0.03, 0.05], feet: [4, -1.8, -4, 0.6] },
      { R: hang(1, 11), L: { at: [-3.4, 62, -9], f: [0.6, 0.75, 0.1], p: [0.4, 0, 0.9], grip: 0.9, elbow: [-16, 52, -6] }, chest: [0.02, -0.08, 0], head: [0.02, 0.05, -0.08], feet: [3.4, -2.8, -4, 0.4] },
    ],
  },
  // The thrifty heiress: folded hands, pearls, and a careful eye on every cent.
  agatha: {
    table: [
      { R: { at: [2.7, 41.7, -16.4], f: [-0.8, 0, -0.6], p: [-0.12, -0.98, 0], grip: 0.4, elbow: [14, 38, -7] }, L: { at: [-2.9, 40.4, -15.8], f: [0.8, 0, -0.6], p: DOWN, grip: 0.4, elbow: [-14, 38, -7] }, chest: [-0.05, 0, 0], head: [0.03, 0, 0.05] },
      {
        L: { at: [-5, -5.2, 1.6], face: true, f: [0.42, 0.88, 0.1], p: [0.72, -0.35, 0.6], grip: 0.85, elbow: [-14, 36, -15] },
        R: { at: [-0.4, 40.4, -15.4], f: [-1, 0, -0.2], p: DOWN, grip: 0.35, elbow: [15, 38, -8] },
        chest: [-0.14, 0, 0.04],
        head: [0.02, 0, -0.14],
      },
      { R: { at: [4.4, 45.4, -9.4], f: [-0.6, 0.78, 0.18], p: [-0.3, -0.05, 0.95], grip: 0.55, elbow: [15, 33, -6] }, L: flat(-7.6, -15.2, 0.6), chest: [0.03, 0.06, 0], head: [0.05, 0, 0.07] },
    ],
    lounge: [
      { R: { at: [2.6, 33.6, -12], f: [-0.8, -0.1, -0.6], p: DOWN, grip: 0.35 }, L: { at: [-2.8, 32.6, -11.6], f: [0.8, -0.1, -0.6], p: DOWN, grip: 0.35 }, chest: [0.02, 0.06, 0], head: [0.03, 0, 0.06] },
      { R: { at: [4.4, 45.4, -9.4], f: [-0.6, 0.78, 0.18], p: [-0.3, -0.05, 0.95], grip: 0.55, elbow: [15, 33, -6] }, L: armrest(-1), chest: [0.04, 0.04, 0], head: [0.05, 0, 0.07] },
    ],
    stand: [
      { R: { at: [2.6, 53.4, -8.6], f: [-0.75, -0.55, 0.1], p: [-0.2, 0, 0.98], grip: 0.4, elbow: [18, 57, 2] }, L: { at: [-2.8, 52.6, -8], f: [0.75, -0.55, 0.1], p: [0.2, 0, 0.98], grip: 0.4, elbow: [-18, 57, 2] }, chest: [0.03, 0.05, 0], head: [0.03, -0.03, 0.06], feet: [2.6, -1.6, -2.8, 0.4] },
      { R: { at: [4.4, 65.4, -9.2], f: [-0.6, 0.78, 0.18], p: [-0.3, -0.05, 0.95], grip: 0.55, elbow: [15, 53, -4] }, L: onHip(-1), chest: [0.04, -0.06, 0], head: [0.05, 0.03, 0.07], hips: [-0.7, 0, 0], feet: [2.8, 0.2, -3, -2.4] },
    ],
  },
  // The vain dandy: steepled fingers and a permanent sigh.
  percival: {
    table: [
      { R: { at: [5, 45.6, -16.4], f: [-0.4, 0.91, -0.1], p: [-0.91, -0.4, 0], grip: 0.02, elbow: [15, 36, -13] }, L: { at: [-5, 45.6, -16.4], f: [0.4, 0.91, -0.1], p: [0.91, -0.4, 0], grip: 0.02, elbow: [-15, 36, -13] }, chest: [-0.09, 0, 0], head: [0.07, 0, 0] },
      { R: { at: [6.9, -5.8, 3.4], face: true, f: [-0.1, 0.98, 0.14], p: [-0.98, -0.1, 0.02], grip: 0.5, elbow: [17, 36, -12] }, L: { at: [-0.8, 40.4, -15.2], f: [1, 0, -0.15], p: DOWN, grip: 0.35, elbow: [-15, 38, -8] }, chest: [-0.1, -0.1, -0.05], head: [0.05, 0.03, -0.13] },
      { L: { at: [-4.2, 47.2, -8.8], f: [0.55, 0.8, 0.12], p: [0.35, -0.1, 0.92], grip: 1.05, elbow: [-17, 41, -8] }, R: flat(10.8, -14.6, 0.1), chest: [0.07, 0.08, 0], head: [0.1, 0, 0.04] },
    ],
    lounge: [
      { R: armrest(1), L: { at: [-1, 33.4, -11.4], f: [0.9, -0.1, -0.4], p: DOWN, grip: 0.35 }, chest: [0.08, 0.08, 0], head: [0.07, 0, 0.05] },
      { R: { at: [6.9, -5.8, 3.4], face: true, f: [-0.1, 0.98, 0.14], p: [-0.98, -0.1, 0.02], grip: 0.5, elbow: [19, 34, 0] }, L: armrest(-1), chest: [0.03, -0.1, -0.1], head: [0.05, 0.03, -0.1] },
    ],
    stand: [
      { R: { at: [4, 66.6, -8.2], f: [-0.55, 0.8, 0.12], p: [-0.35, -0.1, 0.92], grip: 1.05, elbow: [17, 57, -4] }, L: hang(-1, 11.4), chest: [0.06, 0.1, 0], head: [0.09, -0.05, 0.03], feet: [3.8, -2.8, -3.8, 0.8] },
      { R: hang(1, 11.4), L: onHip(-1), chest: [0.05, -0.1, 0], head: [0.08, 0.05, -0.05], hips: [-0.6, 0, 0], feet: [3.6, 0.6, -3.8, -2.6] },
    ],
  },
};

/** The plain rest: both hands on the felt. Used through the viewer's own eyes, where a raised hand would hide the table. */
export const PLAIN: Stance = { R: flat(10.5, -15), L: flat(-10.5, -15) };

export { mirror };

const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const M = new Matrix4();

/** The hand's turn (character space) from where the fingers point and the palm faces. The bone's −y is the fingers, −z the palm. */
export function handTurn(f: V3, p: V3, out: Quaternion): Quaternion {
  Y.set(-f[0], -f[1], -f[2]).normalize();
  Z.set(-p[0], -p[1], -p[2]);
  Z.addScaledVector(Y, -Z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
