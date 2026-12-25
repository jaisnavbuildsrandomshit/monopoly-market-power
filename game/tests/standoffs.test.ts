import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { applyAction, createGame } from '../src/engine/engine';
import { CONCEPTS } from '../src/engine/concepts';
import { leanings, MINDS, think, type Thought } from '../src/engine/standoffMind';
import { dealStandoffs, STANDOFF_FIRST, STANDOFF_IDS, STANDOFFS, unitFor } from '../src/engine/standoffs';
import type { GameState, PersonalityId, StandoffId, StandoffTable } from '../src/engine/types';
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

/** Every hand of cards `n` players can play. */
function* hands(cards: number, n: number): Generator<number[]> {
  for (let k = 0; k < cards ** n; k++) yield Array.from({ length: n }, (_, i) => Math.floor(k / cards ** i) % cards);
}
const swap = (picks: number[], at: number, card: number) => picks.map((k, i) => (i === at ? card : k));
/** Every table size a game can be played with, with a unit that divides badly and the lucky number at its ends. */
const tables = (id: StandoffId) => [2, 3, 4].filter((n) => n >= STANDOFFS[id].min).map((n) => table(id, n, 50, n === 3 ? 0.99 : 0));

describe('the standoffs themselves', () => {
  it.each(STANDOFF_IDS)('%s: every hand of cards pays out whole dollars and says what happened', (id) => {
    const def = STANDOFFS[id];
    for (const t of tables(id)) {
      const c = def.choices(t);
      const n = t.seats.length;
      expect(c.length).toBeGreaterThanOrEqual(2);
      expect(c.length).toBeLessThanOrEqual(5);
      expect(def.rule(t).length).toBeLessThan(170);
      for (const x of c) {
        expect(x.label && x.note).toBeTruthy();
        expect(x.face.length).toBeLessThan(9);
        expect(x.pledge.length).toBeGreaterThan(0);
        for (const said of [x.label, x.note, ...x.pledge]) expect(said).not.toMatch(/undefined|NaN|'/);
      }
      if (def.nice !== null) expect(c[def.nice].pledge.length).toBe(4); // a table full of promises is not an echo
      const habit = def.habit(t);
      expect(habit).toHaveLength(c.length);
      expect(habit.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      for (const picks of hands(c.length, n)) {
        const gains = def.pay(t, picks);
        expect(gains).toHaveLength(n);
        for (const g of gains) {
          expect(Number.isInteger(g)).toBe(true);
          expect(Math.abs(g)).toBeLessThanOrEqual(t.unit * 6);
        }
        const tale = def.tell(t, picks, (x) => `P${x}`);
        expect(tale.line).toMatch(/^[A-Z].*[.!]$/);
        expect(tale.line).not.toMatch(/undefined|NaN/);
        expect(tale.line.length).toBeLessThan(110);
        expect(tale.lesson.length).toBeLessThan(110);
      }
    }
  });

  it.each(STANDOFF_IDS)('%s: treats every seat alike', (id) => {
    const def = STANDOFFS[id];
    for (const t of tables(id)) {
      for (const picks of hands(def.choices(t).length, t.seats.length)) {
        const gains = def.pay(t, picks);
        expect(def.pay(t, [...picks].reverse())).toEqual([...gains].reverse());
      }
    }
  });

  it.each(STANDOFF_IDS)('%s: no card is the best one whatever the others do, unless that is the lesson', (id) => {
    const def = STANDOFFS[id];
    for (const t of tables(id)) {
      const cards = def.choices(t).map((_, k) => k);
      const dominant = cards.filter((k) => [...hands(cards.length, t.seats.length)].every((picks) => def.pay(t, swap(picks, 0, k))[0] >= def.pay(t, picks)[0]));
      expect(dominant, `${id} with ${t.seats.length}`).toEqual(id === 'fund' ? [0] : []);
    }
  });

  it.each(STANDOFF_IDS)('%s: explains itself in the codex in plain words', (id) => {
    const c = CONCEPTS[STANDOFFS[id].concept];
    expect(c).toBeTruthy();
    expect(`${c.body} ${c.inGame}`.split(/\s+/).length).toBeLessThanOrEqual(62);
    expect(c.inGame).toContain(`“${STANDOFFS[id].name}”`);
  });

  /** The hands nobody would regret alone. */
  const restful = (id: StandoffId, n: number) => {
    const t = table(id, n, 60);
    const cards = STANDOFFS[id].choices(t).map((_, k) => k);
    return [...hands(cards.length, n)].filter((p) => p.every((_, at) => cards.every((k) => STANDOFFS[id].pay(t, swap(p, at, k))[at] <= STANDOFFS[id].pay(t, p)[at])));
  };
  const sorted = (hs: number[][]) => [...new Set(hs.map((h) => [...h].sort().join('')))].sort();

  it('come to rest where the textbooks say', () => {
    expect(sorted(restful('fund', 4))).toEqual(['0000']); // everybody keeps their money
    expect(sorted(restful('undercut', 3))).toEqual(['000']); // the lowest price
    expect(sorted(restful('undercut', 2))).toEqual(['00']);
    expect(sorted(restful('band', 4))).toEqual(['0111']); // exactly one volunteer
    expect(sorted(restful('deal', 3))).toEqual(['000', '111']); // all or nobody
    expect(sorted(restful('deal', 4))).toEqual(['0000', '1111']);
    expect(sorted(restful('crowd', 3))).toEqual(['001']); // two up, one down
    expect(sorted(restful('guess', 4))).toContain('0000'); // thought through to the end
    for (const n of [2, 3, 4]) expect(restful('tab', n)).toEqual([]); // no rest at all
    expect(sorted(restful('pot', 4))).toContain('1112'); // room for one big slice, not for two
    expect(sorted(restful('pot', 2))).toContain('11');
  });
});

describe('how the computers play them', () => {
  const thought = (id: StandoffId, who: PersonalityId, more: Partial<Thought> = {}, n = 4): Thought => ({
    t: table(id, n),
    at: 0,
    mind: MINDS[who],
    others: Array.from({ length: n }, () => ({ word: undefined, trust: 0.5 })),
    word: undefined,
    r: 0.5,
    ...more,
  });
  const lean = (id: StandoffId, who: PersonalityId, more: Partial<Thought> = {}, n = 4) => leanings(STANDOFFS[id], thought(id, who, more, n));

  it('in character: the kind share, the bold grab, the careful stay out', () => {
    expect(lean('fund', 'penny')[1]).toBeGreaterThan(lean('fund', 'rex')[1] + 0.3);
    expect(lean('band', 'penny')[0]).toBeGreaterThan(lean('band', 'rex')[0] + 0.15);
    expect(lean('pot', 'otto')[2]).toBeGreaterThan(lean('pot', 'penny')[2] + 0.1);
    expect(lean('tab', 'penny')[0]).toBeGreaterThan(lean('tab', 'otto')[0] + 0.2);
  });

  it('neither perfect nor silly: nobody is sure of anything, nobody plays the hopeless card', () => {
    for (const id of STANDOFF_IDS) for (const who of Object.keys(MINDS) as PersonalityId[]) for (const p of lean(id, who)) expect(p).toBeLessThan(0.93);
    for (const who of Object.keys(MINDS) as PersonalityId[]) expect(lean('guess', who)[4]).toBeLessThan(0.06);
  });

  it('weigh what they are told by how far they trust who says it', () => {
    const told = (trust: number) => ({ others: Array.from({ length: 4 }, () => ({ word: 0, trust })) });
    expect(lean('deal', 'vera', told(0.95))[0]).toBeGreaterThan(lean('deal', 'vera', told(0))[0] + 0.2);
    // Somebody they believe is going to pay the band, so they need not.
    expect(lean('band', 'ada', told(0.95))[0]).toBeLessThan(lean('band', 'ada', told(0))[0]);
  });

  it('keep their own word more often the kinder they are', () => {
    const gap = (who: PersonalityId) => lean('fund', who, { word: 1 })[1] - lean('fund', who)[1];
    expect(gap('penny')).toBeGreaterThan(gap('rex'));
    expect(gap('rex')).toBeGreaterThan(0);
  });

  it('plays the same card whenever the same thought is thought again', () => {
    for (const r of [0, 0.2, 0.7, 0.999]) expect(think(STANDOFFS.tab, thought('tab', 'otto', { r }))).toBe(think(STANDOFFS.tab, thought('tab', 'otto', { r })));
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
    expect(s.players.map((p, k) => p.cash - cash[k])).toEqual([unit * 1.5, unit * 3, unit * 3]);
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
    // The first one a table meets has two cards.
    for (let seed = 1; seed < 40; seed++) expect(STANDOFFS[dealStandoffs(seed, 4).order[0]].choices(table('pot', 4))).toHaveLength(2);
  });

  it('is played out by computers in whole games', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { state } = playBotGame(seed, ['ada', 'rex', 'penny', 'otto'], 12, true, true, undefined, true, true, true);
      expect(state.phase).toBe('gameOver');
    }
  });
});
