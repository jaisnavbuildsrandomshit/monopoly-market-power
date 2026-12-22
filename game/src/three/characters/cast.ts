import type { TokenKind } from '../../engine/types';

// The six high rollers: who they are, how they sound and what they do when nobody is looking. Their bodies
// are sculpted by tools/characters and loaded by model.ts.

export type CharId = 'jet' | 'vivienne' | 'lou' | 'ida' | 'agatha' | 'percival';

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
  rocket: { id: 'jet', token: 'rocket', name: 'Jet Moonshot', title: 'the crypto hotshot', voice: { f0: 235, wave: 'square', rate: 9.5, vibrato: 0.02, bright: 1.15 }, gags: ['phone', 'watch', 'legs'], lean: 0.16 },
  diamond: { id: 'vivienne', token: 'diamond', name: 'Vivienne Von Carat', title: 'the queen of the card room', voice: { f0: 255, wave: 'triangle', rate: 5, vibrato: 0.06, bright: 1.05 }, gags: ['olive', 'wink', 'kiss', 'hairflip', 'fan'], lean: 0.04 },
  bars: { id: 'lou', token: 'bars', name: 'Big Lou Bullion', title: 'the gold magnate', voice: { f0: 92, wave: 'sawtooth', rate: 6.5, vibrato: 0.03, bright: 0.8 }, gags: ['cigar', 'laugh', 'slam'], lean: 0.1 },
  gear: { id: 'ida', token: 'gear', name: 'Professor Ida Sprocket', title: 'the maverick inventor', voice: { f0: 265, wave: 'sawtooth', rate: 10, vibrato: 0.03, bright: 1.25 }, gags: ['calculate', 'scribble', 'goggles'], lean: 0.2 },
  piggy: { id: 'agatha', token: 'piggy', name: 'Dame Agatha Pennywhistle', title: 'the thrifty heiress', voice: { f0: 345, wave: 'triangle', rate: 7, vibrato: 0.09, bright: 1.05 }, gags: ['lorgnette', 'bite', 'drum'], lean: 0.12 },
  crown: { id: 'percival', token: 'crown', name: 'Lord Percival Swank', title: 'the vain dandy', voice: { f0: 150, wave: 'sawtooth', rate: 5.5, vibrato: 0.04, bright: 1.35 }, gags: ['perfume', 'brow', 'cuffs'], lean: -0.02 },
};

/** Who sits at the table before a game starts. */
export const DEFAULT_CAST: { token: TokenKind; color: string }[] = [
  { token: 'rocket', color: '#ff6b57' },
  { token: 'diamond', color: '#4cc3ff' },
  { token: 'bars', color: '#f5c542' },
  { token: 'piggy', color: '#4be3a5' },
];
