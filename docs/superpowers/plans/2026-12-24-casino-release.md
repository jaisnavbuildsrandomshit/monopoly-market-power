# Casino Edition Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the casino edition of Market Power so it can replace the comic edition on the live page: fast on weak devices, hats that fit the new heads, a clean interface and balanced skills.

**Architecture:** The edition is built and looks right. What is left is correcting: cheaper lighting on the two lowest settings, new head measurements for the wearables, faults found by looking at the dialogs, and the balance limits. No new features.

**Tech Stack:** TypeScript strict, React 19, @react-three/fiber 9, three 0.187, zustand 5, Vite 8, vitest 5, Playwright with software rendering, Python with bpy for the character tools.

**Spec:** `docs/UPGRADE-LOG.md`, section "The casino edition".

## Global Constraints

- Work only in this worktree, on its current branch. Never touch `/home/user/monopoly-market-power` outside it. Never push, merge, rebase, stash or change branch: the controller does that.
- Style: clean, smooth, slightly cartoonish realism. Nothing may bring back ink lines, photographs of skin, film grain, or a flat unlit look.
- The six people and the casino are original. Never copy a character, place or look from an existing game or film.
- Everybody is a clearly grown adult and fully dressed in every picture you take. Nothing sexual.
- No new npm dependency and no new downloaded asset.
- Type check clean: `node_modules/.bin/tsc --noEmit -p .` in `game/`.
- Game text is short and plain English.
- Commit messages: one plain sentence, then a blank line, then exactly these two lines:
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_016Ukz6sdYqABUQ4kVhWh3Zu`
  No model name anywhere else in code, comments or commits.
- Do not commit `play/`, and do not commit anything from the scratchpad.
- Stop only processes you started yourself. Leave the servers on 5191, 5192, 5195 and 5196 running.
- The computer has 4 cores and draws in software. Never run two measurements at the same time, and nothing else while one runs.

**Working tools** (`S=/tmp/claude-0/s/274445629593/scratchpad`, `export NODE_PATH=$(npm root -g)`, run from `game/`):

| what | command |
|---|---|
| Build for 5195 | `node_modules/.bin/vite build --outDir $S/snap --emptyOutDir --logLevel warn` |
| Speed | `node $S/speed.cjs http://localhost:5195/ 640x360 low medium` (5196 is the live edition) |
| Cost of each part | `node $S/cost4.cjs http://localhost:5195/ 640x360 low` |
| Picture of a table | `node $S/shot.cjs 0 low "name\|w=1280&h=720&eyes=1&wait=3000&settle=2500"` writes `$S/name.png`; first argument 0, 1 or 2 picks the players |
| Wardrobe | `node $S/ward.cjs prefix 'name\|token\|{"hat":"fedora"}\|Tab label'` |
| Court, bankruptcy, win | `node $S/moments.cjs quality court bankrupt win tomato` |
| Phone | `node $S/phone.cjs prefix quality 390x844 0` |
| Dev server of this worktree | http://localhost:5192/ |

Read a script's first lines before you use it. Look at every picture you take with the Read tool.

## Review Focus

- A player switches quality while a game is running: people, room and reflections must change without errors or black surfaces.
- The market falls into a storm on Low: the room's light still dims and the neon still changes.
- A saved look with a hat, eyewear or animal head from the old edition: it still loads and sits on the bigger head.
- A phone held upright with a dialog open: every button can be reached.
- A computer rival uses its skill in an online game: both tables agree afterwards.

---

### Task 1: Low and Medium as fast as the live edition

Measured at 640×360, milliseconds a frame: Low 391–421 now against 177–181 live; Medium 351 now against 208 live. On Low, 17 ms is the floor of the measurement. The parts, each drawn alone:

| part | now | live |
|---|---|---|
| people's cloth | 127 | 28 |
| physical materials of the room and table | 102 | 16 |
| chairs, drinks and things of the people | 80 | 19 |
| room picture | 79 | – |
| skin | 63 | 37 |
| hair | 54 | 20 |

**Files:**
- Modify: `game/src/three/plain.ts` (what the lowest setting does without)
- Modify: `game/src/three/characters/materials.ts` (`plain.on` already defines `MP_FEW` in every shader of a person)
- Modify if the measurements point there: `game/src/three/Stage.tsx`, `game/src/three/World.tsx`, `game/src/three/bar/{Room,Table,Lamp}.tsx`, `game/src/three/bar/{chair,scan}.ts`, `game/src/three/characters/things.ts`

**Interfaces:**
- Consumes: `plain: { on: boolean }` from `three/plain.ts`, set in `Stage.tsx` and the two wardrobe stages before the canvas is made; part of `customProgramCacheKey`.
- Produces: nothing new for later tasks. High, Ultra and Insane keep exactly the shaders they have.

- [ ] **Step 1: Take the "before" pictures.** Tables 0 and 1 on Low and on Medium, named `before-low-0` and so on.
- [ ] **Step 2: Find the dear part of a pixel.** Form one hypothesis at a time and test it with `cost4.cjs`: (a) the blurred reflections (`textureCubeUV` runs several times a pixel for light and again for reflections), (b) the number of lights and shadows in each material, (c) the normal and roughness pictures of cloth and leather, (d) the creases in `FOLDS`, (e) the arc functions in the room's shader. Write each result in the report.
- [ ] **Step 3: Make Low cheap where Step 2 pointed.** Keep the change behind `plain.on`, in as few places as possible. Metals must still look like metal, and `air.lamps`, `air.neon` and `air.street` must still change the light.
- [ ] **Step 4: Do the same for Medium** if its cause is the same. Medium keeps its shadows and its pass over the finished picture.
- [ ] **Step 5: Measure.** Run `speed.cjs` for 5196 and 5195 one after the other, twice. Target: Low and Medium at most 1.10 times the live edition of the same run. If two more ideas in a row bring less than 5 %, stop and report the best you reached.
- [ ] **Step 6: Take the same pictures again** and compare them with the ones from Step 1. The faces, clothes, table and room must keep their colours and shape; report every difference you see.
- [ ] **Step 7: Switch quality in a running game** (low → high → low through `window.marketPower.store`) and check there is no page error and no black surface.
- [ ] **Step 8: Type check, run `node_modules/.bin/vitest run tests/look.test.ts tests/wearables.test.ts`, commit.**

### Task 2: Hats, eyewear and animal heads on the bigger heads

The heads are now 1.19–1.27 times life size. `game/src/assets/characters/fit.json` was measured on the old ones.

**Files:**
- Modify (generated): `game/src/assets/characters/fit.json`
- Modify if it no longer runs: `tools/characters/anchors.py`
- Modify if a thing still sits wrong: `game/src/three/wearables/{fit,hats,eyewear,heads,neckwear}.ts`
- Test: `game/tests/wearables.test.ts`

**Interfaces:**
- Consumes: `FITS`, `skullOf(f: Fit): Skull` in `three/wearables/fit.ts`; `grown` (how much a head was enlarged) in `three/characters/rig.ts` and `model.ts`.
- Produces: `fit.json` with the same keys as today for `bars, crown, gear, diamond, rocket, piggy`.

- [ ] **Step 1: Take the "before" pictures** in the wardrobe: `fedora`, `cowboy`, `beanie`, `crown`; `shades`, `nerd`, `patch`; `raccoon`, `walrus`; `scarf`, `chain`; each on at least two people, all six people covered.
- [ ] **Step 2: Measure the heads again:** `cd ../tools/characters && /opt/b3d/env/bin/python anchors.py`. Check whether the game enlarges what hangs on the head bone by itself, so the growth is counted once and only once.
- [ ] **Step 3: Take the same pictures again.** A hat sits on the hair without a gap, and no hair or skull comes through it. Glasses rest on the nose, in front of the eyes. An animal head hides the whole head. Neckwear lies on the collar.
- [ ] **Step 4: Correct what still sits wrong,** in the general fitting code before any single item.
- [ ] **Step 5: Add a test** to `wearables.test.ts`: for every token, `eyeL` and `eyeR` lie inside the skull's width, `crown` lies above `forehead`, and `noseTip` lies in front of the eyes (smaller z).
- [ ] **Step 6: Look at two hats in a running game** on Low and High.
- [ ] **Step 7: Type check, run `wearables`, `cosmetics` and `look` tests, commit.**

### Task 3: Every dialog in the new look

**Files:**
- Modify as needed: `game/src/styles/*.css`, `game/src/ui/**/*.tsx`

**Interfaces:**
- Consumes: the colours and type already defined in `game/src/styles/noir.css`.
- Produces: nothing for later tasks.

- [ ] **Step 1: Photograph each of these** at 1280×720, 390×844 and 844×390: title, picker, wardrobe, purchase, auction, trade and build (`modals/Manage.tsx`), rule book and charts (`modals/Panels.tsx`), a drawn card, court, bankruptcy, results, settings, skill sheet, online lobby. Join pictures of one size into sheets.
- [ ] **Step 2: List the faults** in the report, worst first: text cut off or overlapping, a button out of the screen or under another, contrast under 4.5 : 1, leftovers of the comic look, a control smaller than 40 px on a phone. Do not redesign what works.
- [ ] **Step 3: Correct them** and photograph those screens again.
- [ ] **Step 4: Check with `prefers-reduced-motion: reduce`** that the skill banner, the drawn card and the results still appear and go away.
- [ ] **Step 5: Type check, run `store`, `skills` and `pace` tests, commit.**

### Task 4: Balance and the whole test suite

**Files:**
- Modify only if a limit fails: `game/src/engine/skills.ts`, `game/src/engine/ai.ts`, and the numbers in the texts and in `docs/UPGRADE-LOG.md` that state them
- Test: `game/tests/balance.test.ts`, `game/tests/skills.test.ts`

**Interfaces:**
- Consumes: `SKILLS` in `engine/skills.ts`.
- Produces: the numbers the release notes state.

- [ ] **Step 1: Run both balance runs at the same time:** `MP_QUICK_BALANCE=1 MP_GAMES=2880 node_modules/.bin/vitest run tests/balance.test.ts` and `MP_BALANCE=1 MP_GAMES=2880 node_modules/.bin/vitest run tests/balance.test.ts`. Expected: every token between 20 % and 30 %.
- [ ] **Step 2: If one is outside,** change one number of that person's skill, run both again, and correct every text that states the number. Never change the limits of the test.
- [ ] **Step 3: Run all tests in two halves at the same time** (`tests/[a-l]*.test.ts` and `tests/[m-z]*.test.ts`, `--maxWorkers=2` each). Expected: 0 failed.
- [ ] **Step 4: Build for 5195 and run the checks one after the other:** `URL=http://localhost:5195/ node ../tools/checks/skills.cjs`, then `play.cjs`, then `online.cjs` with `peerserver.cjs` running (stop that one afterwards). Expected: all ok, no page errors.
- [ ] **Step 5: Write the measured win rates** and the speed from Task 1's report into the casino section of `docs/UPGRADE-LOG.md`, and commit.

---

**Release** (the controller, after the final review): build `play/`, commit, push the development branch, fast-forward `master`, check the Pages run and the live page.
