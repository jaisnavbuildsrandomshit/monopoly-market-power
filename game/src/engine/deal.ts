import { GROUP_IDS, GROUPS, NETWORKS, SPACES } from './board';
import { nextInt, shuffled } from './rng';
import type { GameEvent, GameState } from './types';

// The opening deal: like a hand of cards, everybody starts with two firms on the house. One comes from the
// cheap end of the board and one from the dear end, paired so that every hand is worth about the same, and
// no industry is dealt twice. So the first landing already costs somebody rent, and everybody has a foothold.

/** Firms dealt to each player. */
export const DEAL_EACH = 2;

const worth = (firms: number[]) => firms.reduce((t, i) => t + (SPACES[i].price ?? 0), 0) / firms.length;

/** The seven industries and the four networks, cheapest first: eight families, so four pairs for four seats. */
const LADDER = [...GROUP_IDS.map((g) => GROUPS[g].members), NETWORKS].sort((a, b) => worth(a) - worth(b));
const HANDS = LADDER.slice(0, LADDER.length / 2).map((cheap, k) => [cheap, LADDER[LADDER.length - 1 - k]]);

/** Gives out the firms (part of setting a game up, before the first roll). */
export function dealFirms(s: GameState): void {
  let hands: number[][][];
  [hands, s.rng] = shuffled(s.rng, HANDS);
  for (const p of s.players) {
    for (const family of hands[p.id]) {
      let k: number;
      [k, s.rng] = nextInt(s.rng, family.length);
      s.props[family[k]].owner = p.id;
    }
  }
}

/** What the table should see before the first roll: the deal, card by card round the table. Empty once a game is under way. */
export function openingEvents(s: GameState): GameEvent[] {
  if (s.turn !== 1 || s.lastRoll || s.phase !== 'preRoll') return [];
  const hands = s.players.map((p) => Object.keys(s.props).map(Number).filter((i) => s.props[i].owner === p.id));
  const out: GameEvent[] = [];
  for (let k = 0; k < DEAL_EACH; k++) {
    for (const p of s.players) if (hands[p.id][k] !== undefined) out.push({ t: 'deal', player: p.id, space: hands[p.id][k] });
  }
  if (out.length && s.concepts.includes('endowment')) out.push({ t: 'concept', id: 'endowment' });
  return out;
}
