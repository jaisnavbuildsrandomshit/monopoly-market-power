import type { TokenKind } from '../../engine/types';

// The six high rollers: who they are, how they sound and what they do when nobody is looking. Their bodies
// are sculpted by tools/characters and loaded by model.ts.

export type CharId = 'zara' | 'ruby' | 'brick' | 'vik' | 'odile' | 'lucien';

export interface VoiceSpec {
  /** Base pitch (Hz), the oscillator, how fast they talk (syllables per second) and how much they wobble. */
  f0: number;
  wave: OscillatorType;
  rate: number;
  vibrato: number;
  /** Formant shift: > 1 nasal and bright, < 1 dark and round. */
  bright: number;
}

export interface CastMember {
  id: CharId;
  token: TokenKind;
  name: string;
  title: string;
  voice: VoiceSpec;
  /** Idle gags this character plays now and then (clip names). */
  gags: string[];
  /** Posture: how far they lean toward the table (radians). */
  lean: number;
}

export const CAST: Record<TokenKind, CastMember> = {
  rocket: { id: 'zara', token: 'rocket', name: 'Captain Zara Quill', title: 'the stunt pilot', voice: { f0: 212, wave: 'triangle', rate: 8, vibrato: 0.02, bright: 1.1 }, gags: ['wings', 'stretch', 'phone', 'payday_zara'], lean: 0.16 },
  diamond: { id: 'ruby', token: 'diamond', name: 'Ruby Kwan', title: 'the jewel thief, retired', voice: { f0: 248, wave: 'triangle', rate: 5.2, vibrato: 0.05, bright: 1.05 }, gags: ['vanish', 'nails', 'hairflip', 'wink'], lean: 0.04 },
  bars: { id: 'brick', token: 'bars', name: 'Brick Hollister', title: 'the bullion baron', voice: { f0: 80, wave: 'sawtooth', rate: 5.6, vibrato: 0.03, bright: 0.74 }, gags: ['knuckles', 'headrub', 'payday_brick', 'laugh_brick'], lean: 0.1 },
  gear: { id: 'vik', token: 'gear', name: 'Dr. Vik Ohm', title: 'the live-wire inventor', voice: { f0: 176, wave: 'square', rate: 11, vibrato: 0.04, bright: 1.28 }, gags: ['equation', 'count', 'calculate', 'victory_vik'], lean: 0.2 },
  piggy: { id: 'odile', token: 'piggy', name: 'Odile Frost', title: 'the countess of compound interest', voice: { f0: 290, wave: 'sine', rate: 4.6, vibrato: 0.03, bright: 1 }, gags: ['gloves', 'yawn', 'lorgnette', 'brow'], lean: 0.06 },
  crown: { id: 'lucien', token: 'crown', name: 'Prince Lucien Vale', title: 'the prince without a country', voice: { f0: 128, wave: 'sawtooth', rate: 5.6, vibrato: 0.07, bright: 1.12 }, gags: ['signet', 'dismiss', 'phone', 'cuffs'], lean: -0.02 },
};

/** Who sits at the table before a game starts. */
export const DEFAULT_CAST: { token: TokenKind; color: string }[] = [
  { token: 'rocket', color: '#ff6b57' },
  { token: 'diamond', color: '#4cc3ff' },
  { token: 'bars', color: '#f5c542' },
  { token: 'piggy', color: '#4be3a5' },
];
