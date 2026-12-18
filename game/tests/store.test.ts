import { describe, it, expect, beforeEach } from 'vitest';
import { useGame } from '../src/store/gameStore';
import { seat } from './helpers';

const humans = () => ({ seats: [seat('Ana'), seat('Ben')], seed: 5, maxRounds: 25, dice: [[3, 4]] as [number, number][] });

/** Run the director until its queue drains (or a safety limit). */
function drain(start = 0): number {
  let t = start;
  for (let k = 0; k < 400; k++) {
    useGame.getState().tick(t);
    const st = useGame.getState();
    if (!st.playing && st.queue.length === 0) return t;
    t += 100;
  }
  throw new Error('director never went idle');
}

describe('game store', () => {
  beforeEach(() => useGame.getState().quit());

  it('starts a game on the game screen with visuals matching the state', () => {
    useGame.getState().newGame(humans());
    const st = useGame.getState();
    expect(st.screen).toBe('game');
    expect(st.visual.pos).toEqual([0, 0]);
    expect(st.visual.cash).toEqual([1500, 1500]);
  });

  it('queues engine events and replays them before the token arrives', () => {
    useGame.getState().newGame(humans());
    useGame.getState().dispatch({ type: 'ROLL' });
    const st = useGame.getState();
    expect(st.game!.players[0].pos).toBe(7);
    expect(st.queue.map((e) => e.t)).toContain('move');
    expect(st.visual.pos[0]).toBe(0);
    drain();
    expect(useGame.getState().visual.pos[0]).toBe(7);
  });

  it('reports a rejected action without changing the game', () => {
    useGame.getState().newGame(humans());
    useGame.getState().dispatch({ type: 'END_TURN' });
    const st = useGame.getState();
    expect(st.lastError).toBeTruthy();
    expect(st.game!.turn).toBe(1);
  });

  it('lets bots play on their own while the director is idle', () => {
    useGame.getState().newGame({ seats: [seat('Ada', 'ada'), seat('Rex', 'rex')], seed: 9, maxRounds: 2 });
    let t = 0;
    for (let k = 0; k < 6000 && useGame.getState().game!.phase !== 'gameOver'; k++) {
      useGame.getState().tick(t);
      t += 250;
    }
    expect(useGame.getState().game!.phase).toBe('gameOver');
  });
});
