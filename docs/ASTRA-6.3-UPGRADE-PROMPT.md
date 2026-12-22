# Prompt for Astra 6.3: upgrade all of Market Power

Copy everything below the line into Astra 6.3, running in the cloud with this repository attached. Use its highest reasoning setting.

---

You are taking over **Market Power**, a finished and live first-person 3D browser board game. Repository: `jaisnavbuildsrandomshit/monopoly-market-power`. Live: https://jaisnavbuildsrandomshit.github.io/monopoly-market-power/play/

**Your job: upgrade everything.** In this order of importance:

1. **All the 3D models, the people first.** They should look like the cast of a high-budget stylised game.
2. **Make it fun and never boring.** Something worth watching or deciding every few seconds.
3. **Make games shorter.** A Quick game should take 6 to 8 real minutes, thinking included.
4. **Make it run much better**, on ordinary laptops and phones.

Work on your own until all of it is done. Don't stop to ask questions: choose the best option, write the choice down in `docs/UPGRADE-LOG.md`, and carry on. Don't stop at a plan or a first pass. This document describes the state on 2026-12-22. Where it and the code disagree, trust the code. Ignore the older prompts and plans in `docs/`; this one replaces them.

## 1. What the game is

Two to four players (people or AI rivals) sit at a felt table in a high-roller casino lounge. You see it from your own chair. Firms are bought, priced and built up on a 36-space board, and every rule teaches some microeconomics: demand curves, monopoly pricing, cartels, sealed second-price auctions, antitrust. A Market Wheel changes the rules each round, big rents can be fought over double or nothing, and the last round doubles every rent.

It runs entirely in the browser with no server. Online rooms are peer to peer (PeerJS), and the host's copy of the game is the true one.

**Stack:** Vite 8, TypeScript 7 (strict), React 19, React Three Fiber 9, drei, three 0.187, postprocessing, n8ao, zustand 5, cannon-es (dice), PeerJS, vitest 5.

## 2. Where everything is

| Path | What it is |
|---|---|
| `game/` | The game's source. Nearly all your work happens here |
| `play/` | The **built** game, served live at `/play/`. Generated, never edit by hand |
| `casino/` | A second copy of the same build, served at `/casino/` |
| `tools/characters/` | Blender-by-script pipeline that makes the six people |
| `tools/casino/` | Blender-by-script pipeline that makes the hall and table and bakes their light |
| `tools/checks/` | Scripts for pictures, frame cost and online play (section 7) |
| `desktop/`, `.github/workflows/windows.yml` | An old Windows wrapper. The browser is the only target now; leave these alone |
| `index.html`, `css/`, `js/`, `lib/` at the root | A separate, older economics presentation. Don't touch it |

### Rules of the game: `game/src/engine/` (pure TypeScript, no rendering)

| File | Holds |
|---|---|
| `engine.ts` | `createGame(cfg)` and `applyAction(state, action)`, which returns the new state and a list of events. All the rules |
| `types.ts` | `GameState`, `Action`, `GameEvent` |
| `board.ts`, `cards.ts` | The 36 spaces, industries, prices, card decks |
| `ai.ts` | `botAction(state, player)` and the five personalities |
| `wheel.ts`, `deal.ts`, `perks.ts`, `sidebet.ts`, `rematch.ts` | Market Wheel, opening deal, character perks, side bets, rematch |
| `econ.ts`, `valuation.ts`, `insights.ts`, `concepts.ts` | Demand and pricing maths, what a firm is worth, the lessons |

### State and pacing: `game/src/store/`

- `gameStore.ts`: the zustand store. It plays the event queue one event at a time, then lets the bots think (`botDelay`).
- `director.ts`: **`eventDuration`, how long each event stays on screen**, and the hurry-up speed. This is where most of a game's length comes from.
- `faceoff.ts`: who you are dealing with right now. `social.ts`, `socialRules.ts`: emotes and pranks. `persist.ts`: saved games.

### 3D: `game/src/three/`

| File | Holds |
|---|---|
| `Stage.tsx`, `World.tsx`, `Effects.tsx`, `lighting.ts`, `volumetric.ts` | Canvas, quality levels (`QUALITY`), lights, post-processing, smoky light beams |
| `CameraRig.tsx` | Every camera move: seated view, close-ups, winner, top view |
| `Board.tsx`, `tileAtlas.ts`, `Buildings.tsx`, `cityKit.ts`, `landmarks.ts`, `Deeds.tsx`, `AskLight.tsx`, `Marquee.tsx` | Board, painted spaces, buildings, landmarks, the light over a firm in question |
| `Wheel.tsx`, `Dice.tsx`, `DiceHand.tsx`, `diceSim.ts`, `Money.tsx`, `Coins.tsx`, `Confetti.tsx`, `CenterProps.tsx` | Wheel, dice and throwing, money, things on the table |
| `tokenModels.ts`, `Tokens.tsx`, `skins.ts`, `emblems.ts` | Board pieces and their skins |
| `Terrace.tsx`, `lounge/Hall.tsx`, `lounge/lightmap.ts` | The room: loads `hall.glb`, `table.glb` and two baked lightmaps |
| `characters/model.ts` | Loads each person and drives the skeleton from an invisible control rig |
| `characters/rig.ts` | Control rig, arm IK, springs |
| `characters/motion.ts`, `stances.ts` | Every gesture, expression and idle pose |
| `characters/materials.ts` | Skin, hair, cloth, eye and fur shaders |
| `characters/cast.ts`, `lines.ts`, `voice.ts`, `furniture.ts`, `Characters.tsx`, `Crowd.tsx`, `mini.ts` | Who they are, what they say, voices, chairs and props, reactions, people at the bar, the small figure on the board |
| `wearables/`, `wardrobe/` | Hats, glasses, animal heads, auras; the dressing room |

### The rest

- `game/src/ui/`: `Title.tsx` (menu and game lengths), `Hud.tsx`, `modals/Decisions.tsx` (buy, auction, trade, duel, debt), `modals/Manage.tsx` (pricing charts), `Wardrobe.tsx`, `Online.tsx`, `Coach.tsx`, `TableEvents.tsx`.
- `game/src/styles/`: `app.css`, then one file per area; `portraits.css` loads last.
- `game/src/net/`: `net.ts` (connection), `protocol.ts` (messages), `online.ts` (rooms).
- `game/src/cosmetics/`: catalogue, profile and unlocks. `game/src/audio/`: every sound is synthesised in `sfx.ts`.
- `game/src/assets/characters/`: per person `<name>.glb` (full), `.lite.glb`, `.mini.glb`, textures, plus `rigs.json` (joint positions) and `fit.json` (where hats and glasses sit). `game/src/assets/portraits/`: the small faces in the interface.
- `game/tests/`: 480 tests.

### The six people

| Token | Id | Name | Look today |
|---|---|---|---|
| `rocket` | `jet` | Jet Moonshot | Young founder type, clipped sides |
| `diamond` | `vivienne` | Vivienne Von Carat | Black hair, green sequin gown, long gloves |
| `bars` | `lou` | Big Lou Bullion | Navy pinstripe suit, open red collar. He no longer has a cigar: keep it that way |
| `gear` | `ida` | Professor Ida Sprocket | Curly red hair, waistcoat, rolled sleeves |
| `piggy` | `agatha` | Dame Agatha Pennywhistle | Lilac updo, purple gown, white fur, pearls |
| `crown` | `percival` | Lord Percival Swank | Burgundy jacket, gold tie |

**Units:** 1 unit is 2 cm. A person's origin is on the floor under the seat and they face −z. The felt is at about y = 38.7 in that space.

## 3. Where it stands, in numbers

Measured on 2026-12-22 with the scripts in section 7.

| | Now | Your target |
|---|---|---|
| Quick game (12 rounds), time spent only on animations | 7.2 min | 3.5 min at most |
| Standard game (25 rounds), same | 14.1 min | 8 min at most |
| Biggest shares of a Quick game | moving 114 s, dice 97 s, paying 64 s, wheel 48 s, turn change 28 s | Overlap them |
| Draw calls per frame (shadows included) | 650 on Low, 850 to 1,000 above | 250 on Low, 450 on High |
| Triangles per frame | 1.8 million on Low, 2.3 to 4.2 million above | 0.5 million on Low, 1.5 million on High |
| Download to start a game | 13 MB on Low, 22 MB on High | 7 MB on Low, 14 MB on High |
| One person, full / lite / mini | 215,000 to 333,000 / 84,000 to 127,000 / 16,000 to 24,000 triangles | 60,000 to 90,000 / 15,000 to 25,000 / under 3,000, **looking better than now** |
| Main script | 2.9 MB | Split so the menu needs under 1 MB |

These counts came from a software renderer. **Nobody has measured frame rate on a real graphics card yet**, so don't claim one unless you measure it.

## 4. Task A: the models

Make every model better, not just bigger. Detail belongs in normal maps, textures and silhouettes, not in raw triangles.

**People (most important).**
- Faces with real appeal and character from the player's chair and in close-ups: better eyes (wet highlight, soft lid shadow, no dead stare), clean lids, shaped lips, believable skin with subtle variation, better noses and ears.
- Hair with a strong, designed silhouette and proper highlights. No helmet look, no visible scalp gaps, no stray blocks.
- Hands that hold cards, chips and dice properly. They are close to the camera all game.
- Clothes with real cut, folds, seams and fabric. Known flaws to fix: the men's suits are puffy at the shoulders, Percival's collar and Jet's cuffs are jagged, and Jet's clipped side has a blotchy shade.
- Animation: more idle variety, weight shifts, follow-through, eyes leading the head, faces that change during a conversation. Check all of `motion.ts` against your new bodies.
- One consistent style: glossy, stylised, bold shapes, slightly caricatured. Not photorealistic and not plastic.

**Everything else:** board and spaces, buildings at every level, landmarks, pieces and their skins, dice, wheel, chips and money, chairs, the bar, slot machines, chandeliers, people at the bar, wearables and animal heads. Bring each up to the level of the new people.

**How the people are built.** `tools/characters/export.py [names…]` builds them, `node pack.mjs [names…]` compresses them into the game. `cast.py` holds bodies and faces, `face.py` heads, `hair.py` hair, `outfits.py` and `cloth.py` clothes, `skin.py` complexions, `anchors.py` rewrites `fit.json`. It needs Python with `bpy` 5.3.1, numpy, scipy and pillow, and the CC0 body data from https://github.com/makehumancommunity/mpfb2 (set `MPFB_DATA` to its `src/mpfb/data`; use the data only, its code is GPL). Run `npm install` in that folder first. The hall is built by `sh tools/casino/run.sh` (set `VENV` to your Python environment).

You may replace this pipeline if yours is better, for example with sculpted meshes or models from another tool. Then keep these working: the joint names and `rigs.json`, the 14 face shapes (`blinkL blinkR wide squint browUpL browUpR browDown browSad smile smirk frown open pucker grin`), `fit.json`, outfit colourways, skin and hair colour choices, three detail levels, and the portraits. Only use assets whose licence allows it, and list each one with its licence in `docs/UPGRADE-LOG.md`.

**Look at your work.** After each change, render it from the player's chair, in close-up and in the dressing room, compare before and after, and fix what looks wrong. A model is not done because the script ran.

## 5. Task B: shorter and more fun

**Cut the waiting first.**
- Overlap events. The piece can start moving as the dice settle, money can fly while the next player picks up the dice, and rent can be paid without a separate pause. Do it in `director.ts` and the queue in `gameStore.ts`.
- Play small things fast (small rents, routine rival turns) and give the time to big ones (a monopoly, a huge rent, a bankruptcy, the finale).
- A person should never wait more than about 12 seconds without something to do or a real moment to watch.
- Make Quick game the obvious default. Set lengths to about 6 to 8, 12 and 20 minutes, then correct the labels in `Title.tsx` to what you measure.
- Reach the good part sooner: earlier monopolies, faster growth, stronger rent growth, so round 3 already matters. Then rebalance.

**Then add excitement.** Build at least five of these, or better ideas of your own:
- Something to do on other people's turns: quick bets, a reaction that matters, a chance to outbid or interfere.
- Heists, sabotage, insider tips or one-use power cards, each with a clear counter.
- Risk you choose: push your luck on the wheel, a mystery briefcase, all-in moments.
- Comebacks: help or a grudge bonus for whoever is behind, so nobody is out of it by halfway.
- Rivals with memory: they hold grudges, gloat, bluff in trades, make and break alliances, and it shows on their faces.
- Short table-wide events every couple of rounds that everybody plays at once.
- Streaks, near misses, big combined payouts, with sound, light and camera to match.
- A closing highlight reel with awards such as biggest rent and worst deal.

**Keep it easy to understand.** A new player must be able to start with no manual. One clear choice at a time, few words, big numbers. Remove or simplify what is dull, including rules, if the game gets better. Keep the economics: it should be learned by playing, never by reading a wall of text.

## 6. Task C: faster

- Draw less: merge static meshes, instance repeated ones, join each person's 18 to 20 meshes into a few with shared materials, drop detail for people at the bar and small figures.
- Light: keep the baked room, update shadow maps only when something moves, limit which lights cast shadows, make the smoke and depth of field cheaper.
- Memory and download: GPU-compressed textures (KTX2), only load the people and wearables in use, load the dressing room, economics charts and online code on demand.
- No stutter: compile shaders while loading, create no objects in per-frame code, avoid React renders during animation.
- Phones: Low must be smooth and still look good. Check 390 × 844 and 844 × 390.
- Improve the automatic quality choice (`Stage.tsx`) so it settles quickly and never flickers between levels.

## 7. Running and checking

```bash
cd game && npm install
npm run dev                          # http://localhost:5173
npm run typecheck && npm test        # must both pass
npm run build                        # writes ../play
npm run preview                      # serves the build on http://localhost:4173

MP_PACE=1 npx vitest run tests/pace.test.ts        # how long games last
MP_BALANCE=1 npx vitest run tests/balance.test.ts  # each character's win rate, every one above 20%

cd ../tools/checks && npm install && npx playwright install chromium
node frame.cjs low high                                # draw calls, triangles, download
node shot.cjs 0 high "table|dev=1&hud=1&wait=6000"     # picture in tools/checks/out
node shot.cjs 0 high "win|dev=1&hud=1&ev=gameOver@0.35&winner=2&wait=6000"
node people.cjs out/vivienne.png "who=vivienne&mode=table"   # one person (dev server)
node peerserver.cjs & node online.cjs                  # two browsers play and rematch
```

The first number after `shot.cjs` picks who sits at the table: 0, 1 and 2 cover all six people. The options are explained at the top of the file. Software rendering is slow, so give pictures time to settle.

If your cloud machine has no graphics card or lacks a tool, install what you can, use what works, and say plainly in the log what you could not check.

## 8. Rules you must not break

- **Every character is clearly a grown adult, about 28 to 40.** Attractive, stylish and glamorous is right. Nothing sexual or erotic, and nobody who looks like a teenager.
- **Everything is original.** Don't copy characters, art, names or the look of any existing game or film, and don't use a real person's face. No top-hatted tycoon with a moustache.
- `engine/` stays pure and repeatable: same seed and actions, same game. No rendering, clocks or `Math.random` in it.
- Online play keeps working: the host decides, and both sides end up with the same state. If you change `GameState` or messages, handle old saves (`persist.ts`) and mismatched versions.
- Keep keyboard control, readable contrast, the reduced-motion setting and the sound settings working.
- No accounts, no payments, no trackers, no secrets in the repository. It is public.
- Never skip or weaken a test to make it pass. If you change a rule on purpose, update its test and say why.

## 9. How to deliver

1. Work on your own branch from `master`, in small commits with clear messages. Push often so nothing is lost if the machine stops.
2. Go in this order: measure and take "before" pictures; cut the waiting; one person taken all the way to final quality; the other five; the rest of the models; new mechanics; speed; final polish.
3. Rebuild `play/` only for a release, because each build adds many megabytes to the repository. Copy the same build to `casino/`.
4. Before a release, all of these must hold: type check and tests pass, a full Quick game played to the end in a browser with no errors, the online test in sync, phone and laptop pictures checked, and the targets in section 3 met or the gap explained.
5. Release by merging into `master` without force pushing. GitHub Pages puts it live. Then open the live page and check that the new version loads and starts a game.
6. Keep `docs/UPGRADE-LOG.md` current: what changed, numbers before and after, assets and licences, what is unfinished or untested.

You are finished when a stranger can open the link, be playing within 20 seconds, laugh at least once, finish in under 8 minutes, and want a rematch. Report honestly: say what you measured, what you only believe, and what is still not good enough.
