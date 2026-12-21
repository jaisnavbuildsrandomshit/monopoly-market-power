import { describe, expect, it } from 'vitest';
import { claimToken, cleanDress, dressSeat, nearestFreeToken } from '../src/cosmetics/lobby';
import { DEFAULT_LOOK } from '../src/cosmetics/types';
import type { LobbySeat } from '../src/net/protocol';

const seats = (): LobbySeat[] => [
  { kind: 'host', name: 'Host', color: '#1', token: 'rocket' },
  { kind: 'guest', name: 'Gus', color: '#2', token: 'diamond', peer: 'p1' },
  { kind: 'open', name: 'Open seat', color: '#3', token: 'bars' },
  { kind: 'bot', name: 'Ada', color: '#4', token: 'gear', bot: 'ada' },
];

describe('lobby dressing', () => {
  it('cleans what a guest sends', () => {
    expect(cleanDress({})).toEqual({ token: null, look: null });
    expect(cleanDress({ token: 'toaster', look: 'hat' })).toEqual({ token: null, look: null });
    expect(cleanDress({ look: {} }).look).toEqual(DEFAULT_LOOK);
    const d = cleanDress({ token: 'crown', look: { hat: 'cone', dice: 'bogus', outfit: 99 } });
    expect(d.token).toBe('crown');
    expect(d.look).toMatchObject({ hat: 'cone', dice: 'ivory', outfit: 0 });
  });
  it('finds the nearest free token', () => {
    expect(nearestFreeToken('piggy', ['rocket'])).toBe('piggy');
    expect(nearestFreeToken('rocket', ['rocket', 'diamond'])).toBe('bars');
    expect(nearestFreeToken('crown', ['crown'])).toBe('rocket');
  });
  it('lets an older client join with no token or look', () => {
    const next = dressSeat(seats(), 2, { name: 'Old' });
    expect(next[2]).toMatchObject({ token: 'bars' });
    expect(next[2].look).toBeUndefined();
  });
  it('gives a clashing guest the nearest free token and keeps their look', () => {
    const next = dressSeat(seats(), 2, { token: 'rocket', look: { hat: 'viking' } });
    expect(next[2].token).toBe('bars');
    expect(next[2].token).not.toBe('rocket');
    expect(new Set(next.map((s) => s.token)).size).toBe(4);
    expect(next[2].look?.hat).toBe('viking');
    expect(next[0].token).toBe('rocket');
  });
  it('lets a guest change token without clashing with their own old one', () => {
    const next = dressSeat(seats(), 1, { token: 'diamond', look: DEFAULT_LOOK });
    expect(next[1].token).toBe('diamond');
    expect(dressSeat(seats(), 7, { token: 'crown' })).toEqual(seats());
  });
  it('swaps tokens when the host claims one', () => {
    const next = claimToken(seats(), 0, 'gear');
    expect(next.map((s) => s.token)).toEqual(['gear', 'diamond', 'bars', 'rocket']);
    expect(claimToken(seats(), 0, 'rocket')).toEqual(seats());
  });
});
