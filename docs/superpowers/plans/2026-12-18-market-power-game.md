# Market Power Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable, original 3D property-trading game whose rules teach microeconomics, with premium WebGL graphics, shipped to `play/` and as a claude.ai artifact.

**Architecture:** A pure TypeScript rules engine (`applyAction(state, action) → {state, events}`, seeded, JSON state) under a zustand store that replays the engine's events as animations, then a React Three Fiber scene and an HTML overlay that both render from the store. Bots call the same `applyAction` as humans.

**Tech Stack:** Vite 8, TypeScript, React 19, three 0.187, @react-three/fiber 9, @react-three/drei 10, @react-three/postprocessing 3 (postprocessing 6), n8ao, cannon-es, zustand 5, vitest, Playwright (pre-installed).

**Spec:** `docs/superpowers/specs/2026-12-18-market-power-game-design.md`

## Global Constraints

- Original game: no Monopoly name, board, card names, tokens or trade dress anywhere in `game/` or `play/`.
- All numbers (board, prices, `c`, πm, πmax, capMult `[1,3,8,18,24,30]`, capDiv `[1,1.8,2.5,3.1,3.6,4.0]`, wage 200, start cash 1500, taxes, PD shares 0.75/0.5/0.3) come verbatim from the spec.
- Existing deck files at the repo root (`index.html`, `js/`, `css/`, `lib/`, `assets/`, `backup/`, `tools/`) are not modified.
- No runtime network requests except the game's own files; fonts are bundled; no `alert`/`confirm`/`prompt`.
- Must render without horizontal scroll at 400 px and 700 px wide.
- Engine code (`game/src/engine/`) imports nothing from React, three or the DOM.
- `prefers-reduced-motion` shortens animations and replaces camera moves with cuts.

## Review Focus

1. **Debt in the middle of a doubles turn** (rent, tax or card the player cannot afford) must resolve back to the right phase (roll again or end turn), never soft-lock. → Task 3 test `debt during doubles returns to preRoll`.
2. **A bot with no legal move freezes the game.** `botAction` must return an action whenever a bot must act. → Task 6 test `200 seeded bot games finish`.
3. **Reload or artifact republish mid-turn** must restore to the same decision (the pending buy/auction/card modal), not mid-animation. → Task 7 test `state survives JSON round trip and continues`.
4. **Narrow screens**: modals and HUD at 400 px wide must not overflow horizontally. → Task 12 Playwright check at 400×860.
5. **WebGL unavailable or context lost** must show a readable message instead of a blank page. → Task 8 fallback component, checked by forcing `failIfMajorPerformanceCaveat` off and mocking context loss in Playwright.

---

## File map

```
game/
  package.json  vite.config.ts  tsconfig.json  index.html
  src/main.tsx  src/App.tsx  src/styles/app.css
  src/engine/        pure rules
    types.ts   rng.ts   board.ts   econ.ts   cards.ts   concepts.ts
    engine.ts  valuation.ts  ai.ts  insights.ts
  src/store/         gameStore.ts  director.ts  settings.ts  persist.ts
  src/three/         Stage.tsx  World.tsx  Sky.tsx  City.tsx  Effects.tsx  layout.ts
                     Board.tsx  tileAtlas.ts  CenterProps.tsx  Buildings.tsx  buildingKit.ts
                     Tokens.tsx  tokenModels.ts  Dice.tsx  diceSim.ts  Coins.tsx  CameraRig.tsx
  src/ui/            Title.tsx  Setup.tsx  Hud.tsx  Players.tsx  ActionBar.tsx  TilePanel.tsx
                     Toasts.tsx  Log.tsx  icons.tsx
                     modals/ Buy Auction Card Payday Pricing Trade Debt Court GameOver Codex Settings
                     charts/ MarketChart ShiftChart Payoff MarginalChart WorthChart
  src/audio/sfx.ts
  tests/ econ.test.ts  engine.test.ts  market.test.ts  cards.test.ts  sim.test.ts  persist.test.ts
play/                 committed build output (GitHub Pages: /play/)
```

---

### Task 1: Scaffold, board data and econ math

**Files:**
- Create: `game/package.json`, `game/vite.config.ts` (`base: './'`, `build.outDir: '../play'`, `emptyOutDir: true`), `game/tsconfig.json`, `game/index.html`, `game/src/engine/types.ts`, `game/src/engine/board.ts`, `game/src/engine/econ.ts`, `game/src/engine/rng.ts`
- Modify: `.gitignore` (add `game/node_modules/`)
- Test: `game/tests/econ.test.ts`

**Interfaces:**
- Produces: `SPACES: SpaceDef[]` (36), `GROUPS: Record<GroupId, GroupDef>`, `NETWORK_RENT = [25,50,100,200]`, `CAP_MULT`, `CAP_DIV`; `demandQ(piMax, pi): number`, `elasticityAt(piMax, pi): number`, `piMaxOf(piM): number` (= 2πm − 1), `surplus(piMax, pi): {cs, ps, dwl, q}` in index units (c = 1, Q(1) = 1); `rng(seed): () => number` (mulberry32, state as number), `nextRandom(state: number): [value, newState]`.

- [ ] **Step 1: Write failing tests** — `econ.test.ts`: board has 36 spaces, 20 properties, 4 networks, 2 utilities; corners at 0/9/18/27; `piMaxOf(2.1) === 3.2`; `demandQ(3.2, 1) === 1`, `demandQ(3.2, 2.1) === 0.5`, `demandQ(3.2, 3.2) === 0`; `elasticityAt(1.5, 1)` ≈ −2.0 and `elasticityAt(3.2, 1)` ≈ −0.4545; `surplus(2, 1)` → `{q:1, ps:0, dwl:0, cs:0.5}`; `surplus(2, 1.5)` → `{q:0.5, ps:0.25, dwl:0.125, cs:0.125}`; mulberry32 with seed 42 is deterministic across two runs.
- [ ] **Step 2: Run `npx vitest run tests/econ.test.ts`** — expected FAIL (modules missing).
- [ ] **Step 3: Implement board/econ/rng/types** with values copied from the spec tables.
- [ ] **Step 4: Run tests** — expected PASS. Run `npx tsc --noEmit` — clean.
- [ ] **Step 5: Commit** `game: scaffold, board data, econ math`.

### Task 2: Engine core turn flow

**Files:** Create `game/src/engine/engine.ts`; Test `game/tests/engine.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `createGame(cfg: GameConfig): GameState`; `applyAction(state, action): { state: GameState; events: GameEvent[]; error?: string }` (never mutates input; invalid action → same state + `error`); `rentFor(state, space, diceTotal): number`; `paydayFor(state, player): PaydayBreakdown`; `netWorth(state, player): number`; `structureOf(state, group): 'open'|'oligopoly'|'monopoly'`; `effectivePi(state, group): number`. Test hook: `GameConfig.dice?: [number, number][]` forces rolls.

- [ ] **Step 1: Failing tests** — roll [3,4] from 0 moves to 7 and emits `dice`, `move`; passing 0 pays wage 200 via `payday` event; landing on Regulator Raid (27) sends to 9 with `inCourt`; three doubles in a row → court; doubles give `phase === 'preRoll'` again; Sales Tax takes 100 into `fund`; Carbon Tax takes 50 + 10 × plants; Public Park splits fund equally (fund 300, 3 players → +100 each); court: `PAY_BAIL` costs 50, third failed roll pays 50 and moves.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** phases `preRoll → (roll) → buy|auction|card|debt|postRoll → END_TURN`; round increments when `current` wraps; net-worth history pushed each round.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `engine: turn flow, payday, taxes, court, park`.

### Task 3: Ownership — buy, Vickrey auction, plants, loans, debt, bankruptcy

**Files:** Modify `engine.ts`; Test `engine.test.ts`

**Interfaces:** Produces actions `BUY`, `DECLINE`, `BID {player, amount}`, `BUILD/SELL/MORTGAGE/UNMORTGAGE {space}`, `PAY_DEBT`, `BANKRUPT`; `canBuild(state, player, space): boolean`, `canSell`, `canMortgage`, `canUnmortgage`.

- [ ] **Step 1: Failing tests** — buy deducts price and sets owner; decline opens auction with every active player; bids {A:120, B:90, C:0} → A wins and pays 90; single bidder pays 10; all zero → stays unowned; build needs monopoly, no mortgages, even levels, max 5; sell refunds 50%; mortgage gives 50% and forbids while group has plants; unmortgage costs 55%; rent 0 on mortgaged; **`debt during doubles returns to preRoll`**: player with $20 rolls doubles onto a $50 rent → `phase 'debt'`; after mortgaging and `PAY_DEBT` → `phase 'preRoll'`; bankrupt to a player transfers properties (plants removed) and cash.
- [ ] **Step 2–4:** run FAIL → implement → run PASS.
- [ ] **Step 5: Commit** `engine: buying, vickrey auctions, plants, loans, debt`.

### Task 4: Market power — pricing, cartels, heat, antitrust

**Files:** Modify `engine.ts`, `econ.ts`; Test `game/tests/market.test.ts`

**Interfaces:** Produces `SET_PRICE {group, price}`, `SET_STRATEGY {group, strategy}`; `hhi(state, group): number`; `heatGain(state, player): number`; `groupDividends(state, player): {label, amount}[]`.

- [ ] **Step 1: Failing tests** — monopoly default price = πm; `SET_PRICE` clamps to [1, πmax] and fails for non-owners; rent at monopoly L0 Health BioLab at πm = round(16 × 2.1) = 34; L3 at πm = round(16 × 2.1 × 18) = 605; monopoly dividend BioLab L0 at πm = round(16 × 3 × 1.1 × 0.5 × 1) = 26; competitive firm dividend 0; two-owner oligopoly Coffee (A owns 2, B owns 1): both collude → A gets 2/3 Dm, B 1/3 Dm; A defects alone → A gets 0.75 Dm, B 0; both defect → 0.3 Dm × share; cartel rent uses πm; HHI monopoly 10000, (2,1) split 5556, one of three owned 1111; heat at πm on one monopoly = +4 −4 decay = net 0 from a start of 50; heat ≥ 100 → court, fine max(50, 10% cash), `decree 3`, heat 30, π forced to 1 while decree > 0.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `engine: pricing panel rules, cartels, heat, antitrust`.

### Task 5: Cards, effects, concepts, insights

**Files:** Create `cards.ts`, `concepts.ts`, `insights.ts`; Modify `engine.ts`; Test `game/tests/cards.test.ts`

**Interfaces:** Produces `CARDS: CardDef[]` (`{id, deck:'shock'|'policy', title, text, concept, graph, effects: CardEffect[]}`), `CardEffect` union (`cash`, `cashPerPlant`, `cashPerFirm`, `allPlayersCash`, `fundLevy`, `heat`, `legal`, `court`, `groupEffect {target, rentMult?, divMult?, rounds}`, `rentControl`, `priceGouge`, `patent`, `priceWar`); `ACK_CARD` applies effects; `CONCEPTS: Record<ConceptId, ConceptDef>` (28); concept unlock emits `{t:'concept'}` once per game; `insightFor(event, state): string | null`.

- [ ] **Step 1: Failing tests** — decks are seeded permutations of 14 cards each; drawing cycles; Recession multiplies luxury rent by 0.6 for 3 rounds then expires; Rent Control picks the highest-rent group and forces π = 1; Legal Team card is kept and `USE_LEGAL` frees from court; Infrastructure Levy moves 40 per player to fund; every card's `concept` exists in `CONCEPTS`; first purchase unlocks `opportunity-cost` once.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `engine: card decks, effects, concepts, insights`.

### Task 6: Trades, valuation and bots

**Files:** Create `valuation.ts`, `ai.ts`; Modify `engine.ts`; Test `game/tests/sim.test.ts`

**Interfaces:** Produces `PROPOSE_TRADE {offer}`, `RESPOND_TRADE {accept}`; `valueOf(state, player, space): number`; `tradeDelta(state, offer, player): number`; `PERSONALITIES: Record<PersonalityId, Personality>`; `botAction(state, player): Action | null` (non-null whenever that bot must act: its turn, its sealed bid, its trade response, its debt).

- [ ] **Step 1: Failing tests** — completing a group values a property above list price; a bot rejects a trade that hands the proposer a monopoly for list price; accepts one with a clear gain; **`200 seeded bot games finish`**: four bots, Standard length, every game reaches `gameOver` within 25 rounds + cleanup, no thrown errors, no player below $0 outside `debt`, property owners always active players.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `engine: trades, valuation, five bot personalities`.

### Task 7: Store, event director, persistence

**Files:** Create `store/gameStore.ts`, `store/director.ts`, `store/settings.ts`, `store/persist.ts`; Test `game/tests/persist.test.ts`

**Interfaces:** Produces `useGame` (zustand) with `game`, `queue`, `playing: {event, start, dur} | null`, `visual: {pos: number[], cash: number[]}`, `dispatch(action)`, `newGame(cfg)`, `loadSaved()`; `eventDuration(event, speed): number`; `saveGame(state)`, `loadGame(): GameState | null` (try/catch localStorage), `hotSnapshot()` registering `window.claude.hot.snapshot`.

- [ ] **Step 1: Failing test** — **`state survives JSON round trip and continues`**: play 40 bot actions, `JSON.parse(JSON.stringify(state))`, continue 40 more without error and with identical results to an un-serialized copy.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `store: event director, bots loop, persistence`.

### Task 8: Stage, sky, city, lighting mood, post FX, quality

**Files:** Create `three/Stage.tsx`, `three/World.tsx`, `three/Sky.tsx`, `three/City.tsx`, `three/Effects.tsx`, `store/settings.ts` (quality); `ui/NoWebGL.tsx`

**Interfaces:** `<Stage/>` renders `<Canvas shadows dpr flat={false} gl={{antialias:false}}>`; quality presets `ultra|high|medium|low` → `{dpr, shadows, ao, bloom, dof, cityCount}`; mood value 0 (bear) … 1 (bull) from the store drives sun colour, sky gradient and env intensity.

- [ ] **Step 1:** Build sky dome shader (teal → peach gradient, sun disc), instanced city (cityCount boxes with emissive window shader), sun + fill + env Lightformers, `EffectComposer` with N8AO, Bloom (mipmapBlur, threshold 1), SMAA, Vignette, Noise, ToneMapping AgX; DOF on ultra.
- [ ] **Step 2: Verify** `npx vite build` passes and a Playwright screenshot of the empty world shows sky, city and no console errors; WebGL-off run shows the fallback text.
- [ ] **Step 3: Commit** `three: stage, sky, city, mood lighting, post FX`.

### Task 9: Board, tiles and centre props

**Files:** Create `three/layout.ts`, `three/tileAtlas.ts`, `three/Board.tsx`, `three/CenterProps.tsx`

**Interfaces:** `spacePose(i): {pos:[x,y,z], rotY, w, d}` for board side 26, corners 3.4, tiles 2.4 × 3.4, start at bottom-right, clockwise; `tokenSlot(i, slot): [x,y,z]`; `buildAtlas(): CanvasTexture` (one 2048² atlas, cells per space, names in sentence case, prices, group band, icons).

- [ ] **Step 1:** Implement layout + atlas + board slab (lacquer clearcoat, brass trim) + tiles + emissive group bands + ownership strips + centre props (decks, Public Fund vault with coin pile, brass title).
- [ ] **Step 2: Verify** screenshot top view: 36 tiles in order, labels readable, no z-fighting.
- [ ] **Step 3: Commit** `three: board, tile atlas, centre props`.

### Task 10: Tokens, buildings, dice, coins

**Files:** Create `three/tokenModels.ts`, `three/Tokens.tsx`, `three/buildingKit.ts`, `three/Buildings.tsx`, `three/diceSim.ts`, `three/Dice.tsx`, `three/Coins.tsx`

**Interfaces:** `makeToken(kind: TokenKind): THREE.Group`; `makeBuildings(group: GroupId, level: number): THREE.Group`; `simulateThrow(seed): Frame[][]` plus `orientationFix(frames, wanted: number): Quaternion`; `<Coins>` listens for `pay` events and flies `min(24, 4 + amount/25)` coins along an arc.

- [ ] **Step 1:** Implement the six token models, per-industry building kit with rise animation, pre-simulated dice with face remap, instanced coin bursts.
- [ ] **Step 2: Verify** a test page (`?debug=pieces`) screenshot shows all tokens, every building level, dice landing on the requested faces for 1..6.
- [ ] **Step 3: Commit** `three: tokens, buildings, physics dice, coins`.

### Task 11: Camera rig and event-driven animation

**Files:** Create `three/CameraRig.tsx`; Modify `Tokens.tsx`, `Dice.tsx`, `Coins.tsx`, `Buildings.tsx`

**Interfaces:** Rig modes `overview | follow(player) | focus(space) | orbit(group)` from `playing` event; free orbit when idle; reduced motion → cuts.

- [ ] **Step 1:** Wire `dice` → throw, `move` → hops with squash/stretch and landing ring, `pay` → coins, `build` → rise, `monopoly` → orbit + confetti, `antitrust` → red flash + shake.
- [ ] **Step 2: Verify** a bot-only game at 4× speed runs 2 minutes in Playwright with no console errors; screenshots mid-move and mid-roll.
- [ ] **Step 3: Commit** `three: camera rig and event animations`.

### Task 12: HUD, setup and core panels

**Files:** Create `ui/Title.tsx`, `ui/Setup.tsx`, `ui/Hud.tsx`, `ui/Players.tsx`, `ui/ActionBar.tsx`, `ui/TilePanel.tsx`, `ui/Toasts.tsx`, `ui/Log.tsx`, `ui/icons.tsx`, `styles/app.css`

- [ ] **Step 1:** Title (continue / new game), Setup (2–4 seats, human/bot, personality, token, length, tips), HUD (round, mood, fund), player cards (cash ticker, heat meter, properties), action bar (Roll, End turn, Manage, Trade, Codex, Settings), tile panel on hover/click (structure, HHI, rent table, demand curve); keyboard: Space rolls / ends turn, B buys, A auctions, Esc closes.
- [ ] **Step 2: Verify** Playwright at 1440×900, 700×900 and **400×860**: `document.documentElement.scrollWidth <= innerWidth`, screenshots.
- [ ] **Step 3: Commit** `ui: title, setup, HUD, panels`.

### Task 13: Decision modals and econ charts

**Files:** Create `ui/modals/*.tsx`, `ui/charts/*.tsx`

- [ ] **Step 1:** Buy (fair value, opportunity cost, payback), Auction (sealed bids, pass-the-device for humans, reveal), Card (flip + shift chart), Payday (P&L), Pricing (MarketChart with CS/PS/DWL, slider, live rent/dividend/heat), Manage (build/sell/mortgage with marginal-returns chart), Trade, Debt, Court, Game over (WorthChart, awards), Codex, Settings.
- [ ] **Step 2: Verify** a scripted human game in Playwright: buy, decline → auction, set price, build, trade with a bot; screenshots of each modal; no console errors.
- [ ] **Step 3: Commit** `ui: decision modals and econ charts`.

### Task 14: Audio

**Files:** Create `audio/sfx.ts`; Modify store/director to trigger sounds.

- [ ] **Step 1:** WebAudio synth voices: dice rattle, hop, coin, cash register, build, card flip, gavel, fanfare, UI tick, soft pad; master gain, mute persisted; unlock on first click.
- [ ] **Step 2: Verify** no errors with audio muted and unmuted in Playwright (AudioContext allowed with `--autoplay-policy=no-user-gesture-required`).
- [ ] **Step 3: Commit** `audio: synthesized sfx and pad`.

### Task 15: Ship

**Files:** Modify `README.md` (add a "Play the game" section), build `play/`

- [ ] **Step 1:** `npm run build` → `play/`; `npx vitest run` all green; `npx tsc --noEmit` clean.
- [ ] **Step 2:** Full Playwright pass at the three sizes; perf sample (frame time) at High.
- [ ] **Step 3:** Publish `play/` with `publish_files` (title "Market Power", icon "game"); add `claude:search` meta.
- [ ] **Step 4:** Commit and push to `claude/clever-clarke-k9du8w`.
