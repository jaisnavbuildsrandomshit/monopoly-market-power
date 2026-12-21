import { create } from 'zustand';
import { GROUP_IDS } from '../engine/board';
import { ownsGroup } from '../engine/engine';
import type { GameState, TokenKind } from '../engine/types';
import { defaultStorage, type StorageLike } from '../store/persist';
import { allKeys, freeKeys, outfitKey, ownKey, priceOf, type Kind } from './catalog';
import { AURAS, cleanLook, DEFAULT_LOOK, DICE, EYEWEAR, FINISHES, HAIR_COLORS, HATS, HEADS, NECKWEAR, OUTFITS, PIECES, SKIN_TONES, type Look } from './types';

// The player's wardrobe: chips, what they own, how each character is dressed. Saved in the browser.

export const PROFILE_KEY = 'market-power-profile-v1';
export const START_CHIPS = 150;
export const TOKENS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];

export interface Profile {
  chips: number;
  owned: string[];
  looks: Record<TokenKind, Look>;
  favourite: TokenKind;
  name: string;
  stats: { games: number; wins: number };
  /** Games already paid out (seed and round), so a reloaded results screen cannot pay twice. */
  awarded: string[];
}

const isToken = (v: unknown): v is TokenKind => typeof v === 'string' && (TOKENS as string[]).includes(v);
const count = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);

export function freshProfile(): Profile {
  const looks = {} as Record<TokenKind, Look>;
  for (const t of TOKENS) looks[t] = { ...DEFAULT_LOOK };
  return { chips: START_CHIPS, owned: freeKeys(), looks, favourite: 'rocket', name: 'You', stats: { games: 0, wins: 0 }, awarded: [] };
}

/** Whether a key is something a player can own (guards against junk in storage). */
const KNOWN = new Set(allKeys());

/** Rebuilds a profile from untrusted data. Anything wrong is replaced by the starting value. */
export function cleanProfile(raw: unknown): Profile {
  const base = freshProfile();
  if (!raw || typeof raw !== 'object') return base;
  const x = raw as Record<string, unknown>;
  const owned = new Set(freeKeys());
  if (Array.isArray(x.owned)) for (const k of x.owned) if (typeof k === 'string' && KNOWN.has(k)) owned.add(k);
  const looks = {} as Record<TokenKind, Look>;
  const rawLooks = (x.looks && typeof x.looks === 'object' ? x.looks : {}) as Record<string, unknown>;
  for (const t of TOKENS) looks[t] = wearable(owned, t, cleanLook(rawLooks[t]));
  const stats = (x.stats && typeof x.stats === 'object' ? x.stats : {}) as Record<string, unknown>;
  return {
    chips: x.chips === undefined ? START_CHIPS : count(x.chips, START_CHIPS),
    owned: [...owned],
    looks,
    favourite: isToken(x.favourite) ? x.favourite : 'rocket',
    name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 14) : 'You',
    stats: { games: count(stats.games), wins: count(stats.wins) },
    awarded: Array.isArray(x.awarded) ? x.awarded.filter((k): k is string => typeof k === 'string').slice(-30) : [],
  };
}

/** Puts back the default for anything in a look that the player does not own. */
function wearable(owned: Set<string>, token: TokenKind, look: Look): Look {
  const out = { ...look };
  if (!owned.has(outfitKey(token, out.outfit))) out.outfit = 0;
  if (out.head && !owned.has(ownKey('head', out.head))) out.head = null;
  if (out.hat && !owned.has(ownKey('hat', out.hat))) out.hat = null;
  if (out.eyewear !== 'own' && out.eyewear !== 'none' && !owned.has(ownKey('eyewear', out.eyewear))) out.eyewear = 'own';
  if (out.neck && !owned.has(ownKey('neck', out.neck))) out.neck = null;
  if (out.aura && !owned.has(ownKey('aura', out.aura))) out.aura = null;
  if (!owned.has(ownKey('piece', out.piece))) out.piece = 'token';
  if (!owned.has(ownKey('finish', out.finish))) out.finish = 'classic';
  if (!owned.has(ownKey('dice', out.dice))) out.dice = 'ivory';
  return out;
}

/** The key for an item as it is stored in `owned`. Outfits are per character: id is "token:index". */
export const keyFor = (kind: Kind, id: string) => (kind === 'outfit' ? `outfit:${id}` : ownKey(kind, id));

export const owns = (p: Profile, kind: Kind, id: string) => p.owned.includes(keyFor(kind, id));

/** Pays for an item. Returns the new profile, or null if it is unknown, already owned or too dear. */
export function buyIn(p: Profile, kind: Kind, id: string): Profile | null {
  const price = priceOf(kind, id);
  if (price === null || owns(p, kind, id) || p.chips < price) return null;
  return { ...p, chips: p.chips - price, owned: [...p.owned, keyFor(kind, id)] };
}

/** Changes how a character is dressed. Anything not owned in the patch is ignored. */
export function wearIn(p: Profile, token: TokenKind, patch: Partial<Look>): Profile {
  const own = new Set(p.owned);
  const wanted = cleanLook({ ...p.looks[token], ...patch });
  const current = p.looks[token];
  const next = { ...current };
  const take = <K extends keyof Look>(field: K, ok: boolean) => {
    if (field in patch && ok) next[field] = wanted[field];
  };
  take('outfit', own.has(outfitKey(token, wanted.outfit)));
  take('hair', true);
  take('skin', true);
  take('head', !wanted.head || own.has(ownKey('head', wanted.head)));
  take('hat', !wanted.hat || own.has(ownKey('hat', wanted.hat)));
  take('eyewear', wanted.eyewear === 'own' || wanted.eyewear === 'none' || own.has(ownKey('eyewear', wanted.eyewear)));
  take('neck', !wanted.neck || own.has(ownKey('neck', wanted.neck)));
  take('aura', !wanted.aura || own.has(ownKey('aura', wanted.aura)));
  take('piece', own.has(ownKey('piece', wanted.piece)));
  take('finish', own.has(ownKey('finish', wanted.finish)));
  take('dice', own.has(ownKey('dice', wanted.dice)));
  return { ...p, looks: { ...p.looks, [token]: next } };
}

const pick = <T>(list: readonly T[], rng: () => number): T => list[Math.floor(rng() * list.length) % list.length];

/** A random look made only of things the player owns. */
export function randomLookFrom(p: Profile, token: TokenKind, rng: () => number = Math.random): Look {
  const own = new Set(p.owned);
  const of = <T extends string>(kind: Kind, list: readonly T[]) => list.filter((id) => own.has(ownKey(kind as Exclude<Kind, 'outfit'>, id)));
  const maybe = <T extends string>(kind: Kind, list: readonly T[], chance: number): T | null => {
    const got = of(kind, list);
    return got.length && rng() < chance ? pick(got, rng) : null;
  };
  const outfits = Array.from({ length: OUTFITS }, (_, n) => n).filter((n) => own.has(outfitKey(token, n)));
  const eyes = ['own', 'none', ...of('eyewear', EYEWEAR)] as Look['eyewear'][];
  return {
    outfit: pick(outfits, rng),
    hair: rng() < 0.3 ? -1 : Math.floor(rng() * HAIR_COLORS.length),
    skin: -1,
    head: maybe('head', HEADS, 0.15),
    hat: maybe('hat', HATS, 0.6),
    eyewear: pick(eyes, rng),
    neck: maybe('neck', NECKWEAR, 0.4),
    aura: maybe('aura', AURAS, 0.3),
    piece: pick(of('piece', PIECES), rng),
    finish: pick(of('finish', FINISHES), rng),
    dice: pick(of('dice', DICE), rng),
  };
}

// ---------------------------------------------------------------------------
// Chips earned by playing.
// ---------------------------------------------------------------------------

export interface AwardInput {
  /** The game reached its end (rather than being left half way). */
  finished: boolean;
  won: boolean;
  monopolies: number;
  /** Full rounds played. */
  rounds: number;
}
export interface AwardLine {
  label: string;
  amount: number;
}
export interface AwardResult {
  lines: AwardLine[];
  total: number;
}

export const AWARD_FINISH = 60;
export const AWARD_WIN = 90;
export const AWARD_MONOPOLY = 15;
export const AWARD_ROUND = 5;
export const AWARD_ROUND_CAP = 60;

/** The breakdown of chips for a finished game. */
export function awardBreakdown(a: AwardInput): AwardResult {
  const lines: AwardLine[] = [];
  if (a.finished) lines.push({ label: 'Played to the end', amount: AWARD_FINISH });
  if (a.finished && a.won) lines.push({ label: 'Won the game', amount: AWARD_WIN });
  if (a.monopolies > 0) lines.push({ label: a.monopolies === 1 ? 'One monopoly held' : `${a.monopolies} monopolies held`, amount: a.monopolies * AWARD_MONOPOLY });
  const rounds = Math.max(0, Math.floor(a.rounds));
  if (rounds > 0) lines.push({ label: rounds === 1 ? 'One full round' : `${rounds} full rounds`, amount: Math.min(AWARD_ROUND_CAP, rounds * AWARD_ROUND) });
  return { lines, total: lines.reduce((n, l) => n + l.amount, 0) };
}

/** Full rounds a finished game lasted. */
export function fullRounds(game: Pick<GameState, 'round' | 'maxRounds'>): number {
  if (game.maxRounds !== null && game.maxRounds !== undefined && game.round >= game.maxRounds) return game.maxRounds;
  return Math.max(0, game.round - 1);
}

/** Which seat the person at this device plays: their favourite character if they are in the game, else the first human seat. Null if there is none. */
export function localSeatOf(game: Pick<GameState, 'players'>, favourite: TokenKind, mySeat: number | null = null): number | null {
  if (mySeat !== null) return game.players[mySeat] ? mySeat : null;
  const humans = game.players.filter((p) => !p.bot);
  return (humans.find((p) => p.token === favourite) ?? humans[0])?.id ?? null;
}

/** What to pay a seat for a game that has ended. `won` is whether it is the game's winner. */
export function awardInputFor(game: GameState, seat: number, won: boolean): AwardInput {
  return { finished: game.phase === 'gameOver', won, monopolies: GROUP_IDS.filter((g) => ownsGroup(game, seat, g)).length, rounds: fullRounds(game) };
}

/** The key that stops a game from paying out twice. */
export const awardKey = (game: Pick<GameState, 'seed' | 'round'>) => `${game.seed}:${game.round}`;

/** Pays out a finished game once. Returns the new profile and what was paid, or null if already paid. */
export function awardIn(p: Profile, key: string, a: AwardInput): { profile: Profile; result: AwardResult } | null {
  if (p.awarded.includes(key)) return null;
  const result = awardBreakdown(a);
  const profile: Profile = {
    ...p,
    chips: p.chips + result.total,
    stats: { games: p.stats.games + (a.finished ? 1 : 0), wins: p.stats.wins + (a.finished && a.won ? 1 : 0) },
    awarded: [...p.awarded, key].slice(-30),
  };
  return { profile, result };
}

// ---------------------------------------------------------------------------
// Bots get a look from their token and the game seed: the same for everyone, new every game.
// ---------------------------------------------------------------------------

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function botLook(token: TokenKind, seed: number): Look {
  const rng = mulberry((seed >>> 0) ^ (TOKENS.indexOf(token) + 1) * 0x9e3779b1);
  const some = <T>(list: readonly T[], chance: number): T | null => (rng() < chance ? pick(list, rng) : null);
  const eyes = ['own', 'own', 'none', ...EYEWEAR] as Look['eyewear'][];
  return cleanLook({
    outfit: Math.floor(rng() * OUTFITS),
    hair: rng() < 0.4 ? -1 : Math.floor(rng() * HAIR_COLORS.length),
    skin: rng() < 0.7 ? -1 : Math.floor(rng() * SKIN_TONES.length),
    head: some(HEADS, 0.12),
    hat: some(HATS, 0.6),
    eyewear: pick(eyes, rng),
    neck: some(NECKWEAR, 0.4),
    aura: some(AURAS, 0.25),
    piece: pick(PIECES, rng),
    finish: pick(FINISHES, rng),
    dice: pick(DICE, rng),
  });
}

// ---------------------------------------------------------------------------
// The store.
// ---------------------------------------------------------------------------

export function loadProfile(storage: StorageLike | null = defaultStorage()): Profile {
  try {
    const raw = storage?.getItem(PROFILE_KEY);
    return raw ? cleanProfile(JSON.parse(raw)) : freshProfile();
  } catch {
    return freshProfile();
  }
}

export function saveProfile(p: Profile, storage: StorageLike | null = defaultStorage()) {
  try {
    storage?.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the profile lasts until the page closes */
  }
}

interface ProfileStore extends Profile {
  isOwned(kind: Kind, id: string): boolean;
  buy(kind: Kind, id: string): boolean;
  wear(token: TokenKind, patch: Partial<Look>): void;
  randomLook(token: TokenKind): Look;
  setFavourite(token: TokenKind): void;
  setName(name: string): void;
  /** Pays out a finished game once; returns the breakdown (null if it was already paid). */
  award(key: string, a: AwardInput): AwardResult | null;
  resetLook(token: TokenKind): void;
}

const snapshot = (s: ProfileStore): Profile => ({ chips: s.chips, owned: s.owned, looks: s.looks, favourite: s.favourite, name: s.name, stats: s.stats, awarded: s.awarded });

export const useProfile = create<ProfileStore>()((set, get) => {
  const commit = (p: Profile) => {
    set(p);
    saveProfile(p);
  };
  return {
    ...loadProfile(),
    isOwned: (kind, id) => owns(get(), kind, id),
    buy(kind, id) {
      const next = buyIn(snapshot(get()), kind, id);
      if (!next) return false;
      commit(next);
      return true;
    },
    wear: (token, patch) => commit(wearIn(snapshot(get()), token, patch)),
    randomLook: (token) => randomLookFrom(snapshot(get()), token),
    setFavourite: (favourite) => commit({ ...snapshot(get()), favourite }),
    setName: (name) => commit({ ...snapshot(get()), name: name.trim().slice(0, 14) || 'You' }),
    award(key, a) {
      const r = awardIn(snapshot(get()), key, a);
      if (!r) return null;
      commit(r.profile);
      return r.result;
    },
    resetLook: (token) => commit({ ...snapshot(get()), looks: { ...get().looks, [token]: { ...DEFAULT_LOOK } } }),
  };
});
