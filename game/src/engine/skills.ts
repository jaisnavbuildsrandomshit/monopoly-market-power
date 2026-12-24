// Signature skills: every character's big move, set off by hand on their own turn and then recharged
// over a few rounds. This file is the skills themselves and who may be aimed at; the engine plays them.
// They exist at tables that play with perks.

import { GROUPS, MAX_LEVEL, OWNABLE, SPACES } from './board';
import { plantCostFor as perkPlantCost } from './perks';
import { HAND_MAX, handOf, hasTricks } from './tricks';
import type { GameState, SkillId, TokenKind } from './types';
import { wheelPlantCost } from './wheel';

/** The first round anybody may use a skill. */
export const SKILL_FIRST_ROUND = 2;
/** Ruby: cash taken when there is no card to take. */
export const SLEIGHT_CASH = 40;
/** Brick: what collection day does to his rents. */
export const COLLECTION_MULT = 3;
/** Vik: share taken off a prototype plant, on top of his perk and the wheel. */
export const PROTOTYPE_DISCOUNT = 0.5;
/** Odile: her share of the rents a frozen rival collects. */
export const FROZEN_SHARE = 0.5;
/** Lucien: what every rival pays. */
export const LEVY = 25;

export interface SkillDef {
  id: SkillId;
  token: TokenKind;
  name: string;
  /** One plain sentence. */
  text: string;
  /** The economics behind it. */
  idea: string;
  /** What has to be chosen when using it. */
  aim: 'nothing' | 'rival' | 'firm';
  /** 'after': only once your roll is finished. */
  when: 'turn' | 'after';
  /** Rounds until it can be used again at a fast table. This is what keeps the six equally strong. */
  recharge: number;
  /** The same at a calm table, where money is scarcer and some skills bite harder. */
  calm: number;
}

export const SKILLS: Record<TokenKind, SkillDef> = {
  rocket: {
    id: 'flight',
    token: 'rocket',
    name: 'Second flight',
    text: 'After your move, fly again: roll once more and land rent-free.',
    idea: 'Productivity: doing twice the work in one turn gives you more chances to earn.',
    aim: 'nothing',
    when: 'after',
    recharge: 3,
    calm: 4,
  },
  diamond: {
    id: 'sleight',
    token: 'diamond',
    name: 'Sleight of hand',
    text: `Take a trick card from a rival, or $${SLEIGHT_CASH} if there is no card to take.`,
    idea: 'A transfer: what one side gains is exactly what the other side loses.',
    aim: 'rival',
    when: 'turn',
    recharge: 4,
    calm: 3,
  },
  bars: {
    id: 'collection',
    token: 'bars',
    name: 'Collection day',
    text: `Every rent you collect is ${COLLECTION_MULT}× until your next turn.`,
    idea: 'Market power: a seller who can name the price earns far more from the same firm.',
    aim: 'nothing',
    when: 'turn',
    recharge: 4,
    calm: 2,
  },
  gear: {
    id: 'prototype',
    token: 'gear',
    name: 'Prototype',
    text: 'Build a plant on any firm you own for half price, even without the whole set.',
    idea: 'Research pays off: a new method cuts the cost of growing.',
    aim: 'firm',
    when: 'turn',
    recharge: 3,
    calm: 6,
  },
  piggy: {
    id: 'frozen',
    token: 'piggy',
    name: 'Frozen assets',
    text: 'Pick a rival. Half of every rent they collect is yours until your next turn.',
    idea: 'The claim on an income can be worth as much as the firm that earns it.',
    aim: 'rival',
    when: 'turn',
    recharge: 2,
    calm: 1,
  },
  crown: {
    id: 'levy',
    token: 'crown',
    name: 'Royal levy',
    text: `Every rival pays you $${LEVY}.`,
    idea: 'Rent-seeking: taking money without making anything new.',
    aim: 'nothing',
    when: 'turn',
    recharge: 3,
    calm: 6,
  },
};

export const hasSkills = (s: GameState) => s.skills !== undefined;
export const skillOf = (s: GameState, player: number): SkillDef => SKILLS[s.players[player].token];

/** How long this player's skill recharges at this table. Fast is table events and the opening deal together, as for the faster economy. */
export function rechargeOf(s: GameState, player: number): number {
  const def = skillOf(s, player);
  return s.dynamic && s.concepts.includes('endowment') ? def.recharge : def.calm;
}

/** Rounds until this player's skill can be used (0 when it is ready). */
export const skillWait = (s: GameState, player: number) => Math.max(0, (s.skills?.ready[player] ?? 0) - s.round);

const runningFor = (s: GameState, player: number, skill: SkillId) => !!s.skills?.active.some((a) => a.player === player && a.skill === skill);

/** What collection day does to the rents this player collects. */
export const collectionMult = (s: GameState, owner: number) => (runningFor(s, owner, 'collection') ? COLLECTION_MULT : 1);

/** On a second flight a pilot lands anywhere for free. */
export const isFlying = (s: GameState, player: number) => runningFor(s, player, 'flight');

/** Who is taking a share of this player's rents, or null. */
export const frozenBy = (s: GameState, owner: number): number | null => s.skills?.active.find((a) => a.skill === 'frozen' && a.target === owner)?.player ?? null;

const rivals = (s: GameState, me: number) => s.players.filter((p) => p.id !== me && !p.bankrupt);

/** Whether Ruby would get a card from this rival (otherwise it is cash). */
export const sleightTakesCard = (s: GameState, me: number, them: number) => hasTricks(s) && handOf(s, them).length > 0 && handOf(s, me).length < HAND_MAX;
export const sleightTargets = (s: GameState, me: number) => rivals(s, me).filter((p) => sleightTakesCard(s, me, p.id) || p.cash > 0).map((p) => p.id);
/** Rivals with a firm that can still earn a rent. */
export const frozenTargets = (s: GameState, me: number) => rivals(s, me).filter((p) => OWNABLE.some((i) => s.props[i].owner === p.id && !s.props[i].mortgaged)).map((p) => p.id);
export const levyTargets = (s: GameState, me: number) => rivals(s, me).filter((p) => p.cash > 0).map((p) => p.id);

/** What a prototype plant on this firm costs this player right now. */
export function prototypeCost(s: GameState, player: number, space: number): number {
  const list = GROUPS[SPACES[space].group!].plantCost;
  const usual = wheelPlantCost(s, s.perks ? perkPlantCost(s, player, list) : list);
  return Math.round(usual * (1 - PROTOTYPE_DISCOUNT));
}

/** Own industry firms that could take one more plant, whether or not they can be paid for. */
const prototypeSites = (s: GameState, me: number) =>
  OWNABLE.filter((i) => SPACES[i].group && s.props[i].owner === me && !s.props[i].mortgaged && s.props[i].level < MAX_LEVEL);
export const prototypeTargets = (s: GameState, me: number) => prototypeSites(s, me).filter((i) => s.players[me].cash >= prototypeCost(s, me, i));

/** Why this player cannot use their skill right now, or null when they can. */
export function skillBlock(s: GameState, me: number): string | null {
  const p = s.players[me];
  if (!hasSkills(s) || !p || p.bankrupt) return 'There are no signature skills in this game.';
  const wait = skillWait(s, me);
  if (wait) return `Recharging: ready in ${wait} ${wait === 1 ? 'round' : 'rounds'}.`;
  if (s.current !== me || s.pending || (s.phase !== 'preRoll' && s.phase !== 'postRoll')) return 'Use your skill on your own turn.';
  if (p.inCourt) return 'Not while you are in court.';
  const { id } = skillOf(s, me);
  if (id === 'flight' && s.phase !== 'postRoll') return 'Roll first, then fly again.';
  if (id === 'sleight' && !sleightTargets(s, me).length) return 'No rival has a card or any cash to take.';
  if (id === 'frozen' && !frozenTargets(s, me).length) return 'No rival has a firm that earns rent.';
  if (id === 'levy' && !levyTargets(s, me).length) return 'No rival has any cash to pay.';
  if (id === 'prototype') {
    const sites = prototypeSites(s, me);
    if (!sites.length) return 'You need a firm of your own that can take a plant.';
    if (!prototypeTargets(s, me).length) return `A prototype costs $${Math.min(...sites.map((i) => prototypeCost(s, me, i)))}. You need more cash.`;
  }
  return null;
}
