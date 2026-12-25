import { create } from 'zustand';
import { botAction } from '../engine/ai';
import { BOARD_SIZE, GROUPS, OWNABLE } from '../engine/board';
import { CONCEPTS } from '../engine/concepts';
import { rematchConfig } from '../engine/rematch';
import { openingEvents } from '../engine/deal';
import { applyAction, createGame } from '../engine/engine';
import { insightFor } from '../engine/insights';
import { STANDOFFS } from '../engine/standoffs';
import type { Action, GameConfig, GameEvent, GameState } from '../engine/types';
import { eventDuration, paceOf, RUSH, UNBROKEN } from './director';
import { clearSave, loadGame, loadJSON, saveGame, saveJSON, SETTINGS_KEY } from './persist';

export type Quality = 'insane' | 'ultra' | 'high' | 'medium' | 'low';
export type Screen = 'title' | 'meet' | 'setup' | 'online' | 'wardrobe' | 'game';
export type Panel = 'codex' | 'settings' | 'trade' | 'manage' | 'log' | 'help';

export interface Settings {
  speed: number;
  quality: Quality;
  autoQuality: boolean;
  flatBoard: boolean;
  sound: boolean;
  music: boolean;
  ambience: boolean;
  volumes: { master: number; effects: number; music: number; ambience: number };
  tips: boolean;
  reduceMotion: boolean;
  /** First person from your chair, or standing over the table. */
  view: 'fpv' | 'top';
  /** Desktop: your head follows the mouse, as in a seated first-person game. */
  mouseLook: boolean;
  /** First-game coach: a short tip the first time each thing happens. */
  coach: boolean;
  /** Table pranks: throwing things at each other. Off means you neither send nor see them. */
  pranks: boolean;
}

export interface Toast {
  id: number;
  kind: 'concept' | 'insight' | 'news' | 'error';
  title: string;
  text: string;
  concept?: string;
  color?: string;
  born: number;
  ttl: number;
}

export interface Visual {
  pos: number[];
  cash: number[];
  fund: number;
  owner: (number | null)[];
  level: number[];
  mortgaged: boolean[];
  dice: [number, number] | null;
}

export interface Playing {
  event: GameEvent;
  start: number;
  dur: number;
  id: number;
}

/** Network plumbing, filled in by the online module when a room is open. */
export const netHooks: {
  route: ((a: Action) => boolean) | null;
  afterApply: ((game: GameState, events: GameEvent[]) => void) | null;
  runsBots: () => boolean;
  onQuit: (() => void) | null;
} = { route: null, afterApply: null, runsBots: () => true, onQuit: null };

/** The 3D table, when there is one: cards are dealt once everybody has sat down, or after a few seconds without them. */
export const stageHooks: { seated: () => boolean } = { seated: () => true };
const SEATING_MS = 8000;

type Listener = (e: GameEvent, when: 'start' | 'end') => void;
const listeners = new Set<Listener>();

/** Audio and effects subscribe here instead of polling the store. */
export function onGameEvent(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const prefersReducedMotion = () => {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const isSmallDevice = () => {
  try {
    return typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760);
  } catch {
    return false;
  }
};

/** A first guess from the graphics card's name; the picture then adjusts itself while you play (Stage.tsx). */
export function qualityFor(card: string, small: boolean, cores: number): Quality {
  const weak = /swiftshader|llvmpipe|software|basic render|videocore|mali-(4|t|g[35])|adreno \(tm\) [1-5]|powervr|hd graphics|gma/i.test(card);
  if (weak || (small && !/apple|adreno \(tm\) [78]|xclipse|immortalis/i.test(card))) return 'low';
  const strong = /rtx|gtx 1[06]|radeon (rx|pro)|apple m\d|\barc\b/i.test(card);
  return strong ? 'high' : small || cores < 6 || /intel|vega|radeon\(tm\) graphics|iris|adreno|apple/i.test(card) ? 'medium' : 'high';
}

function startQuality(): Quality {
  if (typeof document === 'undefined') return 'high';
  if ('marketPowerDesktop' in window) return 'insane';
  let card = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    card = String((gl && (info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))) ?? '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* no graphics here: the flat board does not care */
  }
  return qualityFor(card, isSmallDevice(), navigator.hardwareConcurrency || 4);
}

const DEFAULT_SETTINGS: Settings = {
  speed: 1,
  quality: startQuality(),
  autoQuality: true,
  flatBoard: false,
  sound: true,
  music: false,
  ambience: true,
  volumes: { master: 0.8, effects: 0.9, music: 0.45, ambience: 0.5 },
  tips: true,
  reduceMotion: prefersReducedMotion(),
  view: 'fpv',
  mouseLook: typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches,
  coach: true,
  pranks: true,
};

export function visualFrom(g: GameState): Visual {
  const owner: (number | null)[] = Array(BOARD_SIZE).fill(null);
  const level: number[] = Array(BOARD_SIZE).fill(0);
  const mortgaged: boolean[] = Array(BOARD_SIZE).fill(false);
  for (const i of OWNABLE) {
    owner[i] = g.props[i].owner;
    level[i] = g.props[i].level;
    mortgaged[i] = g.props[i].mortgaged;
  }
  return {
    pos: g.players.map((p) => p.pos),
    cash: g.players.map((p) => p.cash),
    fund: g.fund,
    owner,
    level,
    mortgaged,
    dice: g.lastRoll,
  };
}

const emptyVisual: Visual = { pos: [], cash: [], fund: 0, owner: [], level: [], mortgaged: [], dice: null };

/** Who must act next: bots bid before humans in a sealed-bid auction (order does not matter). In a standoff people choose first, so that computers can weigh what they said, never what they chose. */
export function actorOf(g: GameState): number {
  const p = g.pending;
  if (p?.kind === 'auction') {
    const waiting = p.bidders.filter((b) => p.bids[b] === undefined);
    return waiting.find((b) => g.players[b].bot) ?? waiting[0] ?? g.current;
  }
  if (p?.kind === 'trade') return p.offer.to;
  if (p?.kind === 'standoff') {
    const waiting = p.seats.filter((x) => p.picks[x] === undefined);
    return waiting.find((x) => !g.players[x].bot) ?? waiting[0] ?? g.current;
  }
  return g.current;
}

/** Every person at the table is bankrupt and only computers play on. */
export const everybodyOut = (g: GameState): boolean => g.phase !== 'gameOver' && g.players.some((p) => !p.bot) && g.players.every((p) => p.bot || p.bankrupt);

export interface GameStore {
  screen: Screen;
  game: GameState | null;
  queue: GameEvent[];
  playing: Playing | null;
  visual: Visual;
  toasts: Toast[];
  settings: Settings;
  lastError: string | null;
  selected: number | null;
  panel: Panel | null;
  codexFocus: string | null;
  botAt: number | null;
  now: number;
  /** When the players came to the table (on the `now` clock), or null once play has begun. */
  openedAt: number | null;
  seq: number;
  /** Somebody is hurrying the rivals' turns along; ends by itself when a person has to act. */
  rush: boolean;
  setRush(on: boolean): void;
  newGame(cfg: GameConfig): void;
  /** Another game with the same people and rules. */
  rematch(): void;
  /** Sits down at a game that is just starting: shows the opening deal first. */
  open(game: GameState): void;
  restore(game: GameState): void;
  continueSaved(): boolean;
  quit(): void;
  goto(screen: Screen): void;
  dispatch(a: Action): string | null;
  /** Nobody is left to decide anything: play the computers' last turns in one go and go straight to the winner. */
  finish(): void;
  tick(now: number): void;
  select(space: number | null): void;
  openPanel(panel: Panel | null, focus?: string): void;
  toast(t: Omit<Toast, 'id' | 'born'>): void;
  dismissToast(id: number): void;
  updateSettings(patch: Partial<Settings>): void;
}

let synced: GameState | undefined;
/** The idea behind the standoff that has just ended: its result says it already. */
let taught = '';

const botDelay = (a: Action | null, speed: number) => {
  const base = a?.type === 'BID' ? 80 : a?.type === 'ACK_CARD' ? 950 : a?.type === 'RESPOND_TRADE' ? 480 : 185;
  return base / Math.max(0.25, speed);
};

export const useGame = create<GameStore>()((set, get) => ({
  screen: 'title',
  game: null,
  queue: [],
  playing: null,
  visual: emptyVisual,
  toasts: [],
  settings: loadJSON(SETTINGS_KEY, DEFAULT_SETTINGS),
  lastError: null,
  selected: null,
  panel: null,
  codexFocus: null,
  botAt: null,
  now: 0,
  openedAt: null,
  seq: 0,
  rush: false,

  setRush(on) {
    const st = get();
    if (on === st.rush) return;
    const play = st.playing;
    set({ rush: on });
    if (!play || UNBROKEN.has(play.event.t)) return;
    // Keep the place in the event now playing, and play the rest of it at the new pace.
    const dur = eventDuration(play.event, paceOf(get(), play.event));
    const done = Math.min(1, (st.now - play.start) / (play.dur * 1000));
    set({ playing: { ...play, dur, start: st.now - done * dur * 1000 } });
  },

  newGame(cfg) {
    const game = createGame({ ...cfg, seed: cfg.seed ?? Math.floor(Math.random() * 2 ** 31), tips: cfg.tips ?? get().settings.tips });
    get().open(game);
    saveGame(game);
  },

  rematch() {
    const g = get().game;
    if (g) get().newGame(rematchConfig(g));
  },

  open(game) {
    const queue = openingEvents(game);
    const visual = visualFrom(game);
    // Firms still to be dealt have no owner yet.
    for (const e of queue) if (e.t === 'deal') visual.owner[e.space] = null;
    set({ game, screen: 'game', queue, playing: null, visual, toasts: [], lastError: null, selected: null, panel: null, botAt: null, rush: false, openedAt: get().now });
  },

  restore(game) {
    set({ game, screen: 'game', queue: [], playing: null, visual: visualFrom(game), toasts: [], lastError: null, botAt: null, rush: false });
  },

  continueSaved() {
    const g = loadGame();
    if (!g || g.phase === 'gameOver') return false;
    get().restore(g);
    return true;
  },

  quit() {
    netHooks.onQuit?.();
    set({ screen: 'title', game: null, queue: [], playing: null, visual: emptyVisual, toasts: [], panel: null, selected: null, botAt: null, lastError: null, rush: false });
  },

  goto(screen) {
    set({ screen, panel: null });
  },

  dispatch(a) {
    const g = get().game;
    if (!g) return 'No game in progress.';
    if (netHooks.route?.(a)) return null; // a guest: the host applies it and sends back the new state
    const r = applyAction(g, a);
    if (r.error) {
      set({ lastError: r.error });
      get().toast({ kind: 'error', title: 'Not allowed', text: r.error, ttl: 3500 });
      return r.error;
    }
    set((st) => ({ game: r.state, queue: [...st.queue, ...r.events], lastError: null }));
    netHooks.afterApply?.(r.state, r.events);
    if (r.state.phase === 'gameOver') clearSave();
    else saveGame(r.state);
    return null;
  },

  finish() {
    const table = get().game;
    if (!table || !everybodyOut(table) || !netHooks.runsBots()) return;
    let g: GameState = table;
    let last: GameEvent[] = [];
    for (let k = 0; g.phase !== 'gameOver'; k++) {
      const next = botAction(g, actorOf(g));
      const r = next && k < 25000 ? applyAction(g, next) : null;
      if (!r || r.error) return; // the table stays as it is and they play on at their own pace
      g = r.state;
      last = r.events;
    }
    set({ game: g, queue: last.filter((e) => e.t === 'gameOver'), playing: null, visual: visualFrom(g), botAt: null, selected: null, rush: false });
    clearSave();
  },

  tick(now) {
    set({ now });
    // Expire toasts.
    const toasts = get().toasts;
    if (toasts.some((t) => now - t.born > t.ttl)) set({ toasts: toasts.filter((t) => now - t.born <= t.ttl) });

    // Advance the event director; zero-length events run back to back in one tick.
    for (let guard = 0; guard < 200; guard++) {
      const st = get();
      if (st.playing) {
        if (now - st.playing.start < st.playing.dur * 1000) return;
        finishEvent(st.playing.event);
        set({ playing: null });
        continue;
      }
      if (!st.queue.length) break;
      const [e, ...rest] = st.queue;
      if (e.t === 'deal' && st.openedAt !== null && now - st.openedAt < SEATING_MS && !stageHooks.seated()) return;
      const dur = eventDuration(e, paceOf(st, e));
      set({ queue: rest, seq: st.seq + 1, openedAt: null });
      beginEvent(e, now);
      if (dur > 0) {
        set({ playing: { event: e, start: now, dur, id: get().seq } });
        return;
      }
      finishEvent(e);
    }

    // Idle: line the visuals up with the rules state, then let a bot think.
    const st = get();
    const g = st.game;
    if (!g || st.screen !== 'game') return;
    if (st.queue.length || st.playing) return;
    if (synced !== g) {
      synced = g;
      const v = visualFrom(g);
      if (JSON.stringify(v) !== JSON.stringify(st.visual)) set({ visual: v });
    }
    if (g.phase === 'gameOver' || !netHooks.runsBots()) return;
    const who = actorOf(g);
    if (!g.players[who]?.bot) {
      if (st.rush) set({ rush: false });
      if (st.botAt !== null) set({ botAt: null });
      return;
    }
    if (st.botAt !== null && now < st.botAt) return;
    const next = botAction(g, who);
    if (st.botAt === null) {
      set({ botAt: now + botDelay(next, st.settings.speed * (st.rush ? RUSH : 1)) });
      return;
    }
    set({ botAt: null });
    if (!next) {
      set({ lastError: `${g.players[who].name} has no move in ${g.phase}.` });
      return;
    }
    get().dispatch(next);
  },

  select(space) {
    set({ selected: space });
  },

  openPanel(panel, focus) {
    set({ panel, codexFocus: focus ?? null });
  },

  toast(t) {
    const st = get();
    if (st.toasts.some((x) => x.text === t.text)) return;
    const id = st.seq + 1;
    set({ seq: id, toasts: [...st.toasts.slice(-4), { ...t, id, born: st.now }] });
  },

  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },

  updateSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    saveJSON(SETTINGS_KEY, settings);
  },
}));

function beginEvent(e: GameEvent, now: number) {
  const st = useGame.getState();
  const v = st.visual;
  switch (e.t) {
    case 'dice':
      useGame.setState({ visual: { ...v, dice: e.d } });
      break;
    case 'buy':
    case 'deal':
      useGame.setState({ visual: { ...v, owner: replace(v.owner, e.space, e.player) } });
      break;
    case 'auction':
      if (e.winner !== null) useGame.setState({ visual: { ...v, owner: replace(v.owner, e.space, e.winner) } });
      break;
    case 'build':
    case 'sell':
      useGame.setState({ visual: { ...v, level: replace(v.level, e.space, e.level) } });
      break;
    case 'mortgage':
      useGame.setState({ visual: { ...v, mortgaged: replace(v.mortgaged, e.space, e.mortgaged) } });
      break;
    case 'trade': {
      const g = st.game;
      if (g) st.toast({ kind: 'news', title: e.accepted ? 'Trade agreed' : 'Trade declined', text: `${g.players[e.offer.to].name} ${e.accepted ? 'accepted' : 'turned down'} ${g.players[e.offer.from].name}’s offer.`, color: g.players[e.offer.from].color, ttl: 4500 });
    }
      if (e.accepted) {
        const owner = [...v.owner];
        for (const i of e.offer.give.spaces) owner[i] = e.offer.to;
        for (const i of e.offer.get.spaces) owner[i] = e.offer.from;
        useGame.setState({ visual: { ...v, owner } });
      }
      break;
    case 'concept': {
      const c = CONCEPTS[e.id];
      if (c && e.id !== taught) st.toast({ kind: 'concept', title: `Concept unlocked: ${c.title}`, text: c.inGame, concept: e.id, ttl: 7000 });
      break;
    }
    case 'insight':
      st.toast({ kind: 'insight', title: 'Economics', text: e.text, concept: e.concept, ttl: 6500 });
      break;
    case 'effect':
      st.toast({ kind: 'news', title: 'Market news', text: e.text, ttl: 5000 });
      break;
    case 'bounty': {
      const g = st.game;
      if (!g) break;
      const leader = g.players[e.player].name;
      const text = e.claimedBy === null ? `$${e.amount} for the first rival who collects rent from ${leader}.` : `${g.players[e.claimedBy].name} collected rent from ${leader} and wins $${e.amount}.`;
      st.toast({ kind: 'news', title: e.claimedBy !== null ? 'Bounty claimed' : e.grown ? `The bounty on ${leader} grows` : `Bounty on ${leader}`, text, color: g.players[e.claimedBy ?? e.player].color, ttl: 5500 });
      break;
    }
    case 'monopoly': {
      const g = GROUPS[e.group];
      const name = st.game?.players[e.player]?.name ?? '';
      st.toast({ kind: 'news', title: `${name} has a monopoly`, text: `${g.name} is now one firm's market.`, color: g.color, ttl: 5000 });
      break;
    }
    default:
      break;
  }
  // Simple rules keep the screen calm: only new-concept cards, no running commentary.
  if (st.settings.tips && st.game && !st.game.simple) {
    const text = insightFor(e, st.game);
    if (text) st.toast({ kind: 'insight', title: 'Economics', text, ttl: 7000 });
  }
  for (const fn of listeners) fn(e, 'start');
  void now;
}

function finishEvent(e: GameEvent) {
  const v = useGame.getState().visual;
  switch (e.t) {
    case 'move':
      useGame.setState({ visual: { ...v, pos: replace(v.pos, e.player, e.path[e.path.length - 1]) } });
      break;
    case 'pay': {
      const cash = [...v.cash];
      let fund = v.fund;
      if (typeof e.from === 'number') cash[e.from] -= e.amount;
      else if (e.from === 'fund') fund -= e.amount;
      if (typeof e.to === 'number') cash[e.to] += e.amount;
      else if (e.to === 'fund') fund += e.amount;
      useGame.setState({ visual: { ...v, cash, fund } });
      break;
    }
    case 'payday':
      useGame.setState({ visual: { ...v, cash: replace(v.cash, e.player, v.cash[e.player] + e.net) } });
      break;
    case 'reveal':
      taught = STANDOFFS[e.id].concept;
      break;
    case 'turn':
      taught = '';
      break;
    default:
      break;
  }
  for (const fn of listeners) fn(e, 'end');
}

function replace<T>(arr: T[], i: number, value: T): T[] {
  const out = arr.slice();
  out[i] = value;
  return out;
}

/** True while the director is replaying events: decisions wait until it is idle. */
export const isBusy = (st: Pick<GameStore, 'playing' | 'queue'>) => !!st.playing || st.queue.length > 0;
