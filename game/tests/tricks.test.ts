import { describe, expect, it } from 'vitest';
import { botAction } from '../src/engine/ai';
import { GROUPS, SPACES } from '../src/engine/board';
import { applyAction, netWorth, rentFor } from '../src/engine/engine';
import { AUDIT_TAKE, diceFor, HAND_MAX, handOf, isClosed, OPENING_HAND, takeoverPrice, TRICK_IDS, trickBlock, TRICKS } from '../src/engine/tricks';
import type { GameState, TrickId } from '../src/engine/types';
import { seatMayAct } from '../src/net/protocol';
import { act, edit, kinds, newGame, own } from './helpers';

const table = (hand: TrickId[] = [], dice: [number, number][] = []): GameState =>
  edit(newGame(dice, { dynamic: true, deal: true }), (s) => {
    for (const i of Object.keys(s.props)) s.props[+i].owner = null;
    s.tricks!.hands = [hand, [], []];
  });
const BEAN = GROUPS.coffee?.members[0] ?? 1;

describe('tricks', () => {
  it('are dealt only at tables with an opening deal and table events, the same for the same seed', () => {
    expect(newGame().tricks).toBeUndefined();
    expect(newGame([], { dynamic: true }).tricks).toBeUndefined();
    const a = newGame([], { dynamic: true, deal: true }, 4);
    expect(a.tricks!.hands.map((h) => h.length)).toEqual([OPENING_HAND, OPENING_HAND, OPENING_HAND, OPENING_HAND]);
    for (const h of a.tricks!.hands) expect(new Set(h).size).toBe(h.length);
    expect(newGame([], { dynamic: true, deal: true }, 4).tricks).toEqual(a.tricks);
  });

  it('leaves the dice as they would have been', () => {
    const plain = newGame([], { deal: true });
    const tricky = newGame([], { deal: true, dynamic: true });
    expect(tricky.rng).toBe(plain.rng);
  });

  it('allows one trick a turn, on your own turn, from your own hand', () => {
    const s = own(table(['lunch', 'audit']), 1, BEAN);
    expect(applyAction(s, { type: 'TRICK', trick: 'jet', total: 7 }).error).toBeTruthy();
    const one = act(s, { type: 'TRICK', trick: 'lunch' }).state;
    expect(handOf(one, 0)).toEqual(['audit']);
    expect(applyAction(one, { type: 'TRICK', trick: 'audit', player: 1 }).error).toBe('One trick a turn.');
    expect(seatMayAct(s, 1, { type: 'TRICK', trick: 'lunch' })).toBe(false);
    expect(trickBlock(s, 1, 'lunch')).toBeTruthy();
  });

  it('free lunch pays the next rent once', () => {
    let s = own(table(['lunch'], [[1, 2], [1, 2]]), 1, 3);
    s = act(s, { type: 'TRICK', trick: 'lunch' }).state;
    const r = act(s, { type: 'ROLL' });
    expect(kinds(r.events)).toContain('lunch');
    expect(r.state.players[0].cash).toBe(s.players[0].cash);
    expect(r.state.tricks!.covered[0]).toBe(false);
    const again = act(edit(r.state, (x) => { x.phase = 'preRoll'; x.players[0].pos = 0; }), { type: 'ROLL' }).state;
    expect(again.players[0].cash).toBeLessThan(s.players[0].cash);
  });

  it('the private jet lands on the chosen total, and never on doubles by accident', () => {
    for (let total = 2; total <= 12; total++) {
      const d = diceFor(total);
      expect(d[0] + d[1]).toBe(total);
      expect(Math.min(...d)).toBeGreaterThan(0);
      expect(Math.max(...d)).toBeLessThan(7);
      if (total > 2 && total < 12) expect(d[0]).not.toBe(d[1]);
      const s = act(table(['jet']), { type: 'TRICK', trick: 'jet', total }).state;
      expect(act(s, { type: 'ROLL' }).events.find((e) => e.t === 'dice')).toMatchObject({ d });
    }
    expect(applyAction(table(['jet']), { type: 'TRICK', trick: 'jet', total: 13 }).error).toBeTruthy();
  });

  it('a power cut stops the rent until the end of the next round', () => {
    const s = own(table(['blackout']), 1, BEAN);
    expect(rentFor(s, BEAN, 7, 0)).toBeGreaterThan(0);
    const dark = act(s, { type: 'TRICK', trick: 'blackout', space: BEAN }).state;
    expect(isClosed(dark, BEAN)).toBe(true);
    expect(rentFor(dark, BEAN, 7, 0)).toBe(0);
    expect(applyAction(own(table(['blackout']), 0, BEAN), { type: 'TRICK', trick: 'blackout', space: BEAN }).error).toBeTruthy();
    let t = dark;
    for (let k = 0; k < 6; k++) t = act(edit(t, (x) => { x.phase = 'postRoll'; x.pending = null; }), { type: 'END_TURN' }).state;
    expect(isClosed(t, BEAN)).toBe(false);
  });

  it('a hostile takeover pays the owner and spares industries with plants', () => {
    const s = own(table(['takeover']), 1, BEAN);
    const price = takeoverPrice(BEAN);
    const r = act(s, { type: 'TRICK', trick: 'takeover', space: BEAN }).state;
    expect(r.props[BEAN].owner).toBe(0);
    expect(r.players[0].cash).toBe(s.players[0].cash - price);
    expect(r.players[1].cash).toBe(s.players[1].cash + price);
    expect(applyAction(edit(s, (x) => { x.props[BEAN].level = 1; }), { type: 'TRICK', trick: 'takeover', space: BEAN }).error).toBeTruthy();
    expect(applyAction(edit(s, (x) => { x.players[0].cash = price - 1; }), { type: 'TRICK', trick: 'takeover', space: BEAN }).error).toBeTruthy();
  });

  it('an ad campaign doubles one industry, an audit only moves money', () => {
    const g = SPACES[BEAN].group!;
    const s = own(table(['hype', 'audit']), 0, BEAN);
    expect(rentFor(act(s, { type: 'TRICK', trick: 'hype', group: g }).state, BEAN, 7, 1)).toBe(2 * rentFor(s, BEAN, 7, 1));
    const poor = edit(s, (x) => { x.players[1].cash = 30; });
    expect(act(poor, { type: 'TRICK', trick: 'audit', player: 1 }).state.players[1].cash).toBe(0);
    const r = act(s, { type: 'TRICK', trick: 'audit', player: 2 }).state;
    expect(r.players[0].cash - s.players[0].cash).toBe(AUDIT_TAKE);
    expect(r.players.reduce((t, p) => t + p.cash, 0)).toBe(s.players.reduce((t, p) => t + p.cash, 0));
  });

  it('a lawyer cancels one attack, and the victim remembers it', () => {
    const s = edit(own(table(['blackout']), 1, BEAN), (x) => { x.tricks!.hands[1] = ['lawyer']; });
    const r = act(s, { type: 'TRICK', trick: 'blackout', space: BEAN });
    expect(r.events.find((e) => e.t === 'trick')).toMatchObject({ blocked: true, target: 1 });
    expect(isClosed(r.state, BEAN)).toBe(false);
    expect(handOf(r.state, 0)).toEqual([]);
    expect(handOf(r.state, 1)).toEqual([]);
    expect(Number(r.state.players[1].memory['snub:0'])).toBeGreaterThan(s.round);
    expect(applyAction(table(['lawyer']), { type: 'TRICK', trick: 'lawyer' }).error).toBeTruthy();
  });

  it('payday brings a card, two for whoever is last, never above the limit', () => {
    const go = (s: GameState) => act(edit(s, (x) => { x.players[0].pos = 34; }), { type: 'ROLL' });
    const base = table([], [[2, 3]]);
    const last = go(edit(base, (x) => { x.players[0].cash = 200; }));
    expect(netWorth(last.state, 0)).toBeLessThan(netWorth(last.state, 1));
    expect(handOf(last.state, 0).length).toBe(2);
    expect(handOf(go(edit(base, (x) => { x.players[0].cash = 9000; })).state, 0).length).toBe(1);
    expect(handOf(go(table(['jet', 'audit', 'lawyer'], [[2, 3]])).state, 0).length).toBe(HAND_MAX);
  });

  it('rivals play every kind of trick sooner or later, always legally', () => {
    const seen = new Set<TrickId>();
    let blocked = 0;
    for (let seed = 1; seed <= 24; seed++) {
      let s = newGame([], { dynamic: true, deal: true, simple: true, maxRounds: 12, seed }, 4);
      s.players.forEach((p, i) => (p.bot = (['ada', 'rex', 'penny', 'vera'] as const)[(i + seed) % 4]));
      for (let k = 0; s.phase !== 'gameOver' && k < 4000; k++) {
        const p = s.pending;
        const who = p?.kind === 'auction' ? p.bidders.find((b) => p.bids[b] === undefined)! : p?.kind === 'trade' ? p.offer.to : s.current;
        const r = applyAction(s, botAction(s, who)!);
        expect(r.error).toBeUndefined();
        for (const e of r.events) if (e.t === 'trick') (seen.add(e.trick), (blocked += e.blocked ? 1 : 0));
        s = r.state;
      }
      expect(s.phase).toBe('gameOver');
    }
    expect([...seen].sort()).toEqual(TRICK_IDS.filter((t) => t !== 'lawyer').sort());
    expect(blocked).toBeGreaterThan(0);
    for (const t of TRICK_IDS) expect(TRICKS[t].text.length).toBeLessThan(90);
  });
});
