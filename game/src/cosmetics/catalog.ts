import type { TokenKind } from '../engine/types';
import { AURAS, DICE, EYEWEAR, FINISHES, HAIR_COLORS, HATS, HEADS, NECKWEAR, OUTFITS, PIECES, SKIN_TONES, type Look } from './types';

// Everything a player can wear or choose, with a name, a joke, a price in chips and a rarity.
// A price of 0 means free from the start.

export type Rarity = 'common' | 'rare' | 'legendary';
/** The kinds of thing you can buy (outfits are bought per character). */
export type Kind = 'outfit' | 'hat' | 'eyewear' | 'neck' | 'head' | 'aura' | 'finish' | 'piece' | 'dice';

export interface Item {
  name: string;
  blurb: string;
  price: number;
  rarity: Rarity;
}

const it = (name: string, blurb: string, price: number, rarity: Rarity = 'common'): Item => ({ name, blurb, price, rarity });

export const HAT_ITEMS: Record<(typeof HATS)[number], Item> = {
  fedora: it('Fedora', 'Instantly 40% more mysterious.', 0),
  crown: it('Paper crown', 'Won in a cracker, defended like a throne.', 0),
  cowboy: it('Cowboy hat', 'Big hat, bigger bluff.', 0),
  party: it('Party hat', 'Every hand is a celebration.', 0),
  beanie: it('Wooly beanie', 'Keeps the poker face warm.', 60),
  halo: it('Slightly bent halo', 'Mostly honest, mostly.', 220, 'rare'),
  horns: it('Little devil horns', 'For when the rent is not negotiable.', 180, 'rare'),
  chef: it('Chef hat', 'Cooks the books, gently.', 90),
  viking: it('Viking helmet', 'Plunders only the fair-priced.', 140),
  cone: it('Borrowed traffic cone', 'Nobody saw you take it.', 120),
  propeller: it('Propeller cap', 'Spins faster than your net worth.', 100),
  duck: it('Rubber duck hat', 'Squeaks on every good deal.', 360, 'rare'),
  visor: it('Dealer visor', 'Green, official and slightly smug.', 70),
};

export const EYEWEAR_ITEMS: Record<(typeof EYEWEAR)[number], Item> = {
  shades: it('Dark shades', 'Indoors, at night, obviously.', 0),
  hearts: it('Heart glasses', 'Everything looks lovely, even the tax.', 0),
  stars: it('Star specs', 'You are the main attraction.', 0),
  threeD: it('Paper 3D glasses', 'Seeing the market in three dimensions.', 80),
  patch: it('Pirate eyepatch', 'Keeps one eye on the pot.', 110),
  nerd: it('Taped-up specs', 'Knows the elasticity of everything.', 60),
  pixel: it('Pixel shades', 'Deal with it, in eight bits.', 420, 'rare'),
  ski: it('Ski goggles', 'For the steep slide of a bad market.', 150),
};

export const NECK_ITEMS: Record<(typeof NECKWEAR)[number], Item> = {
  boa: it('Feather boa', 'Sheds on every table you visit.', 0),
  chain: it('Chunky gold chain', 'Heavy, loud and probably real.', 0),
  lei: it('Flower lei', 'Holiday mood, year round.', 70),
  scarf: it('Stripy scarf', 'Knitted by a very loyal auntie.', 50),
  bowtie: it('Spotty bow tie', 'Tied by hand, with great effort.', 90),
  medal: it('Participation medal', 'Gold, in spirit.', 160, 'rare'),
  pearls: it('Pearl rope', 'Each one a former tenant.', 380, 'rare'),
};

export const HEAD_ITEMS: Record<(typeof HEADS)[number], Item> = {
  raccoon: it('Raccoon head', 'Professional bin diver, amateur banker.', 0),
  toad: it('Toad head', 'Sits very still, then strikes.', 0),
  walrus: it('Walrus head', 'Tusks of a tycoon.', 300, 'rare'),
  rat: it('Rat head', 'Knows every exit in the building.', 250, 'rare'),
  cat: it('Alley cat head', 'Has had nine lives and nine mortgages.', 500, 'rare'),
  possum: it('Possum head', 'Plays dead in the downturn.', 900, 'legendary'),
};

export const AURA_ITEMS: Record<(typeof AURAS)[number], Item> = {
  sparkle: it('Sparkle', 'A little glitter, no questions.', 0),
  money: it('Cash shower', 'Smells faintly of ink and ambition.', 0),
  hearts: it('Floating hearts', 'The room likes you. The bank, less so.', 200, 'rare'),
  smoke: it('Cigar smoke', 'Thick, grey and very dramatic.', 260, 'rare'),
  stars: it('Lucky stars', 'Orbiting, but not paying rent.', 480, 'rare'),
  embers: it('Hot streak', 'Warm hands, hot dice.', 800, 'legendary'),
};

export const FINISH_ITEMS: Record<(typeof FINISHES)[number], Item> = {
  classic: it('Classic', 'Straight from the box.', 0),
  gold: it('Gold plate', 'Shiny enough to bribe someone with.', 0),
  chrome: it('Chrome', 'Reflects badly on your rivals.', 0),
  jade: it('Jade', 'Calm, cool and quietly rich.', 0),
  ruby: it('Ruby red', 'The colour of a sizeable loss.', 100),
  obsidian: it('Obsidian', 'Glossy black, like a good hat.', 140),
  neon: it('Neon glow', 'Hums when nobody is looking.', 220, 'rare'),
  holo: it('Holofoil', 'Changes colour when you change the subject.', 320, 'rare'),
  candy: it('Candy swirl', 'Sweet to look at, sour to land on.', 180),
  galaxy: it('Galaxy', 'A tiny universe, mostly empty.', 560, 'rare'),
  lava: it('Lava', 'Do not touch. Do not rent either.', 700, 'legendary'),
  ice: it('Ice', 'Cold, clear, and melting your profits.', 450, 'rare'),
};

export const PIECE_ITEMS: Record<(typeof PIECES)[number], Item> = {
  token: it('The token', 'A neat little classic.', 0),
  mini: it('Mini you', 'A tiny bust of yourself. Slightly smug.', 300, 'rare'),
};

export const DICE_ITEMS: Record<(typeof DICE)[number], Item> = {
  ivory: it('Ivory', 'Smooth, dependable, a bit yellow.', 0),
  casino: it('Casino red', 'Clear edges, honest rolls. Probably.', 0),
  onyx: it('Onyx', 'Black as the casino ledger.', 0),
  emerald: it('Emerald', 'Green with envy, and with felt.', 90),
  gold: it('Solid gold', 'Heavy, rolls badly, looks great.', 340, 'rare'),
  galaxy: it('Galaxy', 'Each pip is a distant sun.', 520, 'rare'),
  neon: it('Neon', 'Glows in the dark. So do your debts.', 260, 'rare'),
  wood: it('Old oak', 'Carved by a patient carpenter.', 60),
};

/** Four colourways per character: name and [main, second, trim]. Index 0 is the character's own. */
export interface Colourway {
  name: string;
  swatch: [string, string, string];
  price: number;
  rarity: Rarity;
}

const way = (name: string, swatch: [string, string, string], price: number, rarity: Rarity = 'common'): Colourway => ({ name, swatch, price, rarity });

export const OUTFIT_WAYS: Record<TokenKind, Colourway[]> = {
  rocket: [
    way('Launch day', ['#f2f2ee', '#39f2c8', '#222831'], 0),
    way('Midnight launch', ['#262c46', '#ff4fa8', '#e8e8f4'], 60),
    way('Sunset blazer', ['#f2a65a', '#fff0d8', '#7a2e5c'], 90),
    way('Starship chrome', ['#c9d4e0', '#7fe9ff', '#ffffff'], 380, 'rare'),
  ],
  diamond: [
    way('Emerald night', ['#0f7a56', '#e8e0d0', '#d9b45a'], 0),
    way('Ruby encore', ['#a3162e', '#f3e6d4', '#d9b45a'], 70),
    way('Moonlight silver', ['#8e98ac', '#f4f4fb', '#4b5266'], 100),
    way('Sapphire sparkle', ['#1c3d9c', '#a9d4ff', '#f6e7a8'], 420, 'rare'),
  ],
  bars: [
    way('Navy pinstripe', ['#1e2a4a', '#e9e2d0', '#c2a35a'], 0),
    way('Charcoal and gold', ['#3a3d44', '#c2a35a', '#f1ead8'], 60),
    way('Cream linen', ['#e7dcc2', '#9b6b3a', '#2d2417'], 90),
    way('Black tie gleam', ['#15161b', '#f1ead8', '#d9b45a'], 400, 'rare'),
  ],
  gear: [
    way('Tweed and brass', ['#7a6246', '#d8c9a4', '#b9852d'], 0),
    way('Workshop blue', ['#2e5a78', '#e2d8c0', '#d98a2f'], 60),
    way('Moss check', ['#4f6b3c', '#e8dfc4', '#8b5a2b'], 90),
    way('Copper shimmer', ['#b8643a', '#f0d9b0', '#ffd79a'], 360, 'rare'),
  ],
  piggy: [
    way('Plum velvet', ['#5e2a58', '#e9c9d8', '#f4ecd8'], 0),
    way('Rose garden', ['#c85a7e', '#f9e4ea', '#f4ecd8'], 60),
    way('Duck egg', ['#6fa6a6', '#f0ead8', '#7a4a3a'], 80),
    way('Pearl lustre', ['#ecdfe8', '#b9a3d4', '#ffffff'], 390, 'rare'),
  ],
  crown: [
    way('Burgundy velvet', ['#6e1530', '#e8dcc0', '#d9b45a'], 0),
    way('Forest smoking jacket', ['#1f4a3a', '#e8dcc0', '#c2a35a'], 70),
    way('Peacock silk', ['#1b5f7a', '#6fd0b8', '#f0e0a0'], 100),
    way('Gold brocade', ['#c9a24a', '#5a1a2a', '#fff2c0'], 440, 'rare'),
  ],
};

export const HAIR_NAMES = ['Ink black', 'Chestnut', 'Auburn', 'Ginger', 'Honey blonde', 'Cream', 'Silver', 'Violet', 'Bubblegum', 'Teal'] as const;
export const SKIN_NAMES = ['Porcelain', 'Peach', 'Sand', 'Bronze', 'Walnut', 'Espresso'] as const;

export const ITEM_TABLES = {
  hat: HAT_ITEMS,
  eyewear: EYEWEAR_ITEMS,
  neck: NECK_ITEMS,
  head: HEAD_ITEMS,
  aura: AURA_ITEMS,
  finish: FINISH_ITEMS,
  piece: PIECE_ITEMS,
  dice: DICE_ITEMS,
} as const;

/** What an owned-list entry looks like: `hat:cone`, `outfit:rocket:2`. Hair and skin are never bought. */
export const ownKey = (kind: Exclude<Kind, 'outfit'>, id: string) => `${kind}:${id}`;
export const outfitKey = (token: TokenKind, index: number) => `outfit:${token}:${index}`;

export function itemOf(kind: Exclude<Kind, 'outfit'>, id: string): Item | null {
  const table = ITEM_TABLES[kind] as Record<string, Item>;
  return table[id] ?? null;
}

/** Price of anything, or null when unknown. For outfits `id` is "token:index". */
export function priceOf(kind: Kind, id: string): number | null {
  if (kind === 'outfit') {
    const [token, n] = id.split(':');
    return OUTFIT_WAYS[token as TokenKind]?.[Number(n)]?.price ?? null;
  }
  return itemOf(kind, id)?.price ?? null;
}

/** Every key a new player owns from the start (everything priced at 0). */
export function freeKeys(): string[] {
  const keys: string[] = [];
  for (const kind of Object.keys(ITEM_TABLES) as (keyof typeof ITEM_TABLES)[]) {
    for (const [id, item] of Object.entries(ITEM_TABLES[kind] as Record<string, Item>)) if (item.price === 0) keys.push(ownKey(kind, id));
  }
  for (const token of Object.keys(OUTFIT_WAYS) as TokenKind[]) OUTFIT_WAYS[token].forEach((w, n) => w.price === 0 && keys.push(outfitKey(token, n)));
  return keys;
}

/** Every key there is. */
export function allKeys(): string[] {
  const keys: string[] = [];
  for (const kind of Object.keys(ITEM_TABLES) as (keyof typeof ITEM_TABLES)[]) for (const id of Object.keys(ITEM_TABLES[kind])) keys.push(ownKey(kind, id));
  for (const token of Object.keys(OUTFIT_WAYS) as TokenKind[]) for (let n = 0; n < OUTFITS; n++) keys.push(outfitKey(token, n));
  return keys;
}

/** The keys a look needs to be owned (hair, skin, "own" and "none" eyewear are free). */
export function keysOf(token: TokenKind, look: Look): string[] {
  const keys = [outfitKey(token, look.outfit), ownKey('piece', look.piece), ownKey('finish', look.finish), ownKey('dice', look.dice)];
  if (look.head) keys.push(ownKey('head', look.head));
  if (look.hat) keys.push(ownKey('hat', look.hat));
  if (look.eyewear !== 'own' && look.eyewear !== 'none') keys.push(ownKey('eyewear', look.eyewear));
  if (look.neck) keys.push(ownKey('neck', look.neck));
  if (look.aura) keys.push(ownKey('aura', look.aura));
  return keys;
}

export const hairName = (i: number) => HAIR_NAMES[i] ?? 'Their own';
export const skinName = (i: number) => SKIN_NAMES[i] ?? 'Their own';
export const HAIR_COUNT = HAIR_COLORS.length;
export const SKIN_COUNT = SKIN_TONES.length;
