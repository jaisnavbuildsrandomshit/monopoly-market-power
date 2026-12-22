import type { GameEvent } from '../engine/types';

/** Seconds per tile when a token walks. */
export const HOP_SECONDS = 0.26;

/** How much faster the table plays while somebody hurries it along. */
export const RUSH = 3;
/** Moments worth watching even in a hurry. */
const SPECIAL: ReadonlySet<GameEvent['t']> = new Set(['wheel', 'finale', 'monopoly', 'gameOver']);
/** Laid out in full when they start (throws, sounds), so a change of pace waits for the next event. */
export const UNBROKEN: ReadonlySet<GameEvent['t']> = new Set(['dice', 'duel', 'wheel', 'finale', 'gameOver']);

/** The speed an event plays at right now: the setting, less motion, and any hurry. */
export function paceOf(st: { settings: { speed: number; reduceMotion: boolean }; rush: boolean }, e: GameEvent): number {
  const base = st.settings.reduceMotion ? Math.max(st.settings.speed, 2) : st.settings.speed;
  return base * (st.rush ? (SPECIAL.has(e.t) ? 1.5 : RUSH) : 1);
}

/** How long the scene spends showing an event, in seconds, at a given speed. Zero means instant. */
export function eventDuration(e: GameEvent, speed: number): number {
  let d: number;
  switch (e.t) {
    case 'dice':
      d = 1.7;
      break;
    case 'move':
      d = e.kind === 'jump' ? 0.9 : 0.12 + HOP_SECONDS * e.path.length;
      break;
    case 'payday':
      d = 0.9;
      break;
    case 'pay':
      d = 0.75;
      break;
    case 'buy':
      d = 0.8;
      break;
    case 'auction':
      d = 1.0;
      break;
    case 'build':
      d = 0.9;
      break;
    case 'sell':
      d = 0.5;
      break;
    case 'mortgage':
      d = 0.4;
      break;
    case 'card':
      d = 0.5;
      break;
    case 'court':
      d = 0.9;
      break;
    case 'release':
      d = 0.4;
      break;
    case 'monopoly':
      d = 2.2;
      break;
    case 'antitrust':
      d = 1.8;
      break;
    case 'park':
    case 'sidebet':
      d = 1.0;
      break;
    case 'trade':
      d = 0.9;
      break;
    case 'bankrupt':
      d = 1.8;
      break;
    case 'wheel':
      d = 4.4;
      break;
    case 'duel':
      d = 2.6;
      break;
    case 'bounty':
      d = 0.9;
      break;
    case 'finale':
      d = 3.2;
      break;
    case 'deal':
      d = 0.62;
      break;
    case 'gameOver':
      d = 5.4; // the winner's moment, before the results
      break;
    case 'turn':
      d = 0.6;
      break;
    case 'price':
    case 'strategy':
      d = 0.2;
      break;
    default:
      d = 0;
  }
  return d / Math.max(0.25, speed);
}
