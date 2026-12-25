import type { GameConfig, GameState } from './types';

/** The same people, the same rules, new cards and dice: what it takes to sit down again after a game. */
export function rematchConfig(g: GameState): GameConfig {
  return {
    seats: g.players.map((p) => ({ name: p.name, color: p.color, token: p.token, bot: p.bot, ...(p.look ? { look: p.look } : {}) })),
    maxRounds: g.maxRounds,
    tips: g.tips,
    simple: g.simple,
    perks: g.perks,
    dynamic: g.dynamic,
    deal: g.concepts.includes('endowment'), // the lesson of the opening deal
    standoffs: !!g.standoffs,
  };
}
