import type { TokenKind } from '../engine/types';
import type { LobbySeat } from '../net/protocol';
import { cleanLook, type Look } from './types';

// The host's side of dressing up online, as small pure functions so they can be tested without a network.

export const TOKEN_ORDER: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];

export const isTokenKind = (v: unknown): v is TokenKind => typeof v === 'string' && (TOKEN_ORDER as string[]).includes(v);

/** What a guest may ask for, cleaned. A missing or odd token is null; a missing look is null (older clients). */
export function cleanDress(raw: { token?: unknown; look?: unknown }): { token: TokenKind | null; look: Look | null } {
  return { token: isTokenKind(raw.token) ? raw.token : null, look: raw.look && typeof raw.look === 'object' ? cleanLook(raw.look) : null };
}

/** The wanted token if free, else the nearest free one going round the list (so the choice stays close in feel). */
export function nearestFreeToken(wanted: TokenKind, taken: TokenKind[]): TokenKind {
  const start = TOKEN_ORDER.indexOf(wanted);
  for (let step = 0; step < TOKEN_ORDER.length; step++) {
    const t = TOKEN_ORDER[(start + step) % TOKEN_ORDER.length];
    if (!taken.includes(t)) return t;
  }
  return wanted;
}

/** A guest sits down or changes how they look: returns the new seat list. Their token moves if another seat has it. */
export function dressSeat(seats: LobbySeat[], k: number, raw: { token?: unknown; look?: unknown }): LobbySeat[] {
  const seat = seats[k];
  if (!seat) return seats;
  const { token, look } = cleanDress(raw);
  const others = seats.filter((_, i) => i !== k).map((s) => s.token);
  const next: LobbySeat = { ...seat };
  if (token) next.token = nearestFreeToken(token, others);
  if (look) next.look = look;
  return seats.map((s, i) => (i === k ? next : s));
}

/** The host takes a token: whoever else holds it gets the host's old one, so nobody clashes. */
export function claimToken(seats: LobbySeat[], k: number, token: TokenKind): LobbySeat[] {
  const old = seats[k]?.token;
  if (!old || old === token) return seats;
  return seats.map((s, i) => (i === k ? { ...s, token } : s.token === token ? { ...s, token: old } : s));
}
