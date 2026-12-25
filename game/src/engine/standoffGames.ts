// The eight standoffs. Each is a small classic of game theory in the clothes of a casino night: a rule, a few
// cards to choose from, what every combination of cards pays, and how people usually play it. Nothing outside
// this file knows one from another.
//
// Every amount is a multiple of `t.unit`, so a hand is worth more later in the game (standoffs.ts, unitFor).
// `picks` and the results are in the order of `t.seats`.

import type { StandoffId, StandoffTable } from './types';

/** The little picture on a card (ui/standoffMarks.ts draws them). */
export type Mark = 'coin' | 'coins' | 'heap' | 'purse' | 'bowl' | 'number' | 'glass' | 'terrace' | 'cellar' | 'note' | 'shades' | 'pen' | 'umbrella' | 'hand';

export interface Choice {
  /** On the card, a few words. */
  label: string;
  /** The card in one word or number, for the large print. */
  face: string;
  mark: Mark;
  /** What it means for you, in one short sentence. */
  note: string;
  /** What somebody says who promises it. Several, so that a table full of promises is not an echo. */
  pledge: string[];
}

export interface Tale {
  /** What happened, in one short sentence. */
  line: string;
  /** The idea behind it, in one short sentence. */
  lesson: string;
}

export interface StandoffDef {
  id: StandoffId;
  name: string;
  /** The whole rule for somebody who has never seen it, in at most two short sentences. */
  rule: (t: StandoffTable) => string;
  choices: (t: StandoffTable) => Choice[];
  /** Dollars won (or lost, below zero), one for each seat in order. */
  pay: (t: StandoffTable, picks: number[]) => number[];
  tell: (t: StandoffTable, picks: number[], name: (seat: number) => string) => Tale;
  /** The choice the others would like to hear announced, or null when there is nothing to promise. */
  nice: number | null;
  /** How often people at a table like this choose each card, roughly. Rivals expect the others to play like this. */
  habit: (t: StandoffTable) => number[];
  /** The codex entry it teaches. */
  concept: string;
  /** Fewest players it works with. */
  min: number;
}

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const count = (picks: number[], k: number) => picks.filter((p) => p === k).length;
const share = (amount: number, heads: number) => Math.floor(amount / Math.max(1, heads));

const NUMBER_WORDS = ['Nobody', 'One', 'Two', 'Three', 'Four'];

/** "Ana", "Ana and Ben", "Ana, Ben and Cy": the players who chose card `k`. */
const who = (t: StandoffTable, picks: number[], k: number, name: (seat: number) => string): string => {
  const names = t.seats.filter((_, i) => picks[i] === k).map(name);
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

// --- the amounts of each game, in units ---------------------------------------------------------------------

const TAKES = [1.5, 3, 4.5];
/** Room for everybody's fair share and, with more than two at the table, for one big slice too. Never for two. */
const potSize = (t: StandoffTable) => t.unit * (t.seats.length === 2 ? 6 : t.seats.length * 3 + 1.5);

const chip = (t: StandoffTable) => t.unit * (t.seats.length === 2 ? 4 : 3);
/** Doubling the middle would leave two players with nothing to lose, so for them it grows by half. */
const growth = (t: StandoffTable) => (t.seats.length === 2 ? 1.5 : 2);

const NUMBERS = [5, 10, 20, 50, 100];
const PRICES = [2, 3, 5, 8];
const DRINKS = ['a cocktail', 'an iced coffee', 'a lemonade'];
const drink = (t: StandoffTable) => DRINKS[Math.floor(t.draw * DRINKS.length)];

const BIDS = [0, 1, 2, 4];
const PRIZE = 5;

const needed = (t: StandoffTable) => (t.seats.length === 4 ? 3 : t.seats.length);
/** The sure thing: three people who all have to sign are the hardest to bring together, so theirs is smaller. */
const SAFE = (t: StandoffTable) => (t.seats.length === 3 ? 2 : 3);

export const STANDOFFS: Record<StandoffId, StandoffDef> = {
  // The tragedy of the commons. One big slice fits, two do not: every way of just emptying the pot is a place to rest, and each
  // player likes the one where the others hold back. Real tables grab too much in about one hand of three.
  pot: {
    id: 'pot',
    name: 'The common pot',
    rule: (t) => `There is ${money(potSize(t))} in the pot. Take what you like, but if the table takes more than that, nobody gets anything.`,
    choices: (t) => {
      const take = TAKES.map((k) => money(k * t.unit));
      return [
        { label: `Take ${take[0]}`, face: take[0], mark: 'coin', note: 'Modest. Leaves room for a grabber.', pledge: ['Just a little for me.', 'I am not hungry.'] },
        { label: `Take ${take[1]}`, face: take[1], mark: 'coins', note: 'A fair share. If all do this, the pot holds.', pledge: ['A fair share. No more.', 'Equal parts, my friends.', 'I take my share and stop there.', 'Fair is fair.'] },
        { label: `Take ${take[2]}`, face: take[2], mark: 'heap', note: 'Only works if the others hold back.', pledge: ['I am taking plenty. You have been warned.', 'The big slice is mine.'] },
      ];
    },
    pay: (t, picks) => {
      const take = picks.map((k) => t.unit * TAKES[k]);
      return sum(take) > potSize(t) ? picks.map(() => 0) : take;
    },
    tell: (t, picks, name) => {
      const total = sum(picks.map((k) => t.unit * TAKES[k]));
      if (total > potSize(t)) return { line: `The table grabbed for ${money(total)}, and there was only ${money(potSize(t))}. The pot is empty.`, lesson: 'What belongs to everybody gets used up: the grab is yours, the damage is shared.' };
      if (count(picks, 2)) return { line: `${who(t, picks, 2, name)} took a big slice, and the pot just held.`, lesson: 'A shared thing lasts only as long as enough people hold back.' };
      return { line: `The table took ${money(total)} of ${money(potSize(t))}. The pot held.`, lesson: 'A shared thing lasts when everybody holds back a little.' };
    },
    nice: 1,
    habit: () => [0.3, 0.45, 0.25],
    concept: 'commons',
    min: 2,
  },

  // A public good. Each dollar paid in brings its owner back less than a dollar, so keeping it is always better for you, and
  // all keeping it is worst for all. People chip in about half the time at first, and less with every free rider.
  fund: {
    id: 'fund',
    name: 'Chip in',
    rule: (t) => `Put ${money(chip(t))} in the middle or keep it. The house ${growth(t) === 2 ? 'doubles the middle' : 'adds half again'}, then shares it out equally, payers or not.`,
    choices: (t) => [
      { label: 'Keep it', face: 'Keep', mark: 'purse', note: 'You still get your share of the middle.', pledge: ['My purse stays shut.', 'Not a cent from me.'] },
      { label: `Chip in ${money(chip(t))}`, face: 'Chip in', mark: 'bowl', note: 'Best for the table if everybody does it.', pledge: ['Count me in.', 'I am paying. Are you?', 'All for one, and so on.', 'My money is as good as in.'] },
    ],
    pay: (t, picks) => {
      const each = share(count(picks, 1) * chip(t) * growth(t), picks.length);
      return picks.map((k) => each - (k === 1 ? chip(t) : 0));
    },
    tell: (t, picks, name) => {
      const paid = count(picks, 1);
      if (paid === picks.length) return { line: 'Everybody chipped in, and everybody gets more back.', lesson: 'When all pay for something shared, all are better off.' };
      if (!paid) return { line: 'Nobody chipped in, so there is nothing to share.', lesson: 'Everybody waited for the others to pay. That is why streets and lighthouses are paid for with taxes.' };
      return { line: `${who(t, picks, 0, name)} paid nothing and got a share all the same.`, lesson: 'Whoever keeps their money still shares in the middle: a free rider.' };
    },
    nice: 1,
    habit: () => [0.5, 0.5],
    concept: 'public-goods',
    min: 2,
  },

  // Guess two thirds of the average. Thinking it through to the end leads to the lowest number for all; people stop after one
  // or two steps, so the winner is usually just one step ahead. With two players the lower number always wins, so it takes three.
  guess: {
    id: 'guess',
    name: 'Second guess',
    rule: (t) => `Pick a number. Whoever is closest to two thirds of the table’s average wins ${money(t.unit * 6)}.`,
    choices: () =>
      NUMBERS.map((n, k) => ({
        label: String(n),
        face: String(n),
        mark: 'number' as const,
        note: ['Wins if the others think far ahead too.', 'One step ahead of a clever table.', 'Good if the others aim high.', 'Only if the rest go very high.', 'Two thirds of the average is never this high.'][k],
        pledge: [`I like ${n}.`, `${n}, obviously.`],
      })),
    pay: (t, picks) => {
      const far = distances(picks);
      const best = Math.min(...far);
      const winners = far.filter((d) => d === best).length;
      return far.map((d) => (d === best ? share(t.unit * 6, winners) : 0));
    },
    tell: (t, picks, name) => {
      const lesson = 'It is not about the right number, but about what the others think the others think.';
      if (picks.every((k) => k === picks[0])) return { line: `Everybody said ${NUMBERS[picks[0]]}, so everybody shares the prize.`, lesson };
      const target = Math.round((sum(picks.map((k) => NUMBERS[k])) / picks.length) * (2 / 3));
      const far = distances(picks);
      const best = far.indexOf(Math.min(...far));
      return { line: `Two thirds of the average is ${target}. ${who(t, picks, picks[best], name)} came closest with ${NUMBERS[picks[best]]}.`, lesson };
    },
    nice: null,
    habit: () => [0.12, 0.22, 0.3, 0.24, 0.12],
    concept: 'second-guessing',
    min: 3,
  },

  // Bertrand competition. One step below the cheapest rival always wins the whole crowd, so the only place to rest is the lowest
  // price, where nobody earns much. People start high, and the price slides down as soon as one of them undercuts.
  undercut: {
    id: 'undercut',
    name: 'Undercut',
    rule: (t) => `${t.unit} thirsty guests all want ${drink(t)}, and it costs you nothing to make. They all go to the cheapest seller; equal prices share them.`,
    choices: (t) =>
      PRICES.map((p, k) => ({
        label: `Charge $${p}`,
        face: `$${p}`,
        mark: 'glass' as const,
        note: k === PRICES.length - 1 ? `Wonderful if nobody is cheaper: ${money(p * t.unit)} to share.` : `${money(p * t.unit)} if you are the cheapest.`,
        pledge: k === PRICES.length - 1 ? [`I charge $${p}. Do the same and we all do well.`, `$${p}, and not a cent less.`, `Nobody has to be cheap tonight. $${p}.`, `Let us keep it classy: $${p}.`] : [`I will be selling at $${p}.`, `$${p}. Beat that.`],
      })),
    pay: (t, picks) => {
      const low = Math.min(...picks);
      return picks.map((k) => (k === low ? share(PRICES[low] * t.unit, count(picks, low)) : 0));
    },
    tell: (t, picks, name) => {
      const low = Math.min(...picks);
      const top = PRICES.length - 1;
      if (low === top) return { line: `Everybody kept the price at $${PRICES[top]}, and the guests paid it.`, lesson: 'An agreed price is a cartel: lovely for the sellers, dear for everybody else.' };
      const sellers = who(t, picks, low, name);
      if (count(picks, low) === picks.length) return { line: `Everybody sold at $${PRICES[low]} and shared the crowd.`, lesson: 'When the goods are the same, rivals push the price down until nobody earns much.' };
      return { line: `${sellers} sold at $${PRICES[low]} and got every guest.`, lesson: 'When the goods are the same, the lowest price takes everything, so prices tumble.' };
    },
    nice: PRICES.length - 1,
    habit: () => [0.15, 0.3, 0.3, 0.25],
    concept: 'undercutting',
    min: 2,
  },

  // A congestion game. The better place stops being better once enough people think so; at rest, nobody could gain by moving
  // over. People spread out surprisingly well, but a loud "I am going there" keeps others away.
  crowd: {
    id: 'crowd',
    name: 'Two’s company',
    rule: (t) => `Two parties tonight. The terrace has ${money(t.unit * 6)} for its guests, the cellar ${money(t.unit * 4)}. Whoever turns up shares it equally.`,
    choices: (t) => [
      { label: 'The terrace', face: 'Terrace', mark: 'terrace', note: `${money(t.unit * 6)}, split between all who go there.`, pledge: ['I am on my way to the terrace. Plenty of room elsewhere.', 'The terrace is mine.', 'Terrace. You would hate it up there.'] },
      { label: 'The cellar', face: 'Cellar', mark: 'cellar', note: `${money(t.unit * 4)}, split between all who go there.`, pledge: ['The cellar will do for me.', 'I like it quiet. Cellar.', 'You go and enjoy the view. I take the cellar.', 'Cellar for me. It is cooler.'] },
    ],
    pay: (t, picks) => picks.map((k) => share(t.unit * (k === 0 ? 6 : 4), count(picks, k))),
    tell: (t, picks, name) => {
      const up = count(picks, 0);
      const down = picks.length - up;
      if (!up || !down) return { line: `The whole table squeezed into the ${up ? 'terrace' : 'cellar'} and left ${money(t.unit * (up ? 4 : 6))} lying at the other party.`, lesson: 'A good tip is worth little once everybody follows it.' };
      const best = up * 4 > down * 6 ? 1 : 0;
      const alone = count(picks, best) === 1;
      if (up * 4 === down * 6 || !alone) return { line: `${NUMBER_WORDS[up]} went up and ${NUMBER_WORDS[down].toLowerCase()} went down.`, lesson: 'People spread out until neither place is worth changing to.' };
      return { line: `${who(t, picks, best, name)} had the ${best ? 'cellar' : 'terrace'} all alone.`, lesson: 'The best place is not the best place once everybody goes there.' };
    },
    nice: 1,
    habit: () => [0.6, 0.4],
    concept: 'crowding',
    min: 2,
  },

  // The volunteer's dilemma. One is enough, so everybody hopes for somebody else; the more people wait, the likelier it is that nobody
  // does it. In mixed play each of four pays only one time in five; real people do it more often than that.
  band: {
    id: 'band',
    name: 'Pay the band',
    rule: (t) => `If somebody pays the band ${money(t.unit * 2)}, the party goes on and everybody wins ${money(t.unit * 4)}. If nobody does, nobody gets anything.`,
    choices: (t) => [
      { label: 'Pay the band', face: 'Pay', mark: 'note', note: `Costs you ${money(t.unit * 2)}. One of you is enough.`, pledge: ['I will pay. Enjoy the music.', 'Leave the band to me.', 'Fine. I will do it.', 'My treat, everybody.'] },
      { label: 'Look away', face: 'Not me', mark: 'shades', note: 'Free, as long as somebody else pays.', pledge: ['My wallet is upstairs.', 'What band?', 'Somebody else’s turn.'] },
    ],
    pay: (t, picks) => {
      const paid = count(picks, 0) > 0;
      return picks.map((k) => (paid ? t.unit * 4 : 0) - (k === 0 ? t.unit * 2 : 0));
    },
    tell: (t, picks, name) => {
      const paid = count(picks, 0);
      if (!paid) return { line: 'Everybody looked away. The band packed up and went home.', lesson: 'The more people could help, the easier it is for each to think somebody else will.' };
      if (paid === 1) return { line: `${who(t, picks, 0, name)} paid, and the whole table danced.`, lesson: 'One is enough, so everybody hopes that somebody else will be the one.' };
      return { line: `${NUMBER_WORDS[paid]} of you paid the same band. Once would have done.`, lesson: 'Without a word beforehand, good will gets paid for twice.' };
    },
    nice: 0,
    habit: (t) => (t.seats.length === 2 ? [0.55, 0.45] : [0.4, 0.6]),
    concept: 'somebody-else',
    min: 2,
  },

  // The stag hunt. Everybody signing and everybody playing safe are both places to rest: signing pays more, safety needs no trust.
  // One doubt is enough to ruin it, so here talk is worth real money. With four at the table one doubter is allowed.
  deal: {
    id: 'deal',
    name: 'The big deal',
    rule: (t) => `The big deal pays ${money(t.unit * 5)} each, but only if ${needed(t) === t.seats.length ? (t.seats.length === 2 ? 'you both' : `all ${t.seats.length} of you`) : `at least ${needed(t)} of you`} sign. The small deal is safe.`,
    choices: (t) => [
      { label: 'Sign the big deal', face: 'Sign', mark: 'pen', note: `${money(t.unit * 5)} if enough sign. If not, you lose ${money(t.unit * 2)}.`, pledge: ['I am signing. Trust me.', 'My name is on it. Where is yours?', 'We can only win this together. I sign.', 'Pen in hand.'] },
      { label: 'Take the small deal', face: 'Safe', mark: 'umbrella', note: `${money(t.unit * SAFE(t))} for sure, whatever the others do.`, pledge: ['I take the sure thing.', 'Nothing risky for me tonight.'] },
    ],
    pay: (t, picks) => {
      const on = count(picks, 0) >= needed(t);
      return picks.map((k) => (k === 1 ? t.unit * SAFE(t) : on ? t.unit * 5 : -t.unit * 2));
    },
    tell: (t, picks, name) => {
      const signed = count(picks, 0);
      if (signed >= needed(t)) return { line: signed === picks.length ? 'Everybody signed. The big deal is on!' : `${NUMBER_WORDS[signed]} signed, and that was enough. The big deal is on!`, lesson: 'Trust is worth money: together you got what none of you could get alone.' };
      if (!signed) return { line: 'Nobody dared to sign. Everybody took the small deal.', lesson: 'All would have gained by signing, but nobody wanted to be the only one.' };
      return { line: `${who(t, picks, 0, name)} signed, and too few followed.`, lesson: 'A good plan fails when people doubt each other, even if all of them want it.' };
    },
    nice: 0,
    habit: (t) => [[0.55, 0.45], [0.65, 0.35], [0.52, 0.48]][t.seats.length - 2],
    concept: 'trust',
    min: 2,
  },

  // The all-pay auction. Every step up beats the last one until the bid is no longer worth the prize, then staying out is best, and
  // round it goes: no card is safe. People together usually pay more than the prize is worth.
  tab: {
    id: 'tab',
    name: 'Everybody pays',
    rule: (t) => `The highest bid wins ${money(t.unit * PRIZE)}, and a tie shares it. But everybody pays what they bid, winners and losers alike.`,
    choices: (t) =>
      BIDS.map((b, k) => ({
        label: b ? `Bid ${money(b * t.unit)}` : 'Stay out',
        face: b ? money(b * t.unit) : 'Out',
        mark: (['hand', 'coin', 'coins', 'heap'] as const)[k],
        note: b ? `${money((PRIZE - b) * t.unit)} up if you win alone. ${money(b * t.unit)} gone if you do not.` : 'Costs nothing, wins nothing.',
        pledge: [
          ['Not my kind of auction. I am out.', 'I will just watch.', 'No bid from me.', 'Keep your prize.'],
          ['A small bid, for fun.', 'Just a little something.'],
          ['I am bidding, and I mean it.', 'I want that prize.'],
          ['I am going all the way up. Save your money.', 'Do not even try. I am bidding the lot.'],
        ][k],
      })),
    pay: (t, picks) => {
      const top = Math.max(...picks);
      return picks.map((k) => (k > 0 && k === top ? share(t.unit * PRIZE, count(picks, top)) : 0) - BIDS[k] * t.unit);
    },
    tell: (t, picks, name) => {
      const spent = sum(picks.map((k) => BIDS[k] * t.unit));
      const top = Math.max(...picks);
      if (!top) return { line: `Nobody bid. ${money(t.unit * PRIZE)} stays with the house.`, lesson: 'Everybody was afraid of paying for nothing. One small bid would have won it all.' };
      if (spent > t.unit * PRIZE) return { line: `The table paid ${money(spent)} for a prize of ${money(t.unit * PRIZE)}.`, lesson: 'When losers pay too, a fight for a prize can cost more than the prize.' };
      return { line: count(picks, top) > 1 ? `${who(t, picks, top, name)} tied and share the prize.` : `${who(t, picks, top, name)} won the prize with a bid of ${money(BIDS[top] * t.unit)}.`, lesson: 'A losing bid is money gone. Before you raise, count what you could still win.' };
    },
    nice: 0,
    habit: () => [0.4, 0.3, 0.2, 0.1],
    concept: 'rent-seeking',
    min: 2,
  },
};

/** How far each number is from two thirds of the average, times three so that it stays a whole number. */
function distances(picks: number[]): number[] {
  const numbers = picks.map((k) => NUMBERS[k]);
  const twice = 2 * sum(numbers);
  return numbers.map((n) => Math.abs(3 * numbers.length * n - twice));
}

export const STANDOFF_IDS = Object.keys(STANDOFFS) as StandoffId[];
