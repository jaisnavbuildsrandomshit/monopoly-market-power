import { useEffect } from 'react';
import { create } from 'zustand';

// One voice at a time. Whatever wants to say something on the glass asks for the floor here; the first in this
// order gets it, and the others wait or give up.

export const ORDER = [
  /** A window, a sheet or a menu somebody opened: it has the screen. */
  'panel',
  /** The table's own announcements: the wheel, a trick, a skill, a standoff, the winner. */
  'banner',
  /** The dealer's tip. It may talk about an open question. */
  'tip',
  /** A question that is open: buy, bid, pay, trade. */
  'ask',
  /** News and new ideas. */
  'notice',
  /** "Grab the dice." */
  'hint',
] as const;
export type Voice = (typeof ORDER)[number];

export const speaker = (claims: Partial<Record<Voice, number>>): Voice | null => ORDER.find((v) => (claims[v] ?? 0) > 0) ?? null;

export const useFloor = create<{ claims: Partial<Record<Voice, number>>; voice: Voice | null }>()(() => ({ claims: {}, voice: null }));

function count(voice: Voice, by: 1 | -1) {
  useFloor.setState((s) => {
    const claims = { ...s.claims, [voice]: Math.max(0, (s.claims[voice] ?? 0) + by) };
    return { claims, voice: speaker(claims) };
  });
}

/** Asks for the floor, and gives it back when called again. */
export function claim(voice: Voice): () => void {
  let held = true;
  count(voice, 1);
  return () => {
    if (held) count(voice, -1);
    held = false;
  };
}

/** Wants the floor while `wants` is true; the answer says whether it may speak right now. */
export function useVoice(voice: Voice, wants: boolean): boolean {
  useEffect(() => (wants ? claim(voice) : undefined), [voice, wants]);
  return useFloor((s) => s.voice === voice) && wants;
}
