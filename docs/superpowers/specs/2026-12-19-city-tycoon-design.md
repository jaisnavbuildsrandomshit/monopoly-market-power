# Market Power: City, a real-time tycoon (design)

> Status: cancelled 2026-12-20. The game stays a board game, now set in a high-roller casino lounge with characters at the table.


Date: 2026-12-19. Status: approved by the user ("yes do the city tycoon, make it crazy good").

## Intent

Replace the dice-and-board loop with a real-time city tycoon played on the miniature model city.
It is still a game about market power, built to be fun with friends online, and it should look and
feel like a top-tier web game. The user's words: "remake the entire concept and how it's played",
"make it crazy good".

## The game as the player meets it

- 2–4 companies (people online, or bots) compete in one model city on the workbench.
- A game is 12 trading days. A day is about 45 seconds of live play, then a short recap.
- On any free plot you can open a shop in one of five markets: Coffee, Groceries, Street Food,
  Pharmacy, Cinema. Opening costs cash and the building goes up in front of you.
- Each shop has a price slider and two dials: advertising (brand pull) and size (capacity, and a
  lower cost per customer for bigger shops).
- The tiny people are the customers. They appear around the city, walk to the shop that is best for
  them (value for money, distance, brand) and buy; if every price is too high for them, they walk
  away. Demand responding to price is something you watch happen.
- Own every shop of a market in a district and you can raise prices: a monopoly. A rival can open
  next door, so you defend with permits (a district licence for a market, bought at auction) and,
  for Pharmacy, patents (a few days of exclusivity).
- You can offer a rival a price agreement for a market. If they accept, both prices lock at the
  agreed level, but the regulator may catch it: the chance rises with how high the price sits above
  cost and how concentrated the market is. Caught means a fine and the agreement breaks.
- The regulator also watches concentration (HHI) and margins; a monopoly that gouges can be
  investigated and handed a price cap for a few days.
- After each day a recap shows profit, market share, and the economics: consumer surplus, producer
  surplus, and deadweight loss (the value lost from customers priced out), per market.
- The richest company after day 12 wins (net worth: cash plus the value of shops and permits);
  going broke knocks a company out.
- Camera: a tilt-shift bird's-eye view over the city that you can orbit and zoom, swooping to street
  level on a shop.

## Goals

- A clear, fast loop: open, price, watch customers, adjust. First decision within 10 seconds.
- Market power concepts emerge from play: price competition, monopoly pricing, entry barriers,
  collusion and regulation, with the numbers shown after each day.
- Online play for up to four with friends; bots fill empty seats and play solo games.
- The diorama look at its best: crowds of customers, queues at popular shops, construction when a
  shop opens, live price boards on shopfronts.

## Non-goals

- No dice, turns or board track in this mode.
- Not a deep logistics sim (no supply chains, staff or inventory).

## Anti-goals

- A spreadsheet with a city behind it: the city and its customers must carry the game.
- Prices that do not visibly change behaviour.
- Online games that drift out of sync.

## Constraints

- Browser game on the existing stack (Vite, TypeScript, React Three Fiber, zustand, PeerJS), hosted
  on GitHub Pages and as a Claude artifact (no external fetches; assets generated in code).
- Original look and names; no Monopoly IP.
- Keep the miniature workshop scene, the model-city art kit, the walkers, the UI style and the online
  rooms; replace the board-game rules and screens.

## Approaches considered

1. **Real-time, host-authoritative simulation (picked).** A pure TypeScript simulation steps at a
   fixed rate; customers are drawn from seeded demand and choose shops each tick. Online, the host runs
   the simulation and sends compact snapshots; guests send commands and animate customers from the
   flows in each snapshot. Fits the brief's live feel and keeps one source of truth.
2. **Simultaneous planning, then an animated day.** Everyone sets prices, then the day plays out as a
   replay. Easier to sync and to teach, but loses the live, real-time feel the user picked.
3. **Lockstep deterministic simulation on every client.** Lowest bandwidth, but one floating-point
   difference desyncs a game, and late joiners are hard. Too fragile for the anti-goal.

## Decisions taken so far (builder's calls, open to change)

- The classic board game stays reachable from the title screen as "Classic board"; the tycoon is the
  main game.
- City layout: four districts (Old Town, Riverside, Uptown, Harbor) on the existing board, each with
  plots on the ring and in the square's quarters; the town square becomes the central plaza.
- Demand per district and market is linear: customers' willingness to pay is uniform up to a market's
  maximum, so a monopoly's best price is visible on the demand chart.
- Simulation: 10 ticks a second, customers spawn by district and market each tick; a customer picks
  the shop with the highest (willingness to pay minus price minus walking cost plus brand), and buys
  if that is positive and the shop has capacity left; otherwise they queue briefly or walk away.
- Numbers shown in plain words in the UI: "priced out", "your share", "lost value".
- Bots: four personalities (undercutter, monopolist, colluder, balanced).

## Left to the builder

Exact prices, costs and tuning; the panel layouts within the existing UI style; sound; how many plots
per district; the auction format for permits (sealed second-price, as in the classic game, unless it
plays badly in real time).
