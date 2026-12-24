import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CharId } from './cast';
import type { Shape, ShapeName } from './hands';
import type { Habit } from './habits';
import type { Expr } from './clip';
import type { ThingName } from './things';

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
  /** What the fingers do (hands.ts). */
  shape?: ShapeName | Shape;
  /** Where the elbow would like to be. */
  elbow?: V3;
  /** What it is holding (right hand only). */
  hold?: ThingName;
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
  /** The small thing the hands keep doing. */
  habit?: Habit;
  /** The hands belong together: when a gesture takes one away, the other goes down too. */
  both?: boolean;
}

export interface StanceSet {
  /** At the table. The first is the attentive one, held while it is this character's turn. */
  table: Stance[];
  /** Their hands as they see them themselves: low, so they never hide the board. */
  own: Stance[];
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
/** The same on both sides. */
const pair = (h: Hand): Pick<Stance, 'R' | 'L' | 'both'> => ({ R: h, L: mirror(h), both: true });

type S = ShapeName | Shape;
/** The wrist on the leather rail, the hand lying over it with its fingertips on the cloth. `turn` points it inward. */
const rail = (side: 1 | -1, x: number, turn = 0.15, shape: S = 'drape', z = -14, y = 43): Hand => ({ at: [x * side, y, z], f: [-turn * side, -0.36, -0.92], p: [0, -0.92, 0.36], shape, elbow: [(Math.abs(x) + 6) * side, 41, -1] });
/** The whole forearm along the rail, across the body. */
const across = (side: 1 | -1, x: number, shape: S = 'rest', z = -14.4, y = 43): Hand => ({ at: [x * side, y, z], f: [-0.95 * side, -0.1, -0.28], p: DOWN, shape, elbow: [15 * side, 42, -10] });
/** In the lap, under the table. */
const lap = (side: 1 | -1): Hand => ({ at: [5 * side, 33.4, -8], f: [-0.5 * side, -0.2, -0.85], p: DOWN, shape: 'rest', elbow: [17 * side, 36, 4] });
/** A hand on the arm of the chair. */
const armrest = (side: 1 | -1, z = -8.5, shape: S = 'drape'): Hand => ({ at: [13.8 * side, 32, z], f: [0, -0.3, -0.95], p: DOWN, shape, elbow: [18 * side, 30, 8] });
/** A hand resting on the thigh. */
const thigh = (side: 1 | -1, z = -12.5): Hand => ({ at: [5.6 * side, 32.4, z], f: [-0.25 * side, -0.2, -1], p: DOWN, shape: 'rest' });
/** An arm hanging at the side, standing. */
const hang = (side: 1 | -1, x = 10.6, z = -1.5, shape: S = 'limp'): Hand => ({ at: [x * side, 44.6, z], f: [-0.05 * side, -1, -0.12], p: [-1 * side, 0, 0], shape, elbow: [22 * side, 56, 12] });
/** A hand on the hip, elbow out, standing. */
const onHip = (side: 1 | -1, shape: S = 'cup'): Hand => ({ at: [9.6 * side, 53.5, 1.2], f: [-0.45 * side, -0.62, -0.6], p: [-0.9 * side, 0, 0.35], shape, elbow: [26 * side, 60, 8] });
/** Holding something that must stay upright: the fingers point along (x, z), the thumb is on top. */
const level = (at: V3, x: number, z: number, shape: S, hold: ThingName, elbow: V3 = [14, 41, -8]): Hand => ({ at, f: [x, 0, z], p: [z, 0, -x], shape, hold, elbow });

export const STANCES: Record<CharId, StanceSet> = {
  // The stunt pilot cannot sit still and does not see why she should.
  zara: {
    table: [
      // In on her forearms, sunglasses going round on one finger.
      { R: { at: [7, 47.6, -16.6], f: [-0.4, 0.3, -0.87], p: [-0.87, -0.2, 0.3], shape: 'tips', hold: 'toy', elbow: [13, 41, -9] }, L: across(-1, -1.6), chest: [-0.15, 0.06, 0], head: [0, 0, -0.07], habit: 'twirl' },
      // Hands behind her head, elbows wide: the race is over and she won it.
      { ...pair({ at: [5.4, 4.6, 10.4], face: true, f: [-0.93, 0.16, 0.2], p: [-0.2, 0, -0.98], shape: 'clasp', elbow: [24, 66, 4] }), chest: [0.2, 0, 0], head: [-0.1, 0, 0.04], expr: 'smug' },
      // One arm over the back of the chair, two fingers beating time on the rail.
      { R: { at: [19, 49, 7.5], f: [0.1, -0.96, 0.22], p: [-0.95, -0.1, -0.25], shape: 'limp', elbow: [22, 56, 4] }, L: rail(-1, 8.4, 0.3, 'two'), chest: [0.13, -0.26, 0.05], head: [-0.03, 0.12, -0.06], habit: 'tapL' },
      // Jaw on her fist, grinning at whatever is about to go wrong.
      { L: { at: [-3.4, -6.6, 0.6], face: true, f: [0.32, 0.93, 0.1], p: [0.5, -0.1, 0.86], shape: 'softfist', elbow: [-9, 42, -14] }, R: across(1, -2.4, 'loose'), chest: [-0.17, 0.1, -0.05], head: [0.03, 0, -0.1], expr: 'dare' },
      // Both hands on her collar, like the picture on the poster.
      { R: { at: [6.4, 49.4, -9.6], f: [-0.62, 0.62, 0.42], p: [-0.35, -0.2, 0.9], shape: 'fist', elbow: [17, 43, -4] }, L: { at: [-6.4, 48.6, -9.4], f: [0.62, 0.62, 0.42], p: [0.35, -0.2, 0.9], shape: 'fist', elbow: [-17, 43, -4] }, chest: [0.12, 0.05, 0.02], head: [-0.05, 0, 0.05], both: true },
    ],
    own: [
      { R: rail(1, 8.6, 0.2), L: rail(-1, 11, 0.35, 'two'), habit: 'tapL' },
      { R: { at: [9.4, 44.4, -16.4], f: [-0.3, 0.05, -0.95], p: [-0.8, -0.55, 0.2], shape: 'tips', hold: 'toy' }, L: rail(-1, 10.6, 0.2, 'rest'), habit: 'twirl' },
    ],
    lounge: [
      { R: armrest(1), L: armrest(-1, -8.5, 'fist'), chest: [0.1, 0.08, 0.03], head: [-0.03, 0, -0.06] },
      { R: { at: [2.7, -9.6, -0.5], face: true, f: [-0.34, 0.93, 0.1], p: [-0.5, -0.1, 0.86], shape: 'softfist', elbow: [18, 34, -2] }, L: thigh(-1), chest: [0.02, 0.05, 0.05], head: [0.03, 0, 0.06] },
    ],
    stand: [
      // Thumbs hooked into the pockets of her jacket.
      { R: { at: [9.4, 49, -4.2], f: [-0.25, -0.9, -0.35], p: [-0.9, 0.1, 0.4], shape: 'loose', elbow: [24, 56, 8] }, L: { at: [-9.4, 49, -4.2], f: [0.25, -0.9, -0.35], p: [0.9, 0.1, 0.4], shape: 'loose', elbow: [-24, 56, 8] }, chest: [0.06, 0.1, 0.02], head: [-0.04, -0.05, -0.05], feet: [4.6, -2.4, -4.6, 0.6] },
      // Arms folded, weight on one leg, glasses swinging.
      { R: { at: [8, 66, -10], f: [-0.4, 0.4, -0.82], p: [-0.85, -0.25, 0.4], shape: 'tips', hold: 'toy', elbow: [16, 56, -6] }, L: { at: [6.4, 60, -8.2], f: [0.88, 0.06, 0.4], p: [-0.2, -0.2, 0.95], shape: 'rest', elbow: [-15, 54, -8] }, chest: [0.08, -0.06, 0], head: [0.02, 0, 0.05], feet: [4.8, 0, -4.8, -1.6], habit: 'twirl' },
    ],
  },
  // The jewel thief never hurries, and her hands are never where you last saw them.
  ruby: {
    table: [
      // A martini by the stem, turning slowly.
      { R: level([5.4, 47.6, -15.4], -0.82, -0.57, 'stem', 'drink', [12, 42, -11]), L: rail(-1, 5.4, 0.75, 'limp'), chest: [-0.06, 0.08, 0.02], head: [0.02, 0, 0.08], habit: 'swirl' },
      // A ruby walking over her knuckles while the other hand holds her chin.
      { R: { at: [8, 47.4, -16.4], f: [-0.6, 0.02, -0.8], p: [-0.1, -0.99, 0.05], shape: 'cup', hold: 'toy', elbow: [13, 42, -10] }, L: { at: [-4.8, -5.6, 1.4], face: true, f: [0.6, 0.74, -0.1], p: [0.5, -0.5, 0.7], shape: 'limp', elbow: [-10, 42, -13] }, chest: [-0.14, 0.04, -0.03], head: [0.03, -0.05, -0.11], habit: 'knuckle' },
      // Chin on the backs of both hands.
      { ...pair({ at: [3.7, -4.5, -0.6], face: true, f: [-0.95, 0.06, -0.28], p: [-0.04, -0.98, 0.12], shape: 'limp', elbow: [11.5, 42, -13] }), chest: [-0.2, 0, 0], head: [0.05, 0, 0.05], expr: 'sultry' },
      // Leaning back: one arm across, the other hand at her collar.
      { R: { at: [4.2, 50.2, -9.4], f: [-0.55, 0.8, 0.22], p: [-0.25, -0.1, 0.95], shape: 'temple', elbow: [11, 41, -10] }, L: { at: [6.2, 43.6, -10.4], f: [0.93, 0.02, 0.28], p: [-0.05, -0.55, 0.8], shape: 'cup', elbow: [-13, 41, -7] }, chest: [0.09, -0.14, 0.05], head: [0.01, 0.06, 0.1] },
      // Two fingers at her temple, listening for the lie.
      { R: { at: [6.4, -2.2, 3.4], face: true, f: [-0.32, 0.94, 0.05], p: [-0.95, -0.2, 0.2], shape: 'temple', elbow: [13, 42, -11] }, L: across(-1, 1, 'limp'), chest: [-0.06, -0.1, -0.05], head: [0.02, 0.04, -0.13] },
    ],
    own: [
      { R: rail(1, 9, 0.5, 'limp'), L: rail(-1, 9.6, 0.7, 'limp') },
      { R: { at: [9.6, 44.2, -15.6], f: [-0.35, -0.12, -0.93], p: [-0.05, -0.99, 0.12], shape: 'cup', hold: 'toy' }, L: rail(-1, 10, 0.55, 'limp'), habit: 'knuckle' },
    ],
    lounge: [
      { R: armrest(1, -8.5, 'limp'), L: { at: [-1, 33.2, -11], f: [0.9, -0.1, -0.45], p: DOWN, shape: 'limp' }, chest: [0.05, 0.12, 0], head: [0, 0, 0.09] },
      { R: { at: [6.2, -3, 2.6], face: true, f: [-0.3, 0.95, 0.05], p: [-0.95, -0.2, 0.2], shape: 'temple', elbow: [19, 36, 2] }, L: thigh(-1), chest: [0.04, -0.12, -0.12], head: [0, 0, -0.1] },
    ],
    stand: [
      { R: onHip(1, 'limp'), L: hang(-1, 11), chest: [0.03, 0.1, 0.05], head: [0.02, -0.04, 0.07], hips: [0.9, 0, 0], feet: [3.4, -3.2, -3.6, 0.6] },
      { R: level([5.6, 63.5, -12.4], -0.8, -0.6, 'stem', 'drink', [14, 56, -6]), L: { at: [4.4, 56.6, -8.4], f: [0.93, 0.05, 0.3], p: [-0.05, -0.5, 0.85], shape: 'limp', elbow: [-14, 56, -4] }, chest: [0.04, -0.08, -0.04], head: [0, 0, -0.08], hips: [-0.9, 0, 0], feet: [3, -1, -3.4, -2.6], habit: 'swirl' },
    ],
  },
  // The bullion baron takes up his whole side of the table and some of the neighbours'.
  brick: {
    table: [
      // Both fists planted.
      { ...pair({ at: [12.6, 42, -15.6], f: [-0.34, -0.12, -0.93], p: [-0.93, 0.1, 0.34], shape: 'fist', elbow: [24, 47, -5] }), chest: [-0.17, 0, 0], head: [0.09, 0, 0], expr: 'stern' },
      // Going through his beard for an answer.
      { R: { at: [3.6, -8.6, -2.6], face: true, f: [-0.66, 0.68, 0.3], p: [-0.3, 0, 0.95], shape: 'cup', elbow: [15, 43, -13] }, L: rail(-1, 13.6, -0.05, 'loose'), chest: [-0.05, -0.06, -0.02], head: [0.03, 0, -0.05], habit: 'beard' },
      // Arms folded.
      { R: { at: [-6.6, 48.6, -11.6], f: [-0.86, 0.2, 0.46], p: [0.3, 0, 0.95], shape: 'cup', elbow: [18, 43, -11] }, L: { at: [6.6, 45.6, -12.8], f: [0.9, -0.05, 0.42], p: [-0.2, -0.1, 0.97], shape: 'fist', elbow: [-18, 42, -11] }, chest: [0.1, 0, 0], head: [-0.03, 0, 0], both: true },
      // Tossing a gold coin. It always comes down.
      { R: { at: [10.4, 46, -17], f: [-0.4, 0.05, -0.91], p: [-0.9, 0.05, 0.4], shape: [0.35, 1.2, 1.6, 1.7, 1.7, 0, 0.1], hold: 'toy', elbow: [19, 42, -7] }, L: rail(-1, 14.2, 0, 'loose'), chest: [0.02, -0.08, -0.03], head: [0, 0, -0.04], habit: 'coin' },
      // A tumbler that looks small in there.
      { R: level([12.8, 46.4, -15.4], -0.5, -0.86, 'wrap', 'drink', [21, 42, -6]), L: { at: [-13.4, 40.5, -6], f: [0.45, -0.35, -0.82], p: [0.3, -0.9, 0.2], shape: 'fist', elbow: [-25, 46, 0] }, chest: [0.07, -0.12, -0.03], head: [0.01, 0.05, 0] },
      // One fist in the other hand, elbows on the leather.
      { R: { at: [3.8, 50, -17.4], f: [-0.86, 0.4, -0.3], p: [-0.3, -0.1, 0.95], shape: 'fist', elbow: [16, 43, -13] }, L: { at: [-4.2, 49.6, -17], f: [0.86, 0.4, -0.3], p: [0.42, -0.2, 0.88], shape: 'wrap', elbow: [-16, 43, -13] }, chest: [-0.13, 0, 0], head: [0.05, 0, 0], expr: 'glare', both: true },
    ],
    own: [
      { R: rail(1, 11.4, 0, 'loose'), L: rail(-1, 12.4, 0.02, 'loose') },
      { R: { at: [10.6, 43.8, -15.8], f: [-0.3, 0.05, -0.95], p: [-0.94, 0.05, 0.3], shape: [0.35, 1.2, 1.6, 1.7, 1.7, 0, 0.1], hold: 'toy' }, L: rail(-1, 12, 0, 'fist'), habit: 'coin' },
    ],
    lounge: [
      { R: armrest(1, -8.5, 'loose'), L: armrest(-1, -8.5, 'loose'), chest: [0.08, 0, 0], head: [0.02, 0, 0] },
      { R: { at: [3.4, -9, -2], face: true, f: [-0.62, 0.72, 0.3], p: [-0.3, 0, 0.95], shape: 'cup', elbow: [18, 32, -4] }, L: armrest(-1, -8.5, 'fist'), chest: [0.05, -0.08, -0.03], head: [0, 0, -0.05], habit: 'beard' },
    ],
    stand: [
      { R: { at: [8, 52.5, -5.6], f: [-0.6, -0.55, -0.4], p: [-0.5, 0, 0.85], shape: 'loose', elbow: [26, 58, 4] }, L: hang(-1, 13, -1.5, 'loose'), chest: [0.05, 0.08, 0], head: [0.03, -0.04, 0], feet: [5.4, -2, -5.4, 0.4] },
      { R: { at: [-6.6, 66, -8.4], f: [-0.82, 0.16, 0.5], p: [0.25, 0, 0.95], shape: 'cup', elbow: [18, 58, -10] }, L: { at: [6.6, 63.5, -9.8], f: [0.86, -0.08, 0.45], p: [-0.2, 0, 0.95], shape: 'fist', elbow: [-18, 57, -10] }, chest: [0.08, 0, 0], head: [-0.02, 0, 0], feet: [5.4, 0, -5.4, 0] },
    ],
  },
  // The inventor is already three moves ahead and has lost his pencil, which is in his hand.
  vik: {
    table: [
      // Bent over the board, pencil spinning.
      { R: { at: [7, 46.6, -17.4], f: [-0.5, -0.12, -0.86], p: [-0.7, -0.6, 0.4], shape: 'tips', hold: 'toy', elbow: [16, 42, -9] }, L: { at: [-7.2, 43.2, -14.6], f: [0.5, -0.34, -0.8], p: [0.1, -0.92, 0.36], shape: 'splay', elbow: [-18, 43, -7] }, chest: [-0.24, 0, 0], head: [0.08, 0, 0], habit: 'pencil' },
      // Both hands in his hair.
      { ...pair({ at: [6.8, 4.4, 2.4], face: true, f: [-0.42, 0.86, 0.28], p: [-0.86, -0.28, 0.4], shape: 'claw', elbow: [15, 43, -14] }), chest: [-0.24, 0, 0], head: [-0.08, 0, 0], expr: 'worried' },
      // Fingertips against fingertips, tapping, faster than he knows.
      { ...pair({ at: [3.7, 49, -16.6], f: [-0.32, 0.93, -0.18], p: [-0.93, -0.32, 0], shape: [0.35, 0.42, 0.42, 0.42, 0.45, 0.22, 0], elbow: [15, 43, -12] }), chest: [-0.15, 0, 0], head: [0.03, 0, 0.06], habit: 'spider', expr: 'scheme' },
      // Pushing his glasses up with one finger. They were already up.
      { R: { at: [4.4, -7.8, -3], face: true, f: [-0.52, 0.82, 0.2], p: [-0.35, -0.05, 0.93], shape: [0.35, 0.62, 1.3, 1.45, 1.5, 0, 0.3], elbow: [15, 43, -13] }, L: across(-1, -1, 'loose'), chest: [-0.15, 0.06, 0], head: [0.02, 0, 0.07], habit: 'glasses' },
      // Swirling his coffee the way one swirls an acid.
      { R: level([8.4, 50.6, -15.4], -0.6, -0.8, 'wrap', 'drink', [18, 43, -8]), L: rail(-1, 9.4, 0.3, 'claw'), chest: [-0.06, -0.08, 0.02], head: [0.02, 0.05, -0.08], habit: 'swirl', expr: 'focus' },
    ],
    own: [
      { R: { at: [9, 44.4, -16], f: [-0.34, -0.12, -0.93], p: [-0.65, -0.7, 0.3], shape: 'tips', hold: 'toy' }, L: rail(-1, 11, 0.2, 'splay'), habit: 'pencil' },
      { R: rail(1, 9.4, 0.25, 'claw'), L: rail(-1, 11, 0.25, 'claw'), habit: 'drum' },
    ],
    lounge: [
      { R: thigh(1), L: armrest(-1, -8.5, 'claw'), chest: [-0.03, 0.1, 0], head: [0, 0, 0.08], habit: 'drum' },
      { R: armrest(1, -8.5, 'claw'), L: { at: [-1.6, -6.6, 0.4], face: true, f: [0.28, 0.93, 0.2], p: [0.5, -0.1, 0.85], shape: 'point', elbow: [-19, 34, -2] }, chest: [-0.02, -0.05, 0.06], head: [0.03, 0, -0.1] },
    ],
    stand: [
      { R: { at: [5, 66.5, -11.5], f: [-0.45, 0.2, -0.87], p: [-0.75, -0.55, 0.35], shape: 'tips', hold: 'toy', elbow: [16, 56, -6] }, L: onHip(-1, 'loose'), chest: [0.05, 0.06, 0], head: [0.04, -0.03, 0.05], feet: [4, -1.8, -4, 0.6], habit: 'pencil' },
      { R: { at: [4.4, -2.6, -3.2], face: true, f: [-0.5, 0.86, 0.05], p: [-0.25, -0.1, 0.96], shape: 'point', elbow: [16, 58, -6] }, L: { at: [5.4, 57, -8.6], f: [0.9, 0.02, 0.36], p: [-0.1, -0.35, 0.93], shape: 'loose', elbow: [-16, 52, -6] }, chest: [0.02, -0.08, 0], head: [0.02, 0.05, -0.08], feet: [3.4, -2.8, -4, 0.4], habit: 'glasses' },
    ],
  },
  // The countess: a straight back, gloves, and all the time in the world.
  odile: {
    table: [
      // Hands folded, one on the other.
      { R: { at: [4.4, 44.6, -15.2], f: [-0.95, -0.16, -0.2], p: [-0.12, -0.98, 0.05], shape: 'clasp', elbow: [14, 42, -9] }, L: { at: [-4.6, 43.4, -15.2], f: [0.95, -0.12, -0.2], p: DOWN, shape: 'rest', elbow: [-14, 42, -9] }, chest: [0.0, 0, 0], head: [0.04, 0, 0.04], both: true },
      // Tea, with her other hand under the cup.
      { R: level([4.8, 50, -13.6], -0.86, -0.5, 'teacup', 'drink', [13, 42, -9]), L: { at: [-4, 45.4, -13.6], f: [0.92, 0.08, -0.36], p: [-0.05, 0.98, 0.1], shape: 'cup', elbow: [-13, 41, -8] }, chest: [0.03, 0.04, 0], head: [0.02, 0, 0.05], habit: 'sip', both: true },
      // Consulting her watch about how long this is taking.
      { R: { at: [6, 47, -16.4], f: [-0.5, 0.05, -0.86], p: [-0.1, 0.99, 0.08], shape: 'cup', hold: 'toy', elbow: [14, 41, -9] }, L: lap(-1), chest: [0.03, 0.05, 0], head: [-0.16, -0.12, 0.05], expr: 'disdain' },
      // Counting her pearls.
      { L: { at: [-4, 51.4, -9.4], f: [0.62, 0.76, 0.18], p: [0.3, -0.05, 0.95], shape: 'pinch', elbow: [-13, 41, -9] }, R: rail(1, 7.4, 0.6, 'limp'), chest: [0.04, -0.06, 0], head: [0.05, 0, -0.07], habit: 'pearls' },
      // One finger after another on the leather.
      { R: rail(1, 8.2, 0.28, 'claw'), L: { at: [-5.6, -4, 2.4], face: true, f: [0.4, 0.9, 0.1], p: [0.8, -0.3, 0.5], shape: 'temple', elbow: [-12, 42, -12] }, chest: [-0.06, 0.05, 0.04], head: [0.02, 0, -0.14], habit: 'drumSlow', expr: 'flat' },
    ],
    own: [
      { R: { at: [5.6, 44, -14.2], f: [-0.93, -0.2, -0.3], p: [-0.12, -0.98, 0.05], shape: 'clasp' }, L: { at: [-3.4, 43, -14.2], f: [0.93, -0.16, -0.3], p: DOWN, shape: 'rest' } },
      { R: rail(1, 8.8, 0.3, 'claw'), L: rail(-1, 9.6, 0.45, 'rest'), habit: 'drumSlow' },
    ],
    lounge: [
      { R: { at: [2.6, 33.6, -12], f: [-0.8, -0.1, -0.6], p: DOWN, shape: 'clasp' }, L: { at: [-2.8, 32.6, -11.6], f: [0.8, -0.1, -0.6], p: DOWN, shape: 'rest' }, chest: [0.02, 0.06, 0], head: [0.03, 0, 0.06] },
      { R: { at: [4.4, 45.4, -9.4], f: [-0.6, 0.78, 0.18], p: [-0.3, -0.05, 0.95], shape: 'pinch', elbow: [15, 33, -6] }, L: armrest(-1), chest: [0.04, 0.04, 0], head: [0.05, 0, 0.07] },
    ],
    stand: [
      { R: { at: [2.6, 53.4, -8.6], f: [-0.75, -0.55, 0.1], p: [-0.2, 0, 0.98], shape: 'clasp', elbow: [18, 57, 2] }, L: { at: [-2.8, 52.6, -8], f: [0.75, -0.55, 0.1], p: [0.2, 0, 0.98], shape: 'rest', elbow: [-18, 57, 2] }, chest: [0.03, 0.05, 0], head: [0.03, -0.03, 0.06], feet: [2.6, -1.6, -2.8, 0.4] },
      { R: { at: [6.4, 64, -11], f: [-0.5, 0.05, -0.86], p: [-0.1, 0.99, 0.08], shape: 'cup', hold: 'toy', elbow: [15, 55, -4] }, L: onHip(-1), chest: [0.04, -0.06, 0], head: [-0.1, -0.06, 0.05], hips: [-0.7, 0, 0], feet: [2.8, 0.2, -3, -2.4] },
    ],
  },
  // The prince suffers beautifully.
  lucien: {
    table: [
      // Fingertips together, parting and meeting.
      { ...pair({ at: [3.9, 50.4, -17], f: [-0.36, 0.93, -0.1], p: [-0.93, -0.36, 0], shape: 'steeple', elbow: [16, 43, -14] }), chest: [-0.09, 0, 0], head: [0.07, 0, 0], habit: 'steeple' },
      // Sunk into one hand, the other hanging off the edge of the table as if it belonged to somebody else.
      { L: { at: [-6, -3.6, 2.6], face: true, f: [0.32, 0.92, 0.18], p: [0.78, -0.25, 0.55], shape: 'softfist', elbow: [-15, 43, -12] }, R: { at: [11.6, 45, -16.6], f: [-0.12, -0.84, -0.52], p: [-0.1, -0.52, 0.85], shape: 'limp', elbow: [20, 43, -6] }, chest: [-0.05, 0.12, -0.1], head: [0.04, 0, -0.17], expr: 'flat' },
      // Turning the king between finger and thumb.
      { R: { at: [7.4, 51.6, -14.6], f: [-0.55, 0.34, -0.76], p: [-0.78, -0.24, 0.45], shape: 'tips', hold: 'toy', elbow: [17, 43, -10] }, L: across(-1, -2, 'limp'), chest: [-0.05, 0.05, 0], head: [0.03, -0.05, 0.07], habit: 'king' },
      // One hand inside his jacket, chin up, for a portrait nobody is painting.
      { L: { at: [-4.2, 47.6, -11.2], f: [0.88, 0.22, 0.4], p: [0.35, -0.05, 0.93], shape: [0.3, 0.2, 0.22, 0.26, 0.32, -0.16, 0.3], elbow: [-18, 43, -8] }, R: rail(1, 12.4, 0.05, 'limp'), chest: [0.09, 0.08, 0], head: [0.11, 0, 0.04], expr: 'disdain' },
      // Wine, considered from a distance.
      { R: level([8.4, 52, -15], -0.72, -0.69, 'stem', 'drink', [18, 43, -8]), L: lap(-1), chest: [0.09, -0.1, -0.03], head: [0.05, 0.06, 0.05], habit: 'swirl' },
    ],
    own: [
      { R: rail(1, 10.6, 0.15, 'limp'), L: rail(-1, 10.6, 0.4, 'limp') },
      { R: { at: [9.8, 44.6, -15.4], f: [-0.3, 0.1, -0.95], p: [-0.85, -0.3, 0.25], shape: 'tips', hold: 'toy' }, L: rail(-1, 11, 0.3, 'limp'), habit: 'king' },
    ],
    lounge: [
      { R: armrest(1, -8.5, 'limp'), L: { at: [-1, 33.4, -11.4], f: [0.9, -0.1, -0.4], p: DOWN, shape: 'limp' }, chest: [0.08, 0.08, 0], head: [0.07, 0, 0.05] },
      { R: { at: [6.9, -5.8, 3.4], face: true, f: [-0.1, 0.98, 0.14], p: [-0.98, -0.1, 0.02], shape: 'softfist', elbow: [19, 34, 0] }, L: armrest(-1), chest: [0.03, -0.1, -0.1], head: [0.05, 0.03, -0.1] },
    ],
    stand: [
      { R: { at: [4, 66.6, -8.2], f: [-0.55, 0.8, 0.12], p: [-0.35, -0.1, 0.92], shape: 'fist', elbow: [17, 57, -4] }, L: hang(-1, 11.4), chest: [0.06, 0.1, 0], head: [0.09, -0.05, 0.03], feet: [3.8, -2.8, -3.8, 0.8] },
      { R: level([7.6, 66, -13], -0.72, -0.69, 'stem', 'drink', [18, 57, -4]), L: onHip(-1, 'limp'), chest: [0.05, -0.1, 0], head: [0.08, 0.05, -0.05], hips: [-0.6, 0, 0], feet: [3.6, 0.6, -3.8, -2.6], habit: 'swirl' },
    ],
  },
};

/** Where a hand waits while the other one is busy. */
export const ASIDE: Record<'R' | 'L', Hand> = { R: rail(1, 9.6, 0.2), L: rail(-1, 9.6, 0.2) };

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
