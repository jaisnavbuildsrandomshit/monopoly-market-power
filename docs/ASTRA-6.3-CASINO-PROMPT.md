# Prompt for Astra 6.3: finish Market Power's high-roller casino night

Copy everything below the line into Astra 6.3 together with this repository. Use its highest reasoning setting.

---

## Status (2026-12-20): what is already built

Read this first; do not redo it. Tasks 1–4 and 6 are built and live on `master`.
- **Task 1, the lounge:** `game/src/three/Terrace.tsx` (room, casino table, pendants, neon, chandeliers, slots, roulette, bar, palms) and `World.tsx` (lights, mood).
- **The light beams through smoke:** `volumetric.ts`, wired into `Effects.tsx` along with depth of field, bloom and the film grade.
- **Task 2, the characters:** `game/src/three/characters/`, made up of:
  - `cast.ts`: the six characters, their chairs and table props
  - `rig.ts`: the skeleton, arm IK and springs
  - `motion.ts`: gestures, faces and look-at
  - `fx.tsx`: cartoon effects
  - `voice.ts`: gibberish voices
  - `Characters.tsx`: event reactions, the birdcage and the trapdoor
  - `gaze.ts`: online gaze

  The characters are procedural in code.
- **Task 3:** done in `CameraRig.tsx`.
- **Task 4:** done; see `net/protocol.ts` and `net/online.ts`.
- **Task 6:** done.
- **The interface:** restyled for casino night (the end of `game/src/styles/app.css`).
- **Tests and checks:** 97 tests pass and the typecheck is clean.

What is left: start with Task 7 (the polish bar) and Task 5, then improve what exists:
- Rigged GLB characters from Blender, if you can run it, to replace or upgrade the procedural ones.
- Positional (`PannerNode`) voices, music and ambience for the lounge.
- Voice chat.
- Character select with a turntable.
- Loading, pause and results screens, and the tutorial.
- Rejoin and AFK handling.
- Performance budgets, and the three logged polish passes.

`window.__mpSeats` gives scripts the seat runtimes (`actor.play(name)`, `drop`, `cageY`) for visual checks.

## Your role

You are a senior real-time graphics engineer, technical artist, character artist and game designer. You are finishing **Market Power**, a 3D first-person board game in this repository, written in React Three Fiber.

Your job is to turn the table into a **high-roller casino night**:
- Build a dim, glamorous casino lounge around the table.
- Seat **six original, hilarious characters** at it, the other players: oddball caricatures with rubbery faces, wobbly bodies and slapstick reactions, who look around, react and gesture.
- Make **online multiplayer** feel alive: you see where the other people are looking, and they react to you.
- Keep everything running in the browser and in the Windows desktop app.
- **Finish it to the polish of a successful commercial indie party game** (Task 7). This matters more than any single feature: cut scope before you cut polish.

The game stays a **board game**: no bluffing and no card game. The gimmick is the atmosphere and the comedy: you sit at the table in first person in a moody, realistic room, surrounded by **funny**, expressive cartoon characters who overreact to every roll. Aim for the comic tone of quirky first-person table games, with our own characters, gags and look.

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
   - Characters and props are original and made by you. Either author them as files you bundle in `game/src/assets/` (for example, rigged GLB models built by Blender Python scripts that you commit next to them), or build them procedurally in code.
   - Bundle every decoder too. Prefer meshopt compression (`gltfpack`) with three's bundled `MeshoptDecoder`. drei's `useGLTF` fetches its Draco decoder from a CDN by default, so turn that off or host the decoder in `game/src`.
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

## Task 2: six original, funny high rollers at the table

**Funny comes first.** The characters are the comedy of the game: oddball caricatures with exaggerated proportions, rubbery faces and slapstick reactions. They are shaded with the same rich, moody light as the room, so they look like expensive cartoon puppets sitting in a real lounge. Players should laugh when they lose a fortune.

They are **our own human caricatures**: no animals, and nothing copied from any existing game. Make them a varied cast of skin tones, ages and genders, and caricature them by personality, never by ethnicity.

The character in a seat is chosen by that player's **token**, so no engine or save-format change is needed. Put their code under `game/src/three/characters/` and mount them from `Stage.tsx`.

| Token | Character | Funny look | Running gags |
|---|---|---|---|
| rocket | **Jet Moonshot**, the over-caffeinated crypto kid | A bobblehead on a skinny body. Mirrored aviators so big they reflect the whole board, and a bleached high-top fade that bounces. A white blazer with the sleeves shoved up, and a giant gold smartwatch. | One leg never stops jiggling. He checks his phone mid-turn and gasps at "the charts". He blows on the dice for luck. Winning: a ridiculous seated victory dance. Losing: he clutches his chest and slides down his chair until only the hair shows. |
| diamond | **Vivienne Von Carat**, the melodramatic diva | An emerald sequin gown that glitters, and a black bob as sharp as a helmet. Eyelashes so long they flap when she blinks. A martini with an absurd number of olives. | She swoons onto the table at bad news, the back of her hand to her forehead. She eats an olive after every win. Her raised eyebrow climbs off her face. |
| bars | **Big Lou Bullion**, the gold magnate | A huge barrel body with a tiny head, and caterpillar eyebrows that move on their own. A pinstripe suit straining at one button, a gold chain thick as an anchor chain, and an unlit cigar the size of a baguette. | He slams the table so hard everything jumps: the cups rattle and the camera shakes. The button pops off when he laughs. He chomps his cigar in half when he pays rent, then pulls out a new one. He spikes the dice like a football. |
| gear | **Professor Ida Sprocket**, the mad inventor | Wild copper-red hair that is always faintly smoking. Brass goggles that fog up. A tweed waistcoat with a dozen pens, and a hand-cranked calculator. | She cranks the calculator for every rent, and it sparks, smokes and spits out a long paper strip. When shocked, her hair poofs up in a puff of soot. |
| piggy | **Dame Agatha Pennywhistle**, the tiny thrifty dowager | A tiny old lady whose lilac beehive is taller than she is and wobbles like jelly. Pearls, a fur stole with an alpha-masked fringe, a lorgnette, and a coin purse that snaps shut. | She bites every coin to check it. She dozes off during long turns, snoring with a bubble, and jolts awake when the dice land. She drops the dice from a shaky hand. She cackles and rubs her hands when she collects. |
| crown | **Lord Percival Swank**, the vain dandy | A burgundy velvet smoking jacket, a silk cravat, and a silver pompadour shaped like a breaking wave. A thin pencil moustache whose tips twirl on their own, and round tinted spectacles. No hat, monocle or cane. | He sprays a perfume atomiser at "the smell of poverty". When he loses, his pompadour slowly deflates. He fans himself with banknotes when he wins, and flicks the dice disdainfully. |

**How to make them funny:**
- **Caricature proportions.** Bobbleheads, tiny heads on huge bodies, giant hair, huge glasses and lashes. Bold silhouettes that read from across the table.
- **Rubbery faces.**
  - Big eyes whose pupils shrink to dots in shock.
  - Eyebrows that leave the face.
  - Jaws that drop to the table, and cheeks that puff.
  - Teeth that clench in a grimace.
- **Jiggle physics.** Give each bone a damped spring for secondary motion: hair, bellies, beehives, moustaches, earrings, pearls and cigars. Every gesture should wobble and settle.
- **Cartoon timing.**
  - Anticipation, then a snappy action, then overshoot and a wobbly settle.
  - Squash and stretch on big moves.
  - A held "take": freeze for a beat, then explode into the reaction.
- **Cartoon effects in 3D.**
  - Sweat drops that fly off, and steam from the ears.
  - A little storm cloud over anyone on a bad streak.
  - Stars circling after a bonk.
  - Dollar-sign glints in the eyes when someone collects.
- **Gibberish voices.**
  - Each character babbles in their own gibberish on reactions and big moments, never real words.
  - Synthesise it with Web Audio formants: each character gets its own pitch and timbre.
  - Respect the sound settings.
- **Idle gags.** Every 10–30 s, at random, someone at the table does one of their running gags, so something funny is always happening.

- **Colour and names.**
  - Each character wears the player's colour as an accent: a pocket square, cravat, glove trim or watch strap.
  - Names stay the player names on the place card.
  - Show the character's name as a subtitle in the setup token picker (`Title.tsx`) and the online lobby (`Online.tsx`), for example "Rocket · Jet Moonshot".
- **Scale: 1 unit ≈ 2 cm.**
  - The board is 26 units (`layout.ts`: `BOARD = 26`, `HALF = 13`, `SURFACE_Y = 0.07`), and the table is 58 units across.
  - Head about 11–12 units tall, shoulders about 22 wide, seated eye about 20–22 above the table top.
  - These are the baseline sizes for an average adult. Exaggerate per character, as described above; expressions must read from across the table.
- **Placement.**
  - Build in the seat-0 frame and turn by `SEAT_ANGLE[p.id % 4]`.
  - A character sits behind the table edge at |z| ≈ 34–38, with forearms on the rail and hands on the felt at |z| ≈ 18–26, outside the board footprint.
  - Each seat gets a casino chair: tufted leather or velvet, brass frame, a colour accent. Show empty chairs for unused seats.
- **Rig and modelling: aim for commercial quality.**
  - **Best:** if you can run Blender headless, script each character in Blender Python.
    - Sculpted, subdivided meshes with clean topology around the eyes and mouth.
    - A real skeleton with weight-painted skinning, so there are no visible seams or floating parts.
    - Shape keys for the face: blink, brows up/down/angry, smile, frown, jaw open, "O", cheeks puff, eyes wide.
    - Keyframed animation clips with proper arcs, anticipation, follow-through and overlap: idle variants, every gag, every event reaction, every emote, and the dice throws.
    - Bake textures: albedo, normal, roughness and AO.
    - Export compressed GLB, and drive it with three's `AnimationMixer`. Crossfade clips over 0.2–0.4 s so nothing ever pops.
    - Layer the procedural parts on top: look-at, jiggle springs, blinks, and hand IK that plants palms on the felt.
  - **Fallback:** build in code with a hierarchical rig of `Object3D` groups: hips, spine, chest, neck, head (jaw, brows, lids, eyes), shoulders, upper arm, forearm, hand (a few finger groups).
    - Build smooth surfaces from `LatheGeometry`, `CapsuleGeometry`, vertex-sculpted spheres and `TubeGeometry`.
    - Use `SkinnedMesh` wherever joints would otherwise show seams.
  - **Either way:**
    - Aim for about 20–40 draw calls per character.
    - Share materials and dispose what you create.
    - Precompile shaders (`renderer.compileAsync`) before the characters first appear, so nothing hitches.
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
  - The running gags from the table above.
  - Finger-drumming while waiting.
- **Look-at.**
  - Eyes lead and the head follows, with neck limits and smoothing.
  - Targets: the dice (`diceWorld`), the moving token (`tokenWorld[i]`), the tile of a buy, rent or build, the current player, and sometimes the camera (the viewer).
- **Slapstick on every event.** Read `playing.event` and its timing.
  - **dice:** the roller throws in their own style, in sync with `Dice.tsx` so the dice leave their hand.
  - **buy:** a greedy hand-rub and a slide of chips; the others side-eye.
  - **pay rent:** the payer hands over the cash with a trembling hand, sweat flying; the owner snatches it and sniffs it.
  - **card:** a cartoon take: freeze, then the jaw drops or a smug grin.
  - **court (jail):** a gilded birdcage drops from the ceiling over the character with a clang. They grip the bars and sulk until they are released.
  - **monopoly:** the owner stands on the chair in a victory pose; the others' jaws hit the table.
  - **payday:** dollar-sign eyes and a happy wiggle.
  - **auction:** everyone leans in, eyes narrowing, eyebrows twitching.
  - **trade:** an exaggerated handshake that goes on too long.
  - **bankrupt:** a trapdoor opens under the chair and the character drops out of sight with a gibberish yelp. The empty chair spins slowly and the place card falls flat. Nothing violent: no weapons, no injury.
  - **game end:** a spotlight and a rain of chips on the winner; the others slump or give a sarcastic slow clap.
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
- **Reactions become funny gestures** on the sender's character, with a gibberish voice line:
  - Nice move → an exaggerated slow clap
  - Ouch → eyes pop wide and teeth clench, with a flying sweat drop
  - Hurry up → taps a comically oversized pocket watch, then snores pointedly
  - Good game → a bow so deep the head bonks the table, with circling stars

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

## Task 7: the polish bar, a commercial indie release

The finished game must feel as polished and refined as a successful commercial first-person party game: cohesive, juicy, smooth and bug-free. This is the most important part of the job. Treat every item below as a requirement.

**Art direction**
- One cohesive look: one lighting language, one palette and the same level of detail on every asset.
- No placeholder primitives in view. Nothing floats, clips or z-fights.
- Contact shadows wherever things touch the table.
- Characters, props and room read as one world: stylised caricatures with rich, realistic materials under moody light.

**Animation and feel**
- Every animation has easing, arcs and follow-through. No linear tweens, no snaps, no popping between states.
- Idles never loop visibly: randomise timing and pick from several variants.
- Hands touch what they touch: chips, dice, glasses, the table edge.
- **Juice on every action:** visual, audio and camera feedback within 100 ms.
  - Hovering a tile highlights it.
  - Buying stamps a deed with a thunk.
  - Chips clack.
  - The dice have weighty physics and rattle.
  - A big win gets a slight FOV punch and a light rise.
  - Lou's slam gets a camera shake, which respects reduced motion.

**Audio**
- A full mix:
  - a lounge ambience bed and a lounge jazz music loop, synthesised or bundled
  - sidechain ducking under voices
  - foley for every gesture: chair creaks, glass clinks, cage clangs, trapdoor thuds, cards, chips, coins
- Each seat's voices and gibberish are positioned in 3D with a `PannerNode`, so they come from the right chair.
- A limiter on the master bus, with no clipping.
- Separate volume sliders for master, music, effects and voices.

**Voice chat** (this is a big part of the fun in online table games)
- Optional voice chat over the existing PeerJS connection (`peer.call` with a mic stream).
- Mic toggle and push-to-talk, with per-player mute.
- Each voice is positioned at that player's chair.
- The speaker's character's mouth flaps with their voice volume (`AnalyserNode`).
- Ask for the mic only when the player turns voice on.

**Front-end flow, like a shipped game**
- **Loading screen** with real progress, a tip line, and shader warm-up before first reveal.
- **Title screen** that shows the lounge live: the cast at the table, slow camera, the logo in neon.
- **Character select:** the six characters on a turntable under a spotlight, each doing their signature gag. The pick sets the token. Each seat has a name, a colour, and a ready-up.
- **Online lobby:**
  - Room code with one-click copy and an invite link (`?room=CODE` joins directly).
  - Seat list showing each player's character, ready states, kick, bot fill, and host settings (rounds, speed).
- **In game:**
  - A minimal, elegant HUD; prefer diegetic UI (place cards, chip stacks, the deed on the felt).
  - A clear turn indicator: a spotlight on the active player's chair.
  - A pause menu, and a quit confirmation.
- **Results screen:**
  - The winner celebrates while stats count up: net worth, rent earned, monopolies, plus the economics lesson of the game.
  - Rematch and Lobby buttons.
- **Onboarding:** a skippable first-game tutorial, voiced in gibberish with subtitles by one of the characters, as a host who points at things.
- **Settings:**
  - graphics preset plus individual toggles, FOV, mouse sensitivity, invert look
  - audio buses
  - reduced motion, colour-blind-safe player colours, subtitles for barks, text size

**Online robustness**
- A guest who drops can rejoin their seat by reopening the invite link. Store a seat token in `sessionStorage`.
- If the host leaves, everyone is told clearly and can keep playing against bots, or return to the lobby.
- A player who is idle on their turn for 60 s gets a "Hurry up" nudge. At 90 s a bot takes over until they act.
- Inputs lock with a visible "waiting for …" state; nothing double-submits.
- Test with simulated packet loss and a closed tab.

**Performance and stability**
- **Frame rate:** a steady 60 fps on a mid-range desktop at `high`, and 30 fps on a mid-range phone at `medium`.
- **No hitches:**
  - Precompile shaders and warm up textures before reveal.
  - No allocations inside `useFrame` loops.
  - On-demand shadow updates (`markShadowsDirty`).
- **Budgets:**
  - First load under about 8 s on broadband.
  - Code-split the heavy parts (characters, voice) and keep an eye on bundle size.
- **Clean runs:**
  - Zero console errors or warnings in a full game.
  - No memory growth across five games in a row: dispose everything, and check `renderer.info`.
- **Browsers:** Chrome, Edge, Firefox and Safari, plus the Windows app, plus a phone.

**Polish passes**
- Do at least **three full polish passes**: play a whole hot-seat game with bots and a whole two-browser online game.
- In each pass:
  - Record screenshots and a short Playwright video of every moment: title, select, lobby, rolls, buys, rent, court cage, trapdoor, results.
  - Write every rough edge into `docs/POLISH-LOG.md`.
  - Fix them all, then repeat.
- Stop only when a pass finds nothing you would be embarrassed to ship.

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
- [ ] The six original, funny characters sit at the table in their chairs. They are alive at idle with running gags, look at the action, and react to every event with slapstick: jiggle physics, cartoon takes, gibberish voices, the birdcage for court and the trapdoor for bankruptcy. They are keyed to tokens, with names in setup and lobby.
- [ ] The camera keeps the opposite character in shot at rest, leans in for decisions, glances at people, shows your own hands and never ends up inside a head.
- [ ] Online heads follow real players' gaze, and reactions play as gestures.
- [ ] The city sim is removed and the README is updated.
- [ ] The polish bar (Task 7) is met:
  - loading, title, character select, lobby, pause and results screens
  - juice and foley on every action
  - positional voices, and optional voice chat with mouth flaps
  - rejoin and AFK handling
  - 60 fps desktop, 30 fps phone, no hitches, zero console errors
  - three polish passes logged in `docs/POLISH-LOG.md`
- [ ] Tests, typecheck and build are green; screenshots are checked; the two-browser online test passes.
- [ ] Pushed; `master` updated; the Windows release is published.
