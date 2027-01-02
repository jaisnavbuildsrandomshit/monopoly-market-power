import type { TokenKind } from '../../engine/types';

// The six high rollers: who they are and what they do when nobody is looking. Their bodies
// are sculpted by tools/characters and loaded by model.ts.

export type CharId = 'zara' | 'ruby' | 'brick' | 'vik' | 'odile' | 'lucien';

export interface CastMember {
  id: CharId;
  token: TokenKind;
  name: string;
  title: string;
  /** How fast their mouth goes when they talk (syllables per second). */
  pace: number;
  /** Idle gags this character plays now and then (clip names). */
  gags: string[];
  /** Posture: how far they lean toward the table (radians). */
  lean: number;
}

export const CAST: Record<TokenKind, CastMember> = {
  rocket: { id: 'zara', token: 'rocket', name: 'Captain Zara Quill', title: 'the stunt pilot', pace: 8, gags: ['wings', 'stretch', 'compass', 'brow'], lean: 0.16 },
  diamond: { id: 'ruby', token: 'diamond', name: 'Ruby Kwan', title: 'the jewel thief, retired', pace: 5.2, gags: ['vanish', 'nails', 'hairflip', 'wink'], lean: 0.04 },
  bars: { id: 'brick', token: 'bars', name: 'Brick Hollister', title: 'the bullion baron', pace: 5.6, gags: ['knuckles', 'headrub', 'payday', 'scheme'], lean: 0.1 },
  gear: { id: 'vik', token: 'gear', name: 'Dr. Vik Ohm', title: 'the live-wire inventor', pace: 11, gags: ['equation', 'count', 'calculate', 'scheme'], lean: 0.2 },
  piggy: { id: 'odile', token: 'piggy', name: 'Odile Frost', title: 'the countess of compound interest', pace: 4.6, gags: ['pat', 'yawn', 'lorgnette', 'scheme'], lean: 0.06 },
  crown: { id: 'lucien', token: 'crown', name: 'Prince Lucien Vale', title: 'the prince without a country', pace: 5.6, gags: ['signet', 'dismiss', 'mirror', 'scheme'], lean: -0.02 },
};

/** Who sits at the table before a game starts. */
export const DEFAULT_CAST: { token: TokenKind; color: string }[] = [
  { token: 'rocket', color: '#ff6b57' },
  { token: 'diamond', color: '#4cc3ff' },
  { token: 'bars', color: '#f5c542' },
  { token: 'piggy', color: '#4be3a5' },
];
