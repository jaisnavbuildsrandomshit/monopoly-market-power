// How the computer rivals play a standoff. They all think the same way about every game: guess what the others will do
// from habit and from what they have said, work out what each card would bring, and choose with their heart as well as
// their head. The five temperaments differ only in how much they weigh each of these.

import type { StandoffDef } from './standoffGames';
import type { PersonalityId, StandoffTable } from './types';

/** How a computer rival leans, each from 0 to 1. */
export interface Mind {
  /** Shares, and keeps promises. */
  kind: number;
  /** Takes risks. */
  nerve: number;
  /** Works out what pays, and slips less often. */
  wit: number;
}

export const MINDS: Record<PersonalityId, Mind> = {
  ada: { kind: 0.5, nerve: 0.5, wit: 1 },
  rex: { kind: 0.1, nerve: 0.8, wit: 0.6 },
  penny: { kind: 0.85, nerve: 0.15, wit: 0.5 },
  vera: { kind: 0.65, nerve: 0.6, wit: 0.7 },
  otto: { kind: 0.4, nerve: 0.95, wit: 0.25 },
};

/** What a computer rival knows when it chooses. */
export interface Thought {
  t: StandoffTable;
  /** Its place in `t.seats`. */
  at: number;
  mind: Mind;
  /** Everybody in seat order: what they have announced, and how far this rival believes them (0 to 1, a stranger is 0.5). */
  others: { word: number | undefined; trust: number }[];
  /** What it has announced itself. */
  word: number | undefined;
  /** A number in [0, 1), the same whenever the same choice is thought through again. */
  r: number;
}

/** How likely each card is from the player in `seat`: their word as far as they are believed, habit for the rest. */
function belief(def: StandoffDef, x: Thought, seat: number): number[] {
  const { word, trust } = x.others[seat];
  const habit = def.habit(x.t);
  return word === undefined ? habit : habit.map((h, k) => h * (1 - trust) + (k === word ? trust : 0));
}

/** What each card is worth to this rival, in units, over everything the others may do. */
function worths(def: StandoffDef, x: Thought): number[] {
  const { t, at, mind } = x;
  const cards = def.choices(t).length;
  const seats = t.seats.length;
  const odds = t.seats.map((_, k) => (k === at ? [] : belief(def, x, k)));
  const near = x.others.filter((_, k) => k !== at);
  const trust = near.reduce((a, o) => a + o.trust, 0) / Math.max(1, near.length);
  /** Kindness is for people who deserve it. */
  const care = mind.kind * (0.25 + trust * 0.5);
  /** A loss hurts the careful more than a gain of the same size pleases them. */
  const fear = 1 + (1 - mind.nerve) * 1.2;
  const out: number[] = [];
  for (let mine = 0; mine < cards; mine++) {
    let worth = 0;
    let best = 0;
    for (let hand = 0; hand < cards ** (seats - 1); hand++) {
      let rest = hand;
      let p = 1;
      const picks = t.seats.map((_, k) => {
        if (k === at) return mine;
        const card = rest % cards;
        rest = Math.floor(rest / cards);
        p *= odds[k][card];
        return card;
      });
      if (!p) continue;
      const gains = def.pay(t, picks);
      const own = gains[at] / t.unit;
      const theirs = gains.reduce((a, g, k) => (k === at ? a : a + g), 0) / t.unit;
      worth += p * ((own < 0 ? own * fear : own) + care * theirs);
      best = Math.max(best, own);
    }
    // The bold and careless look at the top prize, not at the odds. The kind do not like to break their word.
    out.push(worth + mind.nerve * (1 - mind.wit) * 0.3 * best + (mine === x.word ? 0.3 + mind.kind * 1.5 : 0));
  }
  return out;
}

/** How often this rival would play each card: mostly the best one, less surely the less it thinks. */
export function leanings(def: StandoffDef, x: Thought): number[] {
  const w = worths(def, x);
  const top = Math.max(...w);
  const heat = 0.4 + (1 - x.mind.wit) * 0.6;
  const e = w.map((v) => Math.exp((v - top) / heat));
  const all = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / all);
}

/** The card this rival plays. The same thought always ends in the same card. */
export function think(def: StandoffDef, x: Thought): number {
  let left = x.r;
  const p = leanings(def, x);
  for (let k = 0; k < p.length; k++) if ((left -= p[k]) < 0) return k;
  return p.length - 1;
}
