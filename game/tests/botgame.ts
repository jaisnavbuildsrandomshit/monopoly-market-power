import { expect } from 'vitest';
import { botAction } from '../src/engine/ai';
import { OWNABLE, SPACES } from '../src/engine/board';
import { applyAction, createGame } from '../src/engine/engine';
import type { GameState, PersonalityId, TokenKind } from '../src/engine/types';
import { seat } from './helpers';

/** Who must act next, for a game where every seat is a bot. */
function actor(s: GameState): number {
  const p = s.pending;
  if (p?.kind === 'auction') return p.bidders.find((b) => p.bids[b] === undefined)!;
  if (p?.kind === 'trade') return p.offer.to;
  if (p?.kind === 'standoff') return p.seats.find((x) => p.picks[x] === undefined)!;
  return s.current;
}

function checkInvariants(s: GameState) {
  for (const pl of s.players) {
    if (!(s.phase === 'debt' && pl.id === s.current)) expect(pl.cash, `${pl.name} cash`).toBeGreaterThanOrEqual(0);
  }
  for (const i of OWNABLE) {
    const o = s.props[i].owner;
    if (o !== null) expect(s.players[o].bankrupt, `owner of ${SPACES[i].name}`).toBe(false);
    expect(s.props[i].level).toBeGreaterThanOrEqual(0);
    expect(s.props[i].level).toBeLessThanOrEqual(5);
  }
  if (s.phase === 'buy') expect(s.pending?.kind).toBe('buy');
  if (s.phase === 'auction') expect(s.pending?.kind).toBe('auction');
  if (s.phase === 'debt') expect(s.pending?.kind).toBe('debt');
  if (s.phase === 'preRoll' || s.phase === 'postRoll') expect(s.pending).toBe(null);
}

export const TOKENS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];

export function playBotGame(seed: number, bots: PersonalityId[], maxRounds = 25, simple = false, perks = false, tokens?: TokenKind[], dynamic = false, deal = false, standoffs = false): { state: GameState; steps: number } {
  let s = createGame({
    seats: bots.map((b, i) => ({ ...seat(`Bot${i}`, b), token: tokens?.[i] ?? TOKENS[(seed + i) % TOKENS.length] })),
    seed,
    maxRounds,
    simple,
    perks,
    dynamic,
    deal,
    standoffs,
  });
  let steps = 0;
  while (s.phase !== 'gameOver') {
    const who = actor(s);
    const a = botAction(s, who);
    if (!a) throw new Error(`seed ${seed}: no action for ${who} in ${s.phase}`);
    const r = applyAction(s, a);
    if (r.error) throw new Error(`seed ${seed}: ${a.type} rejected in ${s.phase}: ${r.error}`);
    s = r.state;
    checkInvariants(s);
    if (++steps > 25000) throw new Error(`seed ${seed}: game did not finish`);
  }
  return { state: s, steps };
}

