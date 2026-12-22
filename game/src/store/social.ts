import { create } from 'zustand';
import type { GameEvent } from '../engine/types';
import type { PrankKind } from '../net/protocol';
import { actorOf, netHooks, onGameEvent, useGame } from './gameStore';
import {
  botAnswerDelay,
  botAnswers,
  botEmoteAnswer,
  BotThrowLimiter,
  botGrudgeKind,
  BOT_GRUDGE_CHANCE,
  checkIncomingPrank,
  cooldownReady,
  EMOTE_COOLDOWN_MS,
  humanIsDeciding,
  isEmoteId,
  PRANK_COOLDOWN_MS,
  prankValid,
  rentGrudge,
  senderSeat,
} from './socialRules';

// Emotes and table pranks. Purely cosmetic: nothing here touches the game state or the turn order.
// The network, the camera and the on-screen emote bubbles plug in through `socialNet`.

export interface LivePrank {
  key: number;
  kind: PrankKind;
  from: number;
  to: number;
  /** performance.now() when it appeared on this screen. */
  at: number;
  /** A random number in [0, 1) that shapes the flight a little. */
  seed: number;
}

/** Hooks filled in by the online module and the 3D view (so this file stays free of both). */
export const socialNet: {
  /** Show an emote on this screen and, in online games, send it to the table. */
  emote: (seat: number, id: number) => void;
  /** Send a prank to the table (online games only; the sender already shows it). */
  prank: (from: number, kind: PrankKind, to: number) => void;
  /** The seat this device plays online, or null in a local game. */
  onlineSeat: () => number | null;
  /** The seat the camera sits in. */
  viewSeat: () => number;
} = { emote: () => undefined, prank: () => undefined, onlineSeat: () => null, viewSeat: () => -1 };

interface SocialStore {
  pranks: LivePrank[];
  /** Send an emote from this device's seat. False when it is on cooldown or not possible. */
  emote(id: number): boolean;
  /** Throw something at `to` from this device's seat. False when off, on cooldown or invalid. */
  prank(kind: PrankKind, to: number): boolean;
  /** A prank from the table: check it, and show it unless pranks are off. True when it was valid (relay it on). */
  receivePrank(from: number, kind: unknown, to: unknown): boolean;
  finishPrank(key: number): void;
  clear(): void;
}

const lastEmote = new Map<number, number>();
const lastPrank = new Map<number, number>();
const lastBotAnswer = new Map<number, number>();
const botLimiter = new BotThrowLimiter();
const timers = new Set<number>();
let prankKey = 0;
const now = () => performance.now();

function later(ms: number, fn: () => void) {
  const id = window.setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
}

/** Pranks are shown unless the player switched them off. */
const pranksOn = () => useGame.getState().settings.pranks !== false;

function show(p: Omit<LivePrank, 'key' | 'at' | 'seed'>) {
  if (!pranksOn()) return;
  const live: LivePrank = { ...p, key: ++prankKey, at: now(), seed: Math.random() };
  useSocial.setState((s) => ({ pranks: [...s.pranks.slice(-8), live] }));
}

/** The seat this device sends from, or null. */
export function mySocialSeat(): number | null {
  const g = useGame.getState().game;
  if (!g) return null;
  const online = socialNet.onlineSeat();
  if (online !== null) return g.players[online] && !g.players[online].bankrupt ? online : null;
  return senderSeat(socialNet.viewSeat(), g.current, g.players);
}

/** Bots stay quiet while the game waits on a person. */
function humanDeciding(): boolean {
  const st = useGame.getState();
  const g = st.game;
  if (!g) return true;
  const pendingHuman = !!g.pending && !g.players[actorOf(g)]?.bot;
  return humanIsDeciding(st.panel, pendingHuman);
}

const botsHere = () => netHooks.runsBots();

function livingBots(except: number): number[] {
  const g = useGame.getState().game;
  if (!g) return [];
  return g.players.filter((p) => p.bot && !p.bankrupt && p.id !== except).map((p) => p.id);
}

/** A bot answers with a fitting emote, about 45% of the time, after a short pause. */
function botMayAnswer(bot: number, to: { emote: number } | { prank: PrankKind }) {
  if (!botsHere() || !botAnswers(Math.random())) return;
  later(botAnswerDelay(Math.random()), () => {
    const g = useGame.getState().game;
    if (!g || g.phase === 'gameOver' || g.players[bot]?.bankrupt || humanDeciding()) return;
    const t = now();
    if (!cooldownReady(lastBotAnswer.get(bot), t, 3000)) return;
    lastBotAnswer.set(bot, t);
    socialNet.emote(bot, botEmoteAnswer(to, Math.random()));
  });
}

/** Someone at the table emoted: one of the bots may answer (the host calls this for guests' emotes too). */
export function botsMayAnswerEmote(from: number, id: number) {
  const bots = livingBots(from);
  if (bots.length) botMayAnswer(bots[Math.floor(Math.random() * bots.length)], { emote: id });
}

export const useSocial = create<SocialStore>()((set) => ({
  pranks: [],

  emote(id) {
    const g = useGame.getState().game;
    if (!g || useGame.getState().screen !== 'game' || !isEmoteId(id)) return false;
    const seat = mySocialSeat();
    if (seat === null) return false;
    const t = now();
    if (!cooldownReady(lastEmote.get(seat), t, EMOTE_COOLDOWN_MS)) return false;
    lastEmote.set(seat, t);
    socialNet.emote(seat, id);
    botsMayAnswerEmote(seat, id);
    return true;
  },

  prank(kind, to) {
    const st = useGame.getState();
    const g = st.game;
    if (!g || st.screen !== 'game' || !pranksOn()) return false;
    const from = mySocialSeat();
    if (from === null || !prankValid(g.players, kind, from, to)) return false;
    const t = now();
    if (!cooldownReady(lastPrank.get(from), t, PRANK_COOLDOWN_MS)) return false;
    lastPrank.set(from, t);
    show({ kind, from, to });
    socialNet.prank(from, kind, to);
    if (g.players[to].bot) botMayAnswer(to, { prank: kind });
    return true;
  },

  receivePrank(from, kind, to) {
    const g = useGame.getState().game;
    if (!g) return false;
    const ok = checkIncomingPrank(g.players, from, kind, to, lastPrank, now());
    if (!ok) return false;
    show(ok);
    // The host's bots answer for pranks thrown by remote players too.
    if (g.players[ok.to].bot) botMayAnswer(ok.to, { prank: ok.kind });
    return true;
  },

  finishPrank(key) {
    set((s) => (s.pranks.some((p) => p.key === key) ? { pranks: s.pranks.filter((p) => p.key !== key) } : s));
  },

  clear() {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    lastEmote.clear();
    lastPrank.clear();
    lastBotAnswer.clear();
    botLimiter.reset();
    set({ pranks: [] });
  },
}));

/** A bot who was just charged a big rent may throw something at the owner (one bot throw per 90 s). */
function maybeGrudge(e: GameEvent) {
  if (e.t !== 'pay' || !botsHere() || !pranksOn()) return;
  const g = useGame.getState().game;
  if (!g) return;
  const grudge = rentGrudge(e, g.players);
  if (!grudge || !botLimiter.canThrow(now()) || Math.random() > BOT_GRUDGE_CHANCE) return;
  const kind = botGrudgeKind(Math.random());
  later(1000 + Math.random() * 1000, () => {
    const game = useGame.getState().game;
    if (!game || game.phase === 'gameOver' || humanDeciding() || !prankValid(game.players, kind, grudge.bot, grudge.owner)) return;
    if (!botLimiter.take(now())) return;
    show({ kind, from: grudge.bot, to: grudge.owner });
    socialNet.prank(grudge.bot, kind, grudge.owner);
  });
}

onGameEvent((e, when) => {
  if (when === 'start') maybeGrudge(e);
});

// A new game (or leaving to the menu) starts clean.
useGame.subscribe((s, prev) => {
  if (s.screen !== prev.screen || s.game?.seed !== prev.game?.seed) useSocial.getState().clear();
});
