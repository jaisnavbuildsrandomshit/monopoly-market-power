import type { GameEvent } from '../engine/types';

// The rhythm of a standoff, in seconds at normal speed. The cards on the table, the faces, the sounds and the words on
// screen all read it here, so that they turn together at every speed.

/** The bell, the name of the game, and what everybody promises. */
export const BELL = 2.2;
/** The rivals promise one after another while the bell still rings. */
export const PROMISE_AT = 0.75;
export const PROMISE_GAP = 0.42;
/** Silence before the first card is turned over. */
export const HUSH = 0.6;
/** From one card to the next. */
export const FLIP = 0.45;
/** What it all came to, before the money moves. */
export const VERDICT = 1;

/** When the k-th card is turned. */
export const flipAt = (k: number) => HUSH + FLIP * k;
export const verdictAt = (cards: number) => flipAt(cards);
export const revealSeconds = (cards: number) => verdictAt(cards) + VERDICT;

export type Bell = Extract<GameEvent, { t: 'standoff' }>;
export type Reveal = Extract<GameEvent, { t: 'reveal' }>;

/** How far the bell or the turning of the cards has come, in seconds at normal speed. */
export function beatOf(play: { event: GameEvent; start: number; dur: number }, now: number): number {
  const whole = play.event.t === 'reveal' ? revealSeconds(play.event.seats.length) : BELL;
  return Math.min(1, (now - play.start) / Math.max(1, play.dur * 1000)) * whole;
}

/** Whose promise turned out to be empty. */
export const brokeWord = (e: Pick<Reveal, 'words' | 'picks'>, seat: number) => e.words[seat] !== undefined && e.words[seat] !== e.picks[seat];

/** How many cards lie face up right now; one more than there are cards once the verdict is in, −1 while none are being turned. */
export function turnedNow(st: { playing: { event: GameEvent; start: number; dur: number } | null; now: number }): number {
  const e = st.playing?.event;
  if (!st.playing || e?.t !== 'reveal') return -1;
  const beat = beatOf(st.playing, st.now);
  const cards = e.seats.length;
  return beat >= verdictAt(cards) ? cards + 1 : Math.max(0, Math.min(cards, Math.floor((beat - HUSH) / FLIP) + 1));
}
