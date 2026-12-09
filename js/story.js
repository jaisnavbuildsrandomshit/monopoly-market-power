/* story.js — the beats. Each one is a stop on the board.
   Six topics, one per speaker, three beats each. All content comes from docs/SOURCE-NOTES.md. */
(function () {
  'use strict';

  const STORY = (window.STORY = {});
  STORY.title = 'Monopoly';
  STORY.subtitle = 'Market power, pricing and welfare';
  const EYE = 2.15;

  const BEATS = [
    /* ───────────── Speaker 1 — What is a monopoly? ───────────── */
    {
      id: 's01', speaker: 'Speaker 1', kicker: 'What is a monopoly?',
      title: 'Why one seller takes charge',
      body: [
        'Why does tap water come from one utility? Why is a new medicine so expensive until cheaper copies appear?',
        'In a competitive market, many rival firms fight for your business and cut prices.',
        'But when high barriers, things that keep new firms out, wall a market off, one seller takes charge.',
        'How does it set prices, and what can governments do?'
      ],
      company: null,
      pos: [8.4, EYE + 0.15, 7.2], look: [11.9, 0.85, 11.9],
      highlight: 0, props: ['players', 'cash'], act: 'title',
      notes: `Good morning, everyone. Welcome to our board. Imagine one player owns every property on the street. You pay the rent, or you stop playing. Real life can feel like that. Why does your tap water come from one municipal utility? Why can a new prescription medicine be expensive until cheaper generic copies appear? In a competitive market, many rival firms fight for your business, and they cut costs and prices. But when high barriers wall a market off, one seller takes charge of the whole industry. A barrier is anything that keeps new firms out. Today we ask three questions. What is a monopoly? How does it set its price? And what should society do about it?`
    },
    {
      id: 's02', speaker: 'Speaker 1', kicker: 'What is a monopoly?',
      title: 'One seller, no close substitute',
      body: [
        'A monopoly is a market with one seller, no close substitute, and barriers that keep rivals out.',
        'With just two sellers, it is a duopoly. UAE mobile service is one: e& and du.',
        'An artisan bakery may be the only shop with its sourdough loaf. A monopoly? No. Shoppers can buy bread at the supermarket.'
      ],
      company: 'eand',
      pos: [8.0, EYE, 7.3], look: [6.9, 0.7, 11.65],
      highlight: 1, props: ['players', 'house10', 'house11'], act: 'emptystreet',
      notes: `A monopoly is a market with one seller. Its product has no close substitute, which means buyers cannot easily switch to something else. It is also protected by barriers, so rivals cannot enter and compete away the extra profit. If a few firms compete instead, we call it an oligopoly, or a duopoly when there are just two. In the United Arab Emirates, mobile service is a duopoly: e& and du. Now a quick check. A local artisan bakery may be the only shop with its sourdough loaf. Is that a true monopoly? No. Shoppers can buy bread at a nearby supermarket. Close substitutes exist, so the bakery has no monopoly power.`
    },
    {
      id: 's03', speaker: 'Speaker 1', kicker: 'What is a monopoly?',
      title: 'Price taker or price maker?',
      body: [
        'A competitive firm is a price taker. It sells at the market price, so its demand is flat.',
        'A monopolist is a price maker. It faces the whole market demand, which slopes downward. To sell more, it must lower its price.',
        'In global search, Google is far ahead of Bing.'
      ],
      company: 'google',
      pos: [2.2, EYE + 0.55, 5.4], look: [1.6, 0.55, 11.65],
      highlight: 3, props: ['players', 'house30', 'house31'], act: 'walk',
      notes: `To decide whether a firm is a monopoly, we first define the market. Economists and competition authorities ask: how far must buyers travel, in money, effort or inconvenience, to find a reasonable substitute? Now compare two kinds of firm. A competitive firm is a price taker. It sells as much as it wants at the market price, so its demand is flat. A monopolist is a price maker. It faces the whole market demand, which slopes downward. But it cannot choose any price and quantity it likes. To sell more, it must lower its price. In global search, Google is far ahead of Microsoft Bing. So why do walls like this exist?`
    },

    /* ───────────── Speaker 2 — Why monopolies arise ───────────── */
    {
      id: 's04', speaker: 'Speaker 2', kicker: 'Why monopolies arise',
      title: 'Three walls keep rivals out',
      body: [
        'Monopolies last only if barriers stop new competitors.',
        'First, a monopoly resource: one firm owns a key input, such as a scarce mineral deposit.',
        'Second, government rules: the state gives one firm an exclusive legal right, such as a patent.',
        'Third, a natural monopoly: one firm can serve everyone at lower cost than several firms.'
      ],
      company: null,
      pos: [0.2, EYE + 1.15, 5.6], look: [0.2, 0.55, 11.65],
      highlight: 5, props: ['players', 'cash'], act: 'threegates',
      notes: `Why do monopolies last? Because barriers stop new competitors. If entry were easy, high profit would attract new capital. Supply would rise and the price would fall. Economists describe three types of barrier. First, a monopoly resource: one firm owns a key physical input, like a scarce mineral deposit. This is rare, because raw materials are traded around the world. Second, government rules: the state gives one firm an exclusive legal right, mainly a patent or a copyright. Third, a natural monopoly: one firm can serve the whole market at a lower cost than two or more firms. Let us look at the last two in turn.`
    },
    {
      id: 's05', speaker: 'Speaker 2', kicker: 'Why monopolies arise',
      title: 'Patents: a deal with society',
      body: [
        'A patent is a legal right that stops others copying an invention for a limited time.',
        'A new medicine needs huge research spending. If generic makers could copy it at once, the inventor could never earn that money back.',
        'So society accepts higher prices for a while. When the patent ends, generics arrive and the price falls.'
      ],
      company: null,
      pos: [5.4, EYE, 6.4], look: [4.3, 0.7, 11.65],
      highlight: 2, props: ['players', 'card0'], act: 'chance',
      notes: `Take the second barrier, government rules. A patent or copyright is an exclusive legal right to an invention, for a limited time. Why give it? A new medicine needs huge research spending and long trials. Generic makers could copy it cheaply and push the price down to the cost of making it. Then the inventor could never earn back the research cost, and fewer new medicines would be made. So society accepts higher prices for a limited time, to encourage new inventions. It is a trade: new medicines now, higher prices for a while. When the patent ends, generic versions arrive and prices fall.`
    },
    {
      id: 's06', speaker: 'Speaker 2', kicker: 'Why monopolies arise',
      title: 'Water pipes: a natural monopoly',
      body: [
        'A natural monopoly means one firm can serve the whole market at lower average cost than two or more.',
        'A municipal water utility has a costly pipe network, but each extra home adds only a little cost.',
        'Two firms would each lay pipes, so society would pay for the network twice.'
      ],
      company: null,
      pos: [6.6, EYE + 0.2, -6.9], look: [6.9, 0.55, -11.65],
      highlight: 28, props: ['players', 'pipes'], act: 'pipes',
      notes: `Now the third barrier, the natural monopoly. Think of a municipal water utility. The pipe network is a big fixed cost, a cost that stays the same however many customers there are. Each extra household adds only a small cost. So the average cost per household keeps falling as more homes connect. Economists call this economies of scale. Now suppose two firms split the town. Each must lay its own pipes, and society pays for the network twice. Forcing competition here wastes resources. One firm serving everyone is cheapest. The danger is that one firm faces no rivals, so it can set its own price. How does it choose that price?`
    },

    /* ───────────── Speaker 3 — Marginal revenue ───────────── */
    {
      id: 's07', speaker: 'Speaker 3', kicker: 'Marginal revenue',
      title: 'Why selling more cuts the price',
      body: [
        'Marginal revenue, or MR, is the extra revenue from selling one more unit.',
        'A competitive firm sells at the market price, so its MR equals the price.',
        'A monopolist must cut the price on every unit to sell one more. That is why its MR is always below its price.'
      ],
      company: null,
      pos: [-6.9, EYE + 0.1, 6.6], look: [-11.65, 0.55, 6.87],
      highlight: 12, props: ['players', 'cash'], act: 'pricetag',
      notes: `Now we look at marginal revenue. Marginal revenue, or MR, is the extra revenue from selling one more unit. A competitive firm sells at the market price, so for it, MR equals the price. A monopolist is different. Its demand slopes downward. To sell one more unit, it must cut the price on every unit, not just the extra one. That means a monopolist's marginal revenue is always below its price. Think of one rent for every tenant on our street. Offer a lower rent to attract one more tenant, and you must lower it for all of them. Let us see exactly what happens inside that change.`
    },
    {
      id: 's08', speaker: 'Speaker 3', kicker: 'Marginal revenue',
      title: 'Output effect versus price effect',
      body: [
        'Selling more has two opposite effects.',
        'The output effect: more units are sold, so revenue goes up.',
        'The price effect: the lower price applies to earlier units too, so revenue goes down.',
        'For a patented medicine, each extra dose adds revenue, but lowers the price on every dose already sold.'
      ],
      company: null,
      pos: [-7.4, EYE + 0.5, 7.0], look: [-10.4, 0.55, 2.2],
      highlight: 14, props: ['players', 'cash'], act: 'mrbelow',
      notes: `Two effects appear when output rises. The output effect: more units are sold, so revenue goes up. The price effect: the lower price applies to all the earlier units too, so revenue goes down. The price effect drags marginal revenue below the price. Picture a drug company with a patented medicine. Each extra dose sold adds revenue. But it also lowers the price on every dose already sold. The gain from the new dose is partly cancelled by the loss on the old ones. So the extra revenue from one more dose is always less than the price that dose sells for.`
    },
    {
      id: 's09', speaker: 'Speaker 3', kicker: 'Marginal revenue',
      title: 'Revenue rises, peaks, then falls',
      body: [
        'Keep selling more of the patented medicine and total revenue rises at first, reaches a peak, then falls.',
        'Past the peak, marginal revenue turns negative. The price effect is now bigger than the output effect.',
        'So a smart seller never sells past the peak. Where should it stop? That depends on cost.'
      ],
      company: null,
      pos: [-7.4, EYE + 0.5, 7.0], look: [-10.4, 0.55, -2.29],
      highlight: 16, props: ['players', 'cash'], act: 'question',
      notes: `Keep selling more of the patented medicine and total revenue rises at first. Then it reaches a peak, and after the peak total revenue falls. Past the peak, marginal revenue turns negative. The price effect is now bigger than the output effect, so selling even more earns less. On a straight-line demand curve, the marginal revenue line starts at the same point as demand, but it falls much more steeply. So a smart seller never sells past the peak. But where exactly should it stop? That depends on cost. Our next speaker adds costs to the picture.`
    },

    /* ───────────── Speaker 4 — Price and output decision ───────────── */
    {
      id: 's10', speaker: 'Speaker 4', kicker: 'Price and output',
      title: 'Where extra revenue meets extra cost',
      body: [
        'Marginal cost, or MC, is the extra cost of making one more unit.',
        'If marginal revenue is above marginal cost, one more unit adds profit. So sell more.',
        'If it is below, the last unit loses money. So sell less.',
        'The best output is exactly where the two are equal.'
      ],
      company: null,
      pos: [0, EYE + 2.0, 4.4], look: [0, 0.5, -1.5],
      highlight: 24, props: ['players', 'hotel'], act: 'decision',
      notes: `Now we add costs. Marginal cost, or MC, is the extra cost of making one more unit. Every firm maximises profit with one rule: compare marginal revenue with marginal cost. If MR is above MC, one more unit adds to profit, so sell more. If MR is below MC, the last unit loses money, so sell less. The best output is exactly where MR equals MC. Competitive firms and monopolists follow the same rule. What is different is what happens next, because for a monopolist, MR sits below the price. Picture the hotel on our board as the extra investment: build it only while it adds more than it costs.`
    },
    {
      id: 's11', speaker: 'Speaker 4', kicker: 'Price and output',
      title: 'Find the quantity, then read the price',
      body: [
        'A monopolist needs two steps.',
        'Step one: find the quantity where marginal revenue equals marginal cost.',
        'Step two: go up from there to the demand curve. It shows the highest price buyers will pay for that quantity.',
        'Common mistake: reading the price off the marginal revenue curve instead of demand.'
      ],
      company: null,
      pos: [0, EYE + 2.0, 4.4], look: [0, 0.5, -1.5],
      highlight: 24, props: ['players', 'hotel'], act: 'decision',
      notes: `A monopolist needs two steps. Step one: find the quantity where MR equals MC. Step two: go up from that quantity to the demand curve, and read the price. The demand curve shows the highest price buyers will pay for that quantity. There is one common mistake: reading the price off the MR curve. Do not do that. MR is only a tool for choosing the quantity. The price always comes from demand. Because MR sits below demand, the price we read is higher than the marginal cost at that quantity. Remember this two-step method. It is the heart of monopoly pricing.`
    },
    {
      id: 's12', speaker: 'Speaker 4', kicker: 'Price and output',
      title: 'Price above cost, profit that lasts',
      body: [
        'Price ends up above marginal cost. That gap is called a markup.',
        'The firm earns supernormal profit, meaning profit above the normal return. Barriers keep rivals out, so this profit can last.',
        'With a patented medicine, for example, the firm earns a clear markup over the cost of making each dose.'
      ],
      company: null,
      pos: [-6.9, EYE + 0.1, 6.6], look: [-11.65, 0.55, 4.58],
      highlight: 13, props: ['players', 'cash'], act: 'pricetag',
      notes: `The result is a price above marginal cost. That gap is a markup, an amount added on top of the cost of making each unit. The firm earns supernormal profit, which means profit above the normal return. In a competitive market, new firms would rush in and erase this profit. In a monopoly, barriers keep rivals out, so the profit can last in the long run. Back to our patented medicine. The firm picks the quantity where MR equals MC. It charges the higher price from the demand curve. And it earns a clear markup over the cost of each dose. Is that good or bad for society? Next we count the cost.`
    },

    /* ───────────── Speaker 5 — Welfare cost of monopoly ───────────── */
    {
      id: 's13', speaker: 'Speaker 5', kicker: 'Welfare cost of monopoly',
      title: 'Who gains from a market?',
      body: [
        'Consumer surplus is the benefit buyers get above what they pay.',
        'Producer surplus is what sellers receive above their variable costs, which are costs that change with output.',
        'Add both to get total surplus, the gain from trade.',
        'It is greatest when price equals marginal cost. This is called allocative efficiency.'
      ],
      company: null,
      pos: [0, EYE + 3.4, 9.2], look: [0, 0.6, 1.4],
      highlight: 24, props: ['players', 'hotel'], act: 'decision',
      notes: `Is monopoly profit just money moving from buyers to the seller? Not quite. It is a transfer and also a destruction of value. To see this, we need two ideas. Consumer surplus is the benefit buyers get above what they pay. Producer surplus is what sellers receive above their variable costs, the costs that change with output. Add them together and you get total surplus, the gain from trade. A social planner, someone choosing what is best for society, would produce until price equals marginal cost. That is called allocative efficiency: resources go to the uses people value most. Does a monopolist reach it? No.`
    },
    {
      id: 's14', speaker: 'Speaker 5', kicker: 'Welfare cost of monopoly',
      title: 'Deadweight loss: trades that never happen',
      body: [
        'A monopolist produces less than the efficient amount.',
        'Some buyers value the medicine above what it costs to make, but the price shuts them out.',
        'These missing trades are lost value, called deadweight loss.',
        'Profit taken from buyers is a transfer to the firm. But deadweight loss goes to nobody.'
      ],
      company: null,
      pos: [0.4, EYE + 1.3, -6.0], look: [4.5, 0.55, -11.65],
      highlight: 26, props: ['players', 'house30', 'house31', 'hotel'], act: 'missing',
      notes: `The monopolist produces less than the efficient amount. Some buyers value the medicine above what it costs to make, but the price is too high for them. Selling to them would make both sides better off. But the firm would have to cut the price on all its other units, so it does not. These missing trades are the deadweight loss: value that could have helped buyers and sellers but never happens. Part of what consumers lose goes to the firm as profit. That part is a transfer. The deadweight loss goes to nobody. It is a pure loss to society.`
    },
    {
      id: 's15', speaker: 'Speaker 5', kicker: 'Welfare cost of monopoly',
      title: 'Platforms, algorithms and sticky demand',
      body: [
        'Digital platforms gain pricing power when more users make them more useful, and when leaving is a hassle.',
        'Algorithms use your data to guess how much you are willing to pay.',
        'Netflix and Spotify raised prices, yet subscribers kept growing. Demand was fairly inelastic, meaning not very sensitive to price.'
      ],
      company: 'netflix',
      pos: [7.0, EYE + 0.2, -6.4], look: [11.65, 0.6, -9.16],
      highlight: 31, props: ['players', 'cash'], act: 'digital',
      notes: `Digital markets give new ways to gain pricing power. Platforms grow through network effects, where a service becomes more valuable as more people use it, and through switching frictions, the hassle of moving elsewhere. Algorithms use real-time data, such as device, browsing, location and purchase history, to guess how much each person will pay. And a digital subscription tied to one account cannot be resold. Look at Netflix and Spotify. Both raised their prices, yet subscribers kept growing. That tells us demand was fairly inelastic, meaning not very sensitive to price, and both price above marginal cost. But high profit alone does not prove illegal monopoly. It can come from innovation or scale.`
    },

    /* ───────────── Speaker 6 — Price discrimination and public policy ───────────── */
    {
      id: 's16', speaker: 'Speaker 6', kicker: 'Price discrimination and policy',
      title: 'Same product, different prices',
      body: [
        'Price discrimination means selling the same product at different prices, for reasons other than cost.',
        'Spotify charges verified students less for the identical service.',
        'It only works with market power, a way to sort buyers, and no reselling.',
        'More people can then buy, but the seller captures more of the surplus.'
      ],
      company: 'spotify',
      pos: [-6.0, EYE + 0.1, -7.2], look: [-6.87, 0.55, -11.65],
      highlight: 22, props: ['players', 'card1'], act: 'discount',
      notes: `Price discrimination means selling the same product at different prices to different buyers, when the difference is not caused by cost. A rush courier costs more because rushing costs more to run. That is not discrimination. But Spotify charges verified students less for the identical service. That is. It needs three conditions. First, the firm has market power. Second, it can sort customers by willingness to pay, for example by student checks, timing or location. Third, buyers cannot resell, so cheap buyers cannot supply the others. The effect: buyers once priced out can now buy, so output rises and deadweight loss can fall. But the seller captures more of the surplus, and consumers keep less.`
    },
    {
      id: 's17', speaker: 'Speaker 6', kicker: 'Price discrimination and policy',
      title: 'Four ways to respond',
      body: [
        'Competition law: a US court ordered Google to share search data and stop exclusive deals. The EU fined Google, Apple and Meta. India settled with Google over Android TV.',
        'Price regulation: Australia\'s Default Market Offer caps electricity prices.',
        'Public ownership: postal and rail networks.',
        'Doing nothing: regulators lack information and can be captured by industry.'
      ],
      company: 'googleorder',
      pos: [-8.4, EYE + 0.2, 8.2], look: [-11.65, 0.7, 11.65],
      highlight: 10, props: ['players'], act: 'policy',
      notes: `What can governments do? There are four tools. One: competition law, which blocks harmful mergers and exclusionary behaviour. A US court ordered Google to share parts of its search index with rivals and banned exclusive deals, but did not break up Chrome or Android. The European Commission fined Google, Apple and Meta. India's competition commission accepted a Google settlement over Android TV. Two: price regulation. Pricing at marginal cost makes a natural monopoly lose money, so regulators use average-cost pricing. The firm breaks even, but some inefficiency remains. Australia's Default Market Offer caps retail electricity prices. Three: public ownership, like postal and rail services, with weaker cost discipline. Four: doing nothing, because regulators lack information and can be captured.`
    },
    {
      id: 's18', speaker: 'Speaker 6', kicker: 'Price discrimination and policy',
      title: 'Closing takeaways, back to GO',
      body: [
        'A monopoly is a sole seller with no close substitute, protected by barriers.',
        'It sets output where marginal revenue equals marginal cost, then reads the price from demand.',
        'Too little output creates deadweight loss. Price discrimination can raise output but shifts surplus to the seller.',
        'Policy: competition law, price rules, public ownership, or inaction.'
      ],
      company: null,
      pos: [0, EYE + 4.2, 9.6], look: [0, 0.4, 0.5],
      highlight: 0, props: ['players', 'die1', 'die2'], act: 'end',
      notes: `Let us go back to GO and recap. A monopoly is a sole seller with no close substitute, protected by barriers. It is a price maker facing downward-sloping demand. Barriers come from key resources, patents and copyrights, and economies of scale. Marginal revenue is below price. Profit is highest where MR equals MC, and then we read the price from demand, above marginal cost. Producing too little creates deadweight loss. Price discrimination can raise output but shifts surplus to the seller. Policy choices: competition law, price regulation, public ownership, or deliberate inaction. For natural monopolies, pricing at marginal cost causes losses; average-cost pricing breaks even but weakens cost cutting. Pure monopolies are rare; most markets are oligopolies. Thank you.`
    }
  ];

  STORY.BEATS = BEATS;

  /* Board-facing camera framing for every beat (deep links use these). */
  const CAM = {
    s01: { pos: [9.03, 10.00, 9.03], look: [11.65, 0.50, 11.65] },
    s02: { pos: [9.16, 10.00, 7.95], look: [9.16, 0.50, 11.65] },
    s03: { pos: [4.58, 10.50, 7.95], look: [3.20, 0.50, 11.65] },
    s04: { pos: [0.00, 11.00, 6.50], look: [0.00, 0.50, 11.65] },
    s05: { pos: [6.87, 10.00, 7.95], look: [6.87, 0.50, 11.65] },
    s06: { pos: [6.87, 10.00, -7.95], look: [6.87, 0.50, -11.65] },
    s07: { pos: [-7.95, 10.00, 6.87], look: [-11.65, 0.50, 6.87] },
    s08: { pos: [-7.95, 10.00, 2.29], look: [-11.65, 0.50, 2.29] },
    s09: { pos: [-7.95, 10.00, 2.03], look: [-11.65, 0.50, 2.03] },
    s10: { pos: [0.00, 13.00, 4.00], look: [0.00, 0.50, -3.00] },
    s11: { pos: [0.00, 12.00, 7.00], look: [0.00, 0.40, -1.50] },
    s12: { pos: [-7.95, 10.00, 0.26], look: [-11.65, 0.50, 0.26] },
    s13: { pos: [0.00, 15.00, 9.50], look: [0.00, 0.40, 2.50] },
    s14: { pos: [2.29, 10.00, -7.95], look: [2.60, 0.50, -11.65] },
    s15: { pos: [7.95, 10.00, -9.16], look: [11.65, 0.50, -9.16] },
    s16: { pos: [-2.55, 10.00, -7.95], look: [-2.55, 0.50, -11.65] },
    s17: { pos: [-5.97, 10.00, 12.09], look: [-8.59, 0.50, 14.71] },
    s18: { pos: [0.00, 18.00, 15.00], look: [0.00, 0.20, 0.50] }
  };

  BEATS.forEach(function (b) {
    if (!Object.prototype.hasOwnProperty.call(b, 'company')) b.company = null;
    if (CAM[b.id]) {
      b.pos = CAM[b.id].pos;
      b.look = CAM[b.id].look;
    }
  });
  STORY.indexOf = function (id) {
    for (let i = 0; i < BEATS.length; i++) if (BEATS[i].id === id) return i;
    return 0;
  };
})();
