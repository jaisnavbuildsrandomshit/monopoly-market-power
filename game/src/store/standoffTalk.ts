import { pledgeOf, STANDOFFS } from '../engine/standoffs';
import type { GameState } from '../engine/types';
import type { Bell } from './standoffBeats';

// What is said around a standoff: the promises, and what the rivals think of yours.

/** What everybody promises when the bell rings, in the order they say it. */
export function promisesOf(e: Bell): { seat: number; text: string }[] {
  const cards = STANDOFFS[e.id].choices(e);
  return e.seats.filter((seat) => e.words[seat] !== undefined).map((seat) => ({ seat, text: pledgeOf(cards[e.words[seat]], seat) }));
}

const REPLIES = {
  /** They know your word is good. */
  trusted: ['I believe you.', 'Your word is good here.', 'Then we have a deal.'],
  stranger: ['We will see.', 'Is that a promise?', 'I am listening.', 'I will hold you to that.'],
  /** You have let this table down before. */
  burnt: ['You said that last time.', 'I have heard that one before.', 'Of course. And I am the Queen of Sheba.'],
  /** You announce something nobody wants to hear. */
  threat: ['At least you are honest.', 'Charming.', 'Noted. With regret.'],
};

/** The rival with the strongest opinion of you answers what you have announced. */
export function replyTo(g: GameState, speaker: number): { seat: number; text: string } | null {
  const p = g.pending;
  if (p?.kind !== 'standoff') return null;
  const trust = (seat: number) => Number(g.players[seat].memory[`trust:${speaker}`] ?? 0.5);
  const rivals = p.seats.filter((x) => x !== speaker && g.players[x].bot);
  if (!rivals.length) return null;
  const turn = g.round % rivals.length;
  const seat = [...rivals.slice(turn), ...rivals.slice(0, turn)].reduce((a, b) => (Math.abs(trust(b) - 0.5) > Math.abs(trust(a) - 0.5) ? b : a));
  const lines = p.words[speaker] !== STANDOFFS[p.id].nice ? REPLIES.threat : trust(seat) > 0.55 ? REPLIES.trusted : trust(seat) < 0.45 ? REPLIES.burnt : REPLIES.stranger;
  return { seat, text: lines[g.round % lines.length] };
}
