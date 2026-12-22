import type { TokenKind } from './types';

export const TOKEN_KINDS: TokenKind[] = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'];
export const TOKEN_LABEL: Record<TokenKind, string> = {
  rocket: 'Rocket',
  diamond: 'Diamond',
  bars: 'Gold bars',
  gear: 'Gear',
  piggy: 'Piggy bank',
  crown: 'Crown',
};
