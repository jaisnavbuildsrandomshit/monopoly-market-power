import { createGame, applyAction } from '../src/engine/engine';
import type { Action, GameConfig, GameEvent, GameState, SeatConfig } from '../src/engine/types';

export const seat = (name: string, bot: SeatConfig['bot'] = null): SeatConfig => ({
  name,
  bot,
  color: '#ffffff',
  token: 'rocket',
});

export function newGame(dice: [number, number][] = [], extra: Partial<GameConfig> = {}, players = 3): GameState {
  const names = ['Ana', 'Ben', 'Cy', 'Dee'];
  return createGame({
    seats: names.slice(0, players).map((n) => seat(n)),
    seed: 7,
    maxRounds: 25,
    dice,
    ...extra,
  });
}

/** Apply an action and fail loudly if the engine rejected it. */
export function act(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const r = applyAction(state, action);
  if (r.error) throw new Error(`${action.type} rejected: ${r.error}`);
  return { state: r.state, events: r.events };
}

/** Give a player a property directly (test setup). */
export function own(state: GameState, player: number, ...spaces: number[]): GameState {
  const s: GameState = JSON.parse(JSON.stringify(state));
  for (const i of spaces) s.props[i] = { owner: player, level: 0, mortgaged: false };
  return s;
}

export function edit(state: GameState, fn: (s: GameState) => void): GameState {
  const s: GameState = JSON.parse(JSON.stringify(state));
  fn(s);
  return s;
}

export const kinds = (events: GameEvent[]) => events.map((e) => e.t);
