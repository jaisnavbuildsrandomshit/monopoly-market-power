# Market Power: City Implementation Plan

> Status: cancelled 2026-12-20. The game stays a board game, now set in a high-roller casino lounge with characters at the table.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A real-time city tycoon on the model city: companies open shops on plots, set prices, and watch customers choose; market power, permits, patents, collusion and the regulator emerge from play; 12 trading days; solo with bots or online.

**Architecture:** A pure TypeScript simulation (`game/src/city/sim/`) steps at 10 ticks a second and is tested in isolation. A zustand store (`game/src/city/store.ts`) drives it from the render loop, routes commands (locally, or to the host online), and exposes flows for the scene. The 3D scene reuses the workshop, board, park, street and walkers, adding plot models, customers and a tilt-shift orbit camera. The UI is new screens in the existing mountboard style.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9, drei 10, postprocessing, zustand 5, PeerJS, vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-city-tycoon-design.md`

## Global Constraints

- Original names and look; no Monopoly IP.
- No external fetches at runtime; all assets generated in code (artifact CSP).
- Keep the classic board reachable from the title screen as "Classic board"; the tycoon is the main game.
- 12 trading days, about 45 seconds each; up to four companies; bots fill empty seats.
- Markets: Coffee, Groceries, Street Food, Pharmacy, Cinema. Districts: Old Town, Riverside, Uptown, Harbor.
- UI copy in plain words: "priced out", "your share", "lost value"; sentence case; no ALL-CAPS labels in the HUD.
- Commit trailer on every commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_016Ukz6sdYqABUQ4kVhWh3Zu`.

## Review Focus

1. A price at 0 or far above a market's maximum: no NaN, nothing sells above the maximum, profit is never NaN. (Task 2 test `prices at the extremes`.)
2. Opening a shop without enough cash, on a taken plot, or against a rival's permit or patent: refused with a reason the UI shows. (Task 3 tests.)
3. A guest sending a command for another company or a shop it does not own: the host refuses it. (Task 9 test `guests act only for their own company`.)
4. A collusion proposal still open at day end: it expires cleanly and cannot be accepted later. (Task 4 test `proposals expire at day end`.)
5. A company going broke mid-game: its shops close, others keep playing, and the game ends correctly if one company remains. (Task 4 test `bankruptcy removes shops and can end the game`.)

---

## File structure

- `game/src/city/sim/config.ts`: markets, sizes, ads, districts, timing and money constants.
- `game/src/city/sim/types.ts`: state, command, flow and news types.
- `game/src/city/sim/sim.ts`: `createCity`, `step`, `apply`, `netWorth`, `hhi`, helpers.
- `game/src/city/sim/bots.ts`: `botCommands`.
- `game/src/city/store.ts`: the zustand store and loop.
- `game/src/city/net.ts`: online hooks for the city (host snapshots, guest commands, validation).
- `game/src/city/three/`: `CityScene.tsx`, `CitySites.tsx`, `Customers.tsx`, `CityCamera.tsx`.
- `game/src/city/ui/`: `CitySetup.tsx`, `CityHud.tsx`, `PlotPanel.tsx`, `ShopPanel.tsx`, `DemandChart.tsx`, `Recap.tsx`, `CityOver.tsx`.
- Modify: `game/src/store/gameStore.ts` (Screen gains `'citySetup' | 'city'`), `game/src/App.tsx` (routes), `game/src/ui/Title.tsx` (buttons), `game/src/three/Stage.tsx` (scene by screen), `game/src/three/tileAtlas.ts` (`buildAtlas(scale, mode)`), `game/src/three/cityKit.ts` (export the firm builder), `game/src/net/protocol.ts` and `online.ts` (city start and messages, lobby mode), `game/src/styles/app.css`.
- Tests: `game/tests/city.test.ts`, `game/tests/cityBots.test.ts`, `game/tests/cityNet.test.ts`.

---

### Task 1: Config, types and a new city

**Files:** Create `game/src/city/sim/config.ts`, `game/src/city/sim/types.ts`, `game/src/city/sim/sim.ts`; Test `game/tests/city.test.ts`.

**Interfaces:**
- Produces (config): `MARKETS: Record<MarketId, { label: string; pmax: number; mc: number; demand: number; openCost: number; style: GroupId }>` with coffee {pmax 8, mc 1.5, demand 6, openCost 300, style 'coffee'}, groceries {30, 12, 4, 500, 'fresh'}, food {14, 4, 5, 350, 'street'}, pharmacy {60, 15, 1.5, 800, 'health'}, cinema {20, 3, 2, 900, 'fun'} (demand = customers per second per district at a price of 0); `SIZES = { 1: { cap: 3, mcMult: 1, fixed: 40 }, 2: { cap: 6, mcMult: 0.9, fixed: 90 }, 3: { cap: 10, mcMult: 0.8, fixed: 160 } }` (cap = sales per second; fixed = cost per day); `ADS = [{ cost: 0, pull: 0 }, { cost: 50, pull: 0.05 }, { cost: 120, pull: 0.1 }, { cost: 220, pull: 0.15 }]` (pull = fraction of pmax added to utility); `DISTRICTS = ['Old Town', 'Riverside', 'Uptown', 'Harbor']`; `TICKS_PER_SEC = 10`, `DAY_SECONDS = 45`, `RECAP_SECONDS = 8`, `MAX_DAYS = 12`, `START_CASH = 2500`, `PERMIT_COST_MULT = 2`, `PERMIT_DAYS = 4`, `PATENT_COST = 1500`, `PATENT_DAYS = 3`, `WALK = [0, 0.15, 0.3]` (fraction of pmax by district distance: same, adjacent, opposite).
- Produces (types): `MarketId`, `DistrictId = 0 | 1 | 2 | 3`, `BotId = 'undercutter' | 'monopolist' | 'colluder' | 'balanced'`, `Company { id; name; color; bot: BotId | null; cash; out: boolean }`, `Plot { index; district: DistrictId; space: number }`, `Shop { id; plot; owner; market; size: 1 | 2 | 3; price; ads: 0 | 1 | 2 | 3; salesToday; revenueToday }`, `Permit { district; market; owner; until }`, `Agreement { id; market; members: [number, number]; price; until }`, `Proposal { id; from; to; market; price }`, `Ledger { sales; revenue; cs; ps; dwl; pricedOut }`, `NewsItem { id; day; text; tone: 'good' | 'bad' | 'info' }`, `CityState { seed; rng; tick; day; maxDays; phase: 'trading' | 'recap' | 'over'; phaseTicks; companies; plots; shops; permits; patent: { owner; until } | null; agreements; proposals; caps: { district; market; price; until }[]; today: Record<MarketId, Ledger>; history: { day; markets: Record<MarketId, Ledger>; profit: number[] }[]; news; carry: number[][]; nextId; winner: number | null }`, `Command` (union of `OPEN {company, plot, market, size}`, `CLOSE {company, shop}`, `PRICE {company, shop, price}`, `ADS {company, shop, level}`, `SIZE {company, shop, size}`, `PERMIT {company, district, market}`, `PATENT {company}`, `PROPOSE {company, to, market, price}`, `RESPOND {company, proposal, accept}`, `NEXT_DAY {company}`), `Flow { shop; district; n }`, `Walkaway { district; market; n }`.
- Produces (sim): `createCity(cfg: { companies: { name: string; color: string; bot: BotId | null }[]; seed?: number; maxDays?: number }): CityState`; plots are the 32 non-corner board spaces, `district = Math.floor(space / 9)`.

- [ ] **Step 1: Write the failing test** `a new city has 32 plots in four districts and every company starts with START_CASH`: 32 plots, 8 per district, `plots[0].space === 1`, day 1, phase 'trading', no shops.
- [ ] **Step 2: Run** `cd game && npx vitest run tests/city.test.ts`; expect FAIL (module not found).
- [ ] **Step 3: Implement** config, types and `createCity` (seeded with `seedFrom` from `engine/rng.ts`).
- [ ] **Step 4: Run** the test; expect PASS.
- [ ] **Step 5: Commit** "City sim: config, types and a new city".

### Task 2: Customers, choice and the clock

**Files:** Modify `game/src/city/sim/sim.ts`; Test `game/tests/city.test.ts`.

**Interfaces:**
- Produces: `step(state: CityState, ticks: number): { state: CityState; flows: Flow[]; walkaways: Walkaway[]; news: NewsItem[] }`; `demandShare(market: MarketId, price: number): number` = clamp(1 - price / pmax, 0, 1); `monopolyPrice(market) = (pmax + mc) / 2`; `effectivePrice(state, shop)` (applies caps and agreements).
- Each trading tick, per district and market: `carry += demand / TICKS_PER_SEC`; spawn `floor(carry)` customers, each with willingness to pay `wtp = rng * pmax`. Utility of shop s = `wtp - price - WALK[dist] * pmax + ADS[ads].pull * pmax`, where dist is 0 for the same district, 1 for adjacent (district index differs by 1 mod 4) and 2 for opposite. Buy at the best shop with utility > 0 that has capacity left this second (`cap` per second, tracked per tick as cap / 10 with carry); if the best is full, try the next; if none, it is a walkaway (counted as `pricedOut` when the best utility ≤ 0). Ledger: `cs += wtp - price`, `ps += price - mc * mcMult`, revenue, sales; `dwl += max(0, wtp - min reachable marginal cost)` for priced-out customers. Owner cash rises by price at once (costs settle at day end).
- After `DAY_SECONDS * TICKS_PER_SEC` trading ticks the phase becomes 'recap' (Task 4 settles the day).

- [ ] **Step 1: Write the failing tests**: `a lone coffee shop at the monopoly price earns more over a day than at marginal cost`; `two coffee shops in one district: the cheaper one sells more`; `prices at the extremes` (price 0 sells and profit is finite; price above pmax sells nothing; no NaN in any ledger); `capacity overflow spills customers to the next shop`.
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** `step` and the helpers.
- [ ] **Step 4: Run**; expect PASS.
- [ ] **Step 5: Commit** "City sim: customers choose shops in real time".

### Task 3: Commands

**Files:** Modify `game/src/city/sim/sim.ts`; Test `game/tests/city.test.ts`.

**Interfaces:**
- Produces: `apply(state: CityState, cmd: Command): { state: CityState; error?: string; news: NewsItem[] }`.
- OPEN: plot free, company not out, cash ≥ openCost × size, no rival permit for (district, market), no rival patent for pharmacy; new shop price defaults to `monopolyPrice` rounded to 0.5 when alone in the district's market, else the lowest rival price. Errors: "That plot is taken.", "Not enough cash.", "<Company> holds the <Market> permit in <District>.", "<Company> holds the pharmacy patent."
- CLOSE refunds 40% of the open cost. PRICE clamps to [0, 2 × pmax] and is refused while the shop is in an agreement ("Locked by your price agreement.") or above a cap ("Capped at $x by the regulator.").
- Decision: permits sell at a fixed price, not by auction; a sealed auction would pause real-time play.
- ADS level 0..3; SIZE upgrade pays the difference in open cost. PERMIT costs openCost × PERMIT_COST_MULT and lasts PERMIT_DAYS; refused if someone holds it. PATENT costs PATENT_COST, lasts PATENT_DAYS; while held, rival pharmacies sell nothing.
- Every command for a shop checks ownership ("That is not your shop.").

- [ ] **Step 1: Write the failing tests** for each refusal above and for a successful open (cash falls by openCost × size, shop exists), close (refund), price lock under an agreement, permit block, patent block.
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** `apply`.
- [ ] **Step 4: Run**; expect PASS.
- [ ] **Step 5: Commit** "City sim: commands".

### Task 4: Day end, regulator, collusion, bankruptcy, winner

**Files:** Modify `game/src/city/sim/sim.ts`; Test `game/tests/city.test.ts`.

**Interfaces:**
- Produces: `hhi(state, district, market): number` (0..10000 from today's sales shares; from shop counts if no sales); `netWorth(state, company): number` = cash + 0.6 × open value of its shops + remaining permit value.
- Day end (entering recap): charge fixed costs (SIZES fixed × market factor openCost / 500) and ads costs; push a history entry; clear `today`; expire proposals; for each agreement, detection chance = clamp(0.1 + 0.5 × markup + 0.3 × hhi / 10000, 0, 0.9) where markup = (price - mc) / mc, capped at 1; caught means a fine of 20% of each member's cash, the agreement ends, and bad news. For each district and market with hhi > 5000 and average markup > 1.5, an investigation with chance 0.5 sets a cap at mc × 1.6 for 3 days. Companies below zero cash sell shops at 50% until solvent, else go out (shops removed). After `RECAP_SECONDS` of recap ticks, or `NEXT_DAY` from every human company, the next day starts; after `maxDays` or one company left, phase 'over' and `winner` = highest net worth.
- PROPOSE stores a proposal to a rival for a market; RESPOND accept creates an agreement locking both companies' shops in that market at the price until day + 3.

- [ ] **Step 1: Write the failing tests**: `day end charges fixed and ad costs`; `a monopoly gouging past the threshold can be capped`; `an agreement locks prices and detection can fine both members` (seeded so detection happens); `proposals expire at day end`; `bankruptcy removes shops and can end the game`; `the richest company wins after the last day`.
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** day end and the regulator.
- [ ] **Step 4: Run**; expect PASS.
- [ ] **Step 5: Commit** "City sim: days, regulator, collusion and the winner".

### Task 5: Bots

**Files:** Create `game/src/city/sim/bots.ts`; Test `game/tests/cityBots.test.ts`.

**Interfaces:**
- Produces: `botCommands(state: CityState, company: number): Command[]` (called every 2 seconds of game time). All bots open shops while cash > 1.5 × openCost where a district's market has the fewest rival shops (prefer markets with no shop). Pricing: undercutter = lowest rival price - 0.5 (never below mc × mcMult); monopolist = monopolyPrice when alone, else match the lowest rival; colluder = monopolyPrice, proposes agreements to rivals in shared markets and accepts proposals at or above its price; balanced = midpoint of mc and monopolyPrice. Accept/refuse proposals addressed to them.

- [ ] **Step 1: Write the failing test** `a four-bot game runs 12 days to a winner with every price in [0, 2 × pmax] and no NaN cash`, using `step` and `apply` at 10 ticks/s and bot commands every 20 ticks.
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** `botCommands`.
- [ ] **Step 4: Run**; expect PASS (and the whole suite).
- [ ] **Step 5: Commit** "City sim: bots".

### Task 6: Store, loop and screens wired in

**Files:** Create `game/src/city/store.ts`, `game/src/city/ui/CitySetup.tsx`; Modify `game/src/store/gameStore.ts`, `game/src/App.tsx`, `game/src/ui/Title.tsx`; Test `game/tests/city.test.ts`.

**Interfaces:**
- Produces: `useCity` with `{ city: CityState | null; me: number; selected: { kind: 'plot' | 'shop'; id: number } | null; flows: Flow[]; walkaways: Walkaway[]; lastError: string | null; start(cfg): void; send(cmd: Command): void; select(sel): void; tick(nowMs: number): void; quit(): void }`. `tick` advances whole ticks from elapsed time (max 5 per call), runs bot commands every 20 ticks when this device runs the sim, and keeps the latest flows. `send` applies locally, or hands the command to `cityNetHooks.route(cmd)` when that returns true.
- Screen gains `'citySetup' | 'city'`. Title: primary "Play the city" (to citySetup), "Play online", "Classic board" (to the existing setup), "How to play". CitySetup: company name, colour, 1–3 bots; Start.

- [ ] **Step 1: Write the failing test** `the store applies a local command and advances the clock` (start with one human and one bot, send OPEN, call `tick` with +1000 ms, expect 10 ticks and the shop present).
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** the store, routes and setup screen.
- [ ] **Step 4: Run** tests and `npx tsc --noEmit`; expect PASS and no errors.
- [ ] **Step 5: Commit** "City: store, loop and screens".

### Task 7: The city in 3D

**Files:** Create `game/src/city/three/CityScene.tsx`, `CitySites.tsx`, `CityCamera.tsx`; Modify `game/src/three/Stage.tsx`, `game/src/three/tileAtlas.ts`, `game/src/three/cityKit.ts`.

**Interfaces:**
- Consumes: `useCity` (Task 6); `MARKETS` (Task 1).
- Produces: `buildAtlas(scale: number, mode: 'classic' | 'city' = 'classic')` (city signs: the district name, a plot number, the district colour; corners named after their districts); `makeFirm(space, group, level, owner)` exported from cityKit (sizes 1/2/3 map to levels 0/2/4); `CitySites` renders each plot: a For lease board when free, else the shop for its market and size in the owner's colour, with a price board (a `signMesh` showing "$x.xx", rebuilt when the price changes) and a hit box that calls `useCity.select`. Opening or resizing a shop plays the construction site (scaffolding, swinging crane, dust) already built for the classic buildings: move that code from `three/Buildings.tsx` into `three/construction.ts` and use it from both. `CityCamera`: orbit by drag around the board centre, zoom by wheel and pinch (distance 18–70), swoop toward the selected plot; tilt-shift stays from Effects. Stage renders the classic scene only for screens 'setup' and 'game'; otherwise `CityScene` (World, Board with the city atlas, Park, Street, Life, CitySites, Customers, CityCamera, Effects).

- [ ] **Step 1:** Implement the scene pieces and Stage switch.
- [ ] **Step 2:** Run `npx tsc --noEmit` and the test suite; expect no errors and PASS.
- [ ] **Step 3:** Screenshot the title and a city game with shops (Playwright, high quality); expect plots, shops and price boards visible, no console errors.
- [ ] **Step 4: Commit** "City: plots, shops and the orbit camera".

### Task 8: Customers you can watch

**Files:** Create `game/src/city/three/Customers.tsx`.

**Interfaces:**
- Consumes: `useCity.flows` and `walkaways` (Task 6).
- Produces: up to 260 instanced customers (body, head, legs swinging, a small bag after buying). Each flow spawns walkers at a sidewalk point in its district who walk to the shop's front and fade in; walkaways walk toward the board edge with a small red mark above them and fade. A shop at capacity shows a queue of up to six figures in front of it.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npx tsc --noEmit`; expect no errors.
- [ ] **Step 3:** Screenshot a running day; expect customers walking to shops.
- [ ] **Step 4: Commit** "City: customers walk to the shops they choose".

### Task 9: HUD, panels, recap and game over

**Files:** Create `game/src/city/ui/CityHud.tsx`, `PlotPanel.tsx`, `ShopPanel.tsx`, `DemandChart.tsx`, `Recap.tsx`, `CityOver.tsx`; Modify `game/src/App.tsx`, `game/src/styles/app.css`.

**Interfaces:**
- Consumes: `useCity` (Task 6), `MARKETS`, `monopolyPrice`, `demandShare`, `hhi`, `netWorth` (Tasks 1–4).
- Produces: top bar (brand tape, "Day 3 of 12" tape, a day progress bar, your cash and net worth); companies list (cash, share of today's sales, shops); news feed; PlotPanel (open a shop: five markets with cost and size, disabled with the reason when blocked); ShopPanel for your shop (price slider from 0 to 2 × pmax with DemandChart: demand line, marginal cost, your price, the monopoly price and rivals' prices; ads level; size; permit; close) and for a rival's shop (owner, price, sales today, "Propose a price agreement" with a price); Recap after each day (profit per company, market share, consumer surplus, producer surplus, lost value per market; "Next day"); CityOver (standings and the winner, "Play again", "Title"). Errors from `lastError` appear as a toast.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npx tsc --noEmit` and the suite; expect no errors and PASS.
- [ ] **Step 3:** Playwright: start a city game, open a coffee shop, move the price slider, let a day end; expect the recap with numbers and no console errors; phone screenshot with no horizontal overflow.
- [ ] **Step 4: Commit** "City: HUD, panels, recap and game over".

### Task 10: Online city

**Files:** Create `game/src/city/net.ts`; Modify `game/src/net/protocol.ts`, `game/src/net/online.ts`, `game/src/ui/Online.tsx`; Test `game/tests/cityNet.test.ts`.

**Interfaces:**
- Produces: messages `{ t: 'cstart'; city: CityState; you: number }`, `{ t: 'csnap'; city: CityState; flows: Flow[]; walkaways: Walkaway[] }` (host, 5 per second), `{ t: 'ccmd'; cmd: Command }` (guest); `cityMayAct(city: CityState, company: number, cmd: Command): boolean` (the command's company must be the sender's, and shop commands must target that company's shops). The lobby gains a mode choice, city by default; `start` sends `cstart` for the city.

- [ ] **Step 1: Write the failing test** `guests act only for their own company` (a PRICE for a rival's shop or with another company id is refused; their own is allowed).
- [ ] **Step 2: Run**; expect FAIL.
- [ ] **Step 3: Implement** the hooks and messages.
- [ ] **Step 4: Run** the suite and the two-browser Playwright test against a local PeerJS server; expect both screens to show the same day, cash and shops.
- [ ] **Step 5: Commit** "City: online play".

### Task 11: Ship

- [ ] **Step 1:** `npx tsc --noEmit`, `npx vitest run`, `npm run build`; expect no errors, all tests pass, build writes `play/`.
- [ ] **Step 2:** Desktop and phone screenshots of the title, a busy day and the recap.
- [ ] **Step 3:** Commit, push the branch and master, refresh the Claude artifact.
