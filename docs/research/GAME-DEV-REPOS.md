# Game-dev repos and skills — research for *Market Power*

Searched 2026-12-18 with the GitHub search API (stars, licences and last push are as of that day) and the npm registry.
Goal: find the open-source repos that help build a 3D browser board game with AAA-looking graphics, and the
agent **skill packs** that teach an AI coding agent to build games.

Short version: 35 repos below. 11 are in the game's actual stack (section A), 10 are Claude Code / agent skill
packs (section B), and the rest were weighed and passed over for a reason (section C).

---

## A. The stack *Market Power* is built on

| # | Repo | Stars | Licence | Its skills (what it is good at) | What it does in this game |
|---|------|------:|---------|----------------------------------|---------------------------|
| 1 | [mrdoob/three.js](https://github.com/mrdoob/three.js) | 121.5k | MIT | WebGL2/WebGPU renderer, PBR (`MeshPhysicalMaterial` with clearcoat, transmission, iridescence), shadow maps, instancing, PMREM environment lighting, AgX/ACES tone mapping | The renderer under everything: board, tiles, tokens, buildings, city |
| 2 | [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 34.5k | MIT | React renderer for three.js: declarative scene graph, `useFrame` loop, pointer events on meshes | Scene composition; clicking tiles and tokens |
| 3 | [pmndrs/drei](https://github.com/pmndrs/drei) | 10.3k | MIT | 100+ helpers: `CameraControls`, `Environment` + `Lightformer` (procedural studio HDR), `MeshReflectorMaterial`, `ContactShadows`, `Sparkles`, `PerformanceMonitor`, `Html` | Glossy reflective floor, studio reflections with no HDR download, cinematic camera, adaptive quality |
| 4 | [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | 3.1k | Zlib | Effect composer that merges effects into few passes: mipmap Bloom, SMAA, ToneMapping (AgX), DepthOfField, ChromaticAberration, Vignette, Noise | The filmic image: HDR bloom on emissives, colour grade, lens feel |
| 5 | [pmndrs/react-postprocessing](https://github.com/pmndrs/react-postprocessing) | 2.0k | MIT | R3F bindings for postprocessing | `<EffectComposer>` in JSX |
| 6 | [N8python/n8ao](https://github.com/N8python/n8ao) | 532 | CC0 | Temporally stable screen-space ambient occlusion with artist controls, half-res mode | Contact darkening under buildings, tokens and dice |
| 7 | [pmndrs/cannon-es](https://github.com/pmndrs/cannon-es) | npm 0.20.0 | MIT | Lightweight rigid-body physics (boxes, contacts, sleeping) | Dice: the throw is simulated, then replayed so the rules engine's number lands face up |
| 8 | [yomotsu/camera-controls](https://github.com/yomotsu/camera-controls) | 2.5k | MIT | Orbit/dolly/truck with smooth eased transitions (`setLookAt(..., true)`) | Follow-cam on token moves, push-ins on purchases, free orbit when idle |
| 9 | [pmndrs/zustand](https://github.com/pmndrs/zustand) | 59.1k | MIT | Tiny store, works inside and outside React | Game state, event playback queue, settings |
| 10 | [boardgameio/boardgame.io](https://github.com/boardgameio/boardgame.io) | 12.5k | MIT | Turn-based state management: phases, moves, turn order, events, MCTS bots, multiplayer | **Architecture reference**: our engine copies its shape (pure reducer, phases, moves, event log, bots on the same API). Not a dependency, so the bundle stays small and our custom sealed-bid auction and trades stay simple |
| 11 | [fontsource/font-files](https://github.com/fontsource/font-files) | npm | OFL | Self-hosted Google Fonts as npm packages | Fonts bundled with the game (the artifact page cannot fetch fonts from arbitrary hosts) |

## B. Agent skill packs that teach an AI to build games

These are folders of `SKILL.md` files for Claude Code (and Codex, Cursor and others). Skill names below were
listed with GitHub code search.

| # | Repo | Stars | Licence | Skills inside | What *Market Power* takes from it |
|---|------|------:|---------|---------------|-----------------------------------|
| 1 | [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | 3.8k | MIT | 10: `threejs-game-director` (router), `threejs-gameplay-systems`, `threejs-aaa-graphics-builder`, `threejs-aaa-vfx-builder`, `threejs-game-ui-designer`, `threejs-debug-profiler`, `threejs-qa-release`, plus asset generators that need paid keys: `threejs-3d-generator` (Tripo), `threejs-image-generator` (Gemini), `threejs-audio-generator` (ElevenLabs) | Art-direction pass before polish; procedural hero models and PBR material kit; HDR-bloom NaN / blank-canvas checks; premium HUD with safe areas and text fit; **automated bot playtests** and production-build checks |
| 2 | [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | 1.1k | MIT | 28: `threejs-bloom`, `threejs-exposure-color-grading`, `threejs-lighting-and-gi`, `threejs-shadow-systems`, `threejs-screen-space-ambient-occlusion`, `threejs-temporal-stability`, `threejs-image-pipeline`, `threejs-camera-direction`, `threejs-procedural-architecture`, `-geometry`, `-materials`, `-animation`, `-vfx`, `-fields`, `threejs-volumetric-clouds`, `threejs-atmosphere-aerial-perspective`, `threejs-water-optics`, `threejs-spectral-ocean`, `threejs-terrain-and-landscapes`, `threejs-procedural-vegetation`, `threejs-procedural-planets`, `threejs-visual-validation`, `threejs-skill-router` and more | HDR signal order (emissive above 1, bloom threshold near 1, tone mapping last); one deliberate AgX grade; one sun direction shared by key light, shadows and reflections; SMAA instead of smeary TAA; procedural architecture kit for the buildings; fixed-view screenshots for visual validation |
| 3 | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | 16.2k | Apache-2.0 | 83: `game-loop`, `game-feel`, `game-visuals`, `game-ui-ux`, `game-ai`, `card-game`, `audio-design`, `prototype-fast`, `level-design`, genre skills, and engine skills for Godot, Unity, Unreal, Bevy, Phaser, Roblox | `game-feel`: squash and stretch, eased tweens, camera shake on big moments. `card-game`: cards as data with one effect interpreter and seeded shuffles. `game-ai`: utility-scored bot decisions |
| 4 | [htdt/godogen](https://github.com/htdt/godogen) | 7.7k | MIT | 2: `engine-guide` (choosing Godot, Bevy, Babylon.js, three.js or HTML; headless screenshot capture), `asset-gen` | Engine choice check (three.js for a web artifact) and headless capture for QA |
| 5 | [anthropics/skills](https://github.com/anthropics/skills) | 209k | see repo | 20 official: `frontend-design`, `web-artifacts-builder`, `webapp-testing` (Playwright), `algorithmic-art`, `canvas-design`, `theme-factory`, `skill-creator`, office formats | Playwright checks of the running game; distinctive UI type and colour |
| 6 | [MRCalderon3D/everything-game-dev-code](https://github.com/MRCalderon3D/everything-game-dev-code) | 122 | MIT | Multi-engine scaffold: 42 agents, 51 commands, 86 skills | Reference only |
| 7 | [img2threejs/img2threejs](https://github.com/img2threejs/img2threejs) | 23.4k | Apache-2.0 | Rebuilds an object from a reference image as procedural, quality-gated three.js code | The "procedural only, no downloaded models" approach used for tokens and buildings |
| 8 | [viettranx/3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max) | 1.8k | MIT | Creative 3D visualization skill (three.js / Blender) | Reference for staging the hero shots |
| 9 | [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) | 3.3k | MIT | 56 motion-graphics skills (kinetic type, transitions) | Title-screen and card-reveal motion |
| 10 | [Yakoub-ai/phaser4-gamedev](https://github.com/Yakoub-ai/phaser4-gamedev) | 33 | — | Claude Code plugin: 4 agents and 6 skills for Phaser 4 | Not used (2D) |

**Why these were not copied into `.claude/skills/`:** skills load into every future Claude session in this
repo, so vendoring unreviewed third-party skill text is a prompt-injection risk. Their practices were applied
directly in the code instead. To add one yourself, read its `SKILL.md`, then copy its folder into
`.claude/skills/` (this project) or `~/.claude/skills/` (all your projects).

## C. Weighed and passed over

| Repo | Stars | Why not for this game |
|------|------:|-----------------------|
| [godotengine/godot](https://github.com/godotengine/godot) | 122.4k | Full engine; a web export is a large WASM download and needs the editor toolchain |
| [bevyengine/bevy](https://github.com/bevyengine/bevy) | 50.6k | Rust ECS; heavy WASM build, no Rust toolchain needed elsewhere in this repo |
| [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) | 26.7k | Excellent all-in-one web engine (post FX, physics, GUI). three.js won on the R3F/drei/postprocessing ecosystem and a smaller bundle |
| [playcanvas/engine](https://github.com/playcanvas/engine) | 17.5k | WebGPU/WebGL2 engine built around its hosted editor |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | 49.2k | 2D renderer; the game is 3D |
| [phaserjs/phaser](https://github.com/phaserjs/phaser) | 41.1k | 2D game framework |
| [0beqz/realism-effects](https://github.com/0beqz/realism-effects) | 1.8k | SSGI, TRAA, motion blur; last push Feb 2024 and tied to older three.js |
| [pmndrs/react-three-rapier](https://github.com/pmndrs/react-three-rapier) | 2.3k | Rapier physics (WASM) is more than two dice need |
| [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) / [goldfire/howler.js](https://github.com/goldfire/howler.js) | 15.1k / 25.5k | Audio libraries; the game synthesizes every sound with raw WebAudio, so no audio files ship |
| [greensock/GSAP](https://github.com/greensock/GSAP) | 32.5k | Great tweening, but a small damping helper plus camera-controls cover it |
| [theatre-js/theatre](https://github.com/theatre-js/theatre) | 13.3k | Motion editor; last push Aug 2024 |
| [kaplayjs/kaplay](https://github.com/kaplayjs/kaplay), [excaliburjs/Excalibur](https://github.com/excaliburjs/Excalibur) | 1.9k / 2.4k | 2D web game libraries |
