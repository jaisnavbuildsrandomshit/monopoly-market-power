# Prompt for Astra 6.3: finish Market Power's high-roller casino night

Copy everything below the line into Astra 6.3 together with this repository. Use its highest reasoning setting.

---

## Your role

You are a senior real-time graphics engineer, technical artist, character artist and game designer. You are finishing **Market Power**, a 3D first-person board game in this repository, written in React Three Fiber.

Your job is to turn the table into a **high-roller casino night**:
- Build a dim, glamorous casino lounge around the table.
- Seat **six original, stylised, animated characters** at it, the other players, who look around, react and gesture.
- Make **online multiplayer** feel alive: you see where the other people are looking, and they react to you.
- Keep everything running in the browser and in the Windows desktop app.

The game stays a **board game**: no bluffing and no card game. The gimmick is the atmosphere: you sit at the table in first person, surrounded by expressive characters.

Work on the branch **`claude/clever-clarke-k9du8w`**, which holds all the latest work. `master` is behind; it is what GitHub Pages serves, and it triggers the Windows release. Start with `git checkout claude/clever-clarke-k9du8w && git pull`.

## What the game is

- **The game.** An original property-trading board game that teaches microeconomics:
  - buy firms and set monopoly prices on a live demand curve (MR = MC)
  - collude or compete in oligopolies (a prisoner's dilemma)
  - sealed-bid Vickrey auctions
  - regulatory heat and antitrust, taxes, externalities and public goods
- **Seats.** 2–4 seats. Any seat can be a local person, an online guest, or one of five AI personalities (Ada, Rex, Penny, Vera, Otto).
- **Tokens:** rocket, diamond, gold bars, gear, piggy bank, crown.
- **Live build.** `play/` (GitHub Pages at `/monopoly-market-power/play/`). Source is in `game/`.
- **Windows 11 desktop app.**
  - `desktop/` holds an Electron shell that serves the built game over a private `app://` scheme and forces the high-performance GPU.
  - `.github/workflows/windows.yml` builds `MarketPower-Setup.exe` and `MarketPower-Portable.exe` on every push to `master` or the dev branch.
  - It publishes a GitHub release tagged `desktop-latest` only for `master`.

## Hard rules: do not break these

1. **Original IP only.**
   - Never use Monopoly's name, logo, street names, Chance/Community Chest, its mascot (an old man with a white moustache, top hat, monocle and cane), its classic tokens, board trade dress or money colours.
   - Never recreate Liar's Bar or any other existing game: no anthropomorphic animal characters, no copy of its bar, characters, names, art, music or look.
   - The casino lounge and the six characters below are our own designs.
2. **No runtime downloads from other hosts.**
   - Everything ships in `play/`. Generate textures, models and sounds in code, or add small files to `game/src` so Vite bundles them.
   - No CDN HDRIs, no remote fonts, no external model URLs.
   - Characters are built procedurally from three.js geometry, canvas textures and shaders.
3. **The rules engine stays pure and tested.**
   - `game/src/engine/` must not import React, three.js or the DOM.
   - `cd game && npm test` must stay green. There are 133 tests today; 94 are the board game's, and 39 belong to the city sim you will delete.
   - `npx tsc --noEmit` must stay clean.
4. **Phones are first-class.**
   - Everything must work at 390×844, with touch and safe areas.
   - The quality tiers must hold 30+ fps on a mid-range phone at `medium`/`low`.
   - `insane` is the desktop default and may be as heavy as you like.
5. **Keep the build relative.** `vite.config.ts` uses `base: './'` and writes to `../play`. Don't change that.
6. **Keep online play backward compatible.** Add messages; don't rename or remove existing ones.

## Stack and architecture

- **Stack.**
  - Vite 8, TypeScript, React 19, @react-three/fiber 9, drei 10.
  - @react-three/postprocessing 3 with postprocessing 6, plus n8ao.
  - three 0.187, zustand 5, vitest, PeerJS, cannon-es.
  - Fonts: Bricolage Grotesque and Inter (bundled).
- **`game/src/engine/`.**
  - `engine.ts`: `applyAction(state, action) → {state, events}`.
  - `board.ts`: a 36-space board. `types.ts`: `Player`, `GameEvent`, `TokenKind`.
  - Also `econ.ts`, `cards.ts`, `concepts.ts`, `ai.ts` (bots and `PERSONALITIES`), `rng.ts` (seeded).
- **`game/src/store/`.**
  - `gameStore.ts` holds the zustand store, `useGame`. It replays engine events one at a time through a timed director, `director.ts` (`eventDuration`).
  - While an event plays, `useGame.getState().playing` is `{ event, start, dur, id }`, where `start` is a `performance.now()` timestamp and `dur` is in ms. `isBusy(st)` is true while events replay.
  - Settings: `quality` (`insane|ultra|high|medium|low`), `autoQuality`, `view` (`fpv|top`), `speed`, `reduceMotion`. They are saved under the localStorage key `market-power-settings-v1`.
- **`game/src/three/`, the scene.**
  - **`Stage.tsx`**: the Canvas, the quality step-down, and the mount list (World, Board, CenterProps, Buildings, Street, Life, Tokens, Dice, Coins, Money, Seats, Confetti, Effects, CameraRig).
  - **`World.tsx`**: the `QUALITY` table (dpr, shadow size, post on/off), lights, environment and weather. It still holds the old daylight workshop: a sky dome, a sun at `SUN_DIR`, beam planes, rain on a window and dust motes.
  - **`Terrace.tsx`**: still the old **workshop**. It has a birch workbench, a cutting mat, bench props, shelves, a window wall and an outdoor garden/town. It exports `TABLE_TOP = -1.3`, `TABLE_HALF = 29` and `FLOOR_Y = -40`; other files import these.
  - **`Effects.tsx`**: N8AO, TiltShift (offset −0.2, focusArea 0.63, feather 0.26), Bloom (threshold 1.6), AgX tone mapping, HueSaturation, BrightnessContrast, Vignette, Noise, SMAA.
  - **`CameraRig.tsx`**: the first-person seated camera.
    - Exports `SEAT_ANGLE = [0, -π/2, π, π/2]`: seat 0 is at +z facing the centre, seat 1 at −x, seat 2 at −z, seat 3 at +x.
    - Also exports `tokenWorld[]`, `diceWorld` and `gazeWorld`.
    - Has an event focus system (`focusOfEvent`, with `tau` = how fast the head turns), drag-look, wheel/pinch lean, recenter (`mp:recenter` event) and the top view.
    - Online, the camera sits in your seat. In hot-seat games it walks to the chair of the human whose turn it is.
  - **`Seats.tsx`**: per-seat place cards and coffee cups, turned by `SEAT_ANGLE`.
  - **`Dice.tsx`** + `diceSim.ts`: the cannon-es throw is pre-simulated and replayed. It throws from the roller's side (`SEAT_ANGLE[e.player % 4]`).
  - **`Board.tsx`** + `tileAtlas.ts`: a model-city board on a walnut base.
  - **City kits.** `Buildings.tsx`, `cityKit.ts` and `landmarks.ts` hold the detailed buildings. `kit.ts` is an instancing/merging kit: shared unit geometries are flagged `userData.shared`, and you must never dispose them.
  - **Other scene parts:** `Street.tsx`, `Life.tsx` (walkers and birds), `Money.tsx`, `CenterProps.tsx` (exports `canvasTex` and `useFontsReady`), `tokenModels.ts` (exports `TOKEN_KINDS`, `TOKEN_LABEL`), `surfaces.ts` (procedural maps: linen, wear and others).
- **New modules from the last session.** These are committed but **not wired in and never run in the scene**. Review them, then use, fix or rewrite them:
  - **`lighting.ts`**: shared light layout of the casino lounge.
    - The hall (`ROOM = 150` half-size, `FLOOR_Y = -40`, `CEIL = 120`), plus `TABLE_TOP` and `TABLE_HALF`, which duplicate `Terrace.tsx`; keep one source of truth.
    - Two low brass `PENDANTS` over the table (`PENDANT_ANGLE`, `PENDANT_PENUMBRA`).
    - Neon signs (`NEONS`), `CHANDELIERS`, a `CIGAR` smoke source, `GLOWS`.
    - `lightState`, and `markShadowsDirty()` for on-demand shadow updates.
  - **`volumetric.ts`**: `VolumetricLightPass` (a postprocessing `Pass`). It raymarches the pendant cones through drifting smoke, at reduced resolution with Bayer dither:
    - shadow-mapped shafts
    - a cigar plume
    - closed-form airlight for the neons and chandeliers
    - a depth-aware bilateral upsample

    It needs to be added to the effect composer: @react-three/postprocessing's `EffectComposer` only takes effects as children, so add the pass through the composer instance, or wrap it.
  - **`foliage.ts`**: alpha masking (`alphaTest`, `alphaToCoverage`, `alphaHash`) for palm fronds, sprays, grass, chandelier crystals and velvet-rope fringe. It includes wind sway, back-light translucency and bent crown normals. It exports `foliageMaterial`, `foliageTexture`, `crownGeometry`, `frondGeometry`, `tuftGeometry` and `windUniforms`.
- **`game/src/net/`**: online play, host-authoritative over PeerJS.
  - `protocol.ts` defines the `NetMsg` messages `hello`, `lobby`, `start`, `state`, `act`, `error`, `bye` and `react`, plus `REACTIONS = ['Nice move','Ouch','Hurry up','Good game']`.
  - `online.ts` holds the `useOnline` store (`role`, `mySeat`, `reactions`) and the host relays reactions to guests.
  - `ui/Online.tsx` is the lobby.
- **`game/src/ui/`.** `Title.tsx` is the title and setup screen; seats pick a name, colour, token and bot. `Hud.tsx` holds the HUD, with player cards, reaction bubbles and the online room chip.
- **`game/src/city/`**: a real-time city-tycoon simulation from a cancelled direction. Nothing imports it. **Delete it and its tests** (see Task 6).

## Lessons already learned: avoid these traps

- **NaN pixels.** One NaN pixel turns the whole frame black through bloom. Keep `clearcoatRoughness ≥ 0.12` and guard every division in shaders.
- **Effect order.** Tone map before grain and chromatic aberration.
- **Composer children.** Keep the composer's children a flat list of effects; no fragments, no nulls in the middle.
- **Software rendering.** SwiftShader renders at 1–3 fps. Screenshots in headless Chromium need quality `low`/`medium` and long waits.
- **Shared geometry.** Never dispose geometries flagged `userData.shared`.

## Task 1: the casino lounge (replace the workshop)

Rebuild `Terrace.tsx` and `World.tsx` into an original **high-roller casino lounge at night**:
- **The room.**
  - Deep velvet walls and dark wood panelling, with brass trim.
  - A coffered ceiling with crystal chandeliers glinting.
  - Original neon signs in our own words, such as "HIGH STAKES", "MARKET POWER" and "JACKPOT".
  - Rows of slot machines with blinking lights, a roulette wheel and card tables in the background, soft in the tilt-shift blur.
  - A bar counter with backlit bottles far back.
  - Potted palms, and velvet ropes with brass posts.
- **The table.** Keep its position and top height exactly. Restyle it as a casino table: a green or burgundy felt top with a padded leather rail and brass edging. The board, place cards and cups stay on it.
- **The light.**
  - The hero light is the pair of low brass pendants over the table, throwing cones of warm light through cigar-smoke haze. Wire in `VolumetricLightPass` for visible beams and drifting smoke.
  - Everything outside the pool of light falls into rich darkness, with neon colour spill and glossy reflections on polished surfaces.
  - The pendants must not block the view of the opposite player's face from the seated eye (see Task 3).
- **Mood.**
  - The existing `moodOf` drives the market mood. In a bull market the lights are warmer and livelier; in a bear market they are dimmer and colder, and the neon flickers.
  - Replace the old rain-on-window and dust weather with this.
- **Remove** the sky dome, the sun, the outdoor garden/town and the window wall.
- **Alpha masking.** Use `foliage.ts` for the palms, chandelier crystals and rope fringe.
- **Quality tiers.** Keep the `QUALITY` tiers, including `insane` as the desktop default, and make the lounge scale down cleanly to `low`.

## Task 2: six original high rollers at the table

The character in a seat is chosen by that player's **token**, so no engine or save-format change is needed. Build them procedurally under `game/src/three/characters/` and mount them from `Stage.tsx`.

| Token | Character | Look |
|---|---|---|
| rocket | **"Jet" Okafor**, the young tech millionaire | White tailored blazer over a neon tee; mirrored aviators; a bleached high-top fade; gold-rimmed headphones round the neck; a smartwatch. Energetic, fidgety, big grin. |
| diamond | **Vivienne Laurent**, the card-room queen | Emerald sequin gown with a glittering sequin shader; a sleek black bob with blunt bangs; long opera gloves; diamond drop earrings; red lips; a martini glass at her place. Poised, sly half-smile, arched brow. |
| bars | **"Big Lou" Castellano**, the gold magnate | Barrel-chested, in a navy pinstripe double-breasted suit with an open collar; a gold chain and chunky rings; a dark pompadour with grey temples; an unlit cigar he chews or waves. Loud, expansive gestures. |
| gear | **Professor Ines Vogt**, the inventor | Tweed waistcoat with rolled sleeves; brass goggles pushed up into a wild copper-red updo; a pencil behind the ear; a pocket watch on a chain. Curious, calculates, peers over her glasses. |
| piggy | **Dame Agatha Pennywhistle**, the thrifty dowager | Towering lilac beehive; pearls; a fur stole with an alpha-masked fringe; a lorgnette; a coin purse at her place. Shrewd, pursed lips, a delighted cackle when she collects. |
| crown | **Count Silvio Marchetti**, the dandy aristocrat | Burgundy velvet smoking jacket with satin lapels; a silk cravat; a sweeping silver pompadour; a thin pencil moustache; a signet ring; round tinted spectacles. Theatrical, languid, raises a glass. |

- **Colour and names.**
  - Each character wears the player's colour as an accent: a pocket square, cravat, glove trim or watch strap.
  - Names stay the player names on the place card.
  - Show the character's name as a subtitle in the setup token picker (`Title.tsx`) and the online lobby (`Online.tsx`), for example "Rocket · Jet Okafor".
- **Scale: 1 unit ≈ 2 cm.**
  - The board is 26 units (`layout.ts`: `BOARD = 26`, `HALF = 13`, `SURFACE_Y = 0.07`), and the table is 58 units across.
  - Head about 11–12 units tall, shoulders about 22 wide, seated eye about 20–22 above the table top.
  - Stylise: heads 1.2–1.35× real size relative to the body, bold silhouettes, readable expressions.
- **Placement.**
  - Build in the seat-0 frame and turn by `SEAT_ANGLE[p.id % 4]`.
  - A character sits behind the table edge at |z| ≈ 34–38, with forearms on the rail and hands on the felt at |z| ≈ 18–26, outside the board footprint.
  - Each seat gets a casino chair: tufted leather or velvet, brass frame, a colour accent. Show empty chairs for unused seats.
- **Rig and modelling.**
  - Use a hierarchical rig of `Object3D` groups: hips, spine, chest, neck, head (jaw, brows, lids, eyes), shoulders, upper arm, forearm, hand (a few finger groups).
  - Build smooth surfaces from `LatheGeometry`, `CapsuleGeometry`, vertex-sculpted spheres and `TubeGeometry`.
  - Merge static parts per material per bone (see `kit.ts`), aiming for about 20–40 draw calls per character. Share materials and dispose what you create.
- **Shading.**
  - **Skin:** `MeshPhysicalMaterial` with sheen, plus a subsurface approximation: wrap lighting with a warm terminator via `onBeforeCompile`.
  - **Eyes:** glossy eyes with a canvas iris and a clearcoat cornea.
  - **Hair:** anisotropic (`anisotropy`), with alpha-hashed hair cards and lashes.
  - **Cloth:** velvet uses sheen and silk is anisotropic. Tweed gets a weave normal map. Sequins sparkle via a high-frequency normal and a view-dependent threshold.
  - **Metal and glass:** gold with roughness variation; physical glass with transmission.
  - **Light and shadow:** faces catch the pendants' top-light, and characters cast and receive shadows.
  - **Low tier:** fewer segments and no hair cards.
- **Idle life, every frame.**
  - Breathing, weight shifts and micro head motion.
  - Blinks every 2–6 s at random, and eye saccades.
  - In-character idles: Lou chews the cigar, Vivienne sips, Agatha raises the lorgnette, Jet checks the watch, Ines scribbles, Silvio fixes his cuffs.
  - Finger-drumming while waiting.
- **Look-at.**
  - Eyes lead and the head follows, with neck limits and smoothing.
  - Targets: the dice (`diceWorld`), the moving token (`tokenWorld[i]`), the tile of a buy, rent or build, the current player, and sometimes the camera (the viewer).
- **Event gestures.** Read `playing.event` and its timing.
  - **dice:** the roller shakes and throws, in sync with `Dice.tsx` so the dice leave their hand.
  - **buy:** a nod and a slide of chips.
  - **pay rent:** the payer winces; the owner leans back, smug.
  - **card:** the drawer reacts.
  - **court (jail):** head in hands.
  - **monopoly:** a fist pump; the others glare.
  - **payday:** rubbing hands.
  - **auction:** leaning in.
  - **trade:** a handshake reach.
  - **bankrupt:** slumps and stays slumped, accent dimmed.
  - **game end:** the winner celebrates; the others applaud or sulk.
  - Every gesture is played in each character's own personality.
- **Mood posture.** Leaning back when rich and winning; hunched when broke.

## Task 3: the camera must show the people

Change the seated framing in `CameraRig.tsx`:
- **Sit back by default.**
  - The eye goes about 36–42 units from the centre and 22–27 above the table, with a smaller pitch.
  - On landscape screens, the frame at rest shows the **whole board**, plus the **opposite character from the chest up** across the top band. For example, eye ≈ (0, 26, 40) pitched about 24° with a 44° vertical FOV covers from the board's near edge up to a head at (0, 20, −34).
  - Portrait phones may stay board-first.
  - Today the eye is at about (−2.2, 15.5, 25.2) pitched 0.58 rad, which leaves every character out of shot.
- **Lean in on your decisions.** When it's your turn and a buy, auction, card or manage decision is pending, lean in toward the board. Sit back while others play.
- **Glance at people.** When it's another player's turn and nothing claims focus, look at that player's character before the dice fly. Also glance at anyone who sends a reaction.
- **Your own body.**
  - Never draw the viewer's own character's head or torso in front of the lens.
  - Draw your own forearms and hands on the rail, seen when you look down. They gesture too: throwing the dice and tapping to buy.
  - In hot-seat games this follows the camera's current seat.
- **No camera inside a head.** When the camera comes within about 16 units of a character's head (hot-seat walks between chairs), fade that character out with a dithered alpha-hash fade.
- **Keep working:** drag-look, lean, recenter, the top view, and the title-screen orbit. The orbit should show the default cast idling: You/rocket, Ada/diamond, Rex/bars, Penny/piggy.

## Task 4: online, you see where they look

- **Gaze messages.**
  - Add a throttled message `{ t: 'gaze'; seat: number; yaw: number; pitch: number }`. Send it at about 8 Hz, and only when the gaze changes noticeably.
  - Express the gaze in the sender's seat frame, from the camera look direction (export it from `CameraRig.tsx`).
  - Guests send to the host; the host relays to the other guests (like `react`) and also sends its own.
- **Storage.** Keep remote gazes in a mutable module-level map, not React state, so nothing re-renders at 8 Hz.
- **Heads.** That player's character's head and eyes follow the real person's gaze, smoothed and clamped to neck limits.
- **Hot-seat and bots** use the procedural look-at.
- **Reactions become gestures** on the sender's character:
  - Nice move → thumbs-up and a nod
  - Ouch → a wince with a hand to the forehead
  - Hurry up → a wrist-tap or finger-drum toward the current player
  - Good game → applause or a raised glass

  Keep the HUD bubbles.
- **Tests.** Add unit tests for the pure helpers: throttling and seat-frame conversion.

## Task 5: a crazier table, if there is time

- Chip stacks in each player's colour that grow and shrink with their cash. Replace or complement the banknote sheets in `Money.tsx`.
- A dealer's brass bell, or a croupier-style chime, on turn changes, using the Web Audio synth in `audio/sfx.ts`.
- A lounge ambience bed: murmur, distant slot jingles, soft jazz from the synth.
- A winner's moment: the lights rise, confetti falls from the chandeliers, and the characters react.

## Task 6: cleanup

- Delete `game/src/city/` and its tests; nothing imports them.
- Add one line to the top of `docs/superpowers/specs/2026-12-19-city-tycoon-design.md` and `docs/superpowers/plans/2026-12-19-city-tycoon.md`: "Status: cancelled 2026-12-20; the game stays a board game."
- Update `README.md` with the casino lounge, the characters and the online gaze.

## Verification: required before you call it done

1. Run from `game/`:
   - `npm test`: all green (94 board-game tests plus yours, once the city tests are gone).
   - `npx tsc --noEmit`: clean.
   - `npm run build`: writes `../play`.
2. **Screenshots** with Playwright and Chromium.
   - The app exposes `window.marketPower.store` (the zustand store), so a script can call `store.getState().newGame({ seats: [{ name, color, token, bot }], maxRounds: 10, simple: true, seed: 11 })` and `store.getState().dispatch({ type: 'ROLL' })`.
   - Set quality through localStorage `market-power-settings-v1`, for example `{"quality":"medium","autoQuality":false,"speed":2,"sound":false}`.
   - Capture and look at:
     - the seated landscape view at rest, with the opposite character visible
     - each of the six characters up close
     - an opponent's dice throw
     - a reaction gesture
     - the lounge in a bull and a bear market
     - a 390×844 phone view
   - Fix anything that clips: arms through the board, a face in black shadow, the camera inside a head.
3. **Online.** Open two browser contexts; one hosts a room and the other joins with the code.
   - Headless Chromium needs `--disable-features=WebRtcHideLocalIpsWithMdns` for PeerJS to connect locally.
   - Check that the game stays in sync, reactions arrive and play as gestures, and a head follows the other player's camera.
4. **Desktop.** The Windows workflow must stay green on the branch.

## Shipping

1. Commit in small, clear steps on `claude/clever-clarke-k9du8w`. Run `npm run build` so `play/` holds the new build, then commit it.
2. Push the branch and check the Windows workflow run.
3. When everything is verified, fast-forward `master` to the branch and push. This updates GitHub Pages and publishes the `desktop-latest` Windows release.

## Definition of done

- [ ] The casino lounge replaces the workshop, with volumetric pendant light through smoke, neon, chandeliers, a felt table and bull/bear mood.
- [ ] The six original characters sit at the table in their chairs, alive at idle, looking at the action, gesturing on every event, and keyed to tokens with names in setup and lobby.
- [ ] The camera keeps the opposite character in shot at rest, leans in for decisions, glances at people, shows your own hands and never ends up inside a head.
- [ ] Online heads follow real players' gaze, and reactions play as gestures.
- [ ] The city sim is removed and the README is updated.
- [ ] Tests, typecheck and build are green; screenshots are checked; the two-browser online test passes.
- [ ] Pushed; `master` updated; the Windows release is published.
