import type { SeatConfig, TokenKind } from '../engine/types';
import { BIOS } from './bios';
import { nearestFreeToken, TOKEN_ORDER } from './lobby';
import { botLook } from './profile';
import type { Look } from './types';

export type DressedSeat = SeatConfig & { look?: Look };

export const PLAYER_COLORS = ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5', '#b18cff', '#ff7ab6'];

/** The three rivals suggested to somebody playing this character. */
export function suggestedRivals(me: TokenKind): TokenKind[] {
  const taken: TokenKind[] = [me];
  for (const t of ['diamond', 'bars', 'piggy'] as const) taken.push(nearestFreeToken(t, taken));
  return taken.slice(1);
}

/**
 * What a rival wears in a game with this seed: their own face and hair, so you know them at a glance, in one
 * of their outfits, with a hat, glasses or something round the neck now and then.
 */
export function rivalLook(token: TokenKind, seed: number): Look {
  const wild = botLook(token, seed);
  const own = (seed >>> 3) + TOKEN_ORDER.indexOf(token) * 3;
  const roll = own % 5;
  return {
    ...wild,
    outfit: own % 2 ? wild.outfit : 0,
    hair: -1,
    skin: -1,
    head: null,
    aura: null,
    hat: roll === 0 ? wild.hat : null,
    eyewear: roll === 1 ? wild.eyewear : 'own',
    neck: roll === 2 ? wild.neck : null,
  };
}

/** The human's seat and one for each rival, who play under their own names and in their own style. */
export function tableFor(me: { name: string; token: TokenKind; look: Look }, rivals: TokenKind[], seed: number): DressedSeat[] {
  const seats: DressedSeat[] = [{ name: me.name || 'You', color: PLAYER_COLORS[0], token: me.token, bot: null, look: me.look }];
  rivals.slice(0, 3).forEach((token, k) => seats.push({ name: BIOS[token].short, color: PLAYER_COLORS[k + 1], token, bot: BIOS[token].bot, look: rivalLook(token, seed) }));
  return seats;
}
