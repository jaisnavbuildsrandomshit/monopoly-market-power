// Standoffs: every few rounds the bell rings and the whole table plays one short game of secret choices.
// Everybody may first say what they are going to do. Then all choose at the same time, the cards are turned
// over together and money moves. This file is the games themselves and how computer rivals play them; the
// engine deals, collects and pays.

import { nextRandom, shuffled } from './rng';
import type { GameState, PersonalityId, StandoffId, StandoffState, StandoffTable } from './types';

/** The round with the first standoff, and the rounds from one to the next. */
export const STANDOFF_FIRST = 2;
export const STANDOFF_EVERY = 3;

export interface Choice {
  /** On the card, two or three words. */
  label: string;
  /** What it means for you, in one short sentence. */
  note: string;
  /** What somebody says who promises it. */
  pledge: string;
}

export interface Outcome {
  /** Dollars won (or lost, below zero), one for each seat in order. */
  gains: number[];
  /** What happened, in one short sentence. */
  line: string;
  /** The idea behind it, in one short sentence. */
  lesson: string;
}

/** How a computer rival leans, each from 0 to 1. */
export interface Mind {
  /** Shares, and keeps promises. */
  kind: number;
  /** Takes risks. */
  nerve: number;
  /** Works out what the others are likely to do. */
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
  mind: Mind;
  /** How far the others at this table have kept their word so far, from 0 to 1 (0.5 is a stranger). */
  trust: number;
  /** What the others have announced, as choices. */
  words: number[];
  /** Two random numbers in [0, 1), the same whenever the same choice is thought through again. */
  r: [number, number];
}

export interface StandoffDef {
  id: StandoffId;
  name: string;
  /** The whole rule for somebody who has never seen it, in at most two short sentences. */
  rule: (t: StandoffTable) => string;
  choices: (t: StandoffTable) => Choice[];
  settle: (t: StandoffTable, picks: number[], name: (seat: number) => string) => Outcome;
  /** The choice the others would like to hear announced, or null when there is nothing to promise. */
  nice: (t: StandoffTable) => number | null;
  think: (x: Thought) => number;
  /** The codex entry it teaches. */
  concept: string;
  /** Fewest players it works with. */
  min: number;
}

const money = (n: number) => `$${Math.round(n)}`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const STANDOFFS: Record<StandoffId, StandoffDef> = {
  // The tragedy of the commons: what nobody owns gets used up.
  pot: {
    id: 'pot',
    name: 'The common pot',
    rule: (t) => `There is ${money(potSize(t))} in the pot. Take what you want, but if the table takes more than that, nobody gets anything.`,
    choices: (t) => [
      { label: `Take ${money(t.unit)}`, note: 'Safe for everybody.', pledge: 'Just a little for me.' },
      { label: `Take ${money(t.unit * 2)}`, note: 'A fair share, more or less.', pledge: 'A fair share. No more.' },
      { label: `Take ${money(t.unit * 4)}`, note: 'Only works if the others hold back.', pledge: 'I am taking plenty. You have been warned.' },
    ],
    settle: (t, picks) => {
      const take = picks.map((k) => t.unit * [1, 2, 4][k]);
      const total = sum(take);
      if (total > potSize(t)) return { gains: picks.map(() => 0), line: `The table grabbed for ${money(total)}. The pot is empty.`, lesson: 'What belongs to everybody gets used up, because each grab costs the others more than the grabber.' };
      return { gains: take, line: `The table took ${money(total)} of ${money(potSize(t))}. The pot held.`, lesson: 'A shared resource lasts when everybody holds back a little.' };
    },
    nice: () => 1,
    think: ({ mind, trust, r, words }) => {
      const crowd = words.filter((w) => w === 2).length;
      if (crowd) return r[0] < mind.nerve * 0.3 ? 2 : 0;
      const greed = (1 - mind.kind) * 0.5 + mind.nerve * 0.25 - (trust - 0.5) * 0.2;
      return r[0] < greed ? 2 : r[0] < greed + 0.5 ? 1 : 0;
    },
    concept: 'commons',
    min: 2,
  },
  // A public good: everybody gains from what anybody pays in, so everybody would rather the others paid.
  fund: {
    id: 'fund',
    name: 'Chip in',
    rule: (t) => `Put ${money(t.unit)} into the middle or keep it. The house adds half again, then the middle is shared by everybody, payers or not.`,
    choices: (t) => [
      { label: 'Keep it', note: 'You still get your share of the middle.', pledge: 'My purse stays shut.' },
      { label: `Chip in ${money(t.unit)}`, note: 'Best for the table if all do it.', pledge: 'Count me in.' },
    ],
    settle: (t, picks) => {
      const paid = picks.filter((k) => k === 1).length;
      const each = Math.floor((paid * t.unit * 1.5) / picks.length);
      const line = paid === picks.length ? `Everybody chipped in and gets ${money(each)} back.` : paid ? `${paid} of ${picks.length} chipped in. Everybody gets ${money(each)}.` : 'Nobody chipped in, so there is nothing to share.';
      return { gains: picks.map((k) => each - (k === 1 ? t.unit : 0)), line, lesson: paid === picks.length ? 'When all pay for something shared, all are better off.' : 'Whoever keeps their money still shares in the middle: a free rider.' };
    },
    nice: () => 1,
    think: ({ mind, trust, r }) => (r[0] < mind.kind * 0.75 + (trust - 0.5) * 0.5 ? 1 : 0),
    concept: 'public-goods',
    min: 3,
  },
};

const potSize = (t: StandoffTable) => t.unit * t.seats.length * 2;

export const STANDOFF_IDS = Object.keys(STANDOFFS) as StandoffId[];

export const hasStandoffs = (s: GameState) => s.standoffs !== undefined;
/** Whether this round opens with a standoff. */
export const standoffDue = (s: GameState) => s.standoffs?.next === s.round && s.standoffs.order.length > 0;

/** The running order for a new game. */
export function dealStandoffs(seed: number, seats: number, only?: StandoffId[]): StandoffState {
  const list = (only ?? STANDOFF_IDS).filter((id) => STANDOFFS[id].min <= seats);
  const [order, rng] = shuffled((seed ^ 0x2f6e2b1) >>> 0, list);
  return { next: STANDOFF_FIRST, every: STANDOFF_EVERY, rng, order: only ? list : order, at: 0 };
}

/** The money unit of a hand: it grows with the game, so a standoff matters as much late as early. */
export const unitFor = (round: number) => Math.min(60, 20 + Math.floor((round - 1) / 3) * 10);

const known = (s: GameState, by: number, about: number) => Number(s.players[by].memory[`trust:${about}`] ?? 0.5);

/** The state of mind of one computer rival in the hand on the table. The same state always gives the same answer. */
function thought(s: GameState, player: number, t: StandoffTable, words: Record<number, number>): Thought {
  const others = t.seats.filter((x) => x !== player);
  let seed = (s.seed ^ Math.imul(s.round + 1, 7919) ^ Math.imul(player + 1, 104729)) >>> 0;
  let a: number, b: number;
  [a, seed] = nextRandom(seed);
  [b] = nextRandom(seed);
  return {
    t,
    mind: MINDS[s.players[player].bot ?? 'ada'],
    trust: others.length ? sum(others.map((o) => known(s, player, o))) / others.length : 0.5,
    words: others.map((o) => words[o]).filter((w) => w !== undefined),
    r: [a, b],
  };
}

/** What a computer rival plays, given what everybody has announced. */
export const standoffPick = (s: GameState, player: number, t: StandoffTable, words: Record<number, number>): number => STANDOFFS[t.id].think(thought(s, player, t, words));

/** What the computer rivals announce when the hand is dealt. The honest say what they plan; the others say what goes down well. */
export function openingWords(s: GameState, t: StandoffTable): Record<number, number> {
  const out: Record<number, number> = {};
  const nice = STANDOFFS[t.id].nice(t);
  if (nice === null) return out;
  for (const seat of t.seats) {
    const bot = s.players[seat].bot;
    if (!bot) continue;
    const x = thought(s, seat, t, {});
    // Some keep quiet.
    if (x.r[1] < 0.25) continue;
    const plan = STANDOFFS[t.id].think(x);
    out[seat] = x.r[1] < 0.35 + MINDS[bot].kind * 0.65 ? plan : nice;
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
