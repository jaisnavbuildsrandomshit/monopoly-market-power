import type { PersonalityId, TokenKind } from '../engine/types';

// Who the six high rollers are when you meet them: what to call them, a word about them, what they say when
// you pick them or sit down against them, and how they play when the computer runs them.

export interface Bio {
  /** First name, as used on the score cards. */
  short: string;
  about: string;
  /** Said when you choose to play as them. */
  hello: string;
  /** Said when they join the table against you. */
  taunt: string;
  /** Their perk, said about somebody else. */
  edge: string;
  bot: PersonalityId;
  /** One line on how they play as a rival. */
  style: string;
  /** Gestures: arriving in the spotlight, chosen, invited to the table. */
  clips: [string, string, string];
}

export const BIOS: Record<TokenKind, Bio> = {
  rocket: {
    short: 'Jet',
    about: 'Made a fortune before lunch, lost it by dinner, posted about both.',
    hello: 'Good pick. We are so early!',
    taunt: 'You versus me? Bullish on me.',
    edge: 'Payday can bring them anything from $120 to $360.',
    bot: 'otto',
    style: 'Buys on impulse. Nobody knows what comes next, least of all Jet.',
    clips: ['shades', 'victory', 'phone'],
  },
  diamond: {
    short: 'Vivienne',
    about: 'Runs the card room with one raised eyebrow. Never forgets a slight.',
    hello: 'Excellent taste, darling.',
    taunt: 'Oh, darling. This will be quick.',
    edge: 'Pays 20% less rent.',
    bot: 'vera',
    style: 'Builds hard and plays fair, until you cross her.',
    clips: ['hairflip', 'kiss', 'fan'],
  },
  bars: {
    short: 'Lou',
    about: 'Owns half the block and wants the other half gift-wrapped.',
    hello: 'Smart choice, pal. Real smart.',
    taunt: 'I’m gonna own your street, pal.',
    edge: 'Collects 10% more rent.',
    bot: 'rex',
    style: 'Charges high, buys everything and never keeps a deal.',
    clips: ['cuffs', 'laugh', 'slam'],
  },
  gear: {
    short: 'Ida',
    about: 'Invents things nobody asked for. Has the maths to prove you need them.',
    hello: 'Hypothesis: we win. Let us test it!',
    taunt: 'I have already calculated your defeat.',
    edge: 'Builds plants for 20% less.',
    bot: 'ada',
    style: 'Works out the best price for everything. Rarely wrong.',
    clips: ['goggles', 'victory', 'calculate'],
  },
  piggy: {
    short: 'Agatha',
    about: 'Has never paid full price for anything, including the title.',
    hello: 'Very wise, dear. Mind the pennies.',
    taunt: 'I do hope you brought plenty, dear.',
    edge: 'Earns 5% interest on cash every payday.',
    bot: 'penny',
    style: 'Sits on a pile of cash and waits for you to slip.',
    clips: ['lorgnette', 'bow', 'bite'],
  },
  crown: {
    short: 'Percival',
    about: 'Born rich, stayed rich, would like you to notice the lapels.',
    hello: 'Naturally you chose me.',
    taunt: 'You may lose to me. It is an honour.',
    edge: 'Starts $100 richer and pays 20% less in taxes and fines.',
    bot: 'otto',
    style: 'Spends on a whim and calls it breeding.',
    clips: ['cuffs', 'bow', 'perfume'],
  },
};
