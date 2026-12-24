import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import type { CastMember } from './cast';
import { ACTS } from './acts';
import { type Clip, type Cue, type Ease, type Expr, FACE, type Key, type LookKind, REST_L, REST_R, type V3 } from './clip';
import { spawn } from './fx';
import { gripShape, mixShape, type Shape, shapeOf, SHAPES } from './hands';
import { elbowOf, solveArm, stepJiggles, type Rig } from './rig';
import { HABITS, type Stage } from './habits';
import { ASIDE, handTurn, STANCES, type Hand, type Stance } from './stances';
import { reachFor, type ThingName } from './things';
import { say, type Line, type Syllable } from './voice';

// How the characters move. Everything is procedural and layered every frame:
//   1. a signature stance (stances.ts), changed now and then, with posture (each character's lean, plus how
//      rich or broke they are);
//   2. life: breathing, weight shifts, micro head motion, blinks and eye darts;
//   3. a look-at: eyes lead, the head and neck follow, within neck limits;
//   4. at most one gesture clip at a time: keyframed hand targets (solved by IK), grips, body and head
//      offsets, facial expressions, effect and voice cues, eased in and out so nothing pops;
//   5. springs on loose parts, which wobble after every move.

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
  grin: { lid: 0.1, browY: 0.35, browTilt: 0, browAsym: 0.12, mouthOpen: 0.08, mouthW: 1.06, smile: 0.95, teeth: 1, pupil: 1.12 },
  smug: { lid: 0.36, browY: 0.15, browTilt: 0.15, browAsym: 0.7, mouthOpen: 0, mouthW: 1.05, smile: 0.7, teeth: 0, pupil: 0.95 },
  shock: { lid: -0.7, browY: 1.1, browTilt: -0.2, browAsym: 0, mouthOpen: 1, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.42 },
  wince: { lid: 0.85, browY: -0.35, browTilt: 0.7, browAsym: 0.2, mouthOpen: 0.15, mouthW: 1.35, smile: -0.5, teeth: 1, pupil: 0.8 },
  sulk: { lid: 0.42, browY: 0.15, browTilt: -0.85, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: -0.85, teeth: 0, pupil: 1 },
  angry: { lid: 0.3, browY: -0.6, browTilt: 1, browAsym: 0, mouthOpen: 0.1, mouthW: 1.1, smile: -0.6, teeth: 0.6, pupil: 0.8 },
  joy: { lid: 0.3, browY: 0.8, browTilt: -0.15, browAsym: 0, mouthOpen: 0.5, mouthW: 1.1, smile: 1, teeth: 1, pupil: 1.15 },
  focus: { lid: 0.32, browY: -0.25, browTilt: 0.35, browAsym: 0, mouthOpen: 0, mouthW: 0.85, smile: 0, teeth: 0, pupil: 0.9 },
  sleepy: { lid: 0.96, browY: -0.15, browTilt: 0, browAsym: 0, mouthOpen: 0.3, mouthW: 0.8, smile: 0, teeth: 0, pupil: 1 },
  flat: { lid: 0.58, browY: -0.1, browTilt: 0, browAsym: 0, mouthOpen: 0, mouthW: 1, smile: -0.12, teeth: 0, pupil: 1 },
  scheme: { lid: 0.42, browY: -0.22, browTilt: 0.5, browAsym: 0.35, mouthOpen: 0, mouthW: 1.2, smile: 0.6, teeth: 0.4, pupil: 0.85 },
  delight: { lid: 0.92, browY: 0.6, browTilt: -0.2, browAsym: 0, mouthOpen: 0.1, mouthW: 1.15, smile: 1, teeth: 0, pupil: 1 },
  worried: { lid: 0.05, browY: 0.55, browTilt: -0.8, browAsym: 0, mouthOpen: 0.08, mouthW: 0.8, smile: -0.5, teeth: 0, pupil: 0.85 },
  glare: { lid: 0.5, browY: -0.45, browTilt: 0.8, browAsym: 0.5, mouthOpen: 0, mouthW: 0.8, smile: -0.4, teeth: 0, pupil: 0.7 },
  // Straight at you: a raised eyebrow and half a smile, a warm smile, or waiting for the money.
  dare: { lid: 0.18, browY: 0.12, browTilt: 0.2, browAsym: 0.9, mouthOpen: 0, mouthW: 1.05, smile: 0.72, teeth: 0, pupil: 1 },
  charm: { lid: 0.12, browY: 0.3, browTilt: -0.05, browAsym: 0.2, mouthOpen: 0.04, mouthW: 1.04, smile: 0.85, teeth: 0.75, pupil: 1.1 },
  stern: { lid: 0.2, browY: -0.12, browTilt: 0.45, browAsym: 0.55, mouthOpen: 0, mouthW: 0.98, smile: 0.12, teeth: 0, pupil: 0.92 },
  disdain: { lid: 0.6, browY: 0.4, browTilt: -0.1, browAsym: 0.6, mouthOpen: 0, mouthW: 0.8, smile: -0.25, teeth: 0, pupil: 0.9 },
};

// ---------------------------------------------------------------------------
/** How far the hips rise when someone leaps up from their chair: enough to stand, low enough to stay in view. */
const RISE = 11;

/** At the table people sit up: this much higher than the pose they were dressed in. */
const UPRIGHT = 2;
/** The leather rail in the seat's frame: the middle of it, and how high an arm lies on it. */
const RAIL_Z = -14.6;
const RAIL_Y = 41.6;

// Rest pose (character space: origin on the floor under the seat, facing −z; the felt is at y ≈ 38.7).
// ---------------------------------------------------------------------------

/** Closing round a glass that stands to the right, and feeling for something in a pocket under the table. */
const GRAB: Hand = { at: [0, 0, 0], f: [-0.3, 0, -0.95], p: [-0.95, 0, 0.3], shape: 'wrap', elbow: [19, 42, -4] };
const POCKET: Hand = { at: [9.5, 34, -5], f: [-0.3, -0.7, -0.6], p: [-0.8, 0, 0.4], shape: 'cup', elbow: [20, 42, 6] };

const ZERO: V3 = [0, 0, 0];
/** A turn of the right hand, from where its fingers point and its palm faces; and the same for the left. */
const turnR = (f: V3, p: V3) => handTurn(f, p, new Quaternion());
const turnL = (f: V3, p: V3) => turnR([-f[0], f[1], f[2]], [-p[0], p[1], p[2]]);
const both = (f: V3, p: V3) => [turnR(f, p), turnL(f, p)] as const;
const PALM_DOWN = turnR([0, 0, -1], [0, -1, 0]);
const [PALM_IN_R] = both([0, 0, -1], [-1, 0, 0]);
/** Palms together, fingers up and away. */
const [PRAY_R, PRAY_L] = both([-0.08, 0.72, -0.68], [-1, 0, 0]);
/** Hands thrown up, palms out. */
const [UP_R, UP_L] = both([0.2, 0.97, -0.1], [0, 0.1, -1]);
/** Fists in the air. */
const [FIST_R, FIST_L] = both([-0.1, 1, 0], [0, 0, -1]);
/** A palm on the cheek. */
const [CHEEK_R, CHEEK_L] = both([-0.1, 0.98, 0.1], [-0.95, 0, 0.3]);
/** Something held up to the face: fingers up and in, palm to the face. */
const [HOLD_R, HOLD_L] = both([-0.55, 0.82, 0.05], [-0.4, -0.15, 0.9]);

// ---------------------------------------------------------------------------
// The clip library.
// ---------------------------------------------------------------------------

const R = REST_R;
const L = REST_L;

export const CLIPS: Record<string, Clip> = {
  ...ACTS,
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
  throw_brick: {
    dur: 1.3,
    handR: [[0, R], [0.3, [7, 66, -6], 'o'], [0.52, [5, 41, -24], 'i'], [0.62, [5, 40.5, -24]], [1.3, R]],
    gripR: [[0, 0.35], [0.2, 1.7], [0.5, 1.7], [0.54, 0.1], [1.3, 0.35]],
    chest: [[0, [0, 0, 0]], [0.3, [0.25, 0.1, 0]], [0.54, [-0.28, -0.1, 0]], [1.3, [0, 0, 0]]],
    face: [[0, 'scheme'], [0.5, 'joy']],
    cues: [[0.53, { slam: true }], [0.55, { say: 'laugh' }]],
    look: 'dice',
  },
  throw_zara: {
    dur: 1.6,
    handR: [[0, R], [0.25, [3, 52.6, -12], 'o'], [0.75, [3, 52.6, -12]], [0.92, [5, 45, -27], 'o'], [1.2, [6, 42, -22]], [1.6, R]],
    gripR: [[0, 0.35], [0.2, 1.7], [0.88, 1.7], [0.94, 0.05], [1.6, 0.35]],
    face: [[0, 'focus'], [0.3, 'delight'], [0.9, 'grin']],
    cues: [[0.9, { say: 'cheer' }]],
    look: 'hand',
  },
  throw_odile: {
    dur: 1.6,
    handR: [[0, R], [0.4, [4, 50, -22], 'o'], [0.9, [4, 50, -22]], [1.0, [4, 49, -22]], [1.6, R]],
    gripR: [[0, 0.35], [0.3, 1.5], [0.9, 1.5], [0.95, 0.1], [1.6, 0.35]],
    trembleR: [[0.3, 0], [0.4, 1.6], [0.95, 1.6], [1.0, 0]],
    face: [[0, 'glare'], [0.95, 'shock'], [1.25, 'smug']],
    cues: [[0.95, { say: 'ooh' }]],
    look: 'hand',
  },
  throw_lucien: {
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
    wristR: [[0, PALM_DOWN], [0.25, PRAY_R], [0.95, PRAY_R], [1.25, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, PRAY_L], [0.95, PRAY_L], [1.3, PALM_DOWN]],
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
    cues: [[0.55, { say: 'grumble' }]],
    look: 'board',
  },
  collect: {
    dur: 1.9,
    handR: [[0, R], [0.25, [3, 42, -27], 'o'], [0.45, [3, 42, -27]], [0.75, [2.9, 52.6, -11.6], 'o'], [1.4, [2.9, 52.6, -11.6]], [1.9, R]],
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
    wristR: [[0, PALM_DOWN], [0.25, PRAY_R], [1.1, PRAY_R], [1.6, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, PRAY_L], [1.1, PRAY_L], [1.6, PALM_DOWN]],
    rub: { amp: [[0.2, 0], [0.3, 1.4], [1.0, 1.4], [1.1, 0]], hz: 8, axis: 'y' },
    chest: [[0, [0, 0, 0]], [0.3, [0, 0, 0.12]], [0.6, [0, 0, -0.12]], [0.9, [0, 0, 0.12]], [1.2, [0, 0, 0]]],
    face: [[0, 'joy']],
    cues: [[0.2, { say: 'cackle' }]],
    look: 'viewer',
  },

  // Reactions.
  take: {
    dur: 1.5,
    handR: [[0, R], [0.2, [8, 55, -7], 'b'], [1.1, [8, 55, -7]], [1.5, R]],
    handL: [[0, L], [0.2, [-8, 55, -7], 'b'], [1.1, [-8, 55, -7]], [1.5, L]],
    wristR: [[0, PALM_DOWN], [0.2, UP_R], [1.1, UP_R], [1.5, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.2, UP_L], [1.1, UP_L], [1.5, PALM_DOWN]],
    gripR: [[0, 0.35], [0.2, 0.05], [1.1, 0.05], [1.5, 0.35]],
    gripL: [[0, 0.35], [0.2, 0.05], [1.1, 0.05], [1.5, 0.35]],
    chest: [[0, [0, 0, 0]], [0.15, [0.18, 0, 0], 'b'], [1.2, [0.18, 0, 0]], [1.5, [0, 0, 0]]],
    face: [[0, 'shock']],
    cues: [[0.05, { say: 'gasp' }]],
    look: 'board',
  },
  jawdrop: {
    dur: 1.8,
    handR: [[0, R], [0.25, [6.2, 51.5, -7.5]], [1.4, [6.2, 51.5, -7.5]], [1.8, R]],
    handL: [[0, L], [0.25, [-6.2, 51.5, -7.5]], [1.4, [-6.2, 51.5, -7.5]], [1.8, L]],
    wristR: [[0, PALM_DOWN], [0.25, CHEEK_R], [1.4, CHEEK_R], [1.8, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.25, CHEEK_L], [1.4, CHEEK_L], [1.8, PALM_DOWN]],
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
    wristR: [[0, PALM_DOWN], [0.5, FIST_R], [2.1, FIST_R], [2.8, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.5, FIST_L], [2.1, FIST_L], [2.8, PALM_DOWN]],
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
    wristR: [[0, PALM_DOWN], [0.6, FIST_R], [4.3, FIST_R], [5, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.6, FIST_L], [4.3, FIST_L], [5, PALM_DOWN]],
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
    wristR: [[0, PALM_DOWN], [0.4, PRAY_R], [3.2, PRAY_R], [3.6, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.4, PRAY_L], [3.2, PRAY_L], [3.6, PALM_DOWN]],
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
    wristR: [[0, PALM_DOWN], [0.3, PRAY_R], [1.9, PRAY_R], [2.2, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.3, PRAY_L], [1.9, PRAY_L], [2.2, PALM_DOWN]],
    rub: { amp: [[0.3, 0], [0.4, 2.4], [1.8, 2.4], [1.9, 0]], hz: 1.6, axis: 'x' },
    gripR: [[0, 0.35], [0.3, 0.05]],
    gripL: [[0, 0.35], [0.3, 0.05]],
    face: [[0, 'smug'], [0.8, 'grin']],
    cues: [[0.3, { say: 'hmm' }]],
    look: 'actor',
  },
  ouch: {
    dur: 1.8,
    handL: [[0, L], [0.3, [-5.4, 61.5, -10], 'o'], [1.4, [-5.4, 61.5, -10]], [1.8, L]],
    wristL: [[0, PALM_DOWN], [0.3, turnL([-0.72, 0.68, 0.05], [-0.15, -0.1, 0.97])], [1.4, turnL([-0.72, 0.68, 0.05], [-0.15, -0.1, 0.97])], [1.8, PALM_DOWN]],
    chest: [[0, [0, 0, 0]], [0.3, [0.15, 0, -0.1]], [1.4, [0.15, 0, -0.1]], [1.8, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.3, [0.25, 0, 0.1]], [1.4, [0.25, 0, 0.1]], [1.8, [0, 0, 0]]],
    face: [[0, 'shock'], [0.3, 'wince']],
    cues: [[0.3, { say: 'yelp' }]],
    look: 'up',
  },
  hurry: {
    dur: 2.4,
    handL: [[0, L], [0.3, [-4.4, 46.5, -15.5]], [1.8, [-4.4, 46.5, -15.5]], [2.2, L]],
    wristL: [[0, PALM_DOWN], [0.3, turnL([-0.95, 0.05, -0.25], [0, -0.8, -0.5])], [1.8, turnL([-0.95, 0.05, -0.25], [0, -0.8, -0.5])], [2.2, PALM_DOWN]],
    handR: [[0, R], [0.35, [1.6, 51.5, -16.5]], [0.5, [0.8, 50, -16.5]], [0.65, [1.6, 51.5, -16.5]], [0.8, [0.8, 50, -16.5]], [0.95, [1.6, 51.5, -16.5]], [1.1, [0.8, 50, -16.5]], [1.8, [1.6, 51.5, -16.5]], [2.2, R]],
    wristR: [[0, PALM_DOWN], [0.35, turnR([-0.8, -0.6, 0], [0.6, -0.8, 0])], [1.8, turnR([-0.8, -0.6, 0], [0.6, -0.8, 0])], [2.2, PALM_DOWN]],
    gripR: [[0, 0.35], [0.3, 1.5]],
    face: [[0, 'glare'], [1.2, 'sleepy']],
    cues: [[0.3, { say: 'grumble' }], [1.3, { say: 'snore' }]],
    look: 'actor',
  },
  bow: {
    dur: 2.4,
    chest: [[0, [0, 0, 0]], [0.5, [-0.9, 0, 0], 'i'], [1.6, [-0.9, 0, 0]], [2.4, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.5, [-0.4, 0, 0], 'i'], [1.6, [-0.4, 0, 0]], [2.4, [0, 0, 0]]],
    handR: [[0, R], [0.5, [6, 41, -8]], [1.6, [6, 41, -8]], [2.4, R]],
    handL: [[0, L], [0.5, [-6, 41, -8]], [1.6, [-6, 41, -8]], [2.4, L]],
    face: [[0, 'joy'], [0.5, 'wince'], [1.4, 'sleepy'], [2.0, 'grin']],
    cues: [[0.5, { slam: true }], [0.5, { say: 'yelp' }]],
    look: 'down',
  },
  scheme: {
    dur: 2,
    handR: [[0, R], [0.35, [2, 47, -15]], [1.6, [2, 47, -15]], [2, R]],
    handL: [[0, L], [0.35, [-2, 47, -15]], [1.6, [-2, 47, -15]], [2, L]],
    wristR: [[0, PALM_DOWN], [0.35, PRAY_R], [1.6, PRAY_R], [2, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.35, PRAY_L], [1.6, PRAY_L], [2, PALM_DOWN]],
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
    wristR: [[0, PALM_DOWN], [0.15, UP_R]],
    wristL: [[0, PALM_DOWN], [0.15, UP_L]],
    face: [[0, 'shock']],
    cues: [[0.05, { say: 'yelp' }]],
    look: 'up',
  },

  // Across the table from you. The dare: lean in and beckon, come on then.
  dare: {
    dur: 3,
    handR: [[0, R], [0.4, [6.5, 49.5, -20.5], 'o'], [2.4, [6.5, 49.5, -20.5]], [3, R]],
    wristR: [[0, PALM_DOWN], [0.4, turnR([-0.1, 0.62, -0.78], [-0.1, 0.78, 0.62])], [2.4, turnR([-0.1, 0.62, -0.78], [-0.1, 0.78, 0.62])], [3, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 0.15], [0.7, 1.25], [0.95, 0.15], [1.2, 1.25], [1.45, 0.15], [1.7, 1.25], [2.1, 0.2], [3, 0.35]],
    chest: [[0, [0, 0, 0]], [0.45, [-0.17, 0.08, 0]], [2.4, [-0.17, 0.08, 0]], [3, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.5, [0.06, 0, 0.09]], [2.4, [0.06, 0, 0.09]], [3, [0, 0, 0]]],
    brow: [[0, 0], [0.6, 0], [0.8, 0.9, 'b'], [2.2, 0.9], [2.6, 0]],
    face: [[0, 'dare']],
    look: 'actor',
  },
  // The pitch: an open hand sweeps over the table, all yours.
  offer: {
    dur: 3,
    handR: [[0, R], [0.35, [3, 47.5, -17], 'o'], [0.9, [9.5, 46, -23.5], 'o'], [2.3, [9.5, 46, -23.5]], [3, R]],
    wristR: [[0, PALM_DOWN], [0.35, turnR([-0.5, 0.1, -0.86], [0, 1, 0.1])], [0.9, turnR([0.18, 0.05, -0.98], [-0.1, 0.99, 0.05])], [2.3, turnR([0.18, 0.05, -0.98], [-0.1, 0.99, 0.05])], [3, PALM_DOWN]],
    gripR: [[0, 0.35], [0.35, 0.2], [2.3, 0.12], [3, 0.35]],
    chest: [[0, [0, 0, 0]], [0.5, [-0.13, -0.08, 0]], [2.3, [-0.13, -0.08, 0]], [3, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.6, [0.03, 0, -0.09]], [2.3, [0.03, 0, -0.09]], [3, [0, 0, 0]]],
    face: [[0, 'charm']],
    look: 'actor',
  },
  // Pay up: a hand held out, fingers curling, give it here.
  owed: {
    dur: 3,
    handR: [[0, R], [0.4, [5, 46, -23.5], 'o'], [2.4, [5, 46, -23.5]], [3, R]],
    wristR: [[0, PALM_DOWN], [0.4, turnR([-0.06, 0.12, -0.99], [0, 0.99, 0.12])], [2.4, turnR([-0.06, 0.12, -0.99], [0, 0.99, 0.12])], [3, PALM_DOWN]],
    gripR: [[0, 0.35], [0.5, 0.1], [0.9, 0.1], [1.1, 1.1], [1.3, 0.1], [1.5, 1.1], [1.7, 0.1], [2.4, 0.1], [3, 0.35]],
    chest: [[0, [0, 0, 0]], [0.45, [-0.14, 0.05, 0]], [2.4, [-0.14, 0.05, 0]], [3, [0, 0, 0]]],
    face: [[0, 'stern']],
    look: 'actor',
  },

  // Charm.
  wink: {
    dur: 1.7,
    wink: [[0, 0], [0.25, 1, 'o'], [0.75, 1], [1.0, 0]],
    head: [[0, [0, 0, 0]], [0.25, [0.06, 0.12, 0.2]], [1.2, [0.06, 0.12, 0.2]], [1.7, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.3, 'smug'], [1.1, 'sultry']],
    cues: [[0.3, { say: 'hmm' }]],
    look: 'viewer',
  },
  kiss: {
    dur: 2.4,
    handR: [[0, R], [0.4, [2.8, 50.4, -11.6]], [0.9, [2.8, 50.6, -11.4]], [1.2, [2, 51.5, -17.5], 'o'], [1.75, [2.4, 51, -18.5]], [2.4, R]],
    wristR: [[0, PALM_DOWN], [0.4, turnR([-0.35, 0.92, 0.15], [-0.2, -0.1, 0.97])], [0.9, turnR([-0.35, 0.92, 0.15], [-0.2, -0.1, 0.97])], [1.2, turnR([-0.12, 0.3, -0.95], [0, 0.95, 0.3]), 'o'], [1.8, turnR([-0.12, 0.3, -0.95], [0, 0.95, 0.3])], [2.4, PALM_DOWN]],
    gripR: [[0, 0.35], [0.35, 0.45], [0.95, 0.45], [1.15, 0.12], [2.4, 0.35]],
    head: [[0, [0, 0, 0]], [0.5, [-0.05, 0, 0.12]], [1.1, [0.08, 0, -0.06]], [2.4, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.45, 'pucker'], [1.15, 'sultry']],
    cues: [[1.1, { say: 'ooh' }]],
    look: 'viewer',
  },
  hairflip: {
    dur: 1.9,
    handL: [[0, L], [0.4, [-8, 55.5, -5]], [0.65, [-10.6, 59.5, 1], 'o'], [1.1, [-10.8, 58.5, 0.5]], [1.9, L]],
    wristL: [[0, PALM_DOWN], [0.4, turnL([-0.1, 0.95, 0.3], [-0.95, -0.1, 0.1])], [0.65, turnL([0.35, 0.8, 0.5], [-0.9, 0.2, 0.2])], [1.1, turnL([0.4, 0.78, 0.5], [-0.9, 0.2, 0.2])], [1.9, PALM_DOWN]],
    gripL: [[0, 0.35], [0.35, 0.1], [1.1, 0.1], [1.9, 0.35]],
    head: [[0, [0, 0, 0]], [0.45, [0.05, 0.25, -0.15]], [0.7, [0.18, -0.3, 0.2], 'b'], [1.4, [0.1, -0.2, 0.1]], [1.9, [0, 0, 0]]],
    face: [[0, 'sultry'], [0.7, 'smug']],
    cues: [[0.7, { say: 'hmm' }]],
    look: 'free',
  },
  shimmy: {
    dur: 2.4,
    chest: [[0, [0, 0, 0]], [0.2, [0, 0.14, 0.1]], [0.4, [0, -0.14, -0.1]], [0.6, [0, 0.14, 0.1]], [0.8, [0, -0.14, -0.1]], [1.0, [0, 0.14, 0.1]], [1.2, [0, -0.14, -0.1]], [1.5, [0, 0, 0]]],
    handR: [[0, R], [0.3, [9.5, 50, -10]], [1.6, [9.5, 50, -10]], [2.4, R]],
    handL: [[0, L], [0.3, [-9.5, 50, -10]], [1.6, [-9.5, 50, -10]], [2.4, L]],
    wristR: [[0, PALM_DOWN], [0.3, UP_R], [1.6, UP_R], [2.4, PALM_DOWN]],
    wristL: [[0, PALM_DOWN], [0.3, UP_L], [1.6, UP_L], [2.4, PALM_DOWN]],
    gripR: [[0, 0.35], [0.3, 0.12], [1.6, 0.12], [2.4, 0.35]],
    gripL: [[0, 0.35], [0.3, 0.12], [1.6, 0.12], [2.4, 0.35]],
    face: [[0, 'joy'], [1.5, 'sultry']],
    cues: [[0.2, { say: 'laugh' }]],
    look: 'viewer',
  },

  // Idle gags.
  phone: {
    dur: 3.2,
    handR: [[0, R], [0.45, [3.4, 47.5, -17]], [2.6, [3.4, 47.5, -17]], [3.2, R]],
    wristR: [[0, PALM_DOWN], [0.45, turnR([-0.18, 0.9, -0.3], [-0.12, 0.28, 0.95])], [2.6, turnR([-0.18, 0.9, -0.3], [-0.12, 0.28, 0.95])], [3.2, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.1], [2.7, 1.1], [3.2, 0.35]],
    head: [[0, [0, 0, 0]], [0.5, [-0.3, 0, 0]], [1.8, [-0.3, 0, 0]], [1.9, [0.1, 0, 0]], [2.8, [0, 0, 0]]],
    face: [[0, 'focus'], [1.85, 'shock'], [2.6, 'worried']],
    cues: [[0.35, { prop: 'phone', show: true }], [1.85, { say: 'gasp' }], [2.9, { prop: 'phone', show: false }]],
    look: 'hand',
  },
  watch: {
    dur: 2.4,
    handL: [[0, L], [0.4, [-2.2, 48.5, -14.5]], [1.8, [-2.2, 48.5, -14.5]], [2.4, L]],
    wristL: [[0, PALM_DOWN], [0.4, turnL([-0.95, 0.15, -0.15], [0, -0.55, -0.85])], [1.8, turnL([-0.95, 0.15, -0.15], [0, -0.55, -0.85])], [2.4, PALM_DOWN]],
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
    handR: [[0, R], [0.5, [7, 44, -22]], [0.8, [7, 44, -22]], [1.4, [2.9, 52.4, -11.4]], [2.3, [2.9, 52.4, -11.4]], [3, R]],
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
    handR: [[0, R], [0.35, [8.2, 52.5, -9.5]], [2.1, [8.2, 52.5, -9.5]], [2.6, R]],
    wristR: [[0, PALM_DOWN], [0.35, turnR([-0.3, 0.95, 0], [-0.92, -0.1, 0.35])], [2.1, turnR([-0.3, 0.95, 0], [-0.92, -0.1, 0.35])], [2.6, PALM_DOWN]],
    rub: { amp: [[0.35, 0], [0.45, 1.6], [2.0, 1.6], [2.1, 0]], hz: 5, axis: 'x' },
    gripR: [[0, 0.35], [0.3, 0.05]],
    face: [[0, 'delight'], [1.3, 'smug']],
    cues: [[0.4, { say: 'ooh' }]],
    look: 'up',
  },
  laugh: {
    dur: 2.4,
    hips: [[0, [0, 0, 0]], [0.2, [0, 1.2, 0]], [0.35, [0, 0, 0]], [0.5, [0, 1.2, 0]], [0.65, [0, 0, 0]], [0.8, [0, 1.2, 0]], [0.95, [0, 0, 0]], [1.1, [0, 1.2, 0]], [1.3, [0, 0, 0]]],
    head: [[0, [0, 0, 0]], [0.2, [0.4, 0, 0]], [1.4, [0.4, 0, 0]], [1.8, [0, 0, 0]]],
    handR: [[0, R], [0.3, [6, 40.6, -16]], [1.4, [6, 40.6, -16]], [1.8, R]],
    face: [[0, 'joy']],
    cues: [[0.1, { say: 'laugh' }]],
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
    cues: [[0.8, { fx: 'spark', at: 'handR', count: 12, up: 8, spread: 1.5 }], [1.4, { fx: 'spark', at: 'handR', count: 18, up: 9, spread: 1.5 }], [1.9, { fx: 'puff', at: 'handR', count: 3, up: 4, spread: 1 }], [1.9, { fx: 'paper', at: 'handR' }], [1.95, { say: 'yelp' }]],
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
    cues: [[0.1, { say: 'ooh' }]],
    look: 'up',
  },
  doze: {
    dur: 5,
    head: [[0, [0, 0, 0]], [1, [-0.45, 0, 0.15]], [4.3, [-0.45, 0, 0.15]], [4.5, [0.25, 0, 0], 'b'], [5, [0, 0, 0]]],
    chest: [[0, [0, 0, 0]], [1, [-0.08, 0, 0]], [4.3, [-0.08, 0, 0]], [4.5, [0.08, 0, 0]], [5, [0, 0, 0]]],
    face: [[0, 'flat'], [0.8, 'sleepy'], [4.35, 'shock'], [4.9, 'glare']],
    cues: [[1.2, { say: 'snore' }], [2.7, { say: 'snore' }], [4.35, { say: 'gasp' }]],
    look: 'down',
  },
  bite: {
    dur: 2.6,
    handR: [[0, R], [0.4, [4, 51.2, -12.2]], [2, [4, 51.2, -12.2]], [2.6, R]],
    gripR: [[0, 0.35], [0.3, 1.3], [2.1, 1.3], [2.6, 0.35]],
    face: [[0, 'glare'], [0.7, 'wince'], [1.0, 'glare'], [1.3, 'wince'], [1.7, 'smug']],
    cues: [[0.3, { prop: 'coin', show: true }], [0.75, { say: 'hmm' }], [2.3, { prop: 'coin', show: false }]],
    look: 'hand',
  },
  lorgnette: {
    dur: 3,
    handR: [[0, R], [0.5, [3.8, 51.4, -14.8]], [2.4, [3.8, 51.4, -14.8]], [3, R]],
    wristR: [[0, PALM_DOWN], [0.5, turnR([-0.35, 0.93, 0], [0, 0, 1])], [2.4, turnR([-0.35, 0.93, 0], [0, 0, 1])], [3, PALM_DOWN]],
    gripR: [[0, 0.35], [0.4, 1.4], [2.5, 1.4], [3, 0.35]],
    face: [[0, 'glare'], [1.5, 'disdain']],
    cues: [[0.4, { prop: 'lorgnette', show: true }], [1, { say: 'hmm' }], [2.7, { prop: 'lorgnette', show: false }]],
    look: 'viewer',
  },
  perfume: {
    dur: 2.6,
    handR: [[0, R], [0.4, [7.4, 53, -11.5]], [2, [7.4, 53, -11.5]], [2.6, R]],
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
    wristR: [[0, PALM_DOWN], [0.4, turnR([-0.92, -0.1, -0.35], [0.05, -0.9, 0.4])], [1.6, turnR([-0.92, -0.1, -0.35], [0.05, -0.9, 0.4])], [2.2, PALM_DOWN]],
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

function sampleQ(keys: Key<Quaternion>[], t: number, out: Quaternion): Quaternion {
  if (t <= keys[0][0]) return out.copy(keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return out.slerpQuaternions(v0, v1, ease((t - t0) / Math.max(1e-4, t1 - t0), e));
    }
  }
  return out.copy(keys[keys.length - 1][1]);
}

function sampleShape(keys: Key<Shape | null>[], t: number, own: Shape, out: Shape): Shape {
  let i = keys.findIndex(([at]) => t <= at);
  if (i < 0) i = keys.length - 1;
  const [t1, v1, e] = keys[i];
  const [t0, v0] = keys[Math.max(0, i - 1)];
  return mixShape(v0 ?? own, v1 ?? own, t >= t1 || i === 0 ? 1 : ease((t - t0) / Math.max(1e-4, t1 - t0), e), out);
}

const Y_UP = new Vector3(0, 1, 0);
const resting = (v: V3) => v === REST_R || v === REST_L;

/**
 * Where a gesture wants a hand. Keys that say "rest" mean wherever the stance keeps that hand, so gestures
 * start from and return to the character's own pose. Returns how far the hand has left its rest (0 to 1).
 */
function sampleHand(keys: Key<V3>[], t: number, rest: Vector3, out: Vector3): number {
  let i = keys.findIndex(([at]) => t <= at);
  if (i < 0) i = keys.length - 1;
  const [t1, v1, e] = keys[i];
  const [t0, v0] = keys[Math.max(0, i - 1)];
  const f = t >= t1 || i === 0 ? 1 : ease((t - t0) / Math.max(1e-4, t1 - t0), e);
  const a0 = resting(v0);
  const a1 = resting(v1);
  const x0 = a0 ? rest.x : v0[0];
  const y0 = a0 ? rest.y : v0[1];
  const z0 = a0 ? rest.z : v0[2];
  out.set(x0 + ((a1 ? rest.x : v1[0]) - x0) * f, y0 + ((a1 ? rest.y : v1[1]) - y0) * f, z0 + ((a1 ? rest.z : v1[2]) - z0) * f);
  return MathUtils.clamp((a0 ? 0 : 1) * (1 - f) + (a1 ? 0 : 1) * f, 0, 1);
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
  private mood: { e: Expr; until: number } | null = null;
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
  /** It is this character's turn: the attentive stance. */
  active = false;
  /** Keep this stance (portraits); −1 lets the character change position now and then. */
  holdStance = -1;
  private stance: Stance | null = null;
  private stanceNo = 0;
  private stanceAt = 4 + Math.random() * 10;
  private stanceAge = 10;
  /** How far the body has left its stance for a gesture. */
  private apart = 0;
  /** The stance as it is right now, easing toward the chosen one. */
  private sit = {
    R: { at: new Vector3(...REST_R), q: handTurn([0, 0, -1], [0, -1, 0], new Quaternion()), elbow: new Vector3(22, 30, 6), shape: [...SHAPES.rest] as Shape },
    L: { at: new Vector3(...REST_L), q: handTurn([0, 0, -1], [0, -1, 0], new Quaternion()), elbow: new Vector3(-22, 30, 6), shape: [...SHAPES.rest] as Shape },
    chest: new Vector3(),
    head: new Vector3(),
    hips: new Vector3(),
  };
  /** What is really asked of the hands this frame: the stance with its habit on top. */
  private now2: Stage = {
    R: { at: new Vector3(), q: new Quaternion(), shape: [...SHAPES.rest] as Shape },
    L: { at: new Vector3(), q: new Quaternion(), shape: [...SHAPES.rest] as Shape },
    thing: null,
    up: new Vector3(0, 1, 0),
    mouth: new Vector3(),
  };
  /** What the right hand has in it, and since when it has been on its way to change that. */
  private held: ThingName | null = null;
  private errand = 0;
  private habitT = 0;
  /** Their drink where it stands on the table (set by the scene): it is hidden while they hold it. */
  cup: Object3D | null = null;
  private handR = new Vector3(...REST_R);
  private handL = new Vector3(...REST_L);
  /** A persistent pose: caged (court), gone (bankrupt). */
  caged = false;
  gone = false;
  /** 0 = broke and hunched, 1 = rich and lounging. */
  fortune = 0.5;
  /** 1 = something is happening on the table: they lean in to watch (set by the scene). */
  keen = 0;
  private keenNow = 0;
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
    if (member.id === 'ruby' || member.id === 'odile') this.baseExpr = 'poise';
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

  /** A mood for a few seconds, over whatever the pose has on its face. */
  feel(e: Expr, secs = 4) {
    this.mood = { e, until: this.now + secs };
  }

  private cue(c: Cue) {
    if (this.mute && !('prop' in c)) return;
    const b = this.rig.bones;
    const at = new Vector3();
    if ('say' in c) this.say(c.say);
    else if ('prop' in c) {
      const p = this.rig.props[c.prop];
      if (p) p.visible = c.show;
    } else if ('slam' in c) {
      window.dispatchEvent(new CustomEvent('mp:slam', { detail: { seat: this.seat } }));
    } else if ('fx' in c) {
      b[c.at].getWorldPosition(at);
      if (c.at === 'head') at.y += 6;
      const up = c.up ?? 2;
      const kind = c.fx;
      const vel = new Vector3(0, up, 0);
      const o = {
        puff: { life: 2.2, size: 1.7, grow: 2.2, vel: vel.set(0, up * 0.7, 0) },
        spark: { gravity: 60, life: 0.45, size: 1, vel: vel.set(0, up * 2, 0) },
        mist: { life: 1.4, size: 1.8, grow: 2.5, vel: vel.set(0, up, -6) },
        paper: { life: 2.2, size: 1, vel: vel.set(0, -3, -2) },
        chip: { gravity: 60, life: 2.5, size: 1, vel: vel.set(0, up * 6, -10) },
        bill: { gravity: 14, life: 6, size: 1, vel: vel.set(0, up, 0) },
      }[kind];
      spawn(kind, at, { ...o, count: c.count ?? 1, spread: c.spread ?? 0.5 });
    }
  }

  /** Called when the game wants this character to react: picks the clip (in this character's own style). */
  react(kind: string) {
    const own = `${kind}_${this.member.id}`;
    this.play(CLIPS[own] ? own : kind, true);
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
    this.pickStance(dt, t);
    const sit = this.sit;
    // How far the gesture takes each hand from its rest; the body leaves its stance as the hands do.
    const goalR = this.v5;
    const goalL = this.v6;
    const awayR = (c?.handR ? sampleHand(c.handR, ct, sit.R.at, goalR) : c?.wristR ? 1 : 0) * w;
    const awayL = (c?.handL ? sampleHand(c.handL, ct, sit.L.at, goalL) : c?.wristL ? 1 : 0) * w;
    this.apart += (Math.max(awayR, awayL, c?.stand ? w : 0) - this.apart) * (1 - Math.exp(-dt * 9));
    const still = 1 - this.apart;

    // --- Idle gags now and then.
    if (!this.clip && !this.caged && !this.gone && t > this.nextGag) {
      const list = this.member.gags;
      this.play(list[Math.floor(Math.random() * list.length)]);
      this.nextGag = t + 10 + Math.random() * 20;
    }

    // --- Posture: the character's lean, fortune (rich lounges back, broke hunches), breathing.
    const breath = Math.sin(t * 1.6 + this.seat) * 0.5 + 0.5;
    this.keenNow += (this.keen - this.keenNow) * (1 - Math.exp(-dt * 3.2));
    const lean = this.member.lean + (0.5 - this.fortune) * 0.25 + this.keenNow * 0.17 * still;
    // Shift between elbows, with a short hold at either end. Yield to authored gestures.
    const shift = still * Math.tanh(2.1 * Math.sin(t * 0.54 + this.seat * 2.2)) * 0.034;
    const sway = Math.sin(t * 0.37 + this.seat * 2) * 0.021 + shift;
    // Positive x tips the body back: a forward lean is negative.
    b.spine.rotation.set(-lean * 0.4, sway, sway * 0.5);
    b.chest.rotation.set(-lean * 0.6 + breath * 0.025, sway * 0.6, -shift * 0.72);
    rig.pose.breath = breath;
    b.hips.position.copy(rig.hips).add(sit.hips);
    b.chest.rotation.x += sit.chest.x * still;
    b.chest.rotation.y += sit.chest.y * still;
    b.chest.rotation.z += sit.chest.z * still;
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
    const feet = this.standing ? this.stance?.feet : undefined;
    for (const s of ['L', 'R'] as const) {
      const thigh = b[`thigh${s}`];
      const shin = b[`shin${s}`];
      const l1 = -shin.position.y;
      const l2 = l1 * 0.97;
      // From the hip to the ankle, forward and down; then the two-bone triangle.
      const out = feet ? feet[s === 'R' ? 0 : 2] - sit.hips.x - thigh.position.x : 0;
      // Whoever gets up draws their feet back under them first.
      const x = feet ? 0.4 - feet[s === 'R' ? 1 : 3] : this.standing ? 1 : (l1 - fwd) * (1 - 0.85 * stand);
      const y = Math.hypot(l2 + up + this.standing, out);
      const d = Math.min(l1 + l2 - 0.01, Math.hypot(x, y));
      const bend = Math.atan2(x, y) + Math.acos(MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      thigh.rotation.x = bend;
      thigh.rotation.z = Math.atan2(out, l2 + up + this.standing);
      shin.rotation.x = Math.atan2(x - l1 * Math.sin(bend), y - l1 * Math.cos(bend)) - bend;
    }
    if (this.member.id === 'vik' && !stand && !this.standing) b.thighR.rotation.x += Math.sin(t * 22) * 0.04;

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
      const local = b.neck.parent!.worldToLocal(this.v1.copy(p));
      local.sub(b.neck.position);
      yaw = Math.atan2(-local.x, -local.z);
      pitch = Math.atan2(local.y - 8, Math.hypot(local.x, local.z));
    }
    yaw = MathUtils.clamp(yaw, -1.35, 1.35);
    pitch = MathUtils.clamp(pitch, -0.75, 0.6);
    const k = 1 - Math.exp(-dt * 5.2);
    this.lookYaw += (yaw - this.lookYaw) * k;
    this.lookPitch += (pitch - this.lookPitch) * k;
    const ke = 1 - Math.exp(-dt * 29);
    this.eyeYaw += (MathUtils.clamp(yaw - this.lookYaw, -0.4, 0.4) + this.sacc.x - this.eyeYaw) * ke;
    this.eyePitch += (MathUtils.clamp(pitch - this.lookPitch, -0.3, 0.3) + this.sacc.y - this.eyePitch) * ke;
    b.neck.rotation.set(this.lookPitch * 0.35, this.lookYaw * 0.4, 0, 'YXZ');
    b.head.rotation.set(this.lookPitch * 0.65 + Math.sin(t * 0.9 + this.seat) * 0.02, this.lookYaw * 0.6, Math.sin(t * 0.5 + this.seat) * 0.03, 'YXZ');
    b.head.rotation.x += sit.head.x * still;
    b.head.rotation.y += sit.head.y * still;
    b.head.rotation.z += sit.head.z * still;
    if (c?.head) {
      const o = sampleV(c.head, ct, this.v1);
      b.head.rotation.x += o.x * w;
      b.head.rotation.y += o.y * w;
      b.head.rotation.z += o.z * w;
    }
    if (this.caged) b.head.rotation.x -= 0.25;
    b.eyeL.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');
    b.eyeR.rotation.set(this.eyePitch, this.eyeYaw, 0, 'YXZ');

    // --- Arms: hand targets from the clip (or the stance, or the cage bars), solved by IK.
    if (c?.handR && this.held) this.letGo();
    this.easeStance(dt);
    const hands = this.now2;
    for (const s of ['R', 'L'] as const) {
      hands[s].at.copy(sit[s].at);
      hands[s].q.copy(sit[s].q);
      for (let i = 0; i < 7; i++) hands[s].shape[i] = sit[s].shape[i];
    }
    this.fidget(dt, t);
    const restR = this.v3.copy(hands.R.at);
    const restL = this.v4.copy(hands.L.at);
    if (this.caged) {
      restR.set(10, 52, -12);
      restL.set(-10, 52, -12);
    }
    const faceR = MathUtils.smoothstep(18 - goalR.distanceTo(FACE), 2, 10);
    const faceL = MathUtils.smoothstep(18 - goalL.distanceTo(FACE), 2, 10);
    if (c?.handR) this.reach(goalR, awayR).lerp(restR, 1 - w);
    else goalR.copy(restR);
    if (c?.handL) this.reach(goalL, awayL).lerp(restL, 1 - w);
    else goalL.copy(restL);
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
    // Without a turn of its own, a raised hand holds things to the face and a low one lies flat.
    const caged = this.caged;
    this.solve('R', this.handR, c?.wristR ? sampleQ(c.wristR, ct, this.turn) : this.turn.slerpQuaternions(PALM_DOWN, HOLD_R, caged ? 0 : faceR), caged ? 1 : awayR);
    this.solve('L', this.handL, c?.wristL ? sampleQ(c.wristL, ct, this.turn) : this.turn.slerpQuaternions(PALM_DOWN, HOLD_L, caged ? 0 : faceL), caged ? 1 : awayL);

    // --- Fingers.
    this.fingers('R', c, ct, w, awayR, dt, t, still);
    this.fingers('L', c, ct, w, awayL, dt, t, still);

    // --- Face.
    if (this.mood && t > this.mood.until) this.mood = null;
    let target: Expr = this.caged ? 'sulk' : (this.mood?.e ?? this.stance?.expr ?? this.baseExpr);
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
    const emphasis = talk * (0.5 + 0.5 * Math.sin(8 * t + this.seat));
    F.wide = Math.min(1, Math.max(0, -f.lid) / 0.7 + (0.095 * still + emphasis * 0.24) * (1 - F.blinkL));
    const lift = c?.brow ? sampleN(c.brow, ct) * w * 0.9 : 0;
    F.browUpR = MathUtils.clamp(f.browY + f.browAsym * 0.6 + lift + emphasis * 0.36, 0, 1.25);
    F.browUpL = MathUtils.clamp(f.browY - f.browAsym * 0.2, 0, 1.25);
    F.browDown = MathUtils.clamp(Math.max(0, -f.browY) + Math.max(0, f.browTilt) * 0.75, 0, 1.2);
    F.browSad = MathUtils.clamp(-f.browTilt, 0, 1.1);
    const joy = MathUtils.clamp((f.smile - 0.25) / 0.75, 0, 1);
    const sly = MathUtils.clamp(f.browAsym, 0, 1) * joy;
    const open = Math.min(1.1, f.mouthOpen * 0.95 + talk * 0.42);
    F.smile = joy * (1 - sly * 0.6) * (1 - open * 0.25) + Math.max(0, f.mouthW - 1) * 0.5;
    F.smirk = sly * 0.9 + 0.14 * still * (1 - open) * Math.max(0, 1 + Math.min(0, f.smile) * 3);
    F.frown = MathUtils.clamp(-f.smile, 0, 1);
    F.grin = f.teeth * (joy > 0 ? 0.95 : 0.75) * (1 - open * 0.25);
    // Vowels: the lips round now and then while talking.
    F.pucker = MathUtils.clamp((1 - f.mouthW) * 1.7, 0, 1) + talk * 0.35 * (0.5 + 0.5 * Math.sin(t * 7.3));
    F.open = open;
    // A smile lifts the lower lids a little, but the eyes stay open: that is what makes it look warm.
    // Looking up, they rise with the eyes: no white under the iris.
    F.squint = MathUtils.clamp(joy * 0.2 + F.browDown * 0.3 + F.grin * 0.08 + wink * 0.4 + Math.max(0, this.eyePitch) * 1.1, 0, 0.6);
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
  private v9 = new Vector3();
  private v10 = new Vector3();
  private tw = new Vector3();
  private pole = new Vector3();
  private railS = new Vector3();
  private railT = new Vector3();
  private railP = new Vector3();
  private railE = new Vector3();
  private shoulderHome: { L?: Vector3; R?: Vector3 } = {};
  private shoulderNow = new Vector3();
  private faceShift = new Vector3();
  private qa = new Quaternion();
  private qb = new Quaternion();
  private turn = new Quaternion();

  /** A point `dist` ahead of the character (toward the table), in world space. */
  private towardFront(p: Vector3, dist: number) {
    const fwd = this.tw.set(0, 0, -1).transformDirection(this.rig.root.matrixWorld);
    p.addScaledVector(fwd, dist);
  }

  /** Gestures are written for a face whose mouth is at FACE; near the face they follow this character's own. */
  private reach(p: Vector3, w: number) {
    const near = MathUtils.smoothstep(18 - p.distanceTo(FACE), 0, 11) * w;
    return p.addScaledVector(this.faceShift.subVectors(this.rig.mouthAt, FACE), near);
  }

  /** The fingers: the stance's own shape, or the gesture's, and never quite still. */
  private fingers(s: 'R' | 'L', c: Clip | undefined, ct: number, w: number, away: number, dt: number, t: number, still: number) {
    const own = this.now2[s].shape;
    const track = s === 'R' ? c?.shapeR : c?.shapeL;
    const grip = s === 'R' ? c?.gripR : c?.gripL;
    const moved = (s === 'R' ? c?.handR : c?.handL) ? away : w;
    const goal = this.goalShape;
    if (this.caged) gripShape(1.4, goal);
    else if (track) mixShape(own, sampleShape(track, ct, own, this.someShape), w, goal);
    else if (grip) mixShape(own, gripShape(sampleN(grip, ct), this.someShape), moved, goal);
    else for (let i = 0; i < 7; i++) goal[i] = own[i];
    for (let i = 1; i < 5; i++) goal[i] += 0.04 * Math.sin(t * (0.45 + i * 0.13) + this.seat * 2 + i * 2.3) * still;
    const out = s === 'R' ? this.rig.pose.handR : this.rig.pose.handL;
    const k = 1 - Math.exp(-dt * 22);
    for (let i = 0; i < 7; i++) out[i] += (goal[i] - out[i]) * k;
  }
  private goalShape: Shape = [...SHAPES.rest];
  private someShape: Shape = [...SHAPES.rest];

  /** The habit of the moment, on top of the stance. */
  private fidget(dt: number, t: number) {
    const h = this.now2;
    const st = this.stance;
    // Hands are never quite still.
    h.R.at.x += Math.sin(t * 0.7 + this.seat) * 0.16;
    h.R.at.y += Math.sin(t * 0.53 + this.seat * 2) * 0.08;
    h.L.at.x += Math.sin(t * 0.6 + this.seat * 3) * 0.16;
    h.L.at.y += Math.sin(t * 0.47 + this.seat) * 0.08;
    const wants = st?.R.hold ?? null;
    h.thing = this.held ? (this.rig.props[this.held] ?? null) : null;
    h.up.set(0, 1, 0).applyQuaternion(this.rig.bones.handR.getWorldQuaternion(this.qb).invert());
    if (h.thing?.userData.plumb) h.thing.quaternion.setFromUnitVectors(Y_UP, h.up);
    const ready = !!st?.habit && !this.clip && !this.caged && this.stanceAge > 1.1 && wants === this.held;
    this.habitT = ready ? this.habitT + dt : 0;
    if (!ready || !st?.habit) return;
    const frame = this.rig.root.parent ?? this.rig.root;
    frame.worldToLocal(this.rig.bones.mouth.getWorldPosition(h.mouth));
    HABITS[st.habit](h, this.habitT);
  }

  /** Whatever is in the hand is back where it belongs. */
  private letGo() {
    const o = this.held ? this.rig.props[this.held] : null;
    if (o) o.visible = false;
    if (this.held === 'drink' && this.cup) this.cup.visible = true;
    this.held = null;
    this.errand = 0;
  }

  private takeUp(name: ThingName) {
    this.held = name;
    this.errand = 0;
    const o = this.rig.props[name];
    if (o) o.visible = true;
    if (name === 'drink' && this.cup) this.cup.visible = false;
  }

  /** Where the right hand has to go before it can do what the stance asks: to the glass on the table, or to a pocket. */
  private via(dt: number, wants: ThingName | null): Hand | null {
    if (wants === this.held) return null;
    const what = this.held ?? wants!;
    const quick = !!this.lap || !!this.standing || this.mute || this.holdStance >= 0 || (what === 'drink' && !this.cup);
    if (quick) {
      this.letGo();
      if (wants) this.takeUp(wants);
      return null;
    }
    this.errand += dt;
    const to = what === 'drink' ? GRAB : POCKET;
    const at = what === 'drink' ? reachFor(this.member.id, handTurn(GRAB.f, GRAB.p, this.qb), this.v10) : this.v10.set(...POCKET.at);
    if (this.errand > 2.4 || this.sit.R.at.distanceTo(at) < 0.7) {
      if (this.held) this.letGo();
      else this.takeUp(wants!);
      return this.via(dt, wants);
    }
    const o = this.errandHand;
    o.at = [at.x, at.y, at.z];
    o.f = to.f;
    o.p = to.p;
    o.shape = to.shape;
    o.elbow = to.elbow;
    return o;
  }
  private errandHand: Hand = { at: [0, 0, 0], f: [0, 0, -1], p: [0, -1, 0] };

  /** Chooses how to sit: attentive on their own turn, otherwise a change of position every so often. */
  private pickStance(dt: number, t: number) {
    const all = STANCES[this.member.id];
    const set = this.standing ? all.stand : this.lap ? all.lounge : all.table;
    let next: Stance;
    if (this.rig.firstPerson) {
      if (t > this.stanceAt && !this.clip) {
        this.stanceNo++;
        this.stanceAt = t + 14 + Math.random() * 16;
      }
      next = all.own[this.holdStance >= 0 ? this.holdStance % all.own.length : this.active ? 0 : this.stanceNo % all.own.length];
    } else if (this.holdStance >= 0) next = set[this.holdStance % set.length];
    else if (this.active && !this.lap) {
      next = set[0];
      this.stanceNo = 0;
      this.stanceAt = Math.min(this.stanceAt, t + 6);
    } else {
      if (t > this.stanceAt && !this.clip) {
        this.stanceNo = (this.stanceNo + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length;
        this.stanceAt = t + 9 + Math.random() * 9;
      }
      next = set[this.stanceNo % set.length];
    }
    if (next !== this.stance) {
      // The first one is taken at once; later changes are made slowly.
      this.stanceAge = this.stance ? 0 : 10;
      this.stance = next;
    }
    this.stanceAge += dt;
    const k = this.stanceAge > 9 ? 1 : 1 - Math.exp(-dt * 3);
    const sit = this.sit;
    sit.chest.lerp(this.v1.set(...(next.chest ?? ZERO)), k);
    sit.head.lerp(this.v1.set(...(next.head ?? ZERO)), k);
    this.v1.set(...(next.hips ?? ZERO));
    if (!this.lap && !this.standing) this.v1.y += UPRIGHT;
    sit.hips.lerp(this.v1, k);
  }

  /** Moves the resting hands toward the stance; hands at the face follow the head closely once they are there. */
  private easeStance(dt: number) {
    const st = this.stance ?? STANCES[this.member.id].own[0];
    const settled = this.stanceAge > 9;
    const near = MathUtils.lerp(3.4, 16, MathUtils.smoothstep(this.stanceAge, 0.9, 2.2));
    for (const s of ['R', 'L'] as const) {
      const now = this.sit[s];
      const via = s === 'R' && !this.clip ? this.via(dt, st.R.hold ?? null) : null;
      const parted = !!st.both && !this.lap && !this.standing && !!(this.clip?.c.handR || this.clip?.c.handL);
      const h: Hand = via ?? (parted ? ASIDE[s] : st[s]);
      if (parted) this.stanceAge = 0.2;
      const k = settled && !via && !parted ? 1 : 1 - Math.exp(-dt * (via ? 5.5 : this.errandDone > 0 && s === 'R' ? 4.2 : near));
      const p = this.v9.set(...h.at);
      if (h.face) {
        const frame = this.rig.root.parent ?? this.rig.root;
        frame.updateWorldMatrix(true, false);
        p.add(frame.worldToLocal(this.rig.bones.mouth.getWorldPosition(this.v10)));
      } else p.y -= this.standing;
      // From one place on the table to another a hand goes over things, not through them.
      const over = Math.min(3.2, Math.hypot(p.x - now.at.x, p.z - now.at.z) * 0.32);
      if (!settled || via) p.y += over;
      now.at.lerp(p, k);
      now.q.slerp(handTurn(h.f, h.p, this.qa), k);
      if (h.elbow) p.set(h.elbow[0], h.elbow[1] - this.standing, h.elbow[2]);
      else p.set(s === 'R' ? 22 : -22, 30, 6);
      now.elbow.lerp(p, k);
      mixShape(now.shape, shapeOf(h.shape), k, now.shape);
      if (via) this.errandDone = 1.4;
    }
    this.errandDone = Math.max(0, this.errandDone - dt);
  }
  /** Seconds left in which the right hand is still coming back from an errand. */
  private errandDone = 0;

  /** Lifts the elbow just so far that the forearm lies on the leather rail and not in it. */
  private overRail(s: 'L' | 'R', frame: Object3D, target: Vector3, side: number) {
    const from = frame.worldToLocal(this.rig.bones[`arm${s}`].getWorldPosition(this.railS));
    const to = frame.worldToLocal(this.railT.copy(target));
    const pole = frame.worldToLocal(this.pole);
    const low = pole.y;
    const clear = (y: number) => {
      const e = elbowOf(from, this.rig.l1[s], this.rig.l2[s], to, this.railP.set(pole.x + side * (y - low) * 0.25, y, pole.z), this.railE);
      if (e.z < RAIL_Z) return e.y >= RAIL_Y;
      const f = (RAIL_Z - e.z) / Math.min(-0.01, to.z - e.z);
      return e.y + (to.y - e.y) * f >= RAIL_Y;
    };
    if (!clear(low)) {
      let a = low;
      let b = low + 46;
      for (let k = 0; k < 7; k++) {
        const m = (a + b) / 2;
        if (clear(m)) b = m;
        else a = m;
      }
      pole.x += side * (b - low) * 0.25;
      pole.y = b;
    }
    frame.localToWorld(pole);
  }

  /** Reaches the wrist to a point (seat frame). `w`: how much of a gesture's own turn of the hand applies. */
  private solve(s: 'L' | 'R', local: Vector3, wrist: Quaternion, w: number) {
    const b = this.rig.bones;
    const root = this.rig.root;
    // Targets are authored in the seat's own (unscaled) units, so every character's hands land on the
    // same felt whatever their size.
    const frame = root.parent ?? root;
    frame.updateWorldMatrix(true, false);
    const target = this.tw.copy(local).applyMatrix4(frame.matrixWorld);
    // Elbows out and down, unless the stance rests them somewhere.
    const side = s === 'R' ? 1 : -1;
    const sit = this.sit[s];
    this.pole.set(side * 22, 30, 6).lerp(sit.elbow, 1 - w).applyMatrix4(frame.matrixWorld);
    // Shoulders help: they rise for a high reach and roll forward for a long one.
    const sh = b[`shoulder${s}`];
    const home = (this.shoulderHome[s] ??= sh.position.clone());
    sh.parent!.updateWorldMatrix(true, false);
    const from = this.shoulderNow.copy(home).applyMatrix4(sh.parent!.matrixWorld);
    const high = MathUtils.smoothstep(target.y - from.y, 1, 20);
    const far = MathUtils.smoothstep(from.distanceTo(target) / (this.rig.l1[s] + this.rig.l2[s]), 0.84, 1.1);
    sh.position.set(home.x - side * high * 0.7, home.y + high * 2.1 + far * 0.3, home.z - far * 2 - high * 0.4);
    if (!this.lap && !this.standing && local.y < 52 && local.z < RAIL_Z - 1) this.overRail(s, frame, target, side);
    solveArm(b[`arm${s}`], b[`fore${s}`], this.rig.l1[s], this.rig.l2[s], target, this.pole);
    // The hand's orientation, in character space: the stance's own, or the gesture's.
    this.qb.copy(this.now2[s].q);
    if (w > 0) this.qb.slerp(wrist, w);
    root.getWorldQuaternion(this.qa).multiply(this.qb);
    const hand = b[`hand${s}`];
    hand.parent!.getWorldQuaternion(this.qb).invert();
    hand.quaternion.copy(this.qb.multiply(this.qa));
  }
}

/** Hides the head and body (keeps the arms) for the viewer's own character. */
export function setFirstPerson(rig: Rig, on: boolean) {
  rig.firstPerson = on;
  // Looking down, you see your sleeves from just above the elbow; further up they would end in mid-air.
  const cut = rig.model?.shared.uCut.value;
  if (cut) cut.set(Math.abs(rig.shoulderAt.x), rig.shoulderAt.y, rig.shoulderAt.z, on ? rig.l1.L * 0.5 : 0);
  for (const o of rig.firstPersonHidden) o.visible = !on && !o.userData.off;
  // Your arms are right under the lamp: their shadow would black out half the board whenever you throw.
  for (const m of rig.model?.groups.arm ?? []) m.castShadow = !on && !!m.userData.casts;
}

/** Dithered fade of a whole character. */
export function setFade(rig: Rig, opacity: number) {
  rig.fade(opacity);
}

