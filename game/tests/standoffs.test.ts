import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import { dealStandoffs, STANDOFF_FIRST, STANDOFF_IDS, STANDOFFS, unitFor } from '../src/engine/standoffs';
import type { GameState, StandoffId, StandoffTable } from '../src/engine/types';
import { seatMayAct } from '../src/net/protocol';
import { actorOf } from '../src/store/gameStore';
import { playBotGame } from './botgame';
import { act, edit, seat } from './helpers';

const table = (id: StandoffId, n: number, unit = 20, draw = 0.5): StandoffTable => ({ id, seats: Array.from({ length: n }, (_, k) => k), unit, draw });

/** A game whose next round opens with this standoff: the last player of round 1 is about to end their turn. */
function before(id: StandoffId, bots: (Parameters<typeof seat>[1])[] = [null, 'ada', 'penny'], change: (s: GameState) => void = () => undefined): GameState {
  const s = createGame({ seats: bots.map((b, k) => seat(['Ana', 'Ben', 'Cy', 'Dee'][k], b)), seed: 5, maxRounds: 12, dynamic: true, simple: true, standoffs: [id] });
  return edit(s, (x) => {
    x.current = bots.length - 1;
    x.phase = 'postRoll';
    change(x);
  });
}
const open = (...a: Parameters<typeof before>) => act(before(...a), { type: 'END_TURN' });

describe('the standoffs themselves', () => {
  it.each(STANDOFF_IDS)('%s: every hand of cards pays out whole dollars and says what happened', (id) => {
    const def = STANDOFFS[id];
    for (let n = def.min; n <= 4; n++) {
      for (const draw of [0, 0.3, 0.6, 0.99]) {
        const t = table(id, n, 30, draw);
        const c = def.choices(t);
        expect(c.length).toBeGreaterThanOrEqual(2);
        expect(c.length).toBeLessThanOrEqual(5);
        expect(def.rule(t).length).toBeLessThan(190);
        for (const x of c) expect(x.label && x.note && x.pledge).toBeTruthy();
        const nice = def.nice(t);
        if (nice !== null) expect(c[nice]).toBeTruthy();
        const total = c.length ** n;
        for (let k = 0; k < total; k++) {
          const picks = t.seats.map((_, i) => Math.floor(k / c.length ** i) % c.length);
          const out = def.settle(t, picks, (x) => `P${x}`);
          expect(out.gains).toHaveLength(n);
          for (const g of out.gains) {
            expect(Number.isFinite(g)).toBe(true);
            expect(Math.abs(g)).toBeLessThanOrEqual(30 * 12);
          }
          expect(out.line).toBeTruthy();
          expect(out.lesson).toBeTruthy();
        }
      }
    }
  });
});

describe('a standoff at the table', () => {
  it('opens a round in place of the wheel and lets nobody roll until all have chosen', () => {
    const { state: s, events } = open('pot');
    expect(s.round).toBe(STANDOFF_FIRST);
    expect(s.phase).toBe('standoff');
    expect(events.map((e) => e.t)).toContain('standoff');
    expect(events.some((e) => e.t === 'wheel' || e.t === 'turn')).toBe(false);
    expect(applyAction(s, { type: 'ROLL' }).error).toBeTruthy();
    expect(actorOf(s)).toBe(0); // people first, so computers can weigh what was said
  });

  it('turns all cards over together, moves the money and begins the turn', () => {
    let s = open('pot', [null, null, null]).state;
    const cash = s.players.map((p) => p.cash);
    s = act(s, { type: 'PICK', player: 0, choice: 0 }).state;
    expect(s.phase).toBe('standoff');
    expect(applyAction(s, { type: 'PICK', player: 0, choice: 1 }).error).toBeTruthy();
    s = act(s, { type: 'PICK', player: 2, choice: 1 }).state;
    const last = act(s, { type: 'PICK', player: 1, choice: 1 });
    s = last.state;
    const unit = unitFor(2);
    expect(s.players.map((p, k) => p.cash - cash[k])).toEqual([unit, unit * 2, unit * 2]);
    expect(last.events.filter((e) => e.t === 'reveal')).toHaveLength(1);
    expect(last.events.at(-1)?.t).toBe('turn');
    expect(s.phase).toBe('preRoll');
    expect(s.pending).toBe(null);
    expect(s.standoffs!.next).toBe(5);
  });

  it('refuses cards that are not there and players who are not in it', () => {
    const s = open('fund', [null, null, null]).state;
    for (const a of [
      { type: 'PICK', player: 0, choice: 7 },
      { type: 'PICK', player: 0, choice: 0.5 },
      { type: 'PICK', player: 3, choice: 0 },
      { type: 'SAY', player: 0, choice: -1 },
    ] as const) {
      const r = applyAction(s, a);
      expect(r.error, JSON.stringify(a)).toBeTruthy();
      expect(r.state).toBe(s);
    }
  });

  it('takes no more from anybody than they have', () => {
    let s = open('fund', [null, null, null], (x) => void (x.players[1].cash = 5)).state;
    s = act(s, { type: 'PICK', player: 0, choice: 0 }).state;
    s = act(s, { type: 'PICK', player: 2, choice: 0 }).state;
    s = act(s, { type: 'PICK', player: 1, choice: 1 }).state;
    expect(s.players[1].cash).toBeGreaterThanOrEqual(0);
  });

  it('remembers who kept their word', () => {
    let s = open('pot', [null, null, 'ada']).state;
    s = act(s, { type: 'SAY', player: 0, choice: 0 }).state;
    s = act(s, { type: 'SAY', player: 1, choice: 0 }).state;
    s = act(s, { type: 'PICK', player: 0, choice: 0 }).state;
    s = act(s, { type: 'PICK', player: 1, choice: 2 }).state;
    s = act(s, botAction(s, 2)!).state;
    const m = s.players[2].memory;
    expect(Number(m['trust:0'])).toBeGreaterThan(0.5);
    expect(Number(m['trust:1'])).toBeLessThan(0.5);
    expect(s.players[0].stats).toMatchObject({ wordsKept: 1 });
    expect(s.players[1].stats).toMatchObject({ wordsBroken: 1 });
  });

  it('never lets a computer rival see what a person chose', () => {
    let s = open('pot', [null, 'ada', 'rex', 'otto']).state;
    const a = act(s, { type: 'PICK', player: 0, choice: 0 }).state;
    const b = act(s, { type: 'PICK', player: 0, choice: 2 }).state;
    for (const p of [1, 2, 3]) expect(botAction(a, p)).toEqual(botAction(b, p));
  });

  it('may only be answered by the seat it belongs to', () => {
    const s = open('pot', [null, null, 'ada']).state;
    expect(seatMayAct(s, 1, { type: 'PICK', player: 1, choice: 0 })).toBe(true);
    expect(seatMayAct(s, 1, { type: 'PICK', player: 0, choice: 0 })).toBe(false);
    expect(seatMayAct(s, 1, { type: 'SAY', player: 1, choice: 0 })).toBe(true);
    expect(seatMayAct(s, 1, { type: 'ROLL' })).toBe(false);
  });

  it('leaves tables without them alone', () => {
    const s = createGame({ seats: [seat('A'), seat('B')], seed: 1, dynamic: true });
    expect(s.standoffs).toBeUndefined();
  });

  it('deals only what the table can play, in the order asked for', () => {
    expect(dealStandoffs(1, 2).order.every((id) => STANDOFFS[id].min <= 2)).toBe(true);
    expect(dealStandoffs(1, 4, ['fund', 'pot']).order).toEqual(['fund', 'pot']);
    expect([...dealStandoffs(3, 4).order].sort()).toEqual([...STANDOFF_IDS].sort());
  });

  it('is played out by computers in whole games', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { state } = playBotGame(seed, ['ada', 'rex', 'penny', 'otto'], 12, true, true, undefined, true, true, true);
      expect(state.phase).toBe('gameOver');
    }
  });
});
