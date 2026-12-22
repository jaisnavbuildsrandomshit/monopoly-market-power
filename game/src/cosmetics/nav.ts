import { create } from 'zustand';
import type { TokenKind } from '../engine/types';
import { useGame, type Screen } from '../store/gameStore';

// Where the dressing room was opened from, and which character it opens on.

interface WardrobeNav {
  from: Screen;
  token: TokenKind | null;
}

export const useWardrobeNav = create<WardrobeNav>()(() => ({ from: 'title', token: null }));

/** Opens the dressing room. `token` picks the character (default: the player's favourite). */
export function openWardrobe(from: Screen, token: TokenKind | null = null) {
  useWardrobeNav.setState({ from, token });
  useGame.getState().goto('wardrobe');
}
