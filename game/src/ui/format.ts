import { GROUPS, SPACES } from '../engine/board';
import type { GameState, GroupId, Structure } from '../engine/types';

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const signed = (n: number) => `${n >= 0 ? '+' : '−'}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const times = (pi: number) => `${pi.toFixed(2)}×`;
export const spaceName = (i: number) => SPACES[i]?.name ?? '';
export const groupName = (g: GroupId) => GROUPS[g].name;

export const STRUCTURE_LABEL: Record<Structure, string> = {
  open: 'Open market',
  oligopoly: 'Oligopoly',
  monopoly: 'Monopoly',
};

export function hhiLabel(h: number): string {
  if (h >= 10000) return 'Monopoly';
  if (h > 1800) return 'Highly concentrated';
  if (h >= 1000) return 'Moderately concentrated';
  return 'Unconcentrated';
}

export const playerName = (g: GameState, id: number | null | undefined) => (id === null || id === undefined ? 'the bank' : g.players[id]?.name ?? '');

/** A phone held sideways: charts in windows are drawn lower, so that the controls under them show. */
export const shortScreen = () => window.innerHeight <= 520;
