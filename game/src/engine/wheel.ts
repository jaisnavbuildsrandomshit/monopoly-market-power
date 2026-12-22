// The Market Wheel: at the start of a round the wheel in the middle of the board spins and one thing about
// the table changes until the round ends. This file is the wheel itself (pockets, names, plain words).

import { GROUPS } from './board';
import type { GroupId, WheelId } from './types';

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
