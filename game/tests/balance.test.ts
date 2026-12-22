// A balance run, not a unit test: it plays many four-bot games with perks on and prints each
// token's win rate. Skipped unless MP_BALANCE is set, for example:
//   MP_BALANCE=1 npx vitest run tests/balance.test.ts
// Use MP_GAMES to change the number of games (default 900).
import { describe, it, expect } from 'vitest';
import type { PersonalityId, TokenKind } from '../src/engine/types';
import { playBotGame, TOKENS } from './botgame';

declare const process: { env: Record<string, string | undefined>; stdout: { write(s: string): void } };

const PERSONALITY_IDS: PersonalityId[] = ['ada', 'rex', 'penny', 'vera', 'otto'];

/** The 15 ways to seat four of the six tokens. */
const combos: TokenKind[][] = [];
for (let a = 0; a < 6; a++)
  for (let b = a + 1; b < 6; b++)
    for (let c = b + 1; c < 6; c++)
      for (let d = c + 1; d < 6; d++) combos.push([TOKENS[a], TOKENS[b], TOKENS[c], TOKENS[d]]);

const quick = !!process.env.MP_QUICK_BALANCE;
const run = quick || process.env.MP_BALANCE ? describe : describe.skip;

run('perk balance', () => {
  it('gives every token a win rate near an even share', () => {
    const games = Number(process.env.MP_GAMES ?? 900);
    const played = Object.fromEntries(TOKENS.map((t) => [t, 0])) as Record<TokenKind, number>;
    const won = { ...played };
    for (let g = 0; g < games; g++) {
      const tokens = combos[g % combos.length];
      const shift = Math.floor(g / combos.length);
      // Rotate who sits first, and which personalities fill the four seats.
      const seats = tokens.map((_, i) => tokens[(i + shift) % 4]);
      const bots = seats.map((_, i) => PERSONALITY_IDS[(g + i * 2 + shift) % 5]);
      const { state } = playBotGame(1000 + g, bots, quick ? 12 : 25, quick, true, seats, quick, quick);
      for (const t of seats) played[t]++;
      if (state.winner !== null) won[seats[state.winner]]++;
    }
    const rows = TOKENS.map((t) => ({ token: t, games: played[t], wins: won[t], rate: Math.round((1000 * won[t]) / played[t]) / 10 }));
    process.stdout.write(`\nWin rate per token (${quick ? 'Quick' : 'Standard'}, ${games} games, perks on, even share 25%):\n`);
    for (const r of rows) process.stdout.write(`  ${r.token.padEnd(8)} ${String(r.wins).padStart(4)} / ${r.games}  ${r.rate.toFixed(1)}%\n`);
    for (const r of rows) expect(r.rate, r.token).toBeGreaterThan(20);
    for (const r of rows) expect(r.rate, r.token).toBeLessThan(30);
  }, 1_800_000);
});
