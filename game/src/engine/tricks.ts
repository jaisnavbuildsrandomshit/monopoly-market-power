// Tricks: one-use cards everybody holds up their sleeve. You start with two, draw another at every payday
// (two if you are last) and may play one a turn. Every attack has the same counter: a rival's lawyer.
// This file is the cards themselves and who may be aimed at; the engine plays them.

import { GROUPS, GROUP_IDS, OWNABLE, SPACES } from './board';
import { nextRandom } from './rng';
import type { GameState, GroupId, TrickId } from './types';

export const HAND_MAX = 3;
export const OPENING_HAND = 2;
export const TAKEOVER_MARKUP = 1.5;
export const AUDIT_TAKE = 100;
export const HYPE_MULT = 2;

export interface TrickInfo {
  name: string;
  /** One plain sentence. */
  text: string;
  /** The economics behind it. */
  idea: string;
  color: string;
  /** What has to be chosen when playing it. */
  aim: 'nothing' | 'total' | 'rivalFirm' | 'takeover' | 'industry' | 'rival' | 'keep';
  /** How often it is drawn. */
  weight: number;
}

export const TRICKS: Record<TrickId, TrickInfo> = {
  lunch: {
    name: 'Free lunch',
    text: 'The next rent you owe is on the house.',
    idea: 'Insurance: you give up a card today to avoid a big loss later.',
    color: '#2f9e6b',
    aim: 'nothing',
    weight: 3,
  },
  jet: {
    name: 'Private jet',
    text: 'Choose your next roll, from 2 to 12.',
    idea: 'Certainty has a price: knowing beats hoping.',
    color: '#3f8fe0',
    aim: 'total',
    weight: 3,
  },
  blackout: {
    name: 'Power cut',
    text: 'Pick a rival’s firm. It earns nothing until the end of next round.',
    idea: 'A supply shock: a firm that cannot produce cannot sell.',
    color: '#6a5acd',
    aim: 'rivalFirm',
    weight: 3,
  },
  takeover: {
    name: 'Hostile takeover',
    text: `Buy a rival’s firm with no plants for ${TAKEOVER_MARKUP}× its price. They cannot say no.`,
    idea: 'The market for corporate control: any firm is for sale at a high enough price.',
    color: '#d0342a',
    aim: 'takeover',
    weight: 2,
  },
  hype: {
    name: 'Ad campaign',
    text: `Pick one of your industries. Its rents are ${HYPE_MULT}× until the end of next round.`,
    idea: 'Advertising shifts demand to the right, so the same firm can charge more.',
    color: '#e8952e',
    aim: 'industry',
    weight: 3,
  },
  audit: {
    name: 'Tax audit',
    text: `Take $${AUDIT_TAKE} from any rival.`,
    idea: 'A transfer makes nobody richer overall. It only moves money.',
    color: '#c2478f',
    aim: 'rival',
    weight: 2,
  },
  lawyer: {
    name: 'Good lawyer',
    text: 'Keep it. It cancels the next trick a rival plays on you.',
    idea: 'Property rights: knowing you can defend what you own makes it worth more.',
    color: '#c9a24a',
    aim: 'keep',
    weight: 2,
  },
};

export const TRICK_IDS = Object.keys(TRICKS) as TrickId[];
/** Played on somebody else, so a lawyer can stop them. */
export const ATTACKS: ReadonlySet<TrickId> = new Set(['blackout', 'takeover', 'audit']);

/** Tables that play with tricks: dealt games with table events. */
export const hasTricks = (s: GameState) => s.tricks !== undefined;
export const handOf = (s: GameState, player: number): TrickId[] => s.tricks?.hands[player] ?? [];

/** Draws a card from the tricks' own stream of chance, so dice and card decks stay as they were. */
export function drawTrick(s: GameState): TrickId {
  const t = s.tricks!;
  let r: number;
  [r, t.rng] = nextRandom(t.rng);
  let at = r * TRICK_IDS.reduce((n, id) => n + TRICKS[id].weight, 0);
  for (const id of TRICK_IDS) if ((at -= TRICKS[id].weight) < 0) return id;
  return 'lunch';
}

export const isClosed = (s: GameState, space: number) => s.effects.some((e) => e.kind === 'closed' && e.space === space);
export const takeoverPrice = (space: number) => Math.round((SPACES[space].price ?? 0) * TAKEOVER_MARKUP);

const rivalOwned = (s: GameState, me: number, i: number) => {
  const o = s.props[i].owner;
  return o !== null && o !== me && !s.players[o].bankrupt;
};
/** Rival firms that could be shut. */
export const blackoutTargets = (s: GameState, me: number) => OWNABLE.filter((i) => rivalOwned(s, me, i) && !s.props[i].mortgaged && !isClosed(s, i));
/** Rival firms that could be bought: nothing built on them, not mortgaged, and affordable. */
export const takeoverTargets = (s: GameState, me: number) =>
  OWNABLE.filter((i) => rivalOwned(s, me, i) && !s.props[i].mortgaged && !groupBuilt(s, i) && s.players[me].cash >= takeoverPrice(i));
/** Industries where this player has an open firm and no campaign is running. */
export const hypeTargets = (s: GameState, me: number): GroupId[] =>
  GROUP_IDS.filter((g) => GROUPS[g].members.some((i) => s.props[i].owner === me && !s.props[i].mortgaged) && !s.effects.some((e) => e.card === 'trick-hype' && e.kind === 'mult' && e.target === g));
export const auditTargets = (s: GameState, me: number) => s.players.filter((p) => p.id !== me && !p.bankrupt && p.cash > 0).map((p) => p.id);

/**
 * Whether this player has plants anywhere in the industry. That makes their firms there a going concern, which
 * cannot be traded, taken over or borrowed against. A rival's plants in the same industry change nothing.
 */
export const hasPlants = (s: GameState, player: number, g: GroupId) => GROUPS[g].members.some((m) => s.props[m].owner === player && s.props[m].level > 0);

function groupBuilt(s: GameState, i: number): boolean {
  const g = SPACES[i].group;
  return !!g && hasPlants(s, s.props[i].owner!, g);
}

/** Two dice that add up to a total, without a double unless there is no other way. */
export function diceFor(total: number): [number, number] {
  const a = Math.min(6, total - 1);
  const b = total - a;
  return a === b && total > 2 && total < 12 ? [a + 1, b - 1] : [a, b];
}

/** Why a trick cannot be played right now, or null when it can. */
export function trickBlock(s: GameState, me: number, id: TrickId): string | null {
  const p = s.players[me];
  if (!hasTricks(s) || !p || p.bankrupt) return 'There are no tricks in this game.';
  if (!handOf(s, me).includes(id)) return 'You do not hold that trick.';
  if (s.current !== me || s.pending || (s.phase !== 'preRoll' && s.phase !== 'postRoll')) return 'Play tricks on your own turn.';
  if (id === 'lawyer') return 'Your lawyer waits until somebody plays a trick on you.';
  if (s.tricks!.playedTurn === s.turn) return 'One trick a turn.';
  if (id === 'jet' && (s.phase !== 'preRoll' || p.inCourt)) return 'Play this before you roll.';
  if (id === 'lunch' && s.tricks!.covered[me]) return 'Your next rent is already covered.';
  if (id === 'blackout' && !blackoutTargets(s, me).length) return 'No rival has an open firm.';
  if (id === 'takeover' && !takeoverTargets(s, me).length) return 'There is no firm you can afford to take over.';
  if (id === 'hype' && !hypeTargets(s, me).length) return 'You need an open firm in an industry first.';
  if (id === 'audit' && !auditTargets(s, me).length) return 'Nobody has any cash to take.';
  return null;
}
