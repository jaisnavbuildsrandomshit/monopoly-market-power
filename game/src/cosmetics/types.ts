// How a player has dressed their high roller and their pieces. A look is plain data: it rides along on
// the player inside the game state, so saves and online games carry it without any extra messages.

export const HATS = ['fedora', 'crown', 'cowboy', 'party', 'beanie', 'halo', 'horns', 'chef', 'viking', 'cone', 'propeller', 'duck', 'visor'] as const;
export type HatId = (typeof HATS)[number];

export const EYEWEAR = ['shades', 'hearts', 'stars', 'threeD', 'patch', 'nerd', 'pixel', 'ski'] as const;
export type EyewearId = (typeof EYEWEAR)[number];

export const NECKWEAR = ['boa', 'chain', 'lei', 'scarf', 'bowtie', 'medal', 'pearls'] as const;
export type NeckId = (typeof NECKWEAR)[number];

/** Novelty animal heads worn over the character's own (our own designs, a bit grubby). */
export const HEADS = ['raccoon', 'toad', 'walrus', 'rat', 'cat', 'possum'] as const;
export type HeadId = (typeof HEADS)[number];

export const AURAS = ['sparkle', 'money', 'hearts', 'smoke', 'stars', 'embers'] as const;
export type AuraId = (typeof AURAS)[number];

/** Finishes for the piece on the board. */
export const FINISHES = ['classic', 'gold', 'chrome', 'jade', 'ruby', 'obsidian', 'neon', 'holo', 'candy', 'galaxy', 'lava', 'ice'] as const;
export type FinishId = (typeof FINISHES)[number];

/** The piece itself: the token, or a miniature bust of the player's high roller. */
export const PIECES = ['token', 'mini'] as const;
export type PieceId = (typeof PIECES)[number];

export const DICE = ['ivory', 'casino', 'onyx', 'emerald', 'gold', 'galaxy', 'neon', 'wood'] as const;
export type DiceId = (typeof DICE)[number];

/** Colourways per character, hair colours and skin tones offered (index −1 keeps the character's own). */
export const OUTFITS = 4;
export const HAIR_COLORS = ['#15110f', '#4a2c1a', '#8a4b22', '#c9562a', '#d9a94e', '#efe3c8', '#9aa0a8', '#6a4fc4', '#e0559a', '#2fa39a'] as const;
export const SKIN_TONES = ['#f3d2bd', '#e6b796', '#cf9a72', '#a86f48', '#7c4b2e', '#4f2f1f'] as const;

export interface Look {
  /** Colourway of the character's own outfit, 0 to OUTFITS − 1. */
  outfit: number;
  hair: number;
  skin: number;
  head: HeadId | null;
  hat: HatId | null;
  /** `own` keeps whatever the character normally wears on their nose. */
  eyewear: EyewearId | 'own' | 'none';
  neck: NeckId | null;
  aura: AuraId | null;
  piece: PieceId;
  finish: FinishId;
  dice: DiceId;
}

export const DEFAULT_LOOK: Look = {
  outfit: 0,
  hair: -1,
  skin: -1,
  head: null,
  hat: null,
  eyewear: 'own',
  neck: null,
  aura: null,
  piece: 'token',
  finish: 'classic',
  dice: 'ivory',
};

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const index = (v: unknown, count: number, fallback: number) => (Number.isInteger(v) && (v as number) >= -1 && (v as number) < count ? (v as number) : fallback);

/** Rebuilds a look from untrusted data (a save, another player's browser): anything unknown becomes the default. */
export function cleanLook(raw: unknown): Look {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const outfit = index(x.outfit, OUTFITS, 0);
  return {
    outfit: outfit < 0 ? 0 : outfit,
    hair: index(x.hair, HAIR_COLORS.length, -1),
    skin: index(x.skin, SKIN_TONES.length, -1),
    head: oneOf(HEADS, x.head) ? x.head : null,
    hat: oneOf(HATS, x.hat) ? x.hat : null,
    eyewear: x.eyewear === 'none' || oneOf(EYEWEAR, x.eyewear) ? (x.eyewear as Look['eyewear']) : 'own',
    neck: oneOf(NECKWEAR, x.neck) ? x.neck : null,
    aura: oneOf(AURAS, x.aura) ? x.aura : null,
    piece: oneOf(PIECES, x.piece) ? x.piece : 'token',
    finish: oneOf(FINISHES, x.finish) ? x.finish : 'classic',
    dice: oneOf(DICE, x.dice) ? x.dice : 'ivory',
  };
}
