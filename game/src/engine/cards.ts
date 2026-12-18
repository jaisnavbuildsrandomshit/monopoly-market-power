import type { Deck, GroupId } from './types';

// Cards are data. One interpreter in the engine applies their effects.

export type CardGraph =
  | 'demandRight'
  | 'demandLeft'
  | 'supplyLeft'
  | 'supplyRight'
  | 'ceiling'
  | 'floor'
  | 'tax'
  | 'externality'
  | 'subsidy'
  | 'payoff'
  | 'none';

export type CardEffect =
  | { kind: 'cash'; amount: number; to?: 'bank' | 'fund' }
  | { kind: 'cashPerPlant'; amount: number; to?: 'bank' | 'fund' }
  | { kind: 'cashPerFirm'; amount: number }
  | { kind: 'allCollect'; amount: number }
  | { kind: 'fundLevy'; amount: number }
  | { kind: 'polluterTax'; perPlant: number; perNetwork: number }
  | { kind: 'heat'; delta: number }
  | { kind: 'legal' }
  | { kind: 'group'; target: GroupId | 'networks'; rentMult: number; divMult: number; rounds: number }
  | { kind: 'rentControl'; rounds: number }
  | { kind: 'priceGouge'; rounds: number }
  | { kind: 'patent'; rounds: number }
  | { kind: 'priceWar'; rounds: number };

export interface CardDef {
  id: string;
  deck: Deck;
  title: string;
  text: string;
  concept: string;
  graph: CardGraph;
  effects: CardEffect[];
}

const shock = (id: string, title: string, text: string, concept: string, graph: CardGraph, effects: CardEffect[]): CardDef => ({
  id,
  deck: 'shock',
  title,
  text,
  concept,
  graph,
  effects,
});

const policy = (id: string, title: string, text: string, concept: string, graph: CardGraph, effects: CardEffect[]): CardDef => ({
  id,
  deck: 'policy',
  title,
  text,
  concept,
  graph,
  effects,
});

const g = (target: GroupId | 'networks', rentMult: number, divMult: number, rounds = 3): CardEffect => ({
  kind: 'group',
  target,
  rentMult,
  divMult,
  rounds,
});

export const CARDS: CardDef[] = [
  shock('viral-food', 'Viral food trend', 'A street-food video goes viral. Demand for Street Eats shifts right: rents and profits up 50% for three rounds.', 'demand-shift', 'demandRight', [g('street', 1.5, 1.5)]),
  shock('coffee-blight', 'Coffee blight', 'A fungus wipes out part of the bean harvest. Supply shifts left: Coffee Row prices rise 30% while profit margins shrink 30%.', 'supply-shift', 'supplyLeft', [g('coffee', 1.3, 0.7)]),
  shock('recession', 'Recession', 'Incomes fall. Luxury Row rents drop to 60% and Fun District to 80%, while Street Eats, an inferior good, gains 30%. Three rounds.', 'income-elasticity', 'demandLeft', [g('luxury', 0.6, 0.6), g('fun', 0.8, 0.8), g('street', 1.3, 1.3)]),
  shock('boom', 'Boom times', 'Incomes rise. Luxury Row demand jumps 50% and Fun District 25%; Street Eats slips to 85% as people trade up. Three rounds.', 'income-elasticity', 'demandRight', [g('luxury', 1.5, 1.5), g('fun', 1.25, 1.25), g('street', 0.85, 0.85)]),
  shock('flu-season', 'Flu season', 'Demand for care spikes. Health Hub is inelastic, so prices climb 40% with barely any lost customers. Two rounds.', 'elasticity', 'demandRight', [g('health', 1.4, 1.2, 2)]),
  shock('chip-shortage', 'Chip shortage', 'A factory fire chokes chip supply. Tech Park prices rise 40%, but input costs cut its profits 40%. Three rounds.', 'supply-shift', 'supplyLeft', [g('tech', 1.4, 0.6)]),
  shock('tech-breakthrough', 'Tech breakthrough', 'A new process lowers marginal cost. Tech Park supply shifts right: prices ease 10% and profits rise 60%. Three rounds.', 'supply-shift', 'supplyRight', [g('tech', 0.9, 1.6)]),
  shock('oil-spike', 'Oil price spike', 'Fuel costs jump. Pay $15 for every plant you run (a variable cost), and freight networks charge 25% more for three rounds.', 'fixed-variable-costs', 'supplyLeft', [{ kind: 'cashPerPlant', amount: -15, to: 'bank' }, g('networks', 1.25, 1)]),
  shock('blockbuster', 'Blockbuster season', 'A hit film packs cinemas, and concerts and arcades ride along: complements rise together. Fun District rents up 35% for three rounds.', 'substitutes-complements', 'demandRight', [g('fun', 1.35, 1.35)]),
  shock('new-substitute', 'Cold brew in cans', 'Supermarkets launch cheap canned coffee. A close substitute pulls demand away from Coffee Row: rents down 30% for three rounds.', 'substitutes-complements', 'demandLeft', [g('coffee', 0.7, 0.7)]),
  shock('network-boom', 'Network boom', 'Everyone joins the same platforms: each new user makes the network worth more. Network rents up 50% for three rounds.', 'network-effects', 'demandRight', [g('networks', 1.5, 1.5)]),
  shock('price-war', 'Price war', 'One firm slashes prices and every rival follows. All cartels collapse to competitive prices for this round.', 'oligopoly', 'payoff', [{ kind: 'priceWar', rounds: 1 }]),
  shock('online-resale', 'Online resale', 'You sell an old phone to someone who values it more than you do. Both of you gain. Collect $75.', 'gains-from-trade', 'none', [{ kind: 'cash', amount: 75 }]),
  shock('dividend-season', 'Dividend season', 'Investors reward owners: collect $10 for every firm you own.', 'economic-profit', 'none', [{ kind: 'cashPerFirm', amount: 10 }]),

  policy('rent-control', 'Rent control', 'The city caps prices in the market with the highest rents: a price ceiling at P = MC for three rounds. Expect shortages and deadweight loss.', 'price-ceiling', 'ceiling', [{ kind: 'rentControl', rounds: 3 }]),
  policy('min-wage', 'Minimum wage rise', 'A price floor in the labour market. Collect $50 in higher wages, then pay $10 per plant in higher labour costs.', 'price-floor', 'floor', [{ kind: 'cash', amount: 50 }, { kind: 'cashPerPlant', amount: -10, to: 'bank' }]),
  policy('pollution-tax', 'Pollution tax', 'A Pigouvian tax on smoke and emissions: pay $20 per Tech Park plant and $15 per network into the Public Fund.', 'externalities', 'externality', [{ kind: 'polluterTax', perPlant: 20, perNetwork: 15 }]),
  policy('green-subsidy', 'Green subsidy', 'The government pays firms to expand clean capacity. Supply shifts right. Collect $100.', 'subsidy', 'subsidy', [{ kind: 'cash', amount: 100 }]),
  policy('stimulus', 'Stimulus check', 'A one-off transfer to households raises your income. Collect $100.', 'income-elasticity', 'demandRight', [{ kind: 'cash', amount: 100 }]),
  policy('antitrust-probe', 'Antitrust probe', 'Investigators open a file on your firms. Heat +30.', 'antitrust', 'none', [{ kind: 'heat', delta: 30 }]),
  policy('patent', 'Patent granted', 'Your best firm wins a patent: it charges the monopoly price for three rounds even without owning the whole industry.', 'barriers-to-entry', 'none', [{ kind: 'patent', rounds: 3 }]),
  policy('legal-team', 'Legal team', 'Keep this card. Use it to leave Antitrust Court without paying.', 'antitrust', 'none', [{ kind: 'legal' }]),
  policy('tariff', 'Import tariff', 'A tax on imported luxuries shields domestic sellers: Luxury Row rents up 20% for three rounds, and every player pays $25 in higher prices.', 'tariffs', 'tax', [g('luxury', 1.2, 1.2), { kind: 'fundLevy', amount: 25 }]),
  policy('infrastructure', 'Infrastructure levy', 'Roads and parks benefit everyone, so everyone pays: $40 each into the Public Fund.', 'public-goods', 'none', [{ kind: 'fundLevy', amount: 40 }]),
  policy('tax-refund', 'Tax refund', 'You overpaid last year. Collect $60.', 'tax-incidence', 'tax', [{ kind: 'cash', amount: 60 }]),
  policy('deregulation', 'Deregulation', 'Rules are relaxed and the regulators move on. Heat −40.', 'antitrust', 'none', [{ kind: 'heat', delta: -40 }]),
  policy('gouging-law', 'Price-gouging law', 'No monopoly may charge above the profit-maximising price for two rounds.', 'price-ceiling', 'ceiling', [{ kind: 'priceGouge', rounds: 2 }]),
  policy('public-health', 'Public health plan', 'The government negotiates clinic and drug prices on behalf of patients, acting like a price ceiling: Health Hub rents fall to 60% for three rounds.', 'price-ceiling', 'ceiling', [g('health', 0.6, 0.6)]),
];

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));

export function cardById(id: string): CardDef {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`Unknown card ${id}`);
  return c;
}

export const deckIds = (deck: Deck) => CARDS.filter((c) => c.deck === deck).map((c) => c.id);
