// Standoffs: every few rounds the bell rings and the whole table plays one short game of secret choices.
// Everybody may first say what they are going to do. Then all choose at the same time, the cards are turned
// over together and money moves. The games themselves are in standoffGames.ts, how computer rivals play them in
// standoffMind.ts; this file deals the hands and keeps count of who can be trusted. The engine collects and pays.

import { nextRandom, shuffled } from './rng';
import { STANDOFF_IDS, STANDOFFS, type Choice } from './standoffGames';
import { MINDS, think, type Thought } from './standoffMind';
import type { GameState, StandoffId, StandoffState, StandoffTable } from './types';

export { STANDOFF_IDS, STANDOFFS } from './standoffGames';

/** The round with the first standoff, and the rounds from one to the next. */
export const STANDOFF_FIRST = 2;
export const STANDOFF_EVERY = 3;

export const hasStandoffs = (s: GameState) => s.standoffs !== undefined;
/** Whether this round opens with a standoff. */
export const standoffDue = (s: GameState) => s.standoffs?.next === s.round && s.standoffs.order.length > 0;

/** The running order for a new game. The first one has only two cards, so nobody meets the bell with five. */
export function dealStandoffs(seed: number, seats: number, only?: StandoffId[]): StandoffState {
  const list = (only ?? STANDOFF_IDS).filter((id) => STANDOFFS[id].min <= seats);
  const [order, rng] = shuffled((seed ^ 0x2f6e2b1) >>> 0, list);
  const easy = order.findIndex((id) => STANDOFFS[id].habit({ id, seats: Array(seats).fill(0), unit: 1, draw: 0 }).length === 2);
  if (easy > 0) order.unshift(...order.splice(easy, 1));
  return { next: STANDOFF_FIRST, every: STANDOFF_EVERY, rng, order: only ? list : order, at: 0 };
}

/** The money unit of a hand. It follows the rents, so a standoff is worth about one good rent, early and late. */
export const unitFor = (round: number) => (round < STANDOFF_FIRST + STANDOFF_EVERY ? 30 : Math.min(100, 50 + Math.floor((round - 5) / STANDOFF_EVERY) * 10));

/** What a player says when they announce this choice. */
export const pledgeOf = (c: Choice, seat: number) => c.pledge[seat % c.pledge.length];

const known = (s: GameState, by: number, about: number) => Number(s.players[by].memory[`trust:${about}`] ?? 0.5);

/** Two random numbers for one rival and one hand: the same state always gives the same ones. */
function rolls(s: GameState, player: number): [number, number] {
  const seed = (s.seed ^ Math.imul(s.round + 1, 7919) ^ Math.imul(player + 1, 104729)) >>> 0;
  const [a, next] = nextRandom(seed);
  return [a, nextRandom(next)[0]];
}

const thought = (s: GameState, player: number, t: StandoffTable, words: Record<number, number>): Thought => ({
  t,
  at: t.seats.indexOf(player),
  mind: MINDS[s.players[player].bot ?? 'ada'],
  others: t.seats.map((o) => ({ word: words[o], trust: known(s, player, o) })),
  word: words[player],
  r: rolls(s, player)[0],
});

/** What a computer rival plays, given what everybody has announced. */
export const standoffPick = (s: GameState, player: number, t: StandoffTable, words: Record<number, number>): number => think(STANDOFFS[t.id], thought(s, player, t, words));

/** What the computer rivals announce when the hand is dealt. The honest say what they plan; the others say what goes down well. */
export function openingWords(s: GameState, t: StandoffTable): Record<number, number> {
  const out: Record<number, number> = {};
  const { nice } = STANDOFFS[t.id];
  if (nice === null) return out;
  for (const seat of t.seats) {
    const bot = s.players[seat].bot;
    if (!bot) continue;
    const mood = rolls(s, seat)[1];
    // Some keep quiet.
    if (mood < 0.2) continue;
    out[seat] = mood < 0.3 + MINDS[bot].kind * 0.6 ? standoffPick(s, seat, t, {}) : nice;
  }
  return out;
}

/** After the cards are turned over: whoever kept their word is trusted a little more, whoever broke it a lot less. Everybody can see the count. */
export function judgeWords(s: GameState, words: Record<number, number>, picks: Record<number, number>) {
  for (const [who, word] of Object.entries(words)) {
    const about = Number(who);
    const kept = picks[about] === word;
    const stats = s.players[about].stats;
    if (kept) stats.wordsKept = (stats.wordsKept ?? 0) + 1;
    else stats.wordsBroken = (stats.wordsBroken ?? 0) + 1;
    for (const p of s.players) {
      if (!p.bot || p.id === about) continue;
      const was = known(s, p.id, about);
      p.memory[`trust:${about}`] = String(Math.round(Math.max(0, Math.min(1, was + (kept ? 0.15 : -0.35))) * 100) / 100);
    }
  }
}
