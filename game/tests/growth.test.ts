import { expect, it } from 'vitest';
import { act, edit, newGame, own, seat } from './helpers';
import { applyAction, charge, contractProgress, createGame, expansionFor, rentFor, type Ctx } from '../src/engine/engine';
import { tradeThreshold } from '../src/engine/ai';
import { GROUPS, GROUP_IDS } from '../src/engine/board';
import { seatMayAct } from '../src/net/protocol';

const start = () => edit(newGame([], { dynamic: true, deal: true }), s => { s.round = 2; });

it('keeps unseeded engine calls repeatable', () => {
  const seats = [seat('One'), seat('Two')];
  expect(createGame({ seats })).toEqual(createGame({ seats }));
});

it.each(Array.from({length: 24}, (_, i) => i + 1))('offers exactly one legal expansion per seat, seed %i', seed => {
  const s = newGame([], { dynamic: true, deal: true, seed }, 4);
  expect(expansionFor(s)).toBeNull();
  s.round = 2;
  for (const me of s.players) {
    s.current = me.id;
    const offer = expansionFor(s)!;
    expect(offer).toBeTruthy();
    const action = { type: 'EXPAND' } as const;
    expect(seatMayAct(s, (me.id + 1) % 4, action)).toBe(false);
    const {state} = act(s, action);
    expect(state.props[offer.space].owner).toBe(me.id);
    expect(state.players[me.id].cash).toBe(me.cash - offer.price);
    expect(state.phase).toBe('preRoll');
    expect(applyAction(state, action).error).toBeTruthy();
  }
});

it('rejects an insolvent, late or jailed expansion', () => {
  for (const s of [edit(start(), s => {s.players[0].cash = 0}), edit(start(), s => {s.round = 5}), edit(start(), s => {s.players[0].inCourt = true})]) {
    expect(applyAction(s, {type: 'EXPAND'}).error).toBeTruthy();
  }
});

it('increases developed rents but leaves the ceiling binding', () => {
  const s = own(start(), 1, ...GROUPS.luxury.members);
  const i = GROUPS.luxury.members[0];
  s.props[i].level = 3;
  expect(rentFor(s,i,7)).toBeGreaterThan(rentFor({...s, dynamic:false},i,7));
  s.wheel = {event:'freeze',round:2,slot:3,group:null};
  expect(rentFor(s,i,7)).toBe(60);
});

it('pays once per round for two distinct customers and records the peak', () => {
  const ctx: Ctx = {s:start(), ev:[]};
  for (const round of [2,3]) {
    ctx.s.round = round;
    for (const id of [0,0,1,1]) charge(ctx,ctx.s.players[id],2,id ? 30 : 15,'Rent');
  }
  expect(ctx.ev.filter(e=>e.t==='pay' && e.reason==='Volume bonus')).toHaveLength(2);
  expect(ctx.s.players[2].stats.largestInvoice).toEqual({amount:30,round:2,reason:'Rent'});
});

it('settles the third round contract before scoring and excludes inactive firms', () => {
  const spaces = GROUP_IDS.slice(0,3).map(g => GROUPS[g].members[0]);
  const s = own(start(), 0,...spaces);
  for (const [i, prop] of Object.entries(s.props)) if (!spaces.includes(Number(i))) prop.owner = null;
  s.phase = 'postRoll';
  s.current = 2;
  s.maxRounds = s.round = 3;
  expect(contractProgress(s,0)).toBe(3);
  expect(contractProgress({...s,round:2},0)).toBeNull();
  expect(contractProgress({...s,dynamic:false},0)).toBeNull();
  const won = act(s,{type:'END_TURN'});
  expect(won.state.phase).toBe('gameOver');
  expect(won.state.players[0].cash).toBe(s.players[0].cash+60);
  s.props[spaces[0]].mortgaged = true;
  expect(contractProgress(s,0)).toBe(2);
  expect(act(s,{type:'END_TURN'}).state.players[0].cash).toBe(s.players[0].cash);
});

it('remembers who refused an offer, then forgives them', () => {
  const s = start();
  s.players[0].bot = 'ada';
  const offer = {from:0,to:1,give:{cash:30,spaces:[],legal:0},get:{cash:0,spaces:[],legal:0}};
  const pending = act(s,{type:'PROPOSE_TRADE',offer}).state;
  const r = act(pending,{type:'RESPOND_TRADE',accept:false}).state;
  const base = tradeThreshold(s,0,1,100);
  expect(tradeThreshold(r,0,1,100)).toBe(base+25);
  expect(tradeThreshold(r,0,2,100)).toBe(base);
  r.round += 3;
  expect(tradeThreshold(r,0,1,100)).toBe(base);
});
