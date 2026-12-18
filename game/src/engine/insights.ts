import { GROUPS, SPACES } from './board';
import { elasticityAt } from './econ';
import type { GameEvent, GameState } from './types';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A one-line economics explanation of an event, written with the live numbers. */
export function insightFor(e: GameEvent, s: GameState): string | null {
  const name = (id: number) => s.players[id]?.name ?? 'Someone';
  switch (e.t) {
    case 'auction': {
      const space = SPACES[e.space].name;
      if (e.winner === null) return `Nobody valued ${space} above the $10 minimum, so it stays on the market.`;
      const bid = e.bids[e.winner] ?? e.price;
      return `${name(e.winner)} bid ${money(bid)} but pays the second-highest bid, ${money(e.price)}: a surplus of ${money(bid - e.price)}. In a Vickrey auction, bidding your true value is the best strategy.`;
    }
    case 'monopoly': {
      const g = GROUPS[e.group];
      const el = elasticityAt(g.piMax, 1).toFixed(2);
      return `${name(e.player)} controls all of ${g.name}. Demand here has elasticity ${el} at cost, so profit peaks at ${g.piM.toFixed(2)}× cost, where marginal revenue meets marginal cost.`;
    }
    case 'price': {
      const g = GROUPS[e.group];
      const above = e.price - g.piM;
      if (Math.abs(above) < 0.005) return `${g.name} is priced at MR = MC: the profit-maximising price.`;
      if (above > 0) return `${g.name} is priced ${pct(above / g.piM)} above the profit-maximising price: rivals pay more, but the market dividend shrinks and heat climbs.`;
      return `${g.name} is priced below MR = MC: less deadweight loss and less heat, at the cost of some profit.`;
    }
    case 'strategy':
      return e.strategy === 'collude'
        ? `${name(e.player)} is trying to fix prices in ${GROUPS[e.group].name}. A cartel only works if every owner colludes, and each one is tempted to cheat.`
        : `${name(e.player)} competes in ${GROUPS[e.group].name}. Undercutting wins market share if rivals keep prices high.`;
    case 'antitrust':
      return `Regulators fined ${name(e.player)} ${money(e.fine)} and imposed a consent decree: prices fall to marginal cost for three turns.`;
    case 'park':
      return e.each > 0
        ? `The Public Fund paid ${money(e.each)} to every player. A public good is non-excludable: even players who paid no taxes benefit.`
        : 'The Public Fund is empty: no taxes, no public goods.';
    case 'build':
      if (e.level === 4) return 'Plant 4 adds less rent than plant 3 did: diminishing marginal returns have set in.';
      if (e.level === 1) return 'More capacity raises rent and dividends, but every plant also adds a fixed upkeep cost at payday.';
      return null;
    case 'sell':
      return 'Plants sell back at half their cost. The other half is a sunk cost: it should not decide what you do next.';
    case 'mortgage':
      return e.mortgaged
        ? `Borrowing against ${SPACES[e.space].name} brings cash now. Repaying costs 10% more: that is the interest.`
        : null;
    case 'heat':
      if (e.heat >= 70 && e.delta > 0) return `${name(e.player)}’s regulatory heat is ${Math.round(e.heat)}. At 100 the regulators step in.`;
      return null;
    case 'payday': {
      const profit = e.items.reduce((t, x) => t + x.amount, 0);
      if (profit === 0 && e.costs === 0) return null;
      return `${name(e.player)} earned ${money(profit)} in economic profit and paid ${money(e.costs)} in fixed costs. Open markets earn zero economic profit; market power is what earns more.`;
    }
    case 'trade':
      return e.accepted ? `Trade agreed. Both sides valued what they received more than what they gave: gains from trade.` : null;
    default:
      return null;
  }
}
