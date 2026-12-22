// How long a game lasts: plays bot games and adds up the time the table spends showing events.
// Thinking time (people and bots) comes on top. Skipped unless MP_PACE is set:
//   MP_PACE=1 npx vitest run tests/pace.test.ts
import { describe, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import { openingEvents } from '../src/engine/deal';
import { eventDuration } from '../src/store/director';
import { TOKENS } from './botgame';
import { seat } from './helpers';

declare const process: { env: Record<string, string | undefined>; stdout: { write(s: string): void } };

(process.env.MP_PACE ? describe : describe.skip)('pace', () => {
  it.each([['quick, 12 rounds', 12, true], ['short, 15 rounds', 15, false], ['standard, 25 rounds', 25, false]] as const)('%s', (label, maxRounds, simple) => {
    const games = 40;
    let total = 0, actions = 0, turns = 0;
    const by: Record<string, number> = {};
    for (let g = 0; g < games; g++) {
      let s = createGame({ seats: (['ada', 'rex', 'penny', 'otto'] as const).map((b, i) => ({ ...seat(`B${i}`, b), token: TOKENS[(g + i) % 6] })), seed: 500 + g, maxRounds, simple, perks: true, dynamic: true, deal: true });
      for (const e of openingEvents(s)) total += eventDuration(e, 1);
      while (s.phase !== 'gameOver') {
        const p = s.pending;
        const who = p?.kind === 'auction' ? p.bidders.find((b) => p.bids[b] === undefined)! : p?.kind === 'trade' ? p.offer.to : s.current;
        const a = botAction(s, who)!;
        const r = applyAction(s, a);
        if (r.error) throw new Error(r.error);
        if (who === 0) actions++;
        if (a.type === 'END_TURN') turns++;
        for (const e of r.events) { const d = eventDuration(e, 1); total += d; by[e.t] = (by[e.t] ?? 0) + d; }
        s = r.state;
      }
    }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${Math.round(v / games)}s`).join(', ');
    process.stdout.write(`${label}: ${(total / games / 60).toFixed(1)} min of animation, ${Math.round(turns / games)} turns, ${Math.round(actions / games)} actions per player (${top})\n`);
  }, 120000);
});
