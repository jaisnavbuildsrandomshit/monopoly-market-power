import { create } from 'zustand';
import type { GameState, PersonalityId, SeatConfig, TokenKind } from '../engine/types';
import { netHooks, useGame } from '../store/gameStore';
import { BIOS } from '../cosmetics/bios';
import { PLAYER_COLORS } from '../cosmetics/seats';
import { claimToken, dressSeat, TOKEN_ORDER } from '../cosmetics/lobby';
import { botLook, useProfile } from '../cosmetics/profile';
import type { Look } from '../cosmetics/types';
import { TOKEN_KINDS } from '../engine/tokens';
import { GuestNet, HostNet } from './net';
import { remoteGaze, type Gaze } from '../three/characters/gaze';
import { botsMayAnswerEmote, socialNet, useSocial } from '../store/social';
import { COOLDOWN_SLACK_MS, cooldownReady, EMOTE_COOLDOWN_MS, isEmoteId } from '../store/socialRules';
import { seatMayAct, type LobbySeat, type NetMsg, type PrankKind } from './protocol';

export type Role = 'local' | 'host' | 'guest';
export type Status = 'idle' | 'connecting' | 'lobby' | 'playing' | 'closed' | 'error';

interface OnlineStore {
  role: Role;
  status: Status;
  code: string | null;
  seats: LobbySeat[];
  mySeat: number | null;
  error: string | null;
  /** Reactions on screen right now, newest last. */
  reactions: { key: number; seat: number; id: number; at: number }[];
  host(name: string): Promise<void>;
  /** Share where this player is looking (online games only; the caller throttles). */
  gaze(g: Gaze): void;
  join(code: string, name: string): Promise<void>;
  /** Change this player's token and look in the lobby (the host updates its own seat; a guest asks the host). */
  dress(token: TokenKind, look: Look): void;
  setSeat(k: number, patch: Partial<LobbySeat>): void;
  start(maxRounds: number | null): void;
  leave(): void;
}

let hostNet: HostNet | null = null;
let guestNet: GuestNet | null = null;
/** In-game seat index → guest peer id (host side). */
const seatPeer = new Map<number, string>();

const seatDefaults = (k: number) => ({ color: PLAYER_COLORS[k], token: TOKEN_KINDS[k] });

/** The host's own token first (from their profile), then the rest in order for the other seats. */
function hostSeatTokens(): TokenKind[] {
  const mine = useProfile.getState().favourite;
  return [mine, ...TOKEN_ORDER.filter((t) => t !== mine)];
}

let reactionKey = 0;
/** Host: when each seat last sent a reaction, so a guest cannot flood the table. */
const lastReactAt = new Map<number, number>();

/** Put a reaction on this screen for a few seconds. */
function showReaction(seat: number, id: number) {
  const now = performance.now();
  const keep = useOnline.getState().reactions.filter((r) => now - r.at < 3500 && r.seat !== seat);
  useOnline.setState({ reactions: [...keep, { key: ++reactionKey, seat, id, at: now }] });
}

const finite = (n: number) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 4;

/** Host: pass a gaze on to every guest except the one it came from. */
function relayGaze(seat: number, g: Gaze, from: string | null) {
  for (const peer of seatPeer.values()) if (peer !== from) hostNet?.send(peer, { t: 'gaze', seat, yaw: g.yaw, pitch: g.pitch });
}

/** Host: pass a reaction on to every guest except the one who sent it. */
function relayReaction(seat: number, id: number, from: string | null) {
  for (const peer of seatPeer.values()) if (peer !== from) hostNet?.send(peer, { t: 'react', seat, id });
}

/** Host: pass a prank on to every guest except the one who sent it. */
function relayPrank(from: number, kind: PrankKind, to: number, except: string | null) {
  for (const peer of seatPeer.values()) if (peer !== except) hostNet?.send(peer, { t: 'prank', kind, from, to });
}

/** Show a reaction on this screen and, in an online game, send it to the table (a bot's reaction comes from the host). */
export function sendEmote(seat: number, id: number) {
  showReaction(seat, id);
  const { role, status } = useOnline.getState();
  if (status !== 'playing') return;
  if (role === 'guest') guestNet?.send({ t: 'react', seat, id });
  else if (role === 'host') relayReaction(seat, id, null);
}

export const useOnline = create<OnlineStore>()((set, get) => ({
  role: 'local',
  status: 'idle',
  code: null,
  seats: [],
  mySeat: null,
  error: null,
  reactions: [],

  gaze(g) {
    const { role, mySeat, status } = get();
    if (role === 'local' || status !== 'playing' || mySeat === null || !finite(g.yaw) || !finite(g.pitch)) return;
    if (role === 'guest') guestNet?.send({ t: 'gaze', seat: mySeat, yaw: g.yaw, pitch: g.pitch });
    else relayGaze(mySeat, g, null);
  },

  async host(name) {
    set({ status: 'connecting', error: null });
    try {
      hostNet = await HostNet.open();
    } catch (e) {
      set({ status: 'error', error: (e as Error).message });
      return;
    }
    const tokens = hostSeatTokens();
    const mine = useProfile.getState();
    const seats: LobbySeat[] = [
      { kind: 'host', name: name || 'Host', ...seatDefaults(0), token: tokens[0], look: mine.looks[tokens[0]] },
      { kind: 'open', name: 'Open seat', ...seatDefaults(1), token: tokens[1] },
      { kind: 'open', name: 'Open seat', ...seatDefaults(2), token: tokens[2] },
      { kind: 'bot', name: BIOS[tokens[3]].short, bot: BIOS[tokens[3]].bot, ...seatDefaults(3), token: tokens[3] },
    ];
    set({ role: 'host', status: 'lobby', code: hostNet.code, seats, mySeat: 0 });
    hostNet.onMessage = onHostMessage;
    hostNet.onLeave = onGuestLeft;
  },

  async join(code, name) {
    set({ status: 'connecting', error: null });
    try {
      guestNet = await GuestNet.join(code);
    } catch (e) {
      set({ status: 'error', error: (e as Error).message });
      return;
    }
    set({ role: 'guest', status: 'lobby', code: code.toUpperCase() });
    guestNet.onMessage = onGuestMessage;
    guestNet.onClose = () => {
      if (get().status === 'closed') return;
      set({ status: 'closed', error: 'The connection to the host was lost.' });
      useGame.getState().toast({ kind: 'error', title: 'Disconnected', text: 'The connection to the host was lost.', ttl: 8000 });
    };
    const mine = useProfile.getState();
    guestNet.send({ t: 'hello', name: name || 'Guest', token: mine.favourite, look: mine.looks[mine.favourite] });
  },

  dress(token, look) {
    const { role, seats, mySeat } = get();
    if (role === 'guest') guestNet?.send({ t: 'dress', token, look });
    else if (role === 'host' && mySeat !== null && seats[mySeat]) {
      set({ seats: claimToken(seats, mySeat, token).map((s, i) => (i === mySeat ? { ...s, look } : s)) });
      broadcastLobby();
    }
  },

  setSeat(k, patch) {
    const seats = get().seats.map((s, i) => (i === k ? { ...s, ...patch } : s));
    set({ seats });
    broadcastLobby();
  },

  start(maxRounds) {
    if (get().role !== 'host' || !hostNet) return;
    const playing = get().seats.filter((s) => s.kind !== 'open');
    if (playing.length < 2) return;
    seatPeer.clear();
    playing.forEach((s, k) => {
      if (s.kind === 'guest' && s.peer) seatPeer.set(k, s.peer);
    });
    const seed = Math.floor(Math.random() * 2 ** 31);
    const seatConfigs: (SeatConfig & { look?: Look })[] = playing.map((s, k) => ({
      name: s.name,
      color: s.color,
      token: s.token,
      bot: s.kind === 'bot' ? s.bot ?? 'ada' : null,
      look: s.kind === 'bot' ? botLook(s.token, seed + k * 7919) : s.look,
    }));
    useGame.getState().newGame({
      seats: seatConfigs,
      seed,
      maxRounds,
      simple: true,
      perks: true,
      dynamic: true,
      deal: true,
    });
    const game = useGame.getState().game!;
    for (const [k, peer] of seatPeer) hostNet.send(peer, { t: 'start', game, you: k });
    set({ status: 'playing', mySeat: playing.findIndex((s) => s.kind === 'host') });
  },

  leave() {
    remoteGaze.clear();
    hostNet?.close();
    guestNet?.close();
    hostNet = null;
    guestNet = null;
    seatPeer.clear();
    lastReactAt.clear();
    set({ role: 'local', status: 'idle', code: null, seats: [], mySeat: null, error: null, reactions: [] });
  },
}));

function broadcastLobby() {
  const { seats, role } = useOnline.getState();
  if (role !== 'host' || !hostNet) return;
  seats.forEach((s, k) => {
    if (s.kind === 'guest' && s.peer) hostNet!.send(s.peer, { t: 'lobby', seats, you: k });
  });
}

function onHostMessage(peer: string, msg: NetMsg) {
  const st = useOnline.getState();
  if (msg.t === 'hello') {
    if (st.status !== 'lobby') {
      hostNet?.send(peer, { t: 'error', text: 'That game has already started.' });
      return;
    }
    const k = st.seats.findIndex((s) => s.kind === 'open');
    if (k < 0) {
      hostNet?.send(peer, { t: 'error', text: 'The room is full.' });
      return;
    }
    // Older clients send no token or look: they keep the seat's token and get the default look.
    const dressed = dressSeat(st.seats, k, msg)[k];
    st.setSeat(k, { kind: 'guest', name: String(msg.name ?? '').slice(0, 14) || 'Guest', peer, token: dressed.token, look: dressed.look });
    return;
  }
  if (msg.t === 'dress') {
    const k = st.seats.findIndex((s) => s.peer === peer);
    if (st.status !== 'lobby' || k < 0) return;
    useOnline.setState({ seats: dressSeat(st.seats, k, msg) });
    broadcastLobby();
    return;
  }
  if (msg.t === 'react') {
    // Trust the connection, not the message, for who is speaking.
    const seat = [...seatPeer.entries()].find(([, p]) => p === peer)?.[0];
    if (seat === undefined || !isEmoteId(msg.id)) return;
    const now = performance.now();
    if (!cooldownReady(lastReactAt.get(seat), now, EMOTE_COOLDOWN_MS - COOLDOWN_SLACK_MS)) return;
    lastReactAt.set(seat, now);
    showReaction(seat, msg.id);
    relayReaction(seat, msg.id, peer);
    botsMayAnswerEmote(seat, msg.id);
    return;
  }
  if (msg.t === 'prank') {
    // Trust the connection, not the message, for who is throwing; then check the rest and pass it on.
    const seat = [...seatPeer.entries()].find(([, p]) => p === peer)?.[0];
    if (seat === undefined || !useSocial.getState().receivePrank(seat, msg.kind, msg.to)) return;
    relayPrank(seat, msg.kind, msg.to, peer);
    return;
  }
  if (msg.t === 'gaze') {
    const seat = [...seatPeer.entries()].find(([, p]) => p === peer)?.[0];
    if (seat === undefined || !finite(msg.yaw) || !finite(msg.pitch)) return;
    remoteGaze.set(seat, { yaw: msg.yaw, pitch: msg.pitch });
    relayGaze(seat, msg, peer);
    return;
  }
  if (msg.t === 'act') {
    const game = useGame.getState().game;
    const seat = [...seatPeer.entries()].find(([, p]) => p === peer)?.[0];
    if (!game || seat === undefined || !seatMayAct(game, seat, msg.action)) {
      hostNet?.send(peer, { t: 'error', text: 'It is not your move.' });
      return;
    }
    const err = useGame.getState().dispatch(msg.action);
    if (err) hostNet?.send(peer, { t: 'error', text: err });
  }
}

/** A guest who drops out mid-game is replaced by a bot so the table keeps moving. */
function onGuestLeft(peer: string) {
  const st = useOnline.getState();
  if (st.status === 'lobby') {
    const k = st.seats.findIndex((s) => s.peer === peer);
    if (k >= 0) st.setSeat(k, { kind: 'open', name: 'Open seat', peer: undefined, look: undefined });
    return;
  }
  const seat = [...seatPeer.entries()].find(([, p]) => p === peer)?.[0];
  const g = useGame.getState().game;
  if (seat === undefined || !g) return;
  seatPeer.delete(seat);
  // A rematch keeps the bot in that seat.
  useOnline.setState({ seats: st.seats.map((s) => (s.peer === peer ? { ...s, kind: 'bot' as const, bot: 'ada' as PersonalityId, peer: undefined } : s)) });
  const game: GameState = structuredClone(g);
  game.players[seat].bot = 'ada' as PersonalityId;
  useGame.setState({ game });
  hostNet?.broadcast({ t: 'state', game, events: [] });
  useGame.getState().toast({ kind: 'news', title: `${game.players[seat].name} left`, text: 'A bot takes over their seat.', ttl: 6000 });
}

function onGuestMessage(msg: NetMsg) {
  const g = useGame.getState();
  switch (msg.t) {
    case 'lobby':
      useOnline.setState({ seats: msg.seats, mySeat: msg.you });
      break;
    case 'start':
      useOnline.setState({ status: 'playing', mySeat: msg.you });
      g.open(msg.game);
      break;
    case 'state':
      useGame.setState((s) => ({ game: msg.game, queue: [...s.queue, ...msg.events] }));
      break;
    case 'error':
      g.toast({ kind: 'error', title: 'Host', text: msg.text, ttl: 4000 });
      if (useOnline.getState().status === 'connecting' || useOnline.getState().status === 'lobby') useOnline.setState({ error: msg.text });
      break;
    case 'react':
      if (msg.seat !== useOnline.getState().mySeat && isEmoteId(msg.id) && Number.isInteger(msg.seat) && msg.seat >= 0 && msg.seat < 4) showReaction(msg.seat, msg.id);
      break;
    case 'prank':
      // The host has already put the real sender in `from`; check the rest the same way.
      if (msg.from !== useOnline.getState().mySeat) useSocial.getState().receivePrank(msg.from, msg.kind, msg.to);
      break;
    case 'gaze':
      if (msg.seat !== useOnline.getState().mySeat && finite(msg.yaw) && finite(msg.pitch)) remoteGaze.set(msg.seat, { yaw: msg.yaw, pitch: msg.pitch });
      break;
    case 'bye':
      useOnline.setState({ status: 'closed', error: msg.text });
      g.toast({ kind: 'news', title: 'Room closed', text: msg.text, ttl: 8000 });
      break;
    default:
      break;
  }
}

/** Whether a seat's decisions are made on this device. */
export function controlsSeat(game: GameState, seat: number): boolean {
  const p = game.players[seat];
  if (!p || p.bot) return false;
  const { role, mySeat } = useOnline.getState();
  if (role === 'guest') return seat === mySeat;
  if (role === 'host') return !seatPeer.has(seat);
  return true;
}

// Plug the network into the game store: guests send actions to the host instead of
// applying them; the host shares every new state; only the host runs the bots.
netHooks.route = (a) => {
  if (useOnline.getState().role !== 'guest') return false;
  guestNet?.send({ t: 'act', action: a });
  return true;
};
netHooks.afterApply = (game, events) => {
  if (useOnline.getState().role === 'host') hostNet?.broadcast({ t: 'state', game, events });
};
netHooks.runsBots = () => useOnline.getState().role !== 'guest';
netHooks.onQuit = () => useOnline.getState().leave();

// Plug the social wheel into the network: emotes show locally and are sent when online; pranks are
// sent to the table (the sender has already put them on their own screen).
socialNet.emote = sendEmote;
socialNet.onlineSeat = () => {
  const { role, status, mySeat } = useOnline.getState();
  return role !== 'local' && status === 'playing' ? mySeat : null;
};
socialNet.prank = (from, kind, to) => {
  const { role, status } = useOnline.getState();
  if (status !== 'playing') return;
  if (role === 'guest') guestNet?.send({ t: 'prank', kind, from, to });
  else if (role === 'host') relayPrank(from, kind, to, null);
};
