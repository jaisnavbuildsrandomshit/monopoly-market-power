import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import type { CastMember } from './cast';
import { spawn, stars, type FxKind } from './fx';
import { solveArm, stepJiggles, type BoneName, type Rig } from './rig';
import { say, type Line, type Syllable } from './voice';

// How the characters move. Everything is procedural and layered every frame:
//   1. a seated base pose with posture (each character's lean, plus how rich or broke they are);
//   2. life: breathing, weight shifts, micro head motion, blinks and eye darts;
//   3. a look-at: eyes lead, the head and neck follow, within neck limits;
//   4. at most one gesture clip at a time: keyframed hand targets (solved by IK), grips, body and head
//      offsets, facial expressions, effect and voice cues, eased in and out so nothing pops;
//   5. springs on loose parts, which wobble after every move.

type V3 = [number, number, number];
type Ease = 'io' | 'i' | 'o' | 'l' | 'b';
type Key<T> = [number, T, Ease?];

export type Expr =
  | 'neutral'
  | 'grin'
  | 'smug'
  | 'shock'
  | 'wince'
  | 'sulk'
  | 'angry'
  | 'joy'
  | 'focus'
  | 'sleepy'
  | 'flat'
  | 'scheme'
  | 'delight'
  | 'worried'
  | 'glare'
  | 'disdain'
  | 'talk'
  | 'poise'
  | 'sultry'
  | 'pucker';

export type Cue =
  | { fx: FxKind; at: BoneName; count?: number; up?: number; spread?: number }
  | { stars: true }
  | { say: Line }
  | { prop: string; show: boolean }
  | { slam: true }
  | { bubble: true }
  | { popButton: true }
  | { hearts: true };

export interface Clip {
  dur: number;
  handR?: Key<V3>[];
  handL?: Key<V3>[];
  wristR?: Key<V3>[];
  wristL?: Key<V3>[];
  gripR?: Key<number>[];
  gripL?: Key<number>[];
  thumbR?: Key<number>[];
  chest?: Key<V3>[];
  head?: Key<V3>[];
  hips?: Key<V3>[];
  stand?: Key<number>[];
  brow?: Key<number>[];
  /** Close the right eye only (0..1). */
  wink?: Key<number>[];
  face?: [number, Expr][];
  cues?: [number, Cue][];
  /** Shake added to the right hand (amplitude over time). */
  trembleR?: Key<number>[];
  /** Oscillate the hands together (rubbing, clapping): amplitude over time and frequency. */
  rub?: { amp: Key<number>[]; hz: number; axis: 'x' | 'y' };
  /** Who to look at while it plays. */
  look?: LookKind;
}

export type LookKind = 'dice' | 'viewer' | 'board' | 'down' | 'up' | 'hand' | 'actor' | 'free';

interface Face {
  lid: number;
  browY: number;
  browTilt: number;
  browAsym: number;
  mouthOpen: number;
  mouthW: number;
  smile: number;
  teeth: number;
  pupil: number;
}

const EXPR: Record<Expr, Face> = {
  neutral: { lid: 0.12, browY: 0, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: 0.25, teeth: 0, pupil: 1 },
  poise: { lid: 0.24, browY: 0.12, browTilt: 0, browAsym: 0.25, mouthOpen: 0, mouthW: 1, smile: 0.42, teeth: 0, pupil: 1.15 },
  talk: { lid: 0.12, browY: 0.15, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: 0.35, teeth: 0, pupil: 1 },
  sultry: { lid: 0.42, browY: 0.25, browTilt: -0.15, browAsym: 0.45, mouthOpen: 0.04, mouthW: 0.95, smile: 0.6, teeth: 0, pupil: 1.12 },
  pucker: { lid: 0.62, browY: 0.35, browTilt: -0.1, browAsym: 0.3, mouthOpen: 0.32, mouthW: 0.5, smile: 0.1, teeth: 0, pupil: 1.1 },
  grin: { lid: 0.2, browY: 0.35, browTilt: 0, browAsym: 0, mouthOpen: 0.25, mouthW: 1.25, smile: 1, teeth: 1, pupil: 1.05 },
  smug: { lid: 0.48, browY: 0.15, browTilt: 0.15, browAsym: 0.7, mouthOpen: 0, mouthW: 1.05, smile: 0.7, teeth: 0, pupil: 0.95 },
  shock: { lid: -0.7, browY: 1.1, browTilt: -0.2, browAsym: 0, mouthOpen: 1, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.42 },
  wince: { lid: 0.85, browY: -0.35, browTilt: 0.7, browAsym: 0.2, mouthOpen: 0.15, mouthW: 1.35, smile: -0.5, teeth: 1, pupil: 0.8 },
  sulk: { lid: 0.42, browY: 0.15, browTilt: -0.85, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: -0.85, teeth: 0, pupil: 1 },
  angry: { lid: 0.3, browY: -0.6, browTilt: 1, browAsym: 0, mouthOpen: 0.1, mouthW: 1.1, smile: -0.6, teeth: 0.6, pupil: 0.8 },
  joy: { lid: 0.55, browY: 0.85, browTilt: -0.2, browAsym: 0, mouthOpen: 0.75, mouthW: 1.25, smile: 1, teeth: 0.7, pupil: 1.15 },
  focus: { lid: 0.32, browY: -0.25, browTilt: 0.35, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.9 },
  sleepy: { lid: 0.96, browY: -0.15, browTilt: 0, browAsym: 0, mouthOpen: 0.3, mouthW: 0.8, smile: 0, teeth: 0, pupil: 1 },
  flat: { lid: 0.58, browY: -0.1, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: -0.12, teeth: 0, pupil: 1 },
  scheme: { lid: 0.55, browY: -0.3, browTilt: 0.65, browAsym: 0.35, mouthOpen: 0, mouthW: 1.2, smile: 0.6, teeth: 0.4, pupil: 0.85 },
  delight: { lid: 0.92, browY: 0.6, browTilt: -0.2, browAsym: 0, mouthOpen: 0.1, mouthW: 1.15, smile: 1, teeth: 0, pupil: 1 },
  worried: { lid: 0.05, browY: 0.55, browTilt: -0.8, browAsym: 0, mouthOpen: 0.08, mouthW: 0.8, smile: -0.5, teeth: 0, pupil: 0.85 },
  glare: { lid: 0.5, browY: -0.45, browTilt: 0.8, browAsym: 0.5, mouthOpen: 0, mouthW: 0.8, smile: -0.4, teeth: 0, pupil: 0.7 },
  disdain: { lid: 0.6, browY: 0.4, browTilt: -0.1, browAsym: 0.6, mouthOpen: 0, mouthW: 0.8, smile: -0.25, teeth: 0, pupil: 0.9 },
};

// ---------------------------------------------------------------------------
/** How far the hips rise when someone leaps up from their chair: enough to stand, low enough to stay in view. */
const RISE = 11;

// Rest pose (character space: origin on the floor under the seat, facing −z; the felt is at y ≈ 38.7).
// ---------------------------------------------------------------------------

const REST_R: V3 = [10.5, 40.2, -15];
const REST_L: V3 = [-10.5, 40.2, -15];
/** Hands on the thighs, for when there is no table in front (the dressing room). */
const LAP_R: V3 = [5.4, 32.6, -12.5];
const LAP_L: V3 = [-5.4, 32.6, -12.5];
/** The mouth the gestures below were written for. */
const FACE = new Vector3(0, 57, -8);
const PALM_DOWN: V3 = [Math.PI / 2, Math.PI, 0];
const PALM_IN_R: V3 = [Math.PI / 2, Math.PI / 2, 0];
const PALM_IN_L: V3 = [Math.PI / 2, -Math.PI / 2, 0];
const UP: V3 = [0, Math.PI, 0];

// ---------------------------------------------------------------------------
// The clip library.
// ---------------------------------------------------------------------------

const R = REST_R;
const L = REST_L;

export const CLIPS: Record<string, Clip> = {
  // Dice throws, one style each.
  throw: {
    dur: 1.15,
    handR: [[0, R], [0.18, [8, 50, -7], 'o'], [0.36, [9, 53, -2]], [0.5, [5, 45, -27], 'o'], [0.78, [6, 42, -22]], [1.15, R]],
    gripR: [[0, 0.35], [0.14, 1.7], [0.46, 1.7], [0.52, 0.05], [1.15, 0.35]],
    trembleR: [[0.15, 0], [0.2, 1], [0.38, 1], [0.42, 0]],
    chest: [[0, [0, 0, 0]], [0.36, [0.08, 0.2, 0]], [0.52, [-0.15, -0.18, 0]], [1.15, [0, 0, 0]]],
    face: [[0, 'focus'], [0.5, 'grin']],
    cues: [[0.5, { say: 'cheer' }]],
    look: 'dice',
  },
  throw_lou: {
    dur: 1.3,
    handR: [[0, R], [0.3, [7, 66, -6], 'o'], [0.52, [5, 41, -24], 'i'], [0.62, [5, 40.5, -24]], [1.3, R]],
    gripR: [[0, 0.35], [0.2, 1.7], [0.5, 1.7], [0.54, 0.1], [1.3, 0.35]],
    chest: [[0, [0, 0, 0]], [0.3, [0.25, 0.1, 0]], [0.54, [-0.28, -0.1, 0]], [1.3, [0, 0, 0]]],
    face: [[0, 'scheme'], [0.5, 'joy']],
    cues: [[0.53, { slam: true }], [0.55, { say: 'laugh' }]],
    look: 'dice',
  },
  throw_jet: {
    dur: 1.6,
    handR: [[0, R], [0.25, [2, 56, -11], 'o'], [0.75, [2, 56, -11]], [0.92, [5, 45, -27], 'o'], [1.2, [6, 42, -22]], [1.6, R]],
    gripR: [[0, 0.35], [0.2, 1.7], [0.88, 1.7], [0.94, 0.05], [1.6, 0.35]],
    face: [[0, 'focus'], [0.3, 'delight'], [0.9, 'grin']],
    cues: [[0.4, { fx: 'puff', at: 'mouth', count: 3, up: 2 }], [0.9, { say: 'cheer' }]],
    look: 'hand',
  },
  throw_agatha: {
    dur: 1.6,
    handR: [[0, R], [0.4, [4, 50, -22], 'o'], [0.9, [4, 50, -22]], [1.0, [4, 49, -22]], [1.6, R]],
    gripR: [[0, 0.35], [0.3, 1.5], [0.9, 1.5], [0.95, 0.1], [1.6, 0.35]],
    trembleR: [[0.3, 0], [0.4, 1.6], [0.95, 1.6], [1.0, 0]],
    face: [[0, 'glare'], [0.95, 'shock'], [1.25, 'smug']],
    cues: [[0.95, { say: 'ooh' }]],
    look: 'hand',
  },
  throw_percival: {
    dur: 1.2,
    handR: [[0, R], [0.3, [5, 44, -20], 'o'], [0.5, [6, 45, -24], 'o'], [1.2, R]],
    gripR: [[0, 0.35], [0.25, 1.4], [0.48, 1.4], [0.52, 0.1], [1.2, 0.35]],
    head: [[0, [0, 0, 0]], [0.4, [0.3, 0, 0.1]], [1.0, [0.3, 0, 0.1]], [1.2, [0, 0, 0]]],
    face: [[0, 'disdain']],
    cues: [[0.5, { say: 'hmm' }]],
    look: 'free',
  },

  // Money.
  buy: {
    dur: 1.8,
    handR: [[0, R], [0.25, [2.2, 47, -13]], [0.95, [2.2, 47, -13]], [1.25, [6, 40.6, -25], 'o'], [1.8, R]],
    handL: [[0, L], [0.25, [-2.2, 47, -13]], [0.95, [-2.2, 47, -13]], [1.3, L]],
    wristR: [[0, PALM_DOWN], [0.25, PALM_IN_R], [0.95, PALM_IN_R], [1.25, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, PALM_IN_L], [0.95, PALM_IN_L], [1.3, PALM_DOWN]],
    rub: { amp: [[0.2, 0], [0.3, 1.6], [0.9, 1.6], [1.0, 0]], hz: 7, axis: 'y' },
    face: [[0, 'scheme'], [0.9, 'grin']],
    cues: [[0.3, { say: 'hmm' }], [1.25, { fx: 'chip', at: 'handR', count: 3, up: 1 }]],
    look: 'board',
  },
  pay: {
    dur: 1.9,
    handR: [[0, R], [0.4, [4, 44, -22]], [1.4, [4, 44, -22]], [1.9, R]],
    gripR: [[0, 0.35], [0.3, 1.0], [1.35, 1.0], [1.45, 0.2]],
    trembleR: [[0.3, 0], [0.45, 1.2], [1.35, 1.2], [1.4, 0]],
    face: [[0, 'worried'], [0.5, 'wince']],
    cues: [[0.3, { fx: 'sweat', at: 'head', count: 3, up: 6, spread: 1 }], [0.55, { say: 'grumble' }], [1.0, { fx: 'sweat', at: 'head', count: 2, up: 6, spread: 1 }]],
    look: 'board',
  },
  collect: {
    dur: 1.9,
    handR: [[0, R], [0.25, [3, 42, -27], 'o'], [0.45, [3, 42, -27]], [0.75, [1.5, 56, -10], 'o'], [1.4, [1.5, 56, -10]], [1.9, R]],
    gripR: [[0, 0.35], [0.42, 1.4], [1.4, 1.4], [1.6, 0.35]],
    head: [[0.7, [0, 0, 0]], [0.9, [0.25, 0, 0]], [1.4, [0.25, 0, 0]], [1.7, [0, 0, 0]]],
    face: [[0, 'scheme'], [0.8, 'delight'], [1.4, 'smug']],
    cues: [[0.85, { say: 'sniff' }]],
    look: 'board',
  },
  payday: {
    dur: 1.6,
    handR: [[0, R], [0.25, [2.2, 47, -13]], [1.1, [2.2, 47, -13]], [1.6, R]],
    handL: [[0, L], [0.25, [-2.2, 47, -13]], [1.1, [-2.2, 47, -13]], [1.6, L]],
    wristR: [[0, PALM_DOWN], [0.25, PALM_IN_R], [1.1, PALM_IN_R], [1.6, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, PALM_IN_L], [1.1, PALM_IN_L], [1.6, PALM_DOWN]],
    rub: { amp: [[0.2, 0], [0.3, 1.4], [1.0, 1.4], [1.1, 0]], hz: 8, axis: 'y' },
    chest: [[0, [0, 0, 0]], [0.3, [0, 0, 0.12]], [0.6, [0, 0, -0.12]], [0.9, [0, 0, 0.12]], [1.2, [0, 0, 0]]],
    face: [[0, 'joy']],
    cues: [[0.2, { say: 'cackle' }], [0.3, { fx: 'coin', at: 'head', count: 3, up: 10, spread: 2 }]],
    look: 'viewer',
  },

  // Reactions.
  take: {
    dur: 1.5,
    handR: [[0, R], [0.2, [8, 55, -7], 'b'], [1.1, [8, 55, -7]], [1.5, R]],
    handL: [[0, L], [0.2, [-8, 55, -7], 'b'], [1.1, [-8, 55, -7]], [1.5, L]],
    wristR: [[0, PALM_DOWN], [0.2, [0, 0, 0.3]], [1.1, [0, 0, 0.3]], [1.5, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.2, [0, 0, -0.3]], [1.1, [0, 0, -0.3]], [1.5, PALM_DOWN]],
    gripR: [[0, 0.35], [0.2, 0.05], [1.1, 0.05], [1.5, 0.35]],
    gripL: [[0, 0.35], [0.2, 0.05], [1.1, 0.05], [1.5, 0.35]],
    chest: [[0, [0, 0, 0]], [0.15, [0.18, 0, 0], 'b'], [1.2, [0.18, 0, 0]], [1.5, [0, 0, 0]]],
    face: [[0, 'shock']],
    cues: [[0.05, { say: 'gasp' }]],
    look: 'board',
  },
  jawdrop: {
    dur: 1.8,
    handR: [[0, R], [0.25, [5.5, 56, -10]], [1.4, [5.5, 56, -10]], [1.8, R]],
    handL: [[0, L], [0.25, [-5.5, 56, -10]], [1.4, [-5.5, 56, -10]], [1.8, L]],
    wristR: [[0, PALM_DOWN], [0.25, [0.2, -Math.PI / 2, 0]], [1.4, [0.2, -Math.PI / 2, 0]], [1.8, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, [0.2, Math.PI / 2, 0]], [1.4, [0.2, Math.PI / 2, 0]], [1.8, PALM_DOWN]],
    chest: [[0, [0, 0, 0]], [0.2, [-0.15, 0, 0]], [1.4, [-0.15, 0, 0]], [1.8, [0, 0, 0]]],
    face: [[0, 'shock']],
    cues: [[0.1, { say: 'ooh' }]],
    look: 'actor',
  },
  victory: {
    dur: 2.8,
    stand: [[0, 0], [0.45, 1, 'b'], [2.2, 1], [2.8, 0]],
    handR: [[0, R], [0.5, [15, 82, -8], 'o'], [0.85, [15, 75, -9]], [1.2, [15, 83, -8]], [1.6, [15, 75, -9]], [2.1, [15, 82, -8]], [2.8, R]],
    handL: [[0, L], [0.5, [-15, 80, -8], 'o'], [0.95, [-15, 83, -8]], [1.4, [-15, 75, -9]], [1.8, [-15, 83, -8]], [2.1, [-15, 80, -8]], [2.8, L]],
    wristR: [[0, PALM_DOWN], [0.5, UP], [2.1, UP], [2.8, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.5, UP], [2.1, UP], [2.8, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.7], [2.2, 1.7], [2.8, 0.35]],
    gripL: [[0, 0.35], [0.4, 1.7], [2.2, 1.7], [2.8, 0.35]],
    head: [[0, [0, 0, 0]], [0.5, [0.3, 0, 0]], [2.2, [0.3, 0, 0]], [2.8, [0, 0, 0]]],
    face: [[0, 'joy']],
    cues: [[0.4, { say: 'cheer' }], [1.2, { say: 'laugh' }]],
    look: 'up',
  },
  win: {
    dur: 5,
    stand: [[0, 0], [0.5, 1, 'b'], [4.4, 1], [5, 0]],
    handR: [[0, R], [0.6, [15, 83, -8], 'o'], [1.1, [15, 75, -9]], [1.6, [15, 83, -8]], [2.1, [15, 75, -9]], [2.6, [15, 83, -8]], [3.1, [15, 75, -9]], [3.6, [15, 83, -8]], [4.3, [15, 82, -8]], [5, R]],
    handL: [[0, L], [0.6, [-15, 75, -9], 'o'], [1.1, [-15, 83, -8]], [1.6, [-15, 75, -9]], [2.1, [-15, 83, -8]], [2.6, [-15, 75, -9]], [3.1, [-15, 83, -8]], [3.6, [-15, 75, -9]], [4.3, [-15, 82, -8]], [5, L]],
    wristR: [[0, PALM_DOWN], [0.6, UP], [4.3, UP], [5, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.6, UP], [4.3, UP], [5, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.7], [4.4, 1.7], [5, 0.35]],
    gripL: [[0, 0.35], [0.4, 1.7], [4.4, 1.7], [5, 0.35]],
    chest: [[0.6, [0, 0, 0]], [1.0, [0, 0, 0.15]], [1.4, [0, 0, -0.15]], [1.8, [0, 0, 0.15]], [2.2, [0, 0, -0.15]], [2.6, [0, 0, 0]]],
    face: [[0, 'joy']],
    cues: [[0.4, { say: 'cheer' }], [1.6, { say: 'laugh' }], [3, { say: 'cheer' }]],
    look: 'up',
  },
  slowclap: {
    dur: 3.6,
    handR: [[0, R], [0.4, [1.8, 47, -12]], [3.2, [1.8, 47, -12]], [3.6, R]],
    handL: [[0, L], [0.4, [-1.8, 47, -12]], [3.2, [-1.8, 47, -12]], [3.6, L]],
    wristR: [[0, PALM_DOWN], [0.4, PALM_IN_R], [3.2, PALM_IN_R], [3.6, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.4, PALM_IN_L], [3.2, PALM_IN_L], [3.6, PALM_DOWN]],
    rub: { amp: [[0.4, 0], [0.5, 2.4], [3.1, 2.4], [3.2, 0]], hz: 0.9, axis: 'x' },
    gripR: [[0, 0.35], [0.4, 0.05]],
    gripL: [[0, 0.35], [0.4, 0.05]],
    face: [[0, 'flat']],
    look: 'actor',
  },
  clap: {
    dur: 2.2,
    handR: [[0, R], [0.3, [1.8, 49, -12]], [1.9, [1.8, 49, -12]], [2.2, R]],
    handL: [[0, L], [0.3, [-1.8, 49, -12]], [1.9, [-1.8, 49, -12]], [2.2, L]],
    wristR: [[0, PALM_DOWN], [0.3, PALM_IN_R], [1.9, PALM_IN_R], [2.2, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.3, PALM_IN_L], [1.9, PALM_IN_L], [2.2, PALM_DOWN]],
    rub: { amp: [[0.3, 0], [0.4, 2.4], [1.8, 2.4], [1.9, 0]], hz: 1.6, axis: 'x' },
    gripR: [[0, 0.35], [0.3, 0.05]],
    gripL: [[0, 0.35], [0.3, 0.05]],
    face: [[0, 'smug'], [0.8, 'grin']],
    cues: [[0.3, { say: 'hmm' }]],
    look: 'actor',
  },
  ouch: {
    dur: 1.8,
    handL: [[0, L], [0.3, [-3, 62, -6], 'o'], [1.4, [-3, 62, -6]], [1.8, L]],
    wristL: [[0, PALM_DOWN], [0.3, [-0.4, 0, 0]], [1.4, [-0.4, 0, 0]], [1.8, PALM_DOWN]],
    chest: [[0, [0, 0, 0]], [0.3, [0.15, 0, -0.1]], [1.4, [0.15, 0, -0.1]], [1.8, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.3, [0.25, 0, 0.1]], [1.4, [0.25, 0, 0.1]], [1.8, [0, 0, 0]]],
    face: [[0, 'shock'], [0.3, 'wince']],
    cues: [[0.25, { fx: 'sweat', at: 'head', count: 3, up: 7, spread: 1.5 }], [0.3, { say: 'yelp' }]],
    look: 'up',
  },
  hurry: {
    dur: 2.4,
    handL: [[0, L], [0.3, [-6, 47, -16]], [1.8, [-6, 47, -16]], [2.2, L]],
    handR: [[0, R], [0.35, [-3, 49, -16]], [0.5, [-4, 47.5, -16]], [0.65, [-3, 49, -16]], [0.8, [-4, 47.5, -16]], [0.95, [-3, 49, -16]], [1.1, [-4, 47.5, -16]], [1.8, [-3, 49, -16]], [2.2, R]],
    gripR: [[0, 0.35], [0.3, 1.5]],
    face: [[0, 'glare'], [1.2, 'sleepy']],
    cues: [[0.3, { say: 'grumble' }], [1.3, { bubble: true }], [1.3, { say: 'snore' }]],
    look: 'actor',
  },
  bow: {
    dur: 2.4,
    chest: [[0, [0, 0, 0]], [0.5, [-0.9, 0, 0], 'i'], [1.6, [-0.9, 0, 0]], [2.4, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.5, [-0.4, 0, 0], 'i'], [1.6, [-0.4, 0, 0]], [2.4, [0, 0, 0]]],
    handR: [[0, R], [0.5, [6, 41, -8]], [1.6, [6, 41, -8]], [2.4, R]],
    handL: [[0, L], [0.5, [-6, 41, -8]], [1.6, [-6, 41, -8]], [2.4, L]],
    face: [[0, 'joy'], [0.5, 'wince'], [1.4, 'sleepy'], [2.0, 'grin']],
    cues: [[0.5, { slam: true }], [0.55, { stars: true }], [0.5, { say: 'yelp' }]],
    look: 'down',
  },
  scheme: {
    dur: 2,
    handR: [[0, R], [0.35, [2, 47, -15]], [1.6, [2, 47, -15]], [2, R]],
    handL: [[0, L], [0.35, [-2, 47, -15]], [1.6, [-2, 47, -15]], [2, L]],
    wristR: [[0, PALM_DOWN], [0.35, [0.2, Math.PI / 2, 0]], [1.6, [0.2, Math.PI / 2, 0]], [2, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.35, [0.2, -Math.PI / 2, 0]], [1.6, [0.2, -Math.PI / 2, 0]], [2, PALM_DOWN]],
    gripR: [[0, 0.35], [0.35, 0.05]],
    gripL: [[0, 0.35], [0.35, 0.05]],
    chest: [[0, [0, 0, 0]], [0.4, [-0.2, 0, 0]], [1.6, [-0.2, 0, 0]], [2, [0, 0, 0]]],
    face: [[0, 'scheme']],
    cues: [[0.4, { say: 'hmm' }]],
    look: 'board',
  },
  handshake: {
    dur: 2,
    handR: [[0, R], [0.4, [4, 44, -30], 'o'], [1.5, [4, 44, -30]], [2, R]],
    wristR: [[0, PALM_DOWN], [0.4, PALM_IN_R], [1.5, PALM_IN_R], [2, PALM_DOWN]],
    rub: { amp: [[0.4, 0], [0.5, 1.2], [1.4, 1.2], [1.5, 0]], hz: 4, axis: 'y' },
    face: [[0, 'grin']],
    cues: [[0.4, { say: 'talk' }]],
    look: 'actor',
  },
  yelp: {
    dur: 1.2,
    handR: [[0, R], [0.15, [12, 70, -2], 'o'], [1.2, [12, 70, -2]]],
    handL: [[0, L], [0.15, [-12, 70, -2], 'o'], [1.2, [-12, 70, -2]]],
    wristR: [[0, PALM_DOWN], [0.15, UP]],
    wristL: [[0, PALM_DOWN], [0.15, UP]],
    face: [[0, 'shock']],
    cues: [[0.05, { say: 'yelp' }]],
    look: 'up',
  },

  // Vivienne's flirting.
  wink: {
    dur: 1.7,
    wink: [[0, 0], [0.25, 1, 'o'], [0.75, 1], [1.0, 0]],
    head: [[0, [0, 0, 0]], [0.25, [0.06, 0.12, 0.2]], [1.2, [0.06, 0.12, 0.2]], [1.7, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.3, 'smug'], [1.1, 'sultry']],
    cues: [[0.3, { hearts: true }], [0.3, { say: 'hmm' }]],
    look: 'viewer',
  },
  kiss: {
    dur: 2.4,
    handR: [[0, R], [0.4, [1.4, 57.4, -10.6]], [0.9, [1.4, 57.4, -10.6]], [1.15, [6, 54, -26], 'o'], [1.7, [6, 52, -24]], [2.4, R]],
    wristR: [[0, PALM_DOWN], [0.4, [0.2, Math.PI, 0]], [0.9, [0.2, Math.PI, 0]], [1.15, [-0.6, Math.PI, 0]], [1.8, [-0.6, Math.PI, 0]], [2.4, PALM_DOWN]],
    gripR: [[0, 0.35], [0.35, 0.7], [0.95, 0.7], [1.1, 0.05], [2.4, 0.35]],
    head: [[0, [0, 0, 0]], [0.5, [-0.05, 0, 0.12]], [1.1, [0.08, 0, -0.06]], [2.4, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.45, 'pucker'], [1.15, 'sultry']],
    cues: [[1.1, { hearts: true }], [1.1, { say: 'ooh' }]],
    look: 'viewer',
  },
  hairflip: {
    dur: 1.9,
    handL: [[0, L], [0.4, [-7.4, 60, -3]], [0.65, [-9.5, 63, 2.5], 'o'], [1.1, [-9.5, 62, 2]], [1.9, L]],
    wristL: [[0, PALM_DOWN], [0.4, [0, Math.PI / 2, 0]], [1.1, [0, Math.PI / 2, 0.5]], [1.9, PALM_DOWN]],
    gripL: [[0, 0.35], [0.35, 0.1], [1.1, 0.1], [1.9, 0.35]],
    head: [[0, [0, 0, 0]], [0.45, [0.05, 0.25, -0.15]], [0.7, [0.18, -0.3, 0.2], 'b'], [1.4, [0.1, -0.2, 0.1]], [1.9, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.7, 'smug']],
    cues: [[0.7, { say: 'hmm' }]],
    look: 'free',
  },
  shimmy: {
    dur: 2.4,
    chest: [[0, [0, 0, 0]], [0.2, [0, 0.14, 0.1]], [0.4, [0, -0.14, -0.1]], [0.6, [0, 0.14, 0.1]], [0.8, [0, -0.14, -0.1]], [1.0, [0, 0.14, 0.1]], [1.2, [0, -0.14, -0.1]], [1.5, [0, 0, 0]]],
    handR: [[0, R], [0.3, [8, 52, -10]], [1.6, [8, 52, -10]], [2.4, R]],
    handL: [[0, L], [0.3, [-8, 52, -10]], [1.6, [-8, 52, -10]], [2.4, L]],
    face: [[0, 'joy'], [1.5, 'sultry']],
    cues: [[0.2, { say: 'laugh' }], [1.4, { hearts: true }]],
    look: 'viewer',
  },

  // Idle gags.
  phone: {
    dur: 3.2,
    handR: [[0, R], [0.45, [3, 54, -12]], [2.6, [3, 54, -12]], [3.2, R]],
    wristR: [[0, PALM_DOWN], [0.45, [0.3, Math.PI, 0]], [2.6, [0.3, Math.PI, 0]], [3.2, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.1], [2.7, 1.1], [3.2, 0.35]],
    head: [[0, [0, 0, 0]], [0.5, [-0.3, 0, 0]], [1.8, [-0.3, 0, 0]], [1.9, [0.1, 0, 0]], [2.8, [0, 0, 0]]],
    face: [[0, 'focus'], [1.85, 'shock'], [2.6, 'worried']],
    cues: [[0.35, { prop: 'phone', show: true }], [1.85, { say: 'gasp' }], [2.0, { fx: 'sweat', at: 'head', count: 2, up: 6 }], [2.9, { prop: 'phone', show: false }]],
    look: 'hand',
  },
  watch: {
    dur: 2.4,
    handL: [[0, L], [0.4, [-3, 52, -13]], [1.8, [-3, 52, -13]], [2.4, L]],
    wristL: [[0, PALM_DOWN], [0.4, [Math.PI / 2, Math.PI, 0.3]], [1.8, [Math.PI / 2, Math.PI, 0.3]], [2.4, PALM_DOWN]],
    face: [[0, 'worried']],
    cues: [[0.5, { say: 'hmm' }]],
    look: 'hand',
  },
  legs: {
    dur: 2.5,
    chest: [[0, [0, 0, 0]], [0.5, [0.05, 0.25, 0]], [2, [0.05, 0.25, 0]], [2.5, [0, 0, 0]]],
    face: [[0, 'talk']],
    cues: [[0.3, { say: 'talk' }]],
    look: 'viewer',
  },
  olive: {
    dur: 3,
    handR: [[0, R], [0.5, [7, 44, -22]], [0.8, [7, 44, -22]], [1.4, [1.5, 56, -10]], [2.3, [1.5, 56, -10]], [3, R]],
    gripR: [[0, 0.35], [0.7, 1.2], [2.3, 1.2], [2.6, 0.35]],
    head: [[1.3, [0, 0, 0]], [1.6, [0.2, 0, 0]], [2.3, [0.2, 0, 0]], [2.8, [0, 0, 0]]],
    face: [[0, 'smug'], [1.5, 'delight']],
    cues: [[1.7, { say: 'hmm' }]],
    look: 'hand',
  },
  brow: {
    dur: 2.6,
    brow: [[0, 0], [0.4, 1, 'b'], [2, 1], [2.6, 0]],
    face: [[0, 'disdain']],
    cues: [[0.4, { say: 'hmm' }]],
    look: 'viewer',
  },
  fan: {
    dur: 2.6,
    handR: [[0, R], [0.35, [6, 57, -9]], [2.1, [6, 57, -9]], [2.6, R]],
    wristR: [[0, PALM_DOWN], [0.35, [0, -Math.PI / 2, 0]], [2.1, [0, -Math.PI / 2, 0]], [2.6, PALM_DOWN]],
    rub: { amp: [[0.35, 0], [0.45, 1.6], [2.0, 1.6], [2.1, 0]], hz: 5, axis: 'x' },
    gripR: [[0, 0.35], [0.3, 0.05]],
    face: [[0, 'delight'], [1.3, 'smug']],
    cues: [[0.4, { say: 'ooh' }]],
    look: 'up',
  },
  cigar: {
    dur: 2.4,
    handR: [[0, R], [0.4, [3, 56, -12]], [1.8, [3, 56, -12]], [2.4, R]],
    gripR: [[0, 0.35], [0.35, 1.3], [1.8, 1.3], [2.4, 0.35]],
    face: [[0, 'smug'], [0.5, 'talk'], [1.6, 'grin']],
    cues: [[0.5, { say: 'grumble' }], [1.2, { fx: 'puff', at: 'mouth', count: 4, up: 3, spread: 0.5 }]],
    look: 'viewer',
  },
  laugh: {
    dur: 2.4,
    hips: [[0, [0, 0, 0]], [0.2, [0, 1.2, 0]], [0.35, [0, 0, 0]], [0.5, [0, 1.2, 0]], [0.65, [0, 0, 0]], [0.8, [0, 1.2, 0]], [0.95, [0, 0, 0]], [1.1, [0, 1.2, 0]], [1.3, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.2, [0.4, 0, 0]], [1.4, [0.4, 0, 0]], [1.8, [0, 0, 0]]],
    handR: [[0, R], [0.3, [6, 40.6, -16]], [1.4, [6, 40.6, -16]], [1.8, R]],
    face: [[0, 'joy']],
    cues: [[0.1, { say: 'laugh' }], [0.5, { popButton: true }]],
    look: 'up',
  },
  slam: {
    dur: 1.6,
    handR: [[0, R], [0.35, [8, 60, -10], 'o'], [0.55, [7, 40.8, -20], 'i'], [1.0, [7, 40.8, -20]], [1.6, R]],
    gripR: [[0, 0.35], [0.3, 1.8], [1.0, 1.8], [1.6, 0.35]],
    face: [[0, 'angry'], [0.6, 'grin']],
    cues: [[0.55, { slam: true }], [0.6, { say: 'laugh' }]],
    look: 'board',
  },
  calculate: {
    dur: 3,
    handR: [[0, R], [0.4, [8, 43, -20]], [0.6, [10, 44, -20]], [0.8, [8, 45, -20]], [1.0, [6, 44, -20]], [1.2, [8, 43, -20]], [1.4, [10, 44, -20]], [1.6, [8, 45, -20]], [1.8, [6, 44, -20]], [2.0, [8, 43, -20]], [2.5, R]],
    gripR: [[0, 0.35], [0.35, 1.4], [2.1, 1.4], [2.5, 0.35]],
    face: [[0, 'focus'], [1.9, 'shock'], [2.4, 'grin']],
    cues: [[0.8, { fx: 'spark', at: 'handR', count: 6, up: 8, spread: 1.5 }], [1.4, { fx: 'spark', at: 'handR', count: 8, up: 9, spread: 1.5 }], [1.9, { fx: 'puff', at: 'handR', count: 5, up: 4, spread: 1 }], [1.9, { fx: 'paper', at: 'handR' }], [1.95, { say: 'yelp' }]],
    look: 'hand',
  },
  scribble: {
    dur: 2.4,
    handR: [[0, R], [0.35, [4, 40.6, -20]], [0.5, [6, 40.6, -19]], [0.65, [4, 40.6, -18.5]], [0.8, [6, 40.6, -19]], [0.95, [4, 40.6, -18.5]], [1.1, [6, 40.6, -19]], [1.25, [4, 40.6, -18.5]], [1.4, [6, 40.6, -19]], [1.9, R]],
    gripR: [[0, 0.35], [0.3, 1.2], [1.5, 1.2], [1.9, 0.35]],
    face: [[0, 'focus'], [1.5, 'grin']],
    cues: [[0.4, { say: 'talk' }]],
    look: 'hand',
  },
  goggles: {
    dur: 1.8,
    face: [[0, 'shock'], [0.6, 'joy']],
    cues: [[0.05, { fx: 'puff', at: 'head', count: 6, up: 5, spread: 3 }], [0.1, { say: 'ooh' }]],
    look: 'up',
  },
  doze: {
    dur: 5,
    head: [[0, [0, 0, 0]], [1, [-0.45, 0, 0.15]], [4.3, [-0.45, 0, 0.15]], [4.5, [0.25, 0, 0], 'b'], [5, [0, 0, 0]]],
    chest: [[0, [0, 0, 0]], [1, [-0.08, 0, 0]], [4.3, [-0.08, 0, 0]], [4.5, [0.08, 0, 0]], [5, [0, 0, 0]]],
    face: [[0, 'flat'], [0.8, 'sleepy'], [4.35, 'shock'], [4.9, 'glare']],
    cues: [[1.2, { bubble: true }], [1.2, { say: 'snore' }], [2.7, { bubble: true }], [2.7, { say: 'snore' }], [4.35, { say: 'gasp' }]],
    look: 'down',
  },
  bite: {
    dur: 2.6,
    handR: [[0, R], [0.4, [2, 55, -10.5]], [2, [2, 55, -10.5]], [2.6, R]],
    gripR: [[0, 0.35], [0.3, 1.3], [2.1, 1.3], [2.6, 0.35]],
    face: [[0, 'glare'], [0.7, 'wince'], [1.0, 'glare'], [1.3, 'wince'], [1.7, 'smug']],
    cues: [[0.3, { prop: 'coin', show: true }], [0.75, { say: 'hmm' }], [2.3, { prop: 'coin', show: false }]],
    look: 'hand',
  },
  lorgnette: {
    dur: 3,
    handR: [[0, R], [0.5, [2, 60, -12.5]], [2.4, [2, 60, -12.5]], [3, R]],
    wristR: [[0, PALM_DOWN], [0.5, [-0.2, Math.PI, 0]], [2.4, [-0.2, Math.PI, 0]], [3, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.4], [2.5, 1.4], [3, 0.35]],
    face: [[0, 'glare'], [1.5, 'disdain']],
    cues: [[0.4, { prop: 'lorgnette', show: true }], [1, { say: 'hmm' }], [2.7, { prop: 'lorgnette', show: false }]],
    look: 'viewer',
  },
  perfume: {
    dur: 2.6,
    handR: [[0, R], [0.4, [5, 58, -12]], [2, [5, 58, -12]], [2.6, R]],
    gripR: [[0, 0.35], [0.35, 1.2], [0.8, 1.7], [0.9, 1.2], [1.2, 1.7], [1.3, 1.2], [2.1, 0.35]],
    head: [[0, [0, 0, 0]], [0.4, [0.3, 0.2, 0]], [2, [0.3, 0.2, 0]], [2.6, [0, 0, 0]]],
    face: [[0, 'disdain'], [1.4, 'delight']],
    cues: [[0.3, { prop: 'atomiser', show: true }], [0.8, { fx: 'mist', at: 'handR', count: 5, up: 2, spread: 1 }], [1.2, { fx: 'mist', at: 'handR', count: 5, up: 2, spread: 1 }], [1.4, { say: 'sniff' }], [2.3, { prop: 'atomiser', show: false }]],
    look: 'free',
  },
  cuffs: {
    dur: 2.2,
    handR: [[0, R], [0.4, [-2, 45, -12]], [1.6, [-2, 45, -12]], [2.2, R]],
    handL: [[0, L], [0.4, [-6, 44, -13]], [1.6, [-6, 44, -13]], [2.2, L]],
    gripR: [[0, 0.35], [0.4, 1.1], [1.6, 1.1], [2.2, 0.35]],
    face: [[0, 'disdain']],
    look: 'hand',
  },
  drum: {
    dur: 2.4,
    gripR: [[0, 0.35], [0.2, 0.9], [0.35, 0.1], [0.5, 0.9], [0.65, 0.1], [0.8, 0.9], [0.95, 0.1], [1.1, 0.9], [1.25, 0.1], [1.4, 0.9], [1.55, 0.1], [2.0, 0.35]],
    face: [[0, 'flat']],
    look: 'actor',
  },
};

/** How some characters play a common reaction their own way. */
const STYLE: Partial<Record<string, Record<string, string>>> = {
  vivienne: { collect: 'kiss', buy: 'wink', payday: 'shimmy', scheme: 'hairflip' },
};

// ---------------------------------------------------------------------------
// Sampling.
// ---------------------------------------------------------------------------

function ease(t: number, e: Ease = 'io'): number {
  switch (e) {
    case 'l':
      return t;
    case 'i':
      return t * t * t;
    case 'o':
      return 1 - (1 - t) ** 3;
    case 'b': {
      const c = 1.9;
      return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
    }
    default:
      return t * t * (3 - 2 * t);
  }
}

function sampleN(keys: Key<number>[], t: number): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const f = ease((t - t0) / Math.max(1e-4, t1 - t0), e);
      return v0 + (v1 - v0) * f;
    }
  }
  return keys[keys.length - 1][1];
}

function sampleV(keys: Key<V3>[], t: number, out: Vector3): Vector3 {
  if (t <= keys[0][0]) return out.set(...keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const f = ease((t - t0) / Math.max(1e-4, t1 - t0), e);
      return out.set(v0[0] + (v1[0] - v0[0]) * f, v0[1] + (v1[1] - v0[1]) * f, v0[2] + (v1[2] - v0[2]) * f);
    }
  }
  return out.set(...keys[keys.length - 1][1]);
}

// ---------------------------------------------------------------------------
// The actor.
// ---------------------------------------------------------------------------

export interface LookTarget {
  kind: LookKind;
  point: Vector3;
}

export class Actor {
  readonly rig: Rig;
  readonly member: CastMember;
  readonly seat: number;
  /** Seconds since start (driven by the caller's clock). */
  private now = 0;
  private clip: { name: string; c: Clip; t0: number; fired: Set<number> } | null = null;
  private face: Face = { ...EXPR.neutral };
  private baseExpr: Expr = 'neutral';
  private talk: { a: number; b: number; v: number }[] = [];
  private blinkAt = 1 + Math.random() * 3;
  private blinkT = -1;
  private sacc = new Vector3();
  private saccAt = 0;
  private nextGag = 6 + Math.random() * 14;
  private lookYaw = 0;
  private lookPitch = 0;
  private eyeYaw = 0;
  private eyePitch = 0;
  /** No table in front: rest the hands on the lap. */
  lap = false;
  /** On their feet: the whole figure is raised by this much and the legs hang straight. 0 is seated. */
  standing = 0;
  /** Background company: gestures without voices, sparks or table slams. */
  mute = false;
  private handR = new Vector3(...REST_R);
  private handL = new Vector3(...REST_L);
  private gripR = 0.35;
  private gripL = 0.35;
  /** A persistent pose: caged (court), gone (bankrupt). */
  caged = false;
  gone = false;
  /** 0 = broke and hunched, 1 = rich and lounging. */
  fortune = 0.5;
  /** Where to look when nothing else asks (set by the scene). */
  idleLook: LookTarget = { kind: 'board', point: new Vector3() };
  /** A look forced by a gesture (the actor it is about). */
  actorLook = new Vector3();
  /** World position of the viewer's eyes. */
  viewer = new Vector3();
  dice = new Vector3();
  /** Online: the real person's gaze (yaw, pitch in the seat frame), or null for the procedural look. */
  remoteGaze: { yaw: number; pitch: number } | null = null;
  /** Stereo position of this seat relative to the viewer (−1 left … 1 right). */
  pan = 0;

  constructor(rig: Rig, member: CastMember, seat: number) {
    this.rig = rig;
    this.member = member;
    this.seat = seat;
    if (member.id === 'vivienne') this.baseExpr = 'poise';
  }

  get busy() {
    return this.clip !== null;
  }

  /** Plays a clip now (replacing any current one, unless it is the protected one). */
  play(name: string, force = false) {
    const c = CLIPS[name];
    if (!c || this.gone) return;
    if (this.clip && !force && this.clip.name === 'win') return;
    this.clip = { name, c, t0: this.now, fired: new Set() };
  }

  /** Says a line (voice and mouth). */
  say(line: Line) {
    if (this.mute) return;
    const syl: Syllable[] = say(line, this.member.voice, this.pan);
    const now = this.now;
    this.talk = syl.map((s) => ({ a: now + s.a, b: now + s.b, v: s.v }));
  }

  setExpr(e: Expr) {
    this.baseExpr = e;
  }

  private cue(c: Cue) {
    if (this.mute && !('prop' in c)) return;
    const b = this.rig.bones;
    const at = new Vector3();
    if ('say' in c) this.say(c.say);
    else if ('prop' in c) {
      const p = this.rig.props[c.prop];
      if (p) p.visible = c.show;
    } else if ('stars' in c) stars(b.head);
    else if ('bubble' in c) spawn('bubble', new Vector3(), { follow: b.mouth, life: 1.3, size: 1.5 });
    else if ('slam' in c) {
      window.dispatchEvent(new CustomEvent('mp:slam', { detail: { seat: this.seat } }));
    } else if ('hearts' in c) {
      // Hearts float from her lips toward whoever she is flirting with (the viewer).
      b.mouth.getWorldPosition(at);
      const toward = new Vector3().subVectors(this.viewer, at).normalize();
      // Start beside the face, not over it, then drift up and across the table.
      const side = new Vector3(-toward.z, 0, toward.x).normalize();
      for (let k = 0; k < 3; k++) {
        const from = at.clone().addScaledVector(toward, 3).addScaledVector(side, (k - 1) * 2.4 + 3).add(new Vector3(0, 2.5, 0));
        spawn('heart', from, { vel: toward.clone().multiplyScalar(9 + k * 2).add(new Vector3((Math.random() - 0.5) * 3, 6 + k * 2, (Math.random() - 0.5) * 3)), life: 2.3, size: 0.55 + k * 0.15, spin: new Vector3(0, 2.4, 0) });
      }
    } else if ('popButton' in c) {
      const btn = this.rig.props.button;
      if (btn) {
        btn.getWorldPosition(at);
        btn.visible = false;
        spawn('coin', at, { vel: new Vector3((Math.random() - 0.5) * 20, 30, (Math.random() - 0.5) * 20), gravity: 90, life: 1.6, size: 0.9 });
        window.setTimeout(() => (btn.visible = true), 2500);
      }
    } else if ('fx' in c) {
      b[c.at].getWorldPosition(at);
      if (c.at === 'head') at.y += 6;
      const up = c.up ?? 2;
      const kind = c.fx;
      const vel = new Vector3(0, up, 0);
      const o = {
        sweat: { gravity: 40, life: 0.9, size: 0.9, vel: vel.set((Math.random() - 0.5) * 16, up * 2, (Math.random() - 0.5) * 16) },
        puff: { life: 1.6, size: 1.6, grow: 2, vel: vel.set(0, up, 0) },
        spark: { gravity: 60, life: 0.6, size: 1, vel: vel.set(0, up * 2, 0) },
        mist: { life: 1.4, size: 1.2, grow: 2.5, vel: vel.set(0, up, -6) },
        coin: { gravity: 70, life: 1.6, size: 0.9, vel: vel.set(0, up * 3, 0) },
        paper: { life: 2.2, size: 1, vel: vel.set(0, -3, -2) },
        chip: { gravity: 60, life: 2.5, size: 1, vel: vel.set(0, up * 6, -10) },
        star: { life: 2, size: 1 },
        bubble: { life: 1.2, size: 1 },
        heart: { life: 2, size: 1, vel: vel.set(0, up * 2, 0) },
      }[kind];
      spawn(kind, at, { ...o, count: c.count ?? 1, spread: c.spread ?? 0.5 });
    }
  }

  /** Called when the game wants this character to react: picks the clip (in this character's own style). */
  react(kind: string) {
    const id = this.member.id;
    if (kind === 'throw') this.play(CLIPS[`throw_${id}`] ? `throw_${id}` : 'throw', true);
    else this.play(STYLE[id]?.[kind] ?? kind, true);
  }

  update(dt: number, t: number, viewerLookAt: Vector3 | null) {
    this.now = t;
    const rig = this.rig;
    const b = rig.bones;
    const clip = this.clip;
    let ct = 0;
    let w = 0;
    if (clip) {
      ct = t - clip.t0;
      if (ct >= clip.c.dur) {
        this.clip = null;
      } else {
        w = Math.min(1, ct / 0.18, (clip.c.dur - ct) / 0.25);
        w = Math.max(0, w);
        clip.c.cues?.forEach(([at, c], i) => {
          if (ct >= at && !clip.fired.has(i)) {
            clip.fired.add(i);
            this.cue(c);
          }
        });
      }
    }
    const c = this.clip?.c;

    // --- Idle gags now and then.
    if (!this.clip && !this.caged && !this.gone && t > this.nextGag) {
      const list = this.member.gags;
      this.play(list[Math.floor(Math.random() * list.length)]);
      this.nextGag = t + 10 + Math.random() * 20;
    }

    // --- Posture: the character's lean, fortune (rich lounges back, broke hunches), breathing.
    const breath = Math.sin(t * 1.6 + this.seat) * 0.5 + 0.5;
    const lean = this.member.lean + (0.5 - this.fortune) * 0.25;
    const sway = Math.sin(t * 0.37 + this.seat * 2) * 0.03;
    // Positive x tips the body back: a forward lean is negative.
    b.spine.rotation.set(-lean * 0.4, sway, sway * 0.5);
    b.chest.rotation.set(-lean * 0.6 + breath * 0.025, sway * 0.6, 0);
    rig.pose.breath = breath;
    b.hips.position.copy(rig.hips);
    if (c) {
      const o = this.v1;
      if (c.chest) {
        sampleV(c.chest, ct, o);
        b.chest.rotation.x += o.x * w;
        b.chest.rotation.y += o.y * w;
        b.chest.rotation.z += o.z * w;
      }
      if (c.hips) {
        sampleV(c.hips, ct, o);
        b.hips.position.addScaledVector(o, w);
      }
    }
    if (this.caged) {
      b.chest.rotation.x += 0.12;
    }
    // Rising from the seat: hips up and toward the table while the feet stay where they are.
    const stand = c?.stand ? sampleN(c.stand, ct) * w : 0;
    const up = stand * RISE;
    const fwd = stand * 3;
    b.hips.position.y += up;
    b.hips.position.z -= fwd;
    for (const s of ['L', 'R'] as const) {
      const thigh = b[`thigh${s}`];
      const shin = b[`shin${s}`];
      const l1 = -shin.position.y;
      const l2 = l1 * 0.97;
      // From the hip to the ankle, forward and down; then the two-bone triangle.
      const x = this.standing ? 1 : l1 - fwd;
      const y = l2 + up + this.standing;
      const d = Math.min(l1 + l2 - 0.01, Math.hypot(x, y));
      const bend = Math.atan2(x, y) + Math.acos(MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      thigh.rotation.x = bend;
      shin.rotation.x = Math.atan2(x - l1 * Math.sin(bend), y - l1 * Math.cos(bend)) - bend;
    }
    if (this.member.id === 'jet' && !stand) b.thighR.rotation.x += Math.sin(t * 22) * 0.04;

    // --- Look-at.
    const lookKind = c?.look ?? this.idleLook.kind;
    const p = this.v2;
    switch (lookKind) {
      case 'dice':
        p.copy(this.dice);
        break;
      case 'viewer':
        p.copy(this.viewer);
        break;
      case 'actor':
        p.copy(this.actorLook);
        break;
      case 'hand':
        b.handR.getWorldPosition(p);
        if (c?.handL && !c.handR) b.handL.getWorldPosition(p);
        break;
      case 'up':
        b.head.getWorldPosition(p);
        p.y += 40;
        this.towardFront(p, 30);
        break;
      case 'down':
        b.head.getWorldPosition(p);
        p.y -= 30;
        this.towardFront(p, 12);
        break;
      case 'free':
        b.head.getWorldPosition(p);
        this.towardFront(p, 40);
        p.y += 6;
        break;
      default:
        p.copy(this.idleLook.point);
    }
    if (viewerLookAt) p.copy(viewerLookAt);
    // Small random glances.
    if (t > this.saccAt) {
      this.sacc.set((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.1, 0);
      this.saccAt = t + 0.4 + Math.random() * 1.8;
    }
    let yaw: number;
    let pitch: number;
    if (this.remoteGaze && !c?.look) {
      yaw = this.remoteGaze.yaw;
      pitch = this.remoteGaze.pitch;
    } else {
      // Target in the chest's frame.
      b.neck.parent!.updateWorldMatrix(true, false);
      const local = b.neck.parent!.worldToLocal(p.clone());
      local.sub(b.neck.position);
      yaw = Math.atan2(-local.x, -local.z);
      pitch = Math.atan2(local.y - 8, Math.hypot(local.x, local.z));
    }
    yaw = MathUtils.clamp(yaw, -1.35, 1.35);
    pitch = MathUtils.clamp(pitch, -0.75, 0.6);
    const k = 1 - Math.exp(-dt * 6);
    this.lookYaw += (yaw - this.lookYaw) * k;
    this.lookPitch += (pitch - this.lookPitch) * k;
    const ke = 1 - Math.exp(-dt * 20);
    this.eyeYaw += (MathUtils.clamp(yaw - this.lookYaw, -0.4, 0.4) + this.sacc.x - this.eyeYaw) * ke;
    this.eyePitch += (MathUtils.clamp(pitch - this.lookPitch, -0.3, 0.3) + this.sacc.y - this.eyePitch) * ke;
    b.neck.rotation.set(this.lookPitch * 0.35, this.lookYaw * 0.4, 0, 'YXZ');
    b.head.rotation.set(this.lookPitch * 0.65 + Math.sin(t * 0.9 + this.seat) * 0.02, this.lookYaw * 0.6, Math.sin(t * 0.5 + this.seat) * 0.03, 'YXZ');
    if (c?.head) {
      const o = sampleV(c.head, ct, this.v1);
      b.head.rotation.x += o.x * w;
      b.head.rotation.y += o.y * w;
      b.head.rotation.z += o.z * w;
    }
    if (this.caged) b.head.rotation.x -= 0.25;
    b.eyeL.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');
    b.eyeR.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');

    // --- Arms: hand targets from the clip (or rest, or the cage bars), solved by IK.
    const restR = this.v3.set(...(this.lap ? LAP_R : REST_R));
    const restL = this.v4.set(...(this.lap ? LAP_L : REST_L));
    // Drift a little at rest, as hands do.
    restR.x += Math.sin(t * 0.7 + this.seat) * 0.4;
    restL.x += Math.sin(t * 0.6 + this.seat * 3) * 0.4;
    if (this.caged) {
      restR.set(10, 52, -12);
      restL.set(-10, 52, -12);
    }
    const goalR = c?.handR ? sampleV(c.handR, ct, this.v5).lerp(restR, 1 - w) : restR;
    const goalL = c?.handL ? sampleV(c.handL, ct, this.v6).lerp(restL, 1 - w) : restL;
    if (c?.trembleR) {
      const a = sampleN(c.trembleR, ct) * w;
      goalR.x += Math.sin(t * 61) * 0.35 * a;
      goalR.y += Math.sin(t * 47 + 1) * 0.3 * a;
    }
    if (c?.rub) {
      const a = sampleN(c.rub.amp, ct) * w;
      const s = Math.sin(t * c.rub.hz * Math.PI * 2) * a;
      if (c.rub.axis === 'x') {
        // Clapping: hands part and meet.
        goalR.x += Math.max(0, s) * 1.6;
        goalL.x -= Math.max(0, s) * 1.6;
      } else {
        goalR.y += s * 0.6;
        goalL.y -= s * 0.6;
      }
    }
    const kh = 1 - Math.exp(-dt * 18);
    this.handR.lerp(goalR, kh);
    this.handL.lerp(goalL, kh);
    this.solve('R', this.handR, c?.wristR ? sampleV(c.wristR, ct, this.v7) : null, w);
    this.solve('L', this.handL, c?.wristL ? sampleV(c.wristL, ct, this.v8) : null, w);

    // --- Fingers.
    const gR = this.caged ? 1.4 : c?.gripR ? MathUtils.lerp(0.35, sampleN(c.gripR, ct), w) : 0.35;
    const gL = this.caged ? 1.4 : c?.gripL ? MathUtils.lerp(0.35, sampleN(c.gripL, ct), w) : 0.35;
    this.gripR += (gR - this.gripR) * (1 - Math.exp(-dt * 20));
    this.gripL += (gL - this.gripL) * (1 - Math.exp(-dt * 20));
    rig.pose.gripR = this.gripR;
    rig.pose.gripL = this.gripL;
    if (this.clip?.name === 'drum') {
      rig.pose.drum ??= [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) rig.pose.drum[i] = Math.sin(t * 18 + i * 1.3) * 0.4;
    } else rig.pose.drum = null;

    // --- Face.
    let target: Expr = this.caged ? 'sulk' : this.baseExpr;
    if (c?.face) {
      for (const [at, e] of c.face) if (ct >= at) target = e;
    }
    const tf = EXPR[target];
    const kf = 1 - Math.exp(-dt * 14);
    const f = this.face;
    (Object.keys(f) as (keyof Face)[]).forEach((key) => (f[key] += (tf[key] - f[key]) * kf));
    // Blinks: quick, with the occasional double blink.
    if (t > this.blinkAt) {
      this.blinkT = 0;
      this.blinkAt = t + (Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4);
    }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      blink = Math.sin(Math.min(1, this.blinkT / 0.16) * Math.PI);
      if (this.blinkT > 0.16) this.blinkT = -1;
    }
    // Talking: the mouth opens with each syllable.
    let talk = 0;
    for (const s of this.talk) if (t >= s.a && t <= s.b) talk = Math.sin(((t - s.a) / Math.max(0.05, s.b - s.a)) * Math.PI) * s.v;
    if (this.talk.length && t > this.talk[this.talk.length - 1].b) this.talk = [];

    // Expression values → sculpted face shapes. The resting face already has relaxed lids and a hint of
    // a smile, so a half-closed look needs less than half a blink.
    const F = rig.pose.face;
    const shut = Math.pow(MathUtils.clamp((f.lid - 0.12) / 0.86, 0, 1), 1.55);
    const down = Math.max(0, -this.eyePitch) * 0.7;
    const wink = c?.wink ? sampleN(c.wink, ct) * w : 0;
    F.blinkL = Math.min(1, Math.max(shut, blink) + down * (1 - shut));
    F.blinkR = Math.min(1, Math.max(shut, blink, wink) + down * (1 - shut));
    F.wide = Math.max(0, -f.lid) / 0.7;
    const lift = c?.brow ? sampleN(c.brow, ct) * w * 0.9 : 0;
    F.browUpR = MathUtils.clamp(f.browY + f.browAsym * 0.6 + lift, 0, 1.25);
    F.browUpL = MathUtils.clamp(f.browY - f.browAsym * 0.2, 0, 1.25);
    F.browDown = MathUtils.clamp(Math.max(0, -f.browY) + Math.max(0, f.browTilt) * 0.75, 0, 1.2);
    F.browSad = MathUtils.clamp(-f.browTilt, 0, 1.1);
    const joy = MathUtils.clamp((f.smile - 0.25) / 0.75, 0, 1);
    const sly = MathUtils.clamp(f.browAsym, 0, 1) * joy;
    const open = Math.min(1.1, f.mouthOpen * 0.95 + talk * 0.42);
    F.smile = joy * (1 - sly * 0.6) * (1 - open * 0.25) + Math.max(0, f.mouthW - 1) * 0.5;
    F.smirk = sly * 0.9;
    F.frown = MathUtils.clamp(-f.smile, 0, 1);
    F.grin = f.teeth * (joy > 0 ? 0.55 : 0.75) * (1 - open * 0.4);
    // Vowels: the lips round now and then while talking.
    F.pucker = MathUtils.clamp((1 - f.mouthW) * 1.7, 0, 1) + talk * 0.35 * (0.5 + 0.5 * Math.sin(t * 7.3));
    F.open = open;
    F.squint = MathUtils.clamp(joy * 0.45 + F.browDown * 0.35 + F.grin * 0.3 + wink * 0.4, 0, 1);
    F.pupil = 1 - f.pupil;

    stepJiggles(rig.jiggles, dt);
    rig.drive?.();
  }

  private v1 = new Vector3();
  private v2 = new Vector3();
  private v3 = new Vector3();
  private v4 = new Vector3();
  private v5 = new Vector3();
  private v6 = new Vector3();
  private v7 = new Vector3();
  private v8 = new Vector3();
  private tw = new Vector3();
  private pole = new Vector3();
  private shoulderHome: { L?: Vector3; R?: Vector3 } = {};
  private shoulderNow = new Vector3();
  private faceShift = new Vector3();
  private qa = new Quaternion();
  private qb = new Quaternion();
  private eu = new Euler();

  /** A point `dist` ahead of the character (toward the table), in world space. */
  private towardFront(p: Vector3, dist: number) {
    const fwd = this.tw.set(0, 0, -1).transformDirection(this.rig.root.matrixWorld);
    p.addScaledVector(fwd, dist);
  }

  private solve(s: 'L' | 'R', local: Vector3, wrist: Vector3 | null, w: number) {
    const b = this.rig.bones;
    const root = this.rig.root;
    // Targets are authored in the seat's own (unscaled) units, so every character's hands land on the
    // same felt whatever their size.
    const frame = root.parent ?? root;
    frame.updateWorldMatrix(true, false);
    // Gestures are written for a face whose mouth is at FACE; near the face they follow this character's own.
    const near = MathUtils.smoothstep(18 - local.distanceTo(FACE), 0, 11);
    const target = this.tw.copy(local).addScaledVector(this.faceShift.subVectors(this.rig.mouthAt, FACE), near).applyMatrix4(frame.matrixWorld);
    // Elbows out and down.
    const side = s === 'R' ? 1 : -1;
    this.pole.set(side * 22, 30, 6).applyMatrix4(frame.matrixWorld);
    // Shoulders help: they rise for a high reach and roll forward for a long one.
    const sh = b[`shoulder${s}`];
    const home = (this.shoulderHome[s] ??= sh.position.clone());
    sh.parent!.updateWorldMatrix(true, false);
    const from = this.shoulderNow.copy(home).applyMatrix4(sh.parent!.matrixWorld);
    const high = MathUtils.smoothstep(target.y - from.y, 1, 20);
    const far = MathUtils.smoothstep(from.distanceTo(target) / (this.rig.l1[s] + this.rig.l2[s]), 0.84, 1.1);
    sh.position.set(home.x - side * high * 0.7, home.y + high * 2.1 + far * 0.3, home.z - far * 2 - high * 0.4);
    solveArm(b[`arm${s}`], b[`fore${s}`], this.rig.l1[s], this.rig.l2[s], target, this.pole);
    // The hand's orientation, in character space.
    const rest = PALM_DOWN;
    const e = wrist ? wrist : this.v1.set(...rest);
    if (wrist && w < 1) e.lerp(this.v2.set(...rest), 1 - w);
    this.eu.set(e.x, e.y, e.z);
    root.getWorldQuaternion(this.qa).multiply(this.qb.setFromEuler(this.eu));
    const hand = b[`hand${s}`];
    hand.parent!.getWorldQuaternion(this.qb).invert();
    hand.quaternion.copy(this.qb.multiply(this.qa));
  }
}

/** Hides the head and body (keeps the arms) for the viewer's own character. */
export function setFirstPerson(rig: Rig, on: boolean) {
  rig.firstPerson = on;
  for (const o of rig.firstPersonHidden) o.visible = !on && !o.userData.off;
}

/** Dithered fade of a whole character. */
export function setFade(rig: Rig, opacity: number) {
  rig.fade(opacity);
}

