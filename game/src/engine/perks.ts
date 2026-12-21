// High-roller perks: each character plays a little differently. The numbers are named
// constants so they are easy to tune; the engine calls the pure helpers below.

import type { GameState, Player, TokenKind } from './types';

/** Rocket: payday wage is a gamble between these, in these steps. */
export const VOLATILE_MIN = 100;
export const VOLATILE_MAX = 340;
export const VOLATILE_STEP = 20;
/** Diamond: share taken off rent she pays. */
export const CHARM_DISCOUNT = 0.15;
/** Bars: share added to rent he collects. */
export const MUSCLE_MARKUP = 0.1;
/** Gear: share taken off the cost of a plant. */
export const TINKERER_DISCOUNT = 0.2;
/** Piggy: interest on cash at payday, and its cap in dollars. */
export const INTEREST_RATE = 0.05;
export const INTEREST_CAP = 90;
/** Crown: extra starting cash, and the share off taxes and fines. */
export const OLD_MONEY_CASH = 150;
export const OLD_MONEY_DISCOUNT = 0.3;

export interface PerkDef {
  id: string;
  token: TokenKind;
  character: string;
  name: string;
  /** One plain sentence. */
  text: string;
  /** The economics idea behind it. */
  idea: string;
}

export const PERKS: Record<TokenKind, PerkDef> = {
  rocket: {
    id: 'volatile-income',
    token: 'rocket',
    character: 'Jet Moonshot',
    name: 'Volatile income',
    text: `Your payday wage is a gamble: anything from $${VOLATILE_MIN} to $${VOLATILE_MAX}.`,
    idea: 'Risk and return: an uncertain income can be worth more or less than a steady one.',
  },
  diamond: {
    id: 'charm',
    token: 'diamond',
    character: 'Vivienne Von Carat',
    name: 'Charm',
    text: `You pay ${CHARM_DISCOUNT * 100}% less rent.`,
    idea: 'Bargaining power: a buyer who can walk away gets a better price.',
  },
  bars: {
    id: 'muscle',
    token: 'bars',
    character: 'Big Lou Bullion',
    name: 'Muscle',
    text: `You collect ${MUSCLE_MARKUP * 100}% more rent.`,
    idea: 'A mark-up: market power lets a seller charge above cost.',
  },
  gear: {
    id: 'tinkerer',
    token: 'gear',
    character: 'Professor Ida Sprocket',
    name: 'Tinkerer',
    text: `Plants cost you ${TINKERER_DISCOUNT * 100}% less to build.`,
    idea: 'Innovation lowers cost, so you can build more for the same money.',
  },
  piggy: {
    id: 'compound-interest',
    token: 'piggy',
    character: 'Dame Agatha Pennywhistle',
    name: 'Compound interest',
    text: `At payday you earn ${INTEREST_RATE * 100}% interest on your cash, up to $${INTEREST_CAP}.`,
    idea: 'Interest: saved money grows, and growth builds on itself.',
  },
  crown: {
    id: 'old-money',
    token: 'crown',
    character: 'Lord Percival Swank',
    name: 'Old money',
    text: `You start with $${OLD_MONEY_CASH} extra and pay ${OLD_MONEY_DISCOUNT * 100}% less in taxes and fines.`,
    idea: 'Wealth buys a head start, and the well-connected pay less of the tax bill.',
  },
};

export const perkOf = (p: Player): PerkDef => PERKS[p.token];

const has = (s: GameState, player: number, token: TokenKind) => !!s.perks && s.players[player]?.token === token;

export const startBonus = (perks: boolean | undefined, token: TokenKind) => (perks && token === 'crown' ? OLD_MONEY_CASH : 0);

/** All the wage values the volatile perk can roll. */
export const VOLATILE_WAGES: number[] = Array.from(
  { length: (VOLATILE_MAX - VOLATILE_MIN) / VOLATILE_STEP + 1 },
  (_, k) => VOLATILE_MIN + k * VOLATILE_STEP,
);

export const volatileWage = (r: number) => VOLATILE_WAGES[Math.min(VOLATILE_WAGES.length - 1, Math.floor(r * VOLATILE_WAGES.length))];

export const hasVolatileWage = (s: GameState, player: number) => has(s, player, 'rocket');

/** Rent multiplier and the perks behind it, for a visitor paying the owner. */
export function rentPerk(s: GameState, owner: number, payer: number | null): { mult: number; tags: string[] } {
  let mult = 1;
  const tags: string[] = [];
  if (payer !== null && payer !== owner && has(s, payer, 'diamond')) {
    mult *= 1 - CHARM_DISCOUNT;
    tags.push('charm');
  }
  if (has(s, owner, 'bars')) {
    mult *= 1 + MUSCLE_MARKUP;
    tags.push('muscle');
  }
  return { mult, tags };
}

export function plantCostFor(s: GameState, player: number, base: number): number {
  return has(s, player, 'gear') ? Math.round(base * (1 - TINKERER_DISCOUNT)) : base;
}

/** Interest at payday on cash in hand. */
export function interestFor(s: GameState, player: number): number {
  if (!has(s, player, 'piggy')) return 0;
  return Math.min(INTEREST_CAP, Math.round(Math.max(0, s.players[player].cash) * INTEREST_RATE));
}

/** What a player really owes for a tax or fine of `amount`. */
export function fineFor(s: GameState, player: number, amount: number): number {
  return has(s, player, 'crown') ? Math.round(amount * (1 - OLD_MONEY_DISCOUNT)) : amount;
}
