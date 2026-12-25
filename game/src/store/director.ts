import type { GameEvent } from '../engine/types';

/** Seconds per tile when a token walks. */
export const HOP_SECONDS = 0.106;

/** How much faster the table plays while somebody hurries it along. */
export const RUSH = 3;
/** Moments worth watching even in a hurry. */
const SPECIAL: ReadonlySet<GameEvent['t']> = new Set(['wheel', 'finale', 'monopoly', 'trick', 'skill', 'standoff', 'reveal', 'gameOver']);
/** Laid out in full when they start (throws, sounds), so a change of pace waits for the next event. */
export const UNBROKEN: ReadonlySet<GameEvent['t']> = new Set(['dice', 'wheel', 'finale', 'gameOver']);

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
      d = 0.83;
      break;
    case 'move':
      d = e.kind === 'jump' ? 0.48 : Math.min(1.36, 0.14 + HOP_SECONDS * e.path.length);
      break;
    case 'payday':
      d = 0.33;
      break;
    case 'pay':
      d = e.amount >= 200 && typeof e.to === 'number' && typeof e.from === 'number' ? 0.88 : 0;
      break;
    case 'buy':
      d = 0.46;
      break;
    case 'auction':
      d = 0.68;
      break;
    case 'build':
      d = 0.34;
      break;
    case 'sell':
      d = 0.18;
      break;
    case 'mortgage':
      d = 0.16;
      break;
    case 'card':
      d = 0.32;
      break;
    case 'court':
      d = 0.73;
      break;
    case 'release':
      d = 0.2;
      break;
    case 'monopoly':
      d = 1.95;
      break;
    case 'antitrust':
      d = 1.5;
      break;
    case 'park':
      d = 0.55;
      break;
    case 'trade':
      d = 0.61;
      break;
    case 'bankrupt':
      d = 1.65;
      break;
    case 'wheel':
      d = 1.92;
      break;
    case 'bounty':
      d = 0.46;
      break;
    case 'finale':
      d = 2.35;
      break;
    case 'deal':
      d = 0.24;
      break;
    case 'trick':
      d = 1.7;
      break;
    case 'skill':
      d = 1.95;
      break;
    case 'lunch':
      d = 1.1;
      break;
    case 'standoff':
      d = 2.2; // the bell, the name of the game, and what everybody promises
      break;
    case 'reveal':
      d = 1.6 + 0.45 * e.seats.length; // the cards are turned over one by one, then the money moves
      break;
    case 'gameOver':
      d = 4.95; // the winner's moment, before the results
      break;
    case 'turn':
      d = 0.16;
      break;
    case 'price':
    case 'strategy':
      d = 0.08;
      break;
    default:
      d = 0;
  }
  return d / Math.max(0.25, speed);
}
