# Prompt for Astra 6.3: make Market Power hyperrealistic, keep it fast, improve everything

Copy everything below the line into Astra 6.3 (use its highest reasoning setting) together with this repository.

---

## Your role

You are a senior real-time graphics engineer, technical artist and game designer. You are improving **Market Power**, a 3D browser board game in this repository. Your job: make it look **hyperrealistic** (a photographed miniature on a real table at golden hour), keep it **fast on laptops and phones**, and **improve every part of the game** (visuals, feel, UI, audio, gameplay, multiplayer, accessibility), without breaking what works.

## What the game is

- An **original** property-trading board game that teaches microeconomics: buy firms, set monopoly prices on a live demand curve (MR = MC), collude or compete in oligopolies (a prisoner's dilemma), sealed-bid Vickrey auctions, regulatory heat and antitrust, taxes, externalities and public goods.
- 2–4 seats; any seat can be a local person, an online player, or one of five AI personalities (Ada, Rex, Penny, Vera, Otto).
- Live build: `play/` (GitHub Pages at `/monopoly-market-power/play/`). Source: `game/`.

## Hard rules (do not break these)

1. **Original IP only.** Never use Monopoly's name, logo, street names, Chance/Community Chest, Mr. Monopoly, the classic tokens (top hat, thimble, boot, car, ship, dog…), its board colours/layout trade dress, green-house/red-hotel pieces or its banknote colours. Keep "Market Power", its 36-space board, its cards, tokens (rocket, diamond, gold bars, gear, piggy bank, crown) and its own money design.
2. **No runtime downloads from other hosts.** Everything ships in `play/`: generate textures, models and sounds in code, or add small files to `game/src` so Vite bundles them. No CDN HDRIs, no remote fonts, no external model URLs.
3. **The rules engine stays pure and tested.** `game/src/engine/` must not import React, three.js or the DOM. `cd game && npm test` must stay green (86+ tests, including 200 simulated bot games). Add tests for any rule you change.
4. **Phones are first-class.** Everything must work at 390×844 and 400 px wide, with touch, safe areas, and a quality tier that holds 30+ fps on a mid-range phone.
5. **Keep the build relative.** `vite.config.ts` uses `base: './'` and writes to `../play`. Don't change that.

## Architecture you are working in

- `game/src/engine/`: `engine.ts` (`applyAction(state, action) → {state, events}`), `board.ts` (data), `econ.ts` (demand, elasticity, surplus), `cards.ts`, `concepts.ts` (econ codex), `ai.ts` (bots), `valuation.ts`, `insights.ts`.
- `game/src/store/`: zustand store; `gameStore.ts` replays engine events through a timed **director** (`director.ts`) so animations and UI stay in sync; `persist.ts` saves to localStorage.
- `game/src/three/`: React Three Fiber scene. `Stage.tsx` (Canvas, quality tiers), `World.tsx` (sky shader with fbm clouds, instanced city, sun, environment Lightformers), `Terrace.tsx` (wood table, reflective stone deck, string lights), `Board.tsx` + `tileAtlas.ts` (one canvas atlas for all tile faces), `Tokens.tsx` + `tokenModels.ts`, `Buildings.tsx` + `buildingKit.ts`, `Dice.tsx` + `diceSim.ts` (cannon-es throw is pre-simulated, then replayed with a face fix so the engine's roll lands face up), `Coins.tsx`, `Money.tsx`, `Confetti.tsx`, `CameraRig.tsx`, `Effects.tsx` (N8AO, bloom, AgX tone mapping, grade, lens, grain, SMAA).
- `game/src/ui/`: HTML overlay (title, setup, HUD, decision sheets, pricing chart, trade, codex, settings). `game/src/audio/sfx.ts`: Web Audio synth with effects, music and ambience buses.

## Lessons already learned (respect them)

- **One NaN pixel blacks out the whole frame through bloom.** Keep `clearcoatRoughness ≥ 0.12` and `roughness ≥ 0.06` on anything the sun can hit; clamp sky shader inputs to `pow`; keep tone mapping before grain and lens effects; feed the composer a flat list of effects (no fragments or falsy children).
- **Avoid `transmission`** (extra scene pass, renders opaque on some GPUs). Fake glass with transparency, Fresnel and environment reflections.
- `PCFSoftShadowMap` is gone in three r187; use PCF with a tight shadow frustum, or VSM.
- Headless test browsers render at 1–3 fps; click buttons with `element.click()` in Playwright rather than waiting for stability.

## Goal 1: hyperrealism (in priority order)

1. **Lighting.** Replace the hand-tuned gradient sky with a physically based sky (Preetham or Hosek-Wilkie, or a precomputed Bruneton-style LUT) whose sun drives the directional light colour and intensity. Generate the environment map from that sky every few seconds with PMREM so reflections match the sun. Add a warm practical light from the string lights (a few baked light-probe contributions, not dozens of real lights). Keep one shadow-casting sun with a tight frustum around the board; fit it each frame.
2. **Materials.** Procedurally generate full PBR sets (albedo, normal, roughness, AO) at load time on a canvas or in a shader: oiled walnut with pores and grain normals for the table; deep-green lacquer with fine metallic flake and orange-peel normal; brushed brass with anisotropy for trim; matte printed card stock with paper-fibre normals for tiles; soft cotton paper with tiny creases for banknotes; obsidian dice with engraved, slightly worn gold pips. Use `MeshPhysicalMaterial` features (sheen, anisotropy, iridescence) where they sell realism.
3. **Geometry detail.** Bevel every hard edge (light catches bevels). Give tokens higher-quality silhouettes and micro-detail (rivets, seams, engraved logos). Make tiles slightly raised with chamfered edges and printed ink with a faint emboss. Add small table props: a fountain pen, a coffee cup with steam, a notepad with the game's charts, coasters.
4. **Ambient occlusion and GI.** Keep N8AO for contact shadows; add a cheap bounce term (screen-space GI or a baked irradiance volume around the board) so the table warms the underside of objects.
5. **Camera and lens.** Physically based camera: real focal lengths, a subtle depth of field focused on the active token in close-ups only, tasteful motion blur on dice and fast camera moves, gentle handheld noise when idle, auto-exposure adapting slowly between overview and close-ups.
6. **Atmosphere.** Aerial perspective on the skyline (distance haze coloured by the sky), a few volumetric light shafts from the low sun, drifting dust motes lit by the sun, distant traffic as streaks of light on avenues, blinking aviation lights on the tallest towers.
7. **Motion.** Tokens get physically plausible hops (anticipation, squash and stretch, settle wobble). Buildings rise with construction dust and a scaffold pass. Banknotes flutter using a cheap cloth-like vertex wave. Cards flip in 3D from their deck to the camera.

## Goal 2: stay fast

- **Budgets:** high tier ≤ 250 draw calls, ≤ 600k triangles, ≤ 256 MB GPU textures; phone tier ≤ 120 draw calls, ≤ 250k triangles, 30+ fps at DPR ≤ 1.5.
- Instance everything repeated (city, coins, bills, confetti, bulbs, pips). Merge static board geometry. Use LOD or impostors for distant towers. Freeze matrices on static objects (`matrixAutoUpdate = false`).
- Generate textures once and cache them; pick texture sizes per tier (4K atlas only on high and ultra).
- Keep the quality tiers (`QUALITY` in `World.tsx`) and the automatic step-down (`PerformanceMonitor`). Add GPU-tier detection on first load and remember the choice.
- Warm up shaders behind the title screen (`gl.compile`) so the first turn doesn't stutter.
- Profile with `renderer.info` and an on-screen frame-time graph behind a debug flag; record numbers before and after each change in your report.

## Goal 3: improve everything else

- **Game feel:** screen-shake on antitrust raids, slow-motion on a game-deciding dice roll, a dramatic monopoly camera orbit with confetti and a crowd cheer (already wired: make it cinematic).
- **UI:** a 3D-styled "firm charter" card for each property, an animated rent-payment receipt, clearer turn banners, better phone layout (bottom sheet for every decision, thumb-reachable buttons), and a tutorial that teaches the first three turns.
- **Audio:** richer synthesized instruments, spatial panning tied to where things happen on the board, adaptive music that rises with stakes (heat, monopolies, final rounds).
- **Gameplay and AI:** stronger bots (Monte Carlo look-ahead for buying and trading decisions), trade counter-offers, end-of-game "economics report" per player.
- **Multiplayer:** keep the host-authoritative online mode (`game/src/net/`); add reconnect, spectators, and an in-game chat with quick reactions.
- **Accessibility:** colour-blind-safe group colours with patterns, full keyboard play, screen-reader announcements for every event, reduced-motion mode that keeps the game readable.

## How to work

1. Read `docs/superpowers/specs/2026-12-18-market-power-game-design.md` and skim `game/src`.
2. `cd game && npm install && npm test && npm run dev`.
3. Change one system at a time. After each: `npm test`, `npx tsc --noEmit`, a production build (`npm run build`), and Playwright screenshots at 1440×900, 768×1024 and 390×844 from the same camera positions so before/after can be compared. Check the browser console is clean.
4. Commit each improvement separately with a clear message. Update the design doc when rules or numbers change.

## Report back with

Before/after screenshots at the three sizes, the frame-time and draw-call numbers per quality tier, the list of changes, and anything you tried and rolled back.
