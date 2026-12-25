// The Econ Codex: every concept the game teaches, unlocked the first time it happens in play.

export type ConceptGraph =
  | 'supplyDemand'
  | 'demand'
  | 'shiftDemand'
  | 'shiftSupply'
  | 'ceiling'
  | 'floor'
  | 'tax'
  | 'externality'
  | 'subsidy'
  | 'payoff'
  | 'marginal'
  | 'ppf'
  | 'none';

export interface ConceptDef {
  title: string;
  body: string;
  inGame: string;
  graph: ConceptGraph;
}

export const CONCEPTS: Record<string, ConceptDef> = {
  commons: {
    title: 'The tragedy of the commons',
    body: 'When everybody may use something and nobody owns it, each person takes a little too much, because the cost is shared by all. Fish, clean air and empty roads all run out this way.',
    inGame: 'In the standoff “The common pot”, a table that grabs too much gets nothing at all.',
    graph: 'none',
  },
  'second-guessing': {
    title: 'Thinking about what others think',
    body: 'When the best choice depends on what others choose, you have to guess what they will guess. Most people think one or two steps ahead and stop. Share prices work like this: you buy what you expect others to want.',
    inGame: 'In “Second guess”, be one step ahead of the table, not five.',
    graph: 'none',
  },
  undercutting: {
    title: 'Price wars',
    body: 'When rivals sell exactly the same thing, each can win every customer by being a little cheaper. So the price falls until it only just covers the cost, even with two sellers. Petrol stations on the same corner know this well.',
    inGame: 'In “Undercut”, one cheap seller ends the high price for all.',
    graph: 'none',
  },
  crowding: {
    title: 'Crowding',
    body: 'Some things are worth less the more people use them. Once everybody knows the shortcut, it is no longer short. People spread out until nobody could do better by switching: an equilibrium.',
    inGame: 'In “Two’s company”, the smaller party often pays more, because the crowd runs to the bigger one.',
    graph: 'none',
  },
  'somebody-else': {
    title: 'The volunteer’s dilemma',
    body: 'When one helper is enough, each person hopes another will do it. The more people there are, the easier it is to wait, so sometimes nobody acts. A message to ten people is often answered by none.',
    inGame: 'In “Pay the band”, one payment saves the party, and still the music sometimes stops.',
    graph: 'none',
  },
  trust: {
    title: 'Trust and coordination',
    body: 'Sometimes the best result needs everybody, and the only danger is doubt. If I think you will hold back, I hold back too, and we both lose out. Banks, team projects and paper money all live on trust.',
    inGame: 'In “The big deal”, a good name at the table is worth money.',
    graph: 'none',
  },
  'rent-seeking': {
    title: 'Contests where losers pay too',
    body: 'In lawsuits, lobbying and races to be first, the losers pay as well. Each step up looks sensible, but together people can spend more than the prize is worth. Economists call it rent-seeking.',
    inGame: 'In “Everybody pays”, every bid is gone, win or lose.',
    graph: 'none',
  },
  'opportunity-cost': {
    title: 'Scarcity and opportunity cost',
    body: 'Resources are limited, so every choice gives something up. The opportunity cost of a choice is the value of the best alternative you passed over.',
    inGame: 'Cash spent on a firm is cash you cannot spend on plants, repaying loans or a buffer against rent.',
    graph: 'ppf',
  },
  marginal: {
    title: 'Thinking at the margin',
    body: 'Good decisions compare the extra benefit of one more unit with its extra cost. Keep going while the marginal benefit is bigger than the marginal cost.',
    inGame: 'The build panel shows the extra rent each new plant adds. Build while that beats what the plant costs you.',
    graph: 'marginal',
  },
  'supply-demand': {
    title: 'Supply and demand',
    body: 'Buyers want more at lower prices, so demand slopes down. Sellers offer more at higher prices, so supply slopes up. The market settles where they cross: the equilibrium price and quantity.',
    inGame: 'In an open market rent sits at the competitive price, where supply meets demand.',
    graph: 'supplyDemand',
  },
  'demand-shift': {
    title: 'Shifts in demand',
    body: 'A change in price moves you along the demand curve. A change in anything else (income, tastes, the price of related goods) shifts the whole curve, moving price and quantity together.',
    inGame: 'Market Shock cards shift demand curves, so rents rise or fall for a few rounds.',
    graph: 'shiftDemand',
  },
  'supply-shift': {
    title: 'Supply shocks',
    body: 'When input costs rise or a harvest fails, supply shifts left: price rises and quantity falls. Cheaper inputs or better technology shift supply right.',
    inGame: 'Coffee Blight and Chip Shortage push supply left; Tech Breakthrough pushes it right.',
    graph: 'shiftSupply',
  },
  elasticity: {
    title: 'Price elasticity of demand',
    body: 'Elasticity measures how strongly buyers react to price: the percentage change in quantity divided by the percentage change in price. Goods with few substitutes are inelastic; goods with many are elastic.',
    inGame: 'Health Hub (−0.45 at cost) barely loses customers when prices rise. Luxury Row (−2.0) loses them fast.',
    graph: 'demand',
  },
  'income-elasticity': {
    title: 'Income elasticity',
    body: 'Demand for normal goods rises with income. Demand for inferior goods falls as people can afford better options. Luxuries swing hardest of all.',
    inGame: 'In a Recession Street Eats gains while Luxury Row slumps; Boom Times reverse it.',
    graph: 'shiftDemand',
  },
  'substitutes-complements': {
    title: 'Substitutes and complements',
    body: 'Substitutes replace each other, so a cheaper substitute pulls demand away. Complements are used together, so when one booms the other does too.',
    inGame: 'Canned cold brew cuts Coffee Row demand; a blockbuster lifts the whole Fun District.',
    graph: 'shiftDemand',
  },
  surplus: {
    title: 'Consumer and producer surplus',
    body: 'Consumer surplus is what buyers would have paid minus what they actually paid. Producer surplus is what sellers receive above their cost. Together they measure the gains from a market.',
    inGame: 'The pricing panel shades consumer surplus blue and producer surplus green.',
    graph: 'demand',
  },
  'deadweight-loss': {
    title: 'Deadweight loss',
    body: 'When price is pushed above marginal cost, some trades that would have helped both sides stop happening. The value of those lost trades is deadweight loss: it goes to nobody.',
    inGame: 'Raise a monopoly price and the red triangle grows, and so does regulatory heat.',
    graph: 'demand',
  },
  'price-ceiling': {
    title: 'Price ceilings',
    body: 'A legal maximum price set below equilibrium creates a shortage: more is wanted than is offered, and the trades that no longer happen are deadweight loss.',
    inGame: 'Rent Control caps one market at the competitive price for three rounds.',
    graph: 'ceiling',
  },
  'price-floor': {
    title: 'Price floors',
    body: 'A legal minimum price set above equilibrium, such as a minimum wage, creates a surplus: more is offered than is bought.',
    inGame: 'A Minimum Wage Rise pays workers more and raises every firm’s costs.',
    graph: 'floor',
  },
  'tax-incidence': {
    title: 'Tax incidence',
    body: 'Who really pays a tax depends on elasticity, not on who hands over the money. The less elastic side of the market carries more of the burden.',
    inGame: 'Sales Tax goes to the Public Fund. Buyers of inelastic goods would bear most of a tax like it.',
    graph: 'tax',
  },
  externalities: {
    title: 'Externalities and Pigouvian taxes',
    body: 'An externality is a cost or benefit that lands on people outside a trade, like pollution. A Pigouvian tax equal to that external cost makes the producer take it into account.',
    inGame: 'Carbon Tax charges $10 for every plant: more capacity, more pollution, more tax.',
    graph: 'externality',
  },
  subsidy: {
    title: 'Subsidies',
    body: 'A subsidy lowers the cost of producing or buying something, shifting supply right. More is traded at a lower price, and taxpayers foot the bill.',
    inGame: 'Green Subsidy pays you to expand.',
    graph: 'subsidy',
  },
  'public-goods': {
    title: 'Public goods and free riders',
    body: 'Public goods are non-excludable (nobody can be kept out) and non-rival (one person’s use leaves just as much for others). People can enjoy them without paying, so markets supply too little: the free-rider problem.',
    inGame: 'In “Chip in”, whoever keeps their money still shares in the middle. Public Park pays everybody too, taxpayer or not.',
    graph: 'none',
  },
  'fixed-variable-costs': {
    title: 'Fixed and variable costs',
    body: 'Fixed costs stay the same whatever you produce, like upkeep on a plant. Variable costs rise with output, like fuel. In the short run fixed costs must be paid even when sales collapse.',
    inGame: 'Every plant costs upkeep at payday, boom or bust. Oil shocks hit variable costs.',
    graph: 'none',
  },
  'diminishing-returns': {
    title: 'Diminishing marginal returns',
    body: 'Adding more of one input to fixed resources eventually adds less and less extra output.',
    inGame: 'Plants one to three each add more rent than the last; plants four and five add less.',
    graph: 'marginal',
  },
  'network-effects': {
    title: 'Economies of scale and network effects',
    body: 'Average costs fall as a firm grows (economies of scale). A network becomes more valuable as more people use it (network effects).',
    inGame: 'Each extra network doubles network rent: 25, 50, 100, 200.',
    graph: 'none',
  },
  'perfect-competition': {
    title: 'Perfect competition',
    body: 'With many sellers and free entry, competition drives price down to marginal cost. In the long run firms earn zero economic profit: enough to cover every cost, including the return they could earn elsewhere.',
    inGame: 'Firms in open markets earn no market dividend at payday.',
    graph: 'supplyDemand',
  },
  monopoly: {
    title: 'Monopoly and MR = MC',
    body: 'A monopolist faces the whole downward-sloping demand curve, so selling more means cutting the price. Profit peaks where marginal revenue equals marginal cost: a higher price and lower output than under competition.',
    inGame: 'Own a whole industry to unlock the pricing panel. The market dividend peaks at MR = MC.',
    graph: 'demand',
  },
  'natural-monopoly': {
    title: 'Natural monopoly',
    body: 'When huge fixed costs make one supplier cheapest (power lines, water mains), a single firm is natural. Governments usually regulate its price rather than break it up.',
    inGame: 'Utilities earn a regulated return, and their rent tracks usage: the dice.',
    graph: 'none',
  },
  oligopoly: {
    title: 'Oligopoly and the prisoner’s dilemma',
    body: 'With a few firms, each does best by undercutting while rivals keep prices high, so all undercut and all earn less: a prisoner’s dilemma. Cooperation is fragile even when it would pay everyone.',
    inGame: 'When an industry is split between players, each owner chooses collude or compete, settled at payday.',
    graph: 'payoff',
  },
  cartels: {
    title: 'Cartels and collusion',
    body: 'A cartel is a group of firms agreeing to raise prices together. It behaves like a monopoly, is illegal in most countries, and tends to break down because each member is tempted to cheat.',
    inGame: 'If every owner colludes, visitors pay the monopoly price, but each colluder’s heat rises.',
    graph: 'payoff',
  },
  antitrust: {
    title: 'Antitrust and market concentration',
    body: 'Competition authorities police monopolies and cartels. They measure concentration with the Herfindahl–Hirschman Index: the sum of squared market shares. US agencies treat an HHI above 1,800 as highly concentrated (2023 Merger Guidelines).',
    inGame: 'High prices and cartels raise your heat. At 100, regulators fine you and impose a consent decree.',
    graph: 'none',
  },
  auctions: {
    title: 'Auctions and willingness to pay',
    body: 'In a sealed-bid second-price (Vickrey) auction the highest bidder wins but pays the second-highest bid. Bidding your true value is the best strategy: bid more and you risk overpaying, bid less and you risk losing a bargain.',
    inGame: 'Decline a property and every player submits a sealed bid. The winner pays the runner-up’s price.',
    graph: 'none',
  },
  'gains-from-trade': {
    title: 'Gains from trade',
    body: 'Voluntary trade happens when each side values what it gets more than what it gives up, so both can end up better off. Trade creates value rather than only moving it around.',
    inGame: 'Trades show how much each side gains by its own valuation.',
    graph: 'none',
  },
  interest: {
    title: 'Interest and borrowing',
    body: 'Interest is the price of having money now instead of later. It pays the lender for waiting and for the risk of not being repaid.',
    inGame: 'A mortgage pays 50% of the price now; repaying costs 55%, which is 10% interest.',
    graph: 'none',
  },
  'sunk-cost': {
    title: 'Sunk costs',
    body: 'Money already spent that cannot be recovered is sunk. Good decisions look forward: what you paid before should not decide what you do next.',
    inGame: 'Plants sell back at half price. The other half is sunk.',
    graph: 'none',
  },
  'barriers-to-entry': {
    title: 'Barriers to entry',
    body: 'A monopoly lasts only if rivals cannot get in. Patents, licences, control of key resources and network effects all keep competitors out.',
    inGame: 'Patent Granted lets one firm charge the monopoly price without owning its whole industry.',
    graph: 'none',
  },
  'economic-profit': {
    title: 'Economic profit',
    body: 'Accounting profit subtracts what you paid out. Economic profit also subtracts the opportunity cost of your own time and capital, so zero economic profit still means a normal return.',
    inGame: 'Payday market dividends are economic profit: zero in open markets, positive with market power.',
    graph: 'none',
  },
  'expected-value': {
    title: 'Expected value',
    body: 'Average the possible outcomes, weighting each by its probability.',
    inGame: 'A busy firm with modest rent can earn more than an expensive one with few visitors.',
    graph: 'none',
  },
  'risk-aversion': {
    title: 'Risk aversion',
    body: 'Some owners prefer steady income even if a volatile business earns as much on average.',
    inGame: 'Hold a cash reserve so an unexpected tax bill does not force a sale.',
    graph: 'none',
  },
  endowment: {
    title: 'Endowments',
    body: 'What people own before any trading starts is their endowment. Free exchange can make everyone better off from there, but where you end up still depends on where you began. That is why the starting point matters as much as the rules.',
    inGame: 'The opening deal gives everybody two firms of about equal total worth. A trade that completes an industry can pay for both sides.',
    graph: 'none',
  },
  'last-period': {
    title: 'The last-period problem',
    body: 'When people deal with each other again and again, the fear of losing tomorrow’s business keeps them fair today. In the final round there is no tomorrow, so promises and cartels lose their grip. Seeing that coming, players may stop cooperating even earlier.',
    inGame: 'In the last round every rent is doubled and nobody can pay you back later. Watch who still keeps a deal.',
    graph: 'none',
  },
  tariffs: {
    title: 'Tariffs',
    body: 'A tariff is a tax on imports. It shields domestic producers, raises prices for consumers and creates deadweight loss.',
    inGame: 'Import Tariff lifts Luxury Row rents and costs every player $25.',
    graph: 'tax',
  },
};

export const CONCEPT_IDS = Object.keys(CONCEPTS);
