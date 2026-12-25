import type { Look } from '../cosmetics/types';
import type { Action, GameEvent, GameState, PersonalityId, TokenKind } from '../engine/types';

// Online play is host-authoritative: the host's browser runs the rules engine and sends
// every new state to the guests; guests only send the actions they want to take.

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PEER_PREFIX = 'market-power-econ4-';

export function makeRoomCode(): string {
  let s = '';
  const bytes = new Uint32Array(5);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let k = 0; k < 5; k++) bytes[k] = Math.floor(Math.random() * 2 ** 32);
  for (const b of bytes) s += ROOM_ALPHABET[b % ROOM_ALPHABET.length];
  return s;
}

export interface LobbySeat {
  kind: 'host' | 'guest' | 'open' | 'bot';
  name: string;
  color: string;
  token: TokenKind;
  bot?: PersonalityId;
  peer?: string;
  /** How this player is dressed (guests and the host). Bots get theirs when the game starts. */
  look?: Look;
}

export type NetMsg =
  /** A guest says hello. Older clients send only the name; the host then keeps the seat's token and a default look. */
  | { t: 'hello'; name: string; token?: TokenKind; look?: Look }
  /** A guest changes their token or look in the lobby. */
  | { t: 'dress'; token: TokenKind; look: Look }
  | { t: 'lobby'; seats: LobbySeat[]; you: number }
  | { t: 'start'; game: GameState; you: number }
  | { t: 'state'; game: GameState; events: GameEvent[] }
  | { t: 'act'; action: Action }
  | { t: 'error'; text: string }
  | { t: 'bye'; text: string }
  | { t: 'react'; seat: number; id: number }
  /** A table prank (cosmetic only). The host replaces `from` with the sender's real seat. */
  | { t: 'prank'; kind: PrankKind; from: number; to: number }
  /** Where a player is looking (seat frame, radians), so their character's head follows their camera. */
  | { t: 'gaze'; seat: number; yaw: number; pitch: number };

/** Quick reactions players can send across the table. Ids 0 to 3 are the original four: keep them first. */
export const REACTIONS = ['Nice move', 'Ouch', 'Hurry up', 'Good game', 'Ha!', 'Slow clap', 'No way!', 'Wink', 'Wake me up'] as const;

/** Things to throw across the table. */
export const PRANK_KINDS = ['tomato', 'plane', 'cork', 'chips', 'rose'] as const;
export type PrankKind = (typeof PRANK_KINDS)[number];

export const isPrankKind = (k: unknown): k is PrankKind => typeof k === 'string' && (PRANK_KINDS as readonly string[]).includes(k);

/** Whether the player in `seat` is the one this action belongs to right now. */
export function seatMayAct(game: GameState, seat: number, action: Action): boolean {
  const p = game.pending;
  if (action.type === 'BID') return p?.kind === 'auction' && action.player === seat && p.bidders.includes(seat);
  if (action.type === 'PICK' || action.type === 'SAY') return p?.kind === 'standoff' && action.player === seat && p.seats.includes(seat);
  if (action.type === 'RESPOND_TRADE') return p?.kind === 'trade' && p.offer.to === seat;
  if (action.type === 'PROPOSE_TRADE') return game.current === seat && action.offer.from === seat;
  return game.current === seat;
}
