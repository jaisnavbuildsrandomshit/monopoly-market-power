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
    short: 'Zara',
    about: 'Flew under eleven bridges for a bet. Eight of them were open to traffic.',
    hello: 'Strap in. I’ll do the scary part.',
    taunt: 'You blink first. They always do.',
    edge: 'Danger pay: payday can bring them anything from $120 to $360.',
    bot: 'otto',
    style: 'Buys on impulse. Nobody knows what comes next, least of all Zara.',
    clips: ['wings', 'victory_zara', 'dare_zara'],
  },
  diamond: {
    short: 'Ruby',
    about: 'Every great jewel of the age has been hers. Some for almost a week.',
    hello: 'Good eye. Now watch their hands, not mine.',
    taunt: 'Lovely watch. Was it expensive?',
    edge: 'Pays 20% less rent.',
    bot: 'vera',
    style: 'Builds hard and plays fair, until you cross her.',
    clips: ['vanish', 'wink', 'dare_ruby'],
  },
  bars: {
    short: 'Brick',
    about: 'Went eleven rounds with the champ. Bought the arena afterwards.',
    hello: 'Good. I like you already.',
    taunt: 'Nothing personal. It’s just your money.',
    edge: 'Collects 10% more rent.',
    bot: 'rex',
    style: 'Charges high, buys everything and never keeps a deal.',
    clips: ['victory_brick', 'laugh_brick', 'dare_brick'],
  },
  gear: {
    short: 'Vik',
    about: 'Has blown up four laboratories and one wedding. The cake was a prototype.',
    hello: 'Yes! Yes. Don’t touch that. Yes!',
    taunt: 'I built a machine that beats you. It’s me.',
    edge: 'Builds plants for 20% less.',
    bot: 'ada',
    style: 'Works out the best price for everything. Rarely wrong.',
    clips: ['equation', 'payday_vik', 'dare_vik'],
  },
  piggy: {
    short: 'Odile',
    about: 'Owns a bank, a glacier and your mortgage. Has never raised her voice.',
    hello: 'Sensible. We shall let time do the work.',
    taunt: 'Take all the time you need. I charge by the day.',
    edge: 'Earns 5% interest on cash every payday.',
    bot: 'penny',
    style: 'Sits on a pile of cash and waits for you to slip.',
    clips: ['gloves', 'victory_odile', 'dare_odile'],
  },
  crown: {
    short: 'Lucien',
    about: 'Heir to a small and beautiful country that was repossessed on a Tuesday.',
    hello: 'My people thank you. Both of them.',
    taunt: 'I have lost a kingdom. You do not frighten me.',
    edge: 'Starts $100 richer and pays 20% less in taxes and fines.',
    bot: 'otto',
    style: 'Spends like a man with a treasury, which he no longer has.',
    clips: ['dismiss', 'payday_lucien', 'dare_lucien'],
  },
};
