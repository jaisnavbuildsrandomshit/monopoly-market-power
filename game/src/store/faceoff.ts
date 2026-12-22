import type { GameState } from '../engine/types';

/** A decision with somebody at the other end of it: who they are, and what it is about. */
export interface Faceoff {
  who: number;
  /** The one who has to decide. */
  to: number;
  about: 'dare' | 'offer' | 'owed';
}

/** The person you are dealing with while a choice is waiting, or null when it is between you and the board. */
export function faceoffOf(g: GameState): Faceoff | null {
  const p = g.pending;
  if (p?.kind === 'duel') return { who: p.owner, to: g.current, about: 'dare' };
  if (p?.kind === 'trade') return { who: p.offer.from, to: p.offer.to, about: 'offer' };
  if (p?.kind === 'debt' && typeof p.to === 'number') return { who: p.to, to: g.current, about: 'owed' };
  return null;
}

/** Where the open sheet begins, as a share of the window's height from the top; 1 while there is none. The camera frames what the sheet is about above it. */
export const sheetView = { top: 1 };
