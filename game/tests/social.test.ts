import { describe, it, expect } from 'vitest';
import { isPrankKind, PRANK_KINDS, REACTIONS } from '../src/net/protocol';
import {
  BotThrowLimiter,
  botAnswerDelay,
  botAnswers,
  botEmoteAnswer,
  BOT_ANSWER_DELAY_MS,
  checkIncomingPrank,
  cooldownReady,
  EMOTES,
  EMOTE_COOLDOWN_MS,
  flightSeconds,
  humanIsDeciding,
  isEmoteId,
  nearestToCentre,
  PRANK_COOLDOWN_MS,
  prankValid,
  rentGrudge,
  senderSeat,
} from '../src/store/socialRules';

const alive = (n: number, bots: number[] = []) => Array.from({ length: n }, (_, i) => ({ bankrupt: false, bot: bots.includes(i) ? 'ada' : null }));

describe('emotes', () => {
  it('keeps the original four reaction ids and their order', () => {
    expect(REACTIONS.slice(0, 4)).toEqual(['Nice move', 'Ouch', 'Hurry up', 'Good game']);
    expect(EMOTES.slice(0, 4).map((e) => e.clip)).toEqual(['clap', 'ouch', 'hurry', 'bow']);
  });
  it('has a label and a clip for every reaction id', () => {
    expect(EMOTES).toHaveLength(REACTIONS.length);
    EMOTES.forEach((e, i) => {
      expect(e.id).toBe(i);
      expect(e.label).toBe(REACTIONS[i]);
    });
  });
  it('accepts only whole ids in range (not "length" or 1.5)', () => {
    expect(isEmoteId(0)).toBe(true);
    expect(isEmoteId(REACTIONS.length - 1)).toBe(true);
    for (const bad of [-1, REACTIONS.length, 1.5, 'length', '1', null, undefined, NaN]) expect(isEmoteId(bad)).toBe(false);
  });
});

describe('cooldowns (fake clock)', () => {
  it('lets the first one through, then waits out the cooldown', () => {
    expect(cooldownReady(undefined, 0, EMOTE_COOLDOWN_MS)).toBe(true);
    expect(cooldownReady(1000, 1000 + EMOTE_COOLDOWN_MS - 1, EMOTE_COOLDOWN_MS)).toBe(false);
    expect(cooldownReady(1000, 1000 + EMOTE_COOLDOWN_MS, EMOTE_COOLDOWN_MS)).toBe(true);
  });
  it('uses 1.2 s for emotes and 6 s for pranks', () => {
    expect(EMOTE_COOLDOWN_MS).toBe(1200);
    expect(PRANK_COOLDOWN_MS).toBe(6000);
  });
});

describe('prank validation', () => {
  const players = alive(4);
  it('knows the five throws', () => {
    expect([...PRANK_KINDS]).toEqual(['tomato', 'plane', 'cork', 'chips', 'rose']);
    expect(isPrankKind('tomato')).toBe(true);
    expect(isPrankKind('grenade')).toBe(false);
    expect(isPrankKind(3)).toBe(false);
  });
  it('needs a known kind and a living other player', () => {
    expect(prankValid(players, 'tomato', 0, 2)).toBe(true);
    expect(prankValid(players, 'bomb', 0, 2)).toBe(false);
    expect(prankValid(players, 'tomato', 1, 1)).toBe(false);
    expect(prankValid(players, 'tomato', 0, 4)).toBe(false);
    expect(prankValid(players, 'tomato', 0, -1)).toBe(false);
    expect(prankValid(players, 'tomato', 0, 1.5)).toBe(false);
    expect(prankValid(players, 'tomato', 0, '2')).toBe(false);
    const out = alive(4);
    out[2].bankrupt = true;
    expect(prankValid(out, 'tomato', 0, 2)).toBe(false);
    expect(prankValid(out, 'tomato', 2, 0)).toBe(false);
  });
});

describe('what the host and guests accept', () => {
  const players = alive(4);
  it('takes the sender from the connection, never from the message', () => {
    const last = new Map<number, number>();
    // A guest in seat 1 claims to be seat 3: the host looks the seat up from the peer, so `from` is 1.
    const claimed = { kind: 'cork', from: 3, to: 0 };
    const out = checkIncomingPrank(players, 1, claimed.kind, claimed.to, last, 10_000);
    expect(out).toEqual({ kind: 'cork', from: 1, to: 0 });
    expect(last.has(3)).toBe(false);
  });
  it('drops a message from a connection that has no seat', () => {
    expect(checkIncomingPrank(players, undefined, 'cork', 0, new Map(), 0)).toBeNull();
  });
  it('drops unknown kinds, dead or self targets', () => {
    const last = new Map<number, number>();
    expect(checkIncomingPrank(players, 1, 'bomb', 0, last, 0)).toBeNull();
    expect(checkIncomingPrank(players, 1, 'tomato', 1, last, 0)).toBeNull();
    const dead = alive(4);
    dead[0].bankrupt = true;
    expect(checkIncomingPrank(dead, 1, 'tomato', 0, last, 0)).toBeNull();
    expect(last.size).toBe(0);
  });
  it('enforces the per-sender cooldown, but only for that sender', () => {
    const last = new Map<number, number>();
    expect(checkIncomingPrank(players, 1, 'rose', 0, last, 0)).not.toBeNull();
    expect(checkIncomingPrank(players, 1, 'rose', 2, last, 3000)).toBeNull();
    expect(checkIncomingPrank(players, 2, 'rose', 0, last, 3000)).not.toBeNull();
    // A little network jitter is forgiven.
    expect(checkIncomingPrank(players, 1, 'rose', 2, last, PRANK_COOLDOWN_MS - 400)).not.toBeNull();
  });
});

describe('who sends', () => {
  it('uses the camera seat, else the human whose turn it is, else the first human', () => {
    const ps = alive(4, [1, 3]);
    expect(senderSeat(2, 0, ps)).toBe(2);
    expect(senderSeat(-1, 2, ps)).toBe(2);
    expect(senderSeat(-1, 1, ps)).toBe(0);
    const none = alive(2, [0, 1]);
    expect(senderSeat(-1, 0, none)).toBeNull();
  });
  it('preselects the rival nearest the middle of the view', () => {
    expect(nearestToCentre([{ seat: 1, angle: 1.4 }, { seat: 2, angle: -0.2 }, { seat: 3, angle: -1.5 }])).toBe(2);
    expect(nearestToCentre([{ seat: 1, angle: Math.PI * 2 - 0.1 }, { seat: 2, angle: 0.5 }])).toBe(1);
    expect(nearestToCentre([])).toBeNull();
  });
});

describe('bots join in sparingly', () => {
  it('answers about 45% of the time, after 0.8 to 1.6 s', () => {
    expect(botAnswers(0.44)).toBe(true);
    expect(botAnswers(0.45)).toBe(false);
    expect(botAnswerDelay(0)).toBe(BOT_ANSWER_DELAY_MS[0]);
    expect(botAnswerDelay(1)).toBe(BOT_ANSWER_DELAY_MS[1]);
    let yes = 0;
    for (let k = 0; k < 1000; k++) if (botAnswers(k / 1000)) yes++;
    expect(yes).toBe(450);
  });
  it('answers with a real emote for everything it is sent', () => {
    for (let id = 0; id < REACTIONS.length; id++) for (const roll of [0, 0.5, 0.99]) expect(isEmoteId(botEmoteAnswer({ emote: id }, roll))).toBe(true);
    for (const kind of PRANK_KINDS) for (const roll of [0, 0.5, 0.99]) expect(isEmoteId(botEmoteAnswer({ prank: kind }, roll))).toBe(true);
  });
  it('throws at most once per 90 seconds in the whole game', () => {
    const lim = new BotThrowLimiter();
    expect(lim.take(1000)).toBe(true);
    expect(lim.take(1000 + 89_999)).toBe(false);
    expect(lim.canThrow(1000 + 89_999)).toBe(false);
    expect(lim.take(1000 + 90_000)).toBe(true);
    lim.reset();
    expect(lim.take(1000 + 90_001)).toBe(true);
  });
  it('holds a grudge only against the owner of a big rent paid by a bot', () => {
    const ps = alive(3, [1]);
    const rent = (amount: number, from: unknown = 1, to: unknown = 0, reason = 'Rent at Ember Oil') => ({ from, to, amount, reason });
    expect(rentGrudge(rent(151), ps)).toEqual({ bot: 1, owner: 0 });
    expect(rentGrudge(rent(150), ps)).toBeNull();
    expect(rentGrudge(rent(400, 0, 1), ps)).toBeNull(); // a human paid the bot
    expect(rentGrudge(rent(400, 1, 'fund'), ps)).toBeNull();
    expect(rentGrudge(rent(400, 1, 0, 'Sales tax'), ps)).toBeNull();
    const out = alive(3, [1]);
    out[0].bankrupt = true;
    expect(rentGrudge(rent(400), out)).toBeNull();
  });
  it('stays quiet while a person is deciding', () => {
    expect(humanIsDeciding(null, false)).toBe(false);
    expect(humanIsDeciding('log', false)).toBe(false);
    expect(humanIsDeciding('trade', false)).toBe(true);
    expect(humanIsDeciding(null, true)).toBe(true);
  });
});

describe('the throw', () => {
  it('flies for 0.65 to 0.8 seconds', () => {
    expect(flightSeconds(0)).toBeCloseTo(0.65);
    expect(flightSeconds(0.999)).toBeLessThanOrEqual(0.8);
    expect(flightSeconds(5)).toBeCloseTo(0.8);
  });
});
