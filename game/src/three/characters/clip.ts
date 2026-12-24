import { Quaternion, Vector3 } from 'three';
import type { FxKind } from './fx';
import type { Shape } from './hands';
import { shapeOf } from './hands';
import type { BoneName } from './rig';
import { handTurn, type Hand } from './stances';
import type { Line } from './voice';

// A gesture is data: where the hands go and when, what the face and the body do meanwhile.

export type V3 = [number, number, number];
export type Ease = 'io' | 'i' | 'o' | 'l' | 'b';
export type Key<T> = [number, T, Ease?];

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
  | 'pucker'
  | 'dare'
  | 'charm'
  | 'stern';

export type Cue =
  | { fx: FxKind; at: BoneName; count?: number; up?: number; spread?: number }
  | { say: Line }
  | { prop: string; show: boolean }
  | { slam: true };

export interface Clip {
  dur: number;
  handR?: Key<V3>[];
  handL?: Key<V3>[];
  wristR?: Key<Quaternion>[];
  wristL?: Key<Quaternion>[];
  gripR?: Key<number>[];
  gripL?: Key<number>[];
  /** What the fingers do; null is whatever the stance has them do. */
  shapeR?: Key<Shape | null>[];
  shapeL?: Key<Shape | null>[];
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

export const REST_R: V3 = [10.5, 40.2, -15];
export const REST_L: V3 = [-10.5, 40.2, -15];
/** The mouth the gestures below were written for. */
export const FACE = new Vector3(0, 57, -8);

/** Where a hand is at a moment: a place and turn of its own, or null for wherever the pose keeps it. */
export type Move = [number, Hand | null, Ease?];

interface Act extends Omit<Clip, 'handR' | 'handL' | 'wristR' | 'wristL' | 'gripR' | 'gripL' | 'shapeR' | 'shapeL'> {
  R?: Move[];
  L?: Move[];
}

/** Builds a gesture from whole hands (place, turn and fingers together) instead of one track for each. */
export function act({ R, L, ...rest }: Act): Clip {
  const c: Clip = { ...rest };
  const track = (m: Move[], home: V3) => {
    const at: Key<V3>[] = [];
    const turn: Key<Quaternion>[] = [];
    const shape: Key<Shape | null>[] = [];
    m.forEach(([t, h, e], i) => {
      // On the way to or from the pose the hand is already turned the way the gesture needs it.
      const like = h ?? m.slice(i + 1).find(([, x]) => x)?.[1] ?? [...m].reverse().find(([, x]) => x)![1]!;
      at.push([t, h ? (h.face ? [FACE.x + h.at[0], FACE.y + h.at[1], FACE.z + h.at[2]] : h.at) : home, e]);
      turn.push([t, handTurn(like.f, like.p, new Quaternion()), e]);
      shape.push([t, h ? shapeOf(h.shape) : null, e]);
    });
    return { at, turn, shape };
  };
  if (R) {
    const k = track(R, REST_R);
    c.handR = k.at;
    c.wristR = k.turn;
    c.shapeR = k.shape;
  }
  if (L) {
    const k = track(L, REST_L);
    c.handL = k.at;
    c.wristL = k.turn;
    c.shapeL = k.shape;
  }
  return c;
}
