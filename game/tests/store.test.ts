import { qualityFor } from '../src/store/gameStore';
import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_LOOK } from '../src/cosmetics/types';
import { eventDuration, paceOf, RUSH } from '../src/store/director';
import { faceoffOf } from '../src/store/faceoff';
import { stageHooks, useGame } from '../src/store/gameStore';
import { agree } from '../src/ui/grammar';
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

  it('goes straight to the winner once every person is out', () => {
    useGame.getState().newGame({ seats: [seat('Ana'), seat('Bo', 'vera'), seat('Cy', 'rex')], seed: 5, maxRounds: 8, simple: true, dynamic: true });
    useGame.setState({ queue: [], playing: null });
    // Somebody can still play: nothing happens.
    const before = useGame.getState().game;
    useGame.getState().finish();
    expect(useGame.getState().game).toBe(before);
    const out = structuredClone(before!);
    Object.assign(out.players[0], { bankrupt: true, cash: 0 });
    out.current = 1;
    useGame.setState({ game: out });
    useGame.getState().finish();
    const st = useGame.getState();
    expect(st.game!.phase).toBe('gameOver');
    expect(st.game!.players[st.game!.winner!].bot).toBeTruthy();
    expect(st.queue.map((e) => e.t)).toEqual(['gameOver']);
    expect(st.visual.cash).toEqual(st.game!.players.map((p) => p.cash));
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

  it('deals once everybody has sat down, or after a few seconds without them', () => {
    const start = (at: number) => {
      useGame.getState().quit();
      useGame.getState().tick(at);
      useGame.getState().newGame({ ...humans(), deal: true });
    };
    const now = (at: number) => {
      useGame.getState().tick(at);
      return useGame.getState().playing?.event.t ?? null;
    };
    try {
      stageHooks.seated = () => false;
      start(1000);
      expect(now(2000)).toBe(null);
      stageHooks.seated = () => true;
      expect(now(2050)).toBe('deal');
      stageHooks.seated = () => false;
      expect(now(4000)).toBe('deal'); // a deal under way is not held up again
      start(20000);
      expect(now(27900)).toBe(null);
      expect(now(28100)).toBe('deal');
    } finally {
      stageHooks.seated = () => true;
    }
  });

  it('gives the winner a moment before the results', () => {
    useGame.getState().newGame({ seats: [seat('Ada', 'ada'), seat('Rex', 'rex')], seed: 9, maxRounds: 2 });
    let t = 0;
    let shown = 0;
    for (let k = 0; k < 8000; k++) {
      useGame.getState().tick(t);
      const st = useGame.getState();
      if (st.playing?.event.t === 'gameOver') shown += 50;
      if (st.game!.phase === 'gameOver' && !st.playing && !st.queue.length) break;
      t += 50;
    }
    expect(shown).toBeGreaterThan(3000);
  });
});

describe('hurrying the table along', () => {
  beforeEach(() => useGame.getState().quit());

  const walkOf = () => {
    useGame.getState().newGame(humans());
    useGame.getState().dispatch({ type: 'ROLL' });
    let t = 0;
    while (useGame.getState().playing?.event.t !== 'move') useGame.getState().tick((t += 50));
    return t;
  };

  it('plays the rest of a walk faster without a jump', () => {
    const t = walkOf() + 400;
    useGame.getState().tick(t);
    const before = useGame.getState().playing!;
    const at = (t - before.start) / before.dur;
    useGame.getState().setRush(true);
    const after = useGame.getState().playing!;
    expect(after.id).toBe(before.id);
    expect(after.dur).toBeCloseTo(before.dur / RUSH, 5);
    expect((t - after.start) / after.dur).toBeCloseTo(at, 5);
  });

  it('leaves a throw already in the air alone', () => {
    useGame.getState().newGame(humans());
    useGame.getState().dispatch({ type: 'ROLL' });
    useGame.getState().tick(10);
    const before = useGame.getState().playing!;
    expect(before.event.t).toBe('dice');
    useGame.getState().setRush(true);
    expect(useGame.getState().playing).toBe(before);
  });

  it('stops when a person has to act', () => {
    walkOf();
    useGame.getState().setRush(true);
    drain(1000);
    expect(useGame.getState().rush).toBe(false);
  });

  it('keeps the big moments watchable', () => {
    const settings = { speed: 1, reduceMotion: false };
    const over = { t: 'gameOver', winner: 0, reason: '' } as const;
    const buy = { t: 'buy', player: 0, space: 1, price: 60 } as const;
    expect(paceOf({ settings, rush: true }, buy)).toBe(RUSH);
    expect(eventDuration(over, paceOf({ settings, rush: true }, over))).toBeGreaterThan(3);
  });

  it('seats the same people again for a rematch, with new cards and dice', () => {
    const st = () => useGame.getState();
    st().newGame({ seats: [seat('You'), { ...seat('Ada'), bot: 'ada', token: 'diamond' }, { ...seat('Rex'), bot: 'rex', token: 'bars' }], seed: 5, maxRounds: 12, simple: true, perks: true, dynamic: true, deal: true });
    const first = st().game!;
    const look = { ...DEFAULT_LOOK, hat: 'fedora' as const };
    useGame.setState({ game: { ...first, phase: 'gameOver', winner: 1, round: 12, players: first.players.map((p, i) => (i ? p : { ...p, look, cash: 9000 })) } });
    st().rematch();
    const again = st().game!;
    expect(again.phase).toBe('preRoll');
    expect(again.round).toBe(1);
    expect(again.seed).not.toBe(first.seed);
    expect(again.players.map((p) => [p.name, p.token, p.color, p.bot])).toEqual(first.players.map((p) => [p.name, p.token, p.color, p.bot]));
    expect(again.players[0].look).toEqual(look);
    expect([again.maxRounds, again.simple, again.perks, again.dynamic]).toEqual([12, true, true, true]);
    // The deal comes round again: two firms each.
    expect(again.players.map((p) => Object.values(again.props).filter((x) => x.owner === p.id).length)).toEqual([2, 2, 2]);
    expect(st().queue.filter((e) => e.t === 'deal')).toHaveLength(6);
  });

  it('knows who is at the other end of a decision', () => {
    useGame.getState().newGame(humans());
    const g = useGame.getState().game!;
    expect(faceoffOf(g)).toBe(null);
    expect(faceoffOf({ ...g, pending: { kind: 'buy', space: 1 } })).toBe(null);
    expect(faceoffOf({ ...g, pending: { kind: 'debt', amount: 90, to: 'bank', reason: '' } })).toBe(null);
    expect(faceoffOf({ ...g, pending: { kind: 'debt', amount: 90, to: 1, reason: '' } })).toEqual({ who: 1, to: 0, about: 'owed' });
    const side = { spaces: [], cash: 0, legal: 0 };
    expect(faceoffOf({ ...g, pending: { kind: 'trade', back: 'preRoll', offer: { from: 1, to: 0, give: side, get: side } } })).toEqual({ who: 1, to: 0, about: 'offer' });
  });

  it('speaks to "You" as you', () => {
    expect(agree('You is under antitrust review')).toBe('You are under antitrust review');
    expect(agree('MegaMart is mortgaged, so You pays no rent.')).toBe('MegaMart is mortgaged, so you pay no rent.');
    expect(agree('Rex turned down You’s offer.')).toBe('Rex turned down your offer.');
    expect(agree('There is a $100 bounty on You: the first rival to collect rent from them wins it.')).toBe('There is a $100 bounty on you: the first rival to collect rent from you wins it.');
    expect(agree('You bought Arcade for $100.')).toBe('You bought Arcade for $100.');
    expect(agree('Youssef pays rent')).toBe('Youssef pays rent');
  });
});

describe('first quality guess', () => {
  it('is careful with weak cards and phones, generous with strong ones', () => {
    expect(qualityFor('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', false, 12)).toBe('high');
    expect(qualityFor('ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', false, 8)).toBe('high');
    expect(qualityFor('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)', false, 8)).toBe('medium');
    expect(qualityFor('ANGLE (Intel, Intel(R) HD Graphics 520)', false, 4)).toBe('low');
    expect(qualityFor('Google SwiftShader', false, 16)).toBe('low');
    expect(qualityFor('Mali-G52', true, 8)).toBe('low');
    expect(qualityFor('Apple GPU', true, 6)).toBe('medium');
    expect(qualityFor('', true, 8)).toBe('low');
    expect(qualityFor('', false, 8)).toBe('high');
  });
});
