import { CARBON_BASE, CARBON_PER_PLANT, GROUPS, SALES_TAX, SPACES, WAGE } from '../../engine/board';
import { plantsOf, rentFor } from '../../engine/engine';
import { fineFor } from '../../engine/perks';
import { isFlying } from '../../engine/skills';
import type { GameState } from '../../engine/types';
import { priceOf, wheelWageMult } from '../../engine/wheel';

// The road ahead: the eleven spaces two dice can reach from here, what each would mean, and how likely it is.

/** One word for each space, for the places where its name does not fit. */
export const SHORT: readonly string[] = [
  'Bell', 'Taco', 'Policy', 'Noodle', 'Tax', 'Rail', 'Bean', 'Espresso', 'Bakery',
  'Court', 'Grocer', 'Power', 'Farmers', 'Mega', 'Fiber', 'Clinic', 'Pharma', 'BioLab',
  'Park', 'Arcade', 'Shock', 'Cinema', 'Arena', 'Port', 'Apps', 'Chips', 'Cloud',
  'Raid', 'Watch', 'Water', 'Yacht', 'Shock', 'Air hub', 'Tower', 'Carbon', 'Policy',
];

export interface Stop {
  /** What the two dice have to add up to. */
  total: number;
  space: number;
  /** How many of the 36 throws give this total. */
  ways: number;
  name: string;
  /** The colour of its industry. */
  color: string;
  owner: number | null;
  /** Out of your pocket, into it, for sale, already yours, or none of these. */
  kind: 'sale' | 'pay' | 'gain' | 'mine' | 'safe';
  /** Dollars, where there are any. */
  amount: number;
  /** What to print under the name. */
  label: string;
}

const PLAIN = '#a99a86';
/** Short enough for a narrow strip: $640, $1.2k. */
const cash = (n: number) => (n < 1000 ? `$${Math.round(n)}` : `$${(n / 1000).toFixed(1)}k`);

function stopAt(g: GameState, me: number, total: number): Stop {
  const space = (g.players[me].pos + total) % SPACES.length;
  const sp = SPACES[space];
  const pr = g.props[space];
  const owner = pr?.owner ?? null;
  const at = (kind: Stop['kind'], label: string, amount = 0): Stop => ({
    total,
    space,
    ways: 6 - Math.abs(7 - total),
    name: SHORT[space],
    color: sp.group ? GROUPS[sp.group].color : PLAIN,
    owner,
    kind,
    amount,
    label,
  });
  const pay = (amount: number) => at('pay', `−${cash(amount)}`, amount);
  switch (sp.kind) {
    case 'start':
      return at('gain', `+${cash(WAGE * wheelWageMult(g))}`, WAGE * wheelWageMult(g));
    case 'park': {
      const share = Math.floor(g.fund / Math.max(1, g.players.filter((p) => !p.bankrupt).length));
      return share > 0 ? at('gain', `+${cash(share)}`, share) : at('safe', 'rest');
    }
    case 'court':
      return at('safe', 'visit');
    case 'raid':
      return at('pay', 'court');
    case 'policy':
    case 'shock':
      return at('safe', 'a card');
    case 'salesTax':
      return pay(fineFor(g, me, SALES_TAX));
    case 'carbonTax':
      return pay(fineFor(g, me, CARBON_BASE + CARBON_PER_PLANT * plantsOf(g, me)));
    default: {
      if (owner === null) return at('sale', cash(priceOf(g, space)), priceOf(g, space));
      if (owner === me) return at('mine', 'yours');
      const rent = pr.mortgaged || isFlying(g, me) || g.tricks?.covered[me] ? 0 : rentFor(g, space, total, me);
      return rent > 0 ? pay(rent) : at('safe', 'free');
    }
  }
}

/** Two to twelve, in order. */
export const roadAhead = (g: GameState, me: number): Stop[] => Array.from({ length: 11 }, (_, k) => stopAt(g, me, k + 2));

/** "3 in 36" says little; "about 1 in 12" says it. */
export const oddsOf = (ways: number) => `about 1 in ${Math.round(36 / ways)}`;
