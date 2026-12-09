/* story.js — the beats. Each one is a stop on the board. */

(function () {
  'use strict';

  const STORY = (window.STORY = {});

  STORY.title = 'Monopoly';
  STORY.subtitle = 'Market power, pricing and welfare';

  // Camera eye height above the board top.
  const EYE = 2.15;

  const BEATS = [
    {
      id: 's01',
      speaker: 'Opening',
      kicker: 'Welcome to the board',
      title: 'You are standing inside the market',
      body: [
        'Every square around you is a market. Some are crowded with sellers. A few are not.',
        'This is the story of what happens when one player owns the whole street.'
      ],
      pos: [8.4, EYE + 0.15, 7.2],
      look: [11.9, 0.85, 11.9],
      highlight: 0,
      props: ['players', 'die1', 'die2', 'cash'],
      act: 'title',
      notes: 'Open slowly. Let the room look around before anyone speaks.'
    },
    {
      id: 's02',
      speaker: 'Speaker 1',
      kicker: '1. What is a monopoly',
      title: 'One seller. No close substitute.',
      body: [
        'A monopoly is a market with a single seller of a product that buyers cannot easily replace, protected by barriers that keep rivals out.',
        'If a second firm can enter, it is no longer a monopoly — it becomes an oligopoly or a duopoly.'
      ],
      pos: [8.0, EYE, 7.3],
      look: [6.9, 0.7, 11.65],
      highlight: 1,
      props: ['players', 'house10', 'house11'],
      act: 'emptystreet',
      notes: 'Everything hinges on "no close substitutes". Say it twice.'
    },
    {
      id: 's03',
      speaker: 'Speaker 1',
      kicker: 'Price taker vs price maker',
      title: 'A competitive firm takes the price. A monopolist sets it.',
      body: [
        'In a crowded market, one seller cannot move the price — customers simply walk next door.',
        'A monopolist faces the whole market demand curve, so it chooses the price. But it still cannot choose the quantity and the price independently: to sell more, it must charge less.'
      ],
      pos: [2.2, EYE + 0.55, 5.4],
      look: [1.6, 0.55, 11.65],
      highlight: 3,
      props: ['players', 'house30', 'house31'],
      act: 'walk',
      notes: 'The catch phrase: pricing power is real, but it is not unlimited.'
    },
    {
      id: 's04',
      speaker: 'Speaker 1',
      kicker: 'Testing the definition',
      title: 'Is the only bakery in town a monopoly?',
      body: [
        'It is the sole seller of its sourdough loaf — but buyers can walk to a supermarket and buy bread.',
        'Close substitutes exist, so it has no real market power. Defining the market is the whole argument.'
      ],
      pos: [5.4, EYE, 6.4],
      look: [4.3, 0.7, 11.65],
      highlight: 2,
      props: ['players', 'card0'],
      act: 'chance',
      notes: 'Ask the class first. Let them argue for ten seconds.'
    },
    {
      id: 's05',
      speaker: 'Speaker 2',
      kicker: '2. Why monopolies arise',
      title: 'Three ways to keep the door shut',
      body: [
        'Own a resource nobody else can get. Hold a legal right nobody else can use. Or be the only firm that can serve the market cheaply.',
        'Without a barrier, high profits simply invite rivals in, and the advantage disappears.'
      ],
      pos: [0.2, EYE + 1.15, 5.6],
      look: [0.2, 0.55, 11.65],
      highlight: 5,
      props: ['players', 'cash'],
      act: 'threegates',
      notes: 'Name the three, then hand straight to the water example.'
    },
    {
      id: 's06',
      speaker: 'Speaker 2',
      kicker: 'Natural monopoly',
      title: 'One pipe network beats two',
      body: [
        'A water utility carries huge fixed costs and very low cost per extra household. Average cost keeps falling as the network grows.',
        'Two competing firms would dig two sets of pipes under the same streets. Duplicated infrastructure costs society more than one shared network.'
      ],
      pos: [6.6, EYE + 0.2, -6.9],
      look: [6.9, 0.55, -11.65],
      highlight: 28,
      props: ['players', 'pipes'],
      act: 'pipes',
      notes: 'Point at the ground when you say "under the same streets".'
    },
    {
      id: 's07',
      speaker: 'Speaker 3',
      kicker: '3. Pricing power',
      title: 'The price tag moves. The customers move too.',
      body: [
        'Raise the price and some buyers leave. Cut it and more arrive — but every extra sale was sold cheaper.',
        'The monopolist is choosing a point on the demand curve, not inventing a number.'
      ],
      pos: [-6.9, EYE + 0.1, 6.6],
      look: [-11.65, 0.55, 6.87],
      highlight: 12,
      props: ['players', 'cash'],
      act: 'pricetag',
      notes: 'This is the setup for why marginal revenue sits below price.'
    },
    {
      id: 's08',
      speaker: 'Speaker 3',
      kicker: 'Marginal revenue',
      title: 'Selling one more means charging everyone less',
      body: [
        'Every extra unit brings in its own price — the output effect — but the price cut applies to every unit already being sold — the price effect.',
        'Because the price effect eats into the gain, the revenue from one more unit is always below the price on the tag.'
      ],
      pos: [-7.4, EYE + 0.5, 7.0],
      look: [-10.4, 0.55, 2.2],
      highlight: 14,
      props: ['players', 'cash'],
      act: 'mrbelow',
      notes: 'No formulas. Two effects, that is the whole slide.'
    },
    {
      id: 's09',
      speaker: 'Speaker 4',
      kicker: '4. The firm decides',
      title: 'Produce until the next unit stops adding profit',
      body: [
        'Keep expanding while the extra sale brings in more than it costs. Stop when it no longer does.',
        'Then look up to the demand curve to see what buyers will actually pay for that quantity — not to the revenue line.'
      ],
      pos: [0, EYE + 2.0, 4.4],
      look: [0, 0.5, -1.5],
      highlight: 24,
      props: ['players', 'hotel'],
      act: 'decision',
      notes: 'The common mistake lives here: price is read from demand.'
    },
    {
      id: 's10',
      speaker: 'Speaker 5',
      kicker: '5. The cost to society',
      title: 'Some trades never happen',
      body: [
        'Restricting output keeps the price high. Buyers who would happily pay more than the cost of production are simply not served.',
        'Part of their loss becomes the firm\'s profit — a transfer. The rest is not received by anyone. That missing value is deadweight loss.'
      ],
      pos: [0.4, EYE + 1.3, -6.0],
      look: [4.5, 0.55, -11.65],
      highlight: 26,
      props: ['players', 'house30', 'house31', 'hotel'],
      act: 'missing',
      notes: 'Transfer versus destruction. Do not blur the two.'
    },
    {
      id: 's11',
      speaker: 'Speaker 6',
      kicker: '6. Different prices, same product',
      title: 'The student ticket and the full-price ticket',
      body: [
        'Price discrimination is charging different buyers different prices for the same good, for reasons that are not extra cost.',
        'It needs three things: market power, a way to tell buyers apart, and no way to resell the product.'
      ],
      pos: [-6.0, EYE + 0.1, -7.2],
      look: [-6.87, 0.55, -11.65],
      highlight: 22,
      props: ['players', 'card1'],
      act: 'discount',
      notes: 'Streaming subscriptions are the example everyone in the room knows.'
    },
    {
      id: 's12',
      speaker: 'Speaker 6',
      kicker: 'Public policy',
      title: 'Four ways to answer market power',
      body: [
        'Break up or block abusive behaviour. Cap prices. Run the firm publicly. Or decide that interference would cost more than it fixes.',
        'Regulating a natural monopoly is a genuine dilemma: charging the efficient price can bankrupt the firm.'
      ],
      pos: [-8.4, EYE + 0.2, 8.2],
      look: [-11.65, 0.7, 11.65],
      highlight: 10,
      props: ['players'],
      act: 'policy',
      notes: 'Four options, four trade-offs. No easy winner.'
    },
    {
      id: 's13',
      speaker: 'Speaker 6',
      kicker: 'Algorithms and platforms',
      title: 'The board went digital',
      body: [
        'Platforms see your device, your location, your history — and can price far more finely than any student discount.',
        'Accounts cannot be resold, which removes the limit that usually restrains price discrimination.'
      ],
      pos: [7.0, EYE + 0.2, -6.4],
      look: [11.65, 0.6, -9.16],
      highlight: 31,
      props: ['players', 'cash'],
      act: 'digital',
      notes: 'Keep it descriptive. Big share is not proof of illegality.'
    },
    {
      id: 's14',
      speaker: 'All six',
      kicker: 'Recap',
      title: 'One seller changes the whole street',
      body: [
        'Barriers create the monopoly. The monopoly restricts output and charges above cost. Society loses trades that never happen. Policy decides how much of that is worth correcting.'
      ],
      pos: [0, EYE + 3.4, 9.2],
      look: [0, 0.6, 1.4],
      highlight: null,
      props: ['players', 'die1', 'die2', 'cash'],
      act: 'recap',
      notes: 'All six back at the start. Camera pulls up and out.'
    },
    {
      id: 's15',
      speaker: 'Discussion',
      kicker: 'Your turn',
      title: 'If a platform raises its price and subscribers stay — what does that tell you?',
      body: [
        'It suggests demand is not very responsive to price. It does not, on its own, prove the platform is doing anything illegal.'
      ],
      pos: [0, EYE + 2.2, 6.6],
      look: [0, 0.5, -3.0],
      highlight: null,
      props: ['players'],
      act: 'question',
      notes: 'Hold the slide. Let the room answer.'
    },
    {
      id: 's16',
      speaker: 'Close',
      kicker: 'Sources and thanks',
      title: 'Every claim on the board is traceable',
      body: [
        'Textbook framing follows standard microeconomics treatment of monopoly, entry barriers, marginal revenue, deadweight loss and price discrimination.',
        'Company figures and regulatory cases are cited on the source sheet, with dates.'
      ],
      pos: [0, EYE + 4.2, 9.6],
      look: [0, 0.4, 0.5],
      highlight: null,
      props: ['players', 'die1', 'die2'],
      act: 'end',
      notes: 'Leave this up while questions come.'
    }
  ];

  STORY.BEATS = BEATS;

  /* Camera framing.
     Every shot stands inside the field looking out at a tile, pitched 32–55°
     down, so the frame is board and never table horizon.
     Format: [x, y, z] aiming at a tile centre at y≈0.5. */
  const CAM = {
    s01: { pos: [10.09, 6.00, 10.09], look: [11.65, 0.50, 11.65] },
    s02: { pos: [9.16, 6.00, 9.45], look: [9.16, 0.50, 11.65] },
    s03: { pos: [4.58, 6.60, 9.45], look: [3.20, 0.50, 11.65] },
    s04: { pos: [6.87, 6.00, 9.45], look: [6.87, 0.50, 11.65] },
    s05: { pos: [0.00, 8.20, 8.60], look: [0.00, 0.50, 11.65] },
    s06: { pos: [6.87, 6.00, -9.45], look: [6.87, 0.50, -11.65] },
    s07: { pos: [-9.45, 6.00, 6.87], look: [-11.65, 0.50, 6.87] },
    s08: { pos: [-9.45, 6.00, 2.29], look: [-11.65, 0.50, 2.29] },
    s09: { pos: [0.00, 11.00, 4.00], look: [0.00, 0.50, -3.00] },
    s10: { pos: [2.29, 6.40, -9.30], look: [2.60, 0.50, -11.65] },
    s11: { pos: [-6.87, 6.00, -9.45], look: [-6.87, 0.50, -11.65] },
    s12: { pos: [-10.09, 6.00, 10.09], look: [-11.65, 0.50, 11.65] },
    s13: { pos: [9.45, 6.00, -9.16], look: [11.65, 0.50, -9.16] },
    s14: { pos: [0.00, 13.50, 9.50], look: [0.00, 0.40, 2.50] },
    s15: { pos: [0.00, 10.50, 7.20], look: [0.00, 0.40, -1.50] },
    s16: { pos: [0.00, 17.00, 15.00], look: [0.00, 0.20, 0.50] }
  };

  BEATS.forEach(function (b) {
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
