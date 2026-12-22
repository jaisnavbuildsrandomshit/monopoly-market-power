// The Market Wheel: at the start of a round the wheel in the middle of the board spins and one thing about
// the table changes until the round ends. This file is the wheel itself (pockets, names, plain words).

import { GROUPS, SPACES } from './board';
import type { GameState, GroupId, WheelId, WheelState } from './types';

/** The sixteen pockets, clockwise as seen from above. */
export const WHEEL_SLOTS: WheelId[] = [
  'boom', 'stimulus', 'sale', 'freeze', 'boom', 'jackpot', 'subsidy', 'bonus',
  'boom', 'windfall', 'sale', 'stimulus', 'boom', 'freeze', 'jackpot', 'subsidy',
];

export interface WheelInfo {
  name: string;
  /** Pocket colour on the wheel. */
  color: string;
  /** One short plain sentence. */
  text: (group: GroupId | null) => string;
  /** The economics idea behind it. */
  idea: string;
}

/** Numbers of the wheel's events. */
export const BOOM_MULT = 2;
export const SALE_DISCOUNT = 0.3;
export const FREEZE_CAP = 60;
export const STIMULUS = 60;
export const SUBSIDY_DISCOUNT = 0.5;
export const JACKPOT_MIN = 150;
export const WINDFALL_RATE = 0.1;
export const WINDFALL_MAX = 150;
export const BONUS_WAGE_MULT = 2;

export const WHEEL_INFO: Record<WheelId, WheelInfo> = {
  boom: {
    name: 'Demand boom',
    color: '#c8202e',
    text: (g) => `Everyone wants ${g ? GROUPS[g].name : 'one industry'}: rents there are doubled this round.`,
    idea: 'When demand jumps and supply cannot follow at once, the price jumps instead.',
  },
  sale: {
    name: 'Clearance sale',
    color: '#1f8f5a',
    text: () => `Every firm nobody owns is ${Math.round(SALE_DISCOUNT * 100)}% off this round.`,
    idea: 'Sellers with unsold stock cut the price until buyers turn up.',
  },
  freeze: {
    name: 'Price freeze',
    color: '#2f7fd1',
    text: () => `No rent may be higher than $${FREEZE_CAP} this round.`,
    idea: 'A price ceiling helps buyers today and takes income from sellers.',
  },
  stimulus: {
    name: 'Stimulus cheque',
    color: '#d9a441',
    text: () => `The bank pays every player $${STIMULUS}.`,
    idea: 'Handing out money raises spending, and with it demand.',
  },
  subsidy: {
    name: 'Building subsidy',
    color: '#7a3fb4',
    text: () => 'Plants cost half price this round.',
    idea: 'A subsidy lowers the cost of producing, so firms build more.',
  },
  jackpot: {
    name: 'Jackpot',
    color: '#e0457b',
    text: () => `The first doubles rolled this round wins the Public Fund (at least $${JACKPOT_MIN}).`,
    idea: 'Expected value: a small chance of a big prize can still be worth having.',
  },
  windfall: {
    name: 'Windfall tax',
    color: '#5b6472',
    text: () => `The player with the most cash pays ${Math.round(WINDFALL_RATE * 100)}% of it (up to $${WINDFALL_MAX}), shared by the others.`,
    idea: 'Redistribution narrows the gap between the richest and the rest.',
  },
  bonus: {
    name: 'Bonus payday',
    color: '#19a7a0',
    text: () => 'Passing Opening Bell pays double wages this round.',
    idea: 'When firms compete for workers, wages rise.',
  },
};

/** Double or nothing is offered on rents from this much up. */
export const DUEL_MIN_RENT = 25;
/** The bounty on the leader: its size, what every round without a taker adds to it and up to where, the first round it can be set, and how far ahead the leader must be. */
export const BOUNTY_AMOUNT = 100;
export const BOUNTY_STEP = 50;
export const BOUNTY_MAX = 400;
export const BOUNTY_FROM_ROUND = 3;
export const BOUNTY_LEAD = 0.15;

/** The last round of a game with a set length: every rent counts this many times over. */
export const FINALE_MULT = 2;
/** Games shorter than this have no finale. */
export const FINALE_FROM = 4;

/** True in the last round of a game with a set length. */
export function isFinale(s: Pick<GameState, 'dynamic' | 'maxRounds' | 'round'>): boolean {
  return !!s.dynamic && s.maxRounds !== null && s.maxRounds >= FINALE_FROM && s.round === s.maxRounds;
}

// What the last spin changes. Every number shown or charged goes through these, so they always agree.

/** The spin that counts right now, or null. */
export function wheelNow(s: GameState): WheelState | null {
  return s.wheel && s.wheel.round === s.round ? s.wheel : null;
}

/** Demand boom: rents in one industry are multiplied. */
export function wheelRentMult(s: GameState, group: GroupId): number {
  const w = wheelNow(s);
  return w?.event === 'boom' && w.group === group ? BOOM_MULT : 1;
}

/** Price freeze: the most any rent can be. */
export function wheelRentCap(s: GameState): number {
  return wheelNow(s)?.event === 'freeze' ? FREEZE_CAP : Infinity;
}

/** What it costs to buy a space outright: cheaper in a clearance sale while nobody owns it. */
export function priceOf(s: GameState, space: number): number {
  const price = SPACES[space].price ?? 0;
  const sale = wheelNow(s)?.event === 'sale' && s.props[space]?.owner === null;
  return sale ? Math.round(price * (1 - SALE_DISCOUNT) + 1e-9) : price;
}

/** A plant's cost after any building subsidy. */
export function wheelPlantCost(s: GameState, cost: number): number {
  return wheelNow(s)?.event === 'subsidy' ? Math.round(cost * (1 - SUBSIDY_DISCOUNT)) : cost;
}

export function wheelWageMult(s: GameState): number {
  return wheelNow(s)?.event === 'bonus' ? BONUS_WAGE_MULT : 1;
}
