import type { CharId } from './cast';

// What each character says out loud (in a speech bubble, over their gibberish) when things happen.

export type Moment = 'buy' | 'pay' | 'collect' | 'card' | 'court' | 'monopoly' | 'payday' | 'bankrupt' | 'win' | 'dice' | 'jealous';

export const LINES: Record<CharId, Record<Moment, string[]>> = {
  jet: {
    buy: ['Buying the dip!', 'To the moon!', 'Add to cart!'],
    pay: ['My portfolio!!', 'Rug pulled!', 'This is fine. This is fine.'],
    collect: ['Passive income, baby!', 'Ka-ching!', 'Stonks!'],
    card: ['Plot twist!', 'New patch just dropped.'],
    court: ['This is FUD!', 'I was hacked!'],
    monopoly: ['MONOPOLY GANG!', 'I am the market now!'],
    payday: ['Payday! LFG!', 'Salary? In this economy?'],
    bankrupt: ["I'm… liquidated!", 'Ctrl+Z! CTRL+Z!'],
    win: ['Diamond hands win!', 'GG EZ!'],
    dice: ['Come on, lucky seven!', 'Big roll energy!'],
    jealous: ['Bro, no way.', 'Teach me your ways…'],
  },
  vivienne: {
    buy: ["Mine, darling.", "I'll take it… and you.", 'Wrap it in diamonds.'],
    pay: ['Put it on my tab, sweetie.', 'How very rude.', 'Darling, I never pay.'],
    collect: ['Thank you, handsome~', "Keep 'em coming, darling.", 'Kisses!'],
    card: ['Ooh, surprise me.', 'Read it to me, sugar.'],
    court: ['I want my lawyer… and a martini.', 'Handcuffs? How bold.'],
    monopoly: ['It\u2019s all mine, darlings.', 'Diamonds are forever.'],
    payday: ['Diamonds, here I come.', 'A girl needs pocket money.'],
    bankrupt: ["This isn't goodbye, darlings!", 'Call my driver!'],
    win: ['Was there ever any doubt?', 'Darlings, I won. Again.'],
    dice: ['Blow on these for me?', 'Lucky me~'],
    jealous: ['Show-off.', 'Hmph. Cute.'],
  },
  lou: {
    buy: ['Mine now, pal!', 'Wrap it up!', 'Put it on the pile!'],
    pay: ['Highway robbery!', "Ya killin' me!", 'Ugh! Take it!'],
    collect: ['Pay up, pal!', "Pleasure doin' business!", 'Heh heh heh.'],
    card: ["What's it say?!", "Read it, I ain't got my glasses."],
    court: ["I didn't do nothin'!", 'I want my mother!'],
    monopoly: ['I own the whole block!', 'Who\u2019s the big guy now?!'],
    payday: ['Gimme gimme!', 'Daddy needs a new yacht!'],
    bankrupt: ["Ya ain't seen the last of me!", 'My gold! MY GOLD!'],
    win: ['Drinks on me! …Not really.', 'Big Lou wins again!'],
    dice: ['Daddy needs a new yacht!', 'Come to papa!'],
    jealous: ['Lucky bum.', 'Grr…'],
  },
  ida: {
    buy: ['Exactly as calculated!', 'A sound investment!', 'For science!'],
    pay: ['Recalculating…', "That's not in the model!", 'Sabotage!'],
    collect: ['Compound interest!', 'Profit confirmed!', 'Ha! Data!'],
    card: ['Fascinating variable!', 'An anomaly!'],
    court: ['An experimental error!', 'I demand peer review!'],
    monopoly: ['Market cornered!', 'Eureka!!'],
    payday: ['Funding secured!', 'Grant money!'],
    bankrupt: ['Catastrophic failure!', 'Back to the drawing board!'],
    win: ['Q.E.D.!', 'Science wins!'],
    dice: ['Probability is on my side.', 'Calculating trajectory…'],
    jealous: ['Statistically improbable!', 'Hmm. Suspicious.'],
  },
  agatha: {
    buy: ['A bargain, dearie!', 'Every penny counts!', 'Into the collection!'],
    pay: ['Daylight robbery!', 'My pension!', 'Young people today!'],
    collect: ['Hand it over, dearie!', 'Into the purse!', 'Hee hee hee!'],
    card: ['Oh my stars!', 'Speak up, dear!'],
    court: ['Unhand me, you brute!', 'In my day, this was legal!'],
    monopoly: ['Mine, all mine!', 'Waste not, want not!'],
    payday: ['Into the piggy bank!', 'Lovely jubbly!'],
    bankrupt: ['Not my savings!', 'Fetch my smelling salts!'],
    win: ['Waste not, want not!', 'Granny wins!'],
    dice: ['Gently now…', 'Come on, my lovelies.'],
    jealous: ['Hmph!', 'Scandalous!'],
  },
  percival: {
    buy: ['How delightfully cheap.', "I'll have that.", 'Add it to the estate.'],
    pay: ['Ghastly.', 'Put it on the family account.', 'How common.'],
    collect: ['As is my due.', 'Splendid.', 'Hand it to my butler.'],
    card: ['Hmm, tedious.', 'Read it aloud, peasant.'],
    court: ['Do you know who I am?!', 'My father will hear of this!'],
    monopoly: ['Naturally.', 'The aristocracy endures.'],
    payday: ['My allowance.', 'Pocket change.'],
    bankrupt: ['Fetch my lawyer!', 'Sell the yacht!'],
    win: ['As expected.', 'Breeding tells.'],
    dice: ['Roll, peasant cubes.', 'Fortune favours the well-bred.'],
    jealous: ['Nouveau riche.', 'How vulgar.'],
  },
};

/** A line for a moment, chosen at random. */
export function lineFor(id: CharId, moment: Moment): string {
  const list = LINES[id][moment];
  return list[Math.floor(Math.random() * list.length)];
}
