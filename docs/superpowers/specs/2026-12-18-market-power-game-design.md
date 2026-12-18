# Market Power — game design

Date: 2026-12-18. Status: approved to build (the user said "Do it" and opted out of questions).

## Intent

The user wants a property-trading board game you can actually play, where the rules teach the basics of
microeconomics, with graphics that feel like a AAA game. The repo already holds a 3D presentation about
monopoly economics (`index.html`, `js/`), so the game is the playable follow-up to that talk.

It is an **original game in the property-trading genre**, not a copy of Monopoly: its own name, board,
spaces, cards, tokens and look. Familiar genre mechanics (roll and move, buy, rent, build, mortgage, trade)
are kept because they are the hook; every one of them is re-framed as an economics idea, and several are
replaced by economics systems that do not exist in the classic game (price setting on a demand curve,
cartels, antitrust heat, Vickrey auctions, public goods).

### Goals
- A complete, winnable game for 2–4 seats; any seat can be a local human (pass-and-play) or an AI rival.
- Every rule maps to a named microeconomics concept, shown at the moment it matters with a real graph.
- A first impression that reads as a premium 3D game: physically based materials, golden-hour light,
  bloom, ambient occlusion, reflections, physics dice, cinematic camera, particle money.
- Plays in the browser with no install: GitHub Pages and a claude.ai artifact link.

### Non-goals
- Online multiplayer, accounts, leaderboards.
- Macroeconomics beyond the few shocks needed to move micro curves.
- Downloaded 3D models, textures, HDRIs or audio files (everything is procedural).

### Anti-goals (would be a failure even if it runs)
- Econ as walls of text bolted onto a clone. Concepts must change decisions.
- A pretty scene that is slow or unreadable on a laptop, or a UI that breaks at 400 px wide.
- Recreating Monopoly's name, board, card names, tokens or trade dress.

## Approaches considered

1. **three.js via React Three Fiber + pmndrs postprocessing (chosen).** Mature WebGL2 path, drei gives
   reflections, procedural studio environments and camera rigs; React handles the large amount of game UI.
   Bundle about 1.5 MB gzipped is acceptable for a game.
2. **Vanilla three.js like the existing deck.** No build step, but every panel, modal and chart would be
   hand-wired DOM; slower to build the UI-heavy econ layer.
3. **Babylon.js or a full engine (Godot web export).** Strong renderers, but heavier downloads and a
   separate UI toolkit; Godot needs an editor toolchain.

WebGPU/TSL post-processing was ruled out for now: support inside the artifact viewer and in headless test
browsers is uneven, and drei/postprocessing are WebGL-only.

## Constraints
- Lives in `game/` (Vite + TypeScript + React). The existing deck at the repo root is untouched.
- The build is committed to `play/` so GitHub Pages serves it with no build step (`/play/`).
- Published as a claude.ai artifact from the build files: no runtime fetches except its own files; fonts are
  bundled; no `alert`/`confirm`; state survives republish via `window.claude.hot` and survives reload via
  `localStorage` (wrapped in try/catch).
- Must work at 400 px wide and beside a chat at about 700 px.

---

## The game

### Seats and setup
2–4 seats. Each seat: name, token, colour, Human or Bot (personality). Default: one human plus three bots.
Start cash **$1,500**. Game length: Short 15 rounds, Standard 25, Long 40, or Endless (last firm standing).
At the round limit the highest net worth wins. Options: teaching tips on/off, bot speed, graphics quality.

Tokens (original, procedural): Rocket, Diamond, Gold Bars, Gear, Piggy Bank, Crown.
Player colours: coral `#ff6b57`, sky `#4cc3ff`, sun `#f5c542`, mint `#4be3a5`, violet `#b18cff`, rose `#ff7ab6`.

### Board: 36 spaces, 9 per side
Play runs clockwise from the bottom-right corner.

| # | Space | Kind | # | Space | Kind |
|---|-------|------|---|-------|------|
| 0 | **Opening Bell** | corner: payday | 18 | **Public Park** | corner: public good |
| 1 | Taco Truck | Street Eats | 19 | Arcade | Fun District |
| 2 | Policy Desk | card | 20 | Market Shock | card |
| 3 | Noodle Cart | Street Eats | 21 | Cinema | Fun District |
| 4 | Sales Tax | tax | 22 | Concert Arena | Fun District |
| 5 | Freight Rail | network | 23 | Cargo Port | network |
| 6 | Bean Bar | Coffee Row | 24 | App Studio | Tech Park |
| 7 | Espresso Lab | Coffee Row | 25 | Chip Fab | Tech Park |
| 8 | Bakery Loft | Coffee Row | 26 | Cloud Campus | Tech Park |
| 9 | **Antitrust Court** | corner: jail / observe | 27 | **Regulator Raid** | corner: go to court |
| 10 | Corner Grocer | Fresh Market | 28 | Watch Atelier | Luxury Row |
| 11 | Power Grid | utility | 29 | Water Authority | utility |
| 12 | Farmers Market | Fresh Market | 30 | Yacht Club | Luxury Row |
| 13 | MegaMart | Fresh Market | 31 | Market Shock | card |
| 14 | Fiber Network | network | 32 | Air Hub | network |
| 15 | Walk-in Clinic | Health Hub | 33 | Penthouse Tower | Luxury Row |
| 16 | Pharmacy | Health Hub | 34 | Carbon Tax | tax |
| 17 | BioLab | Health Hub | 35 | Policy Desk | card |

### Industries (property groups)

`c` is the competitive price (base rent, also marginal cost). `πm` is the profit-maximising price index
(P/c where MR = MC) and `πmax = 2·πm − 1` is the choke price index. Linear demand
`Q(π) = (πmax − π)/(πmax − 1)`, so `Q(1) = 1`. Elasticity at the competitive price is `−1/(πmax − 1)`.

| Group | Colour | Properties (price / c) | Plant cost | πm | πmax | Elasticity at P=c | Story |
|-------|--------|------------------------|-----------:|----:|-----:|------:|-------|
| Street Eats | `#e9893a` | Taco Truck 60/4, Noodle Cart 60/6 | 50 | 1.35 | 1.70 | −1.43 | many substitutes; inferior good |
| Coffee Row | `#b07a4a` | Bean Bar 100/6, Espresso Lab 100/6, Bakery Loft 120/8 | 50 | 1.50 | 2.00 | −1.00 | habit good |
| Fresh Market | `#7cc74a` | Corner Grocer 140/10, Farmers Market 140/10, MegaMart 160/12 | 100 | 1.80 | 2.60 | −0.63 | necessity |
| Health Hub | `#3fc7c0` | Walk-in Clinic 180/14, Pharmacy 180/14, BioLab 200/16 | 100 | 2.10 | 3.20 | −0.45 | no substitutes |
| Fun District | `#e24fa0` | Arcade 220/18, Cinema 220/18, Concert Arena 240/20 | 150 | 1.40 | 1.80 | −1.25 | discretionary; complements |
| Tech Park | `#4f7cff` | App Studio 260/22, Chip Fab 260/22, Cloud Campus 280/24 | 150 | 1.70 | 2.40 | −0.71 | lock-in; polluting fab |
| Luxury Row | `#d9b45a` | Watch Atelier 300/26, Yacht Club 320/28, Penthouse Tower 350/35 | 200 | 1.25 | 1.50 | −2.00 | luxury good |

Networks (Freight Rail, Fiber Network, Cargo Port, Air Hub): price 200, rent 25/50/100/200 for 1–4 owned
(**network effects / economies of scale**). Utilities (Power Grid, Water Authority): price 150, rent
dice × 5, or dice × 12 with both (**natural monopoly, regulated price**).

### Market structure of a group
- **Open (competitive)**: some property unowned → entry is possible → price index π = 1.
- **Oligopoly**: all owned by 2–3 different players → each owner picks *Collude* or *Compete* for the group.
  If every owner colludes it is a cartel: π = πm. Otherwise π = 1.
- **Monopoly**: one player owns the whole group → unlocks building and the **pricing panel**: owner sets
  π anywhere in [1, πmax] on a live demand curve (default πm).
- HHI shown per group: each owner's share of the group's properties (unowned = competitive fringe, share ≈ 0);
  HHI = Σ(share%)². Labels follow the 2023 US Merger Guidelines: above 1,800 is highly concentrated.

### Rent (what a visitor pays)
`rent = round(c × π × capMult[L] × shock)`, with `capMult = [1, 3, 9, 24, 32, 40]` (tuned up from [1, 3, 8, 18, 24, 30] after bot play-tests stalled) for plant level L 0–5
(L5 is the flagship). Marginal rent per plant rises to plant 3 then falls: **diminishing marginal returns**.
`shock` is the product of active card effects on that group. Mortgaged → 0. Overrides: a consent decree
or rent control sets π = 1; the price-gouging law caps π at πm.

### Payday (passing or landing on Opening Bell)
- Wage **$200** (labour market).
- **Market dividend** = economic profit from the wider market, per firm:
  - monopoly firm: `round(c × 3 × (π − 1) × Q(π) × capDiv[L])`, `capDiv = [1, 1.8, 2.5, 3.1, 3.6, 4.0]`.
    Maximised at πm: pricing above πm loses dividend.
  - oligopoly group (paid per owner): monopoly profit `Dm = Σ c × 3 × (πm − 1) × 0.5`. All collude: each owner
    gets share × Dm. Some defect: defectors split 0.75 × Dm by share, colluders get 0. All defect: each gets
    share × 0.3 × Dm. This is a **prisoner's dilemma** (T 0.75 > R 0.5 > P 0.15 > S 0 for two equal owners).
  - competitive firm: **$0** — zero economic profit in perfect competition.
  - networks: 5 × n² for n owned (increasing returns). Utilities: $15 each (regulated fair return).
- Minus **fixed costs**: maintenance per plant = 10% of plant cost.
- Shown as a profit-and-loss statement (revenue, fixed costs, economic profit).

### Regulatory heat and Antitrust Court
Each player has heat 0–100. At the start of their turn: for each monopoly, `+20 × max(0, x − 0.3)` with
`x = (π − 1)/(πmax − 1)` (about +4 at πm, +14 at πmax); +6 per cartel they are in; then −4 decay.
At 100: **antitrust action** — fine 10% of cash (at least $50), sent to Antitrust Court, consent decree
(π = 1 on all their groups) for their next 3 turns, heat reset to 30.

Antitrust Court (jail): reached by Regulator Raid, three doubles in a row, cards, or heat. On a turn in court:
pay $50 settlement, use a Legal Team card, or roll for doubles (three tries; the third failure pays $50 and
moves). Players in court still collect rent.

### Other spaces
- **Sales Tax**: pay $100 to the Public Fund; tax-incidence graph (who bears it depends on elasticity).
- **Carbon Tax**: pay $50 + $10 per plant owned to the Public Fund (**Pigouvian tax** on an externality).
- **Public Park**: the Public Fund is split equally among all active players, lander included
  (**public good**: non-excludable, non-rival; free riders benefit too).
- **Regulator Raid**: go to Antitrust Court.

### Buying, auctions, building, loans, trades
- Land on an unowned property: buy at list price, or decline → **Vickrey sealed-bid auction** among all
  active players; highest bid wins and pays the second-highest bid (min $10). Bots bid their true value
  (a dominant strategy). Results reveal every bid and the winner's surplus.
- Build (monopoly only, no mortgages in group, even building, max L5). Sell plants back at 50%
  (**sunk cost**).
- Mortgage: get 50% of price; repay 55% (**interest**). No mortgaging while the group has plants.
- Trade (on your turn): properties without plants, cash, Legal Team cards, with any player. Bots accept when
  their valuation gain clears a margin and they are not handing you a monopoly cheaply. The result shows
  each side's gain (**gains from trade**).
- Debt: if you cannot pay, raise cash (mortgage, sell plants, trade) or declare bankruptcy; assets go to the
  creditor (or back to the bank).
- Doubles roll again; three doubles → court.

### Cards
Two decks of data-driven cards with one effect interpreter (seeded shuffle). Each card names its concept and
shows a graph (curve shift, ceiling, floor, tax wedge, externality). Effects last a number of rounds.

**Market Shock** (supply and demand): Viral Food Trend (Street Eats demand ↑), Coffee Blight (supply ↓),
Recession (luxury and fun ↓, street eats ↑ — normal vs inferior goods), Boom Times (luxury ↑), Flu Season
(health demand ↑, inelastic), Chip Shortage (tech supply ↓, input cost per plant), Tech Breakthrough
(tech marginal cost ↓, dividends ↑), Oil Price Spike (pay per plant, networks ↑), Streaming Hit (fun
complements ↑), New Substitute (coffee more elastic ↓), Network Boom (networks ↑), Price War (all cartels
break this round — Bertrand), Online Resale (collect $75 — gains from trade), Dividend Season ($10 per firm).

**Policy Desk** (government): Rent Control (price ceiling on the highest-rent group), Minimum Wage (+$50
wage now, $10 per plant cost — price floor), Pigouvian Tax (polluters pay per plant), Green Subsidy (+$100),
Stimulus Check (+$100), Antitrust Probe (+30 heat), Patent Granted (one firm prices as a monopoly for 3
rounds — barriers to entry), Legal Team (keep: leave court free), Tariff (luxury ↑, every player pays $25),
Infrastructure Levy (everyone pays $40 to the fund), Tax Refund (+$60), Deregulation (−40 heat), Price-Gouging
Law (π capped at πm for 2 rounds), Universal Healthcare (health rents ↓).

### Learning layer
- **Econ Codex**: about 28 concepts (scarcity and opportunity cost, marginal analysis, supply and demand,
  shifts vs movements, elasticity, income elasticity, substitutes and complements, consumer and producer
  surplus, deadweight loss, price ceilings, price floors, tax incidence, externalities, subsidies, public
  goods, fixed vs variable costs, diminishing returns, economies of scale and network effects, perfect
  competition, monopoly and MR = MC, natural monopoly, oligopoly and the prisoner's dilemma, cartels,
  antitrust and HHI, auctions, gains from trade, interest, sunk costs). Each unlocks the first time it
  happens in play, with a toast; the codex shows text, an "in this game" line and a graph.
- **Insight toasts** after events, written with the live numbers ("Demand for medicine is inelastic, so
  raising price 40% loses few customers — but your heat rises").
- **Pricing panel**: demand, MR and MC lines; shaded consumer surplus, producer surplus and deadweight loss;
  markers at P = MC and MR = MC; live readouts of rent, dividend, elasticity and heat per turn.

### AI rivals
Five personalities sharing one valuation function: **Ada** the optimiser (prices at πm, tit-for-tat),
**Rex** the rent-seeker (prices high, always defects, small reserve), **Penny** the saver (big reserve,
prices low, always colludes), **Vera** the enforcer (grim trigger, builds hard), **Otto** the opportunist
(random collusion, buys anything). Bots use the same actions as humans.

### Winning and the end screen
Last solvent player, or highest net worth (cash + property value, mortgaged at half, + plants at cost) at
the round limit. End screen: standings, net worth over time chart, concepts unlocked, and awards
(Monopolist, Cartel Breaker, Deadweight Champion, Public Spirit).

---

## Look and feel

**Art direction: golden-hour miniature metropolis.** The board is a lacquered deep-emerald slab with ivory
enamel tiles, brass trim and glowing industry bands, on a plinth in the middle of a miniature city at dusk.
A low warm sun casts long shadows across the board; the sky dome runs from deep teal to peach; city windows
glow; fog melts the skyline into the horizon. The **market mood** re-lights the world: bull = golden dusk,
bear = blue hour with cool rim light, shifting as shocks hit.

- Renderer: WebGL2, AgX tone mapping, sRGB output, soft shadows from one sun.
- Materials: MeshPhysicalMaterial (clearcoat lacquer, brushed brass, glass with transmission for the
  Diamond token), emissive bands above 1.0 so bloom catches only them.
- Post: N8AO, mipmap bloom, SMAA, vignette, subtle chromatic aberration and grain; depth of field on Ultra.
- Environment: drei `Environment` built from Lightformers (no HDR download), reflective floor, instanced city.
- Board props: 3D card decks, a glass Public Fund vault whose coin pile grows, the title inlaid in brass.
- Buildings: procedural kit per industry (stalls, cafés, market halls, clinics, domes, glass towers,
  gold-trimmed towers); the flagship is a landmark with a beacon. They rise with overshoot and dust.
- Tokens: six procedural objects in polished metals and glass, a glow ring in the player's colour, idle bob,
  hop arcs with squash and stretch, landing shockwave.
- Dice: obsidian with gold pips, thrown with cannon-es; the throw is simulated first and the dice are
  oriented so the rules engine's roll lands face up.
- Money: gold coins arc from payer to payee for rents, taxes and purchases.
- Camera: eased follow-cam during moves, push-in on decisions, orbit for monopolies, free orbit when idle.
- Quality presets (Ultra, High, Medium, Low) chosen from the device and stepped down if frames drop.
- UI: deep emerald glass panels, ivory text, brass accents, coral for danger. Display type Unbounded,
  UI type Inter with tabular figures. Keyboard: Space rolls / ends turn, B buys, Esc closes.
- Audio: every sound synthesized with WebAudio (dice, hops, coins, cash register, build, gavel, fanfare,
  card flip) plus a soft generative pad; mute toggle.
- Reduced motion: camera cuts instead of moves, short animations.

## Architecture (builder's notes)
- `game/src/engine/` is pure TypeScript with no DOM: `applyAction(state, action) → { state, events }` over
  plain JSON state, seeded RNG, one card interpreter, valuation, and bots that return actions. Shaped after
  boardgame.io (phases, moves, events).
- `game/src/store/` holds the zustand store: it dispatches actions, queues the returned events and plays them
  back (dice, hops, coins, toasts) before the next decision appears, and runs bots when idle.
- `game/src/three/` renders from the store's visual state; `game/src/ui/` is the HTML overlay.
- Tests: vitest for rules and econ math, plus seeded bot-vs-bot games that must finish without errors.
  Playwright screenshots at fixed views for visual checks.

## Left to the builder
Exact tile art, building silhouettes, camera poses, sound design, copy for insights and codex entries,
and tuning numbers within the rules above if play-testing shows runaway or stalled games.
