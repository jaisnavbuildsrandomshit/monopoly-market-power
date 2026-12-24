import type { GameState } from '../engine/types';

export const SAVE_KEY = 'market-power-save-v1';
export const SETTINGS_KEY = 'market-power-settings-v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** localStorage may be missing or throw (private mode, sandboxed frames): never let that break the game. */
export function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function saveGame(state: GameState, storage: StorageLike | null = defaultStorage()) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: the game still runs */
  }
}

export function isGameState(x: unknown): x is GameState {
  const s = x as GameState;
  return !!s && s.v === 1 && Array.isArray(s.players) && s.players.length >= 2 && typeof s.props === 'object';
}

export function loadGame(storage: StorageLike | null = defaultStorage()): GameState | null {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isGameState(parsed)) return null;
    // Resume retired prompts at the invoice. Never consume another random number.
    const old = parsed as unknown as Record<string, unknown>;
    delete old.sideBet;
    if (String(parsed.wheel?.event) === 'jackpot') parsed.wheel = null;
    if (old.phase === 'duel') {
      const invoice = old.pending as { owner: number; rent: number; space: number } | null;
      if (!invoice || !parsed.players[invoice.owner] || !Number.isSafeInteger(invoice.rent) || invoice.rent < 0) return null;
      old.phase = 'debt';
      old.pending = { kind: 'debt', to: invoice.owner, amount: invoice.rent, reason: 'Rent at saved firm' };
    }
    // Saved before signature skills: everybody's is ready next round, nothing running.
    if (parsed.perks && !parsed.skills) parsed.skills = { ready: parsed.players.map(() => parsed.round + 1), active: [] };
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave(storage: StorageLike | null = defaultStorage()) {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function loadJSON<T>(key: string, fallback: T, storage: StorageLike | null = defaultStorage()): T {
  try {
    const raw = storage?.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown, storage: StorageLike | null = defaultStorage()) {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
