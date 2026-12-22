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

---

## D. Update of 2026-12-21: characters, casino, look, mechanics, sound

Searched on 2026-12-21 with web search and the npm registry (publish dates are npm "modified" dates). The GitHub API was not reachable, so stars are left out and "last activity" is the last npm publish. Verdicts: **use** (use now), **technique** (borrow the idea, write our own), **skip**. Entries marked "(own knowledge)" are from memory, not from a page read in this pass. The last column was corrected on 2026-12-22 to say what is really in the game.
When the verdicts were written the characters were procedural meshes. They have since been rebuilt as skinned glTF models (see D2), driven by the same gestures and springs as before.

### D1. Characters: skin, eyes, hair, cloth

| Name and link | Licence | Last activity | Best at | Works with three 0.187 | Size cost | Verdict | What it does in this game |
|---|---|---|---|---|---|---|---|
| [three.js `SubsurfaceScatteringShader`](https://threejs.org/docs/pages/module-SubsurfaceScatteringShader.html) | MIT | ships with three 0.187 | The GDC 2011 translucency approximation (thickness map, distortion, power, scale) | Yes (WebGL) | none | **technique**: read its terms, patch them into `MeshPhysicalMaterial` | light wraps around skin red first, a simpler cousin of this (`characters/materials.ts`); no thickness map |
| [three.js `MeshSSSNodeMaterial` and `SSGINode`](https://threejs.org/docs/pages/MeshSSSNodeMaterial.html) | MIT | in three 0.187 | Node-material SSS and screen-space GI | No: TSL needs WebGPURenderer | none | **skip**: we render with WebGL | not used |
| [three.js `CCDIKSolver`](https://threejs.org/docs/pages/CCDIKSolver.html) | MIT | in three | Inverse kinematics on a `SkinnedMesh` | Yes, but needs skinned bones | none | **skip**: hands are placed by our own two-bone solver, heads by rotation-only look-at | not used |
| [pixiv/three-vrm](https://www.npmjs.com/package/@pixiv/three-vrm) (3.6.1) | MIT | npm 2026-12-01 | VRM loader: MToon, expressions, look-at, spring bones, constraints | Yes (peer three >= 0.137) | 2.7 MB unpacked | **skip**: needs VRM files; **technique** for expression presets and spring maths | not used |
| [@pixiv/three-vrm-springbone](https://www.npmjs.com/package/@pixiv/three-vrm-springbone) | MIT | with three-vrm | Verlet spring bones with stiffness, drag, gravity, colliders | Yes (peer three >= 0.137) | 0.6 MB unpacked | **skip**: our `makeJiggle` already does this; **technique** for colliders if hair meets shoulders | not used |
| [aespinosadev/three-hair](https://github.com/aespinosadev/three-hair) | MIT | unknown | Hair-card demo for WebGL | No: README says it needs a private fork of three, "work in progress" | n/a | **skip** | not used |
| Kajiya-Kay / Scheuermann hair shading (SIGGRAPH 2004 talk, [PDF](https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Scheuermann_Practical-Real-Time-Hair-Rendering-and-Shading.pdf)) | paper | 2004 | Two-lobe anisotropic hair highlight with shifted tangents | Needs a shader patch | a few lines | **technique** | hair on every character: two shifted highlights along the baked strand direction |
| [Scthe/WebFX](https://github.com/Scthe/WebFX) (TressFX viewer) | check repo | unknown | Kajiya-Kay strands in WebGL | Not three.js | n/a | **technique** (reference only) | not used |
| [pmndrs/three-custom-shader-material](https://www.npmjs.com/package/three-custom-shader-material) (6.4.0) | MIT | npm 2025-10 | Patch any three material with your own GLSL, keeping lights and shadows | Yes (peer three >= 0.159, R3F >= 8) | 145 kB unpacked | **technique**: our `onBeforeCompile` patches in `foliage.ts` do the same with no dependency | not used |
| [pmndrs/lamina](https://www.npmjs.com/package/lamina) (1.2.2) | MIT | npm 2025-06 | Layered materials | Old | 331 kB | **skip**: old | not used |
| [three-glitter-material](https://www.npmjs.com/package/three-glitter-material) | not checked | unknown | Glitter on a Phong material | Phong only, tiny user base | small | **skip**: write a per-cell sparkle patch in `MeshPhysicalMaterial` | not used; our own sequin patch makes Vivienne's gown glitter |
| MeshPhysicalMaterial `sheen`, `iridescence`, `anisotropy`, `clearcoat` (three docs) | MIT | in three | Velvet, satin, pearls, hair | Yes | none | **use** | skin sheen, satin, leather, pearls, gems, enamel on the board |

### D2. Models, assets and tools

| Name and link | Licence | Last activity | Best at | Works with our stack | Size cost | Verdict | What it does in this game |
|---|---|---|---|---|---|---|---|
| [MakeHuman / MPFB](https://github.com/makehumancommunity/mpfb2) | CC0 outputs (AGPL tool, own knowledge) | not checked | Parametric human bases and clothing | glTF export | per model | **use** for the CC0 body data only; none of its code | the base body, body shapes and expressions of all six characters; faces, clothes, hair, jewellery, skin paint and rig are our own scripts in `tools/characters` |
| [Poly Haven](https://polyhaven.com/license) (models, textures, HDRIs) | CC0 | live | Photoscanned PBR textures and props, free API | glTF and maps | per asset | **use** by vendoring files into the repo once, never fetching at run time | not used in the end: every map is made by our own scripts (`tools/casino/textures.py`, `tools/characters/skin.py`) |
| [Kenney](https://kenney.nl/assets/playing-cards-pack) | CC0 | live | Playing Cards and Boardgame packs (2D); a 3D furniture kit was not confirmed | PNG | small | **technique**: check each pack page before use | not used |
| [OpenGameArt poker pack](https://opengameart.org/content/poker-pack) | CC0 per page; verify | not checked | Low-poly table, 11 chips, 1 card (.blend, .obj) | needs conversion | small | **skip**: our chips are procedural | not used |
| Paid casino packs (CGTrader, Unity Asset Store) | commercial; one forbids gambling-game use | n/a | Casino sets | n/a | n/a | **skip**: licence | not used |
| [gltf-transform](https://www.npmjs.com/package/@gltf-transform/core) (4.5.1) | MIT | npm 2026-09 | `optimize`, `simplify`, texture compression at build time | Yes (files only) | dev tool | **use** | `tools/characters/pack.mjs`: three sizes of every character |
| [zeux/meshoptimizer](https://www.npmjs.com/package/meshoptimizer) (1.3.0) | MIT | npm 2026-09 | Mesh simplification and compression | Yes | 313 kB dev | **use** with gltf-transform | thins and compresses characters; `gltfpack` from the same project packs the casino hall |
| [gkjohnson/three-mesh-bvh](https://www.npmjs.com/package/three-mesh-bvh) (0.10.1) | MIT | npm 2026-12-09 | Fast raycasts and BVH queries | Yes (peer three >= 0.159) | 2.6 MB unpacked, tree-shakes | **skip** now; **use** if picking on dense meshes gets slow | not used |
| [gkjohnson/three-bvh-csg](https://www.npmjs.com/package/three-bvh-csg) (0.0.19) | MIT | npm 2026-11-24 | Boolean cut and join of meshes | Yes | 1.4 MB unpacked | **technique**: for build-time props (rail notches, ashtrays) | not used |
| [elalish/manifold](https://www.npmjs.com/package/manifold-3d) (4.0.0) | Apache-2.0 | npm 2026-12-09 | Robust mesh booleans in WASM | Yes (build time) | 841 kB, WASM | **skip**: more than we need | not used |
| [jpcy/xatlas](https://github.com/jpcy/xatlas) | MIT (own knowledge) | not checked | UV unwrapping for baking | build tool | n/a | **skip** unless we bake lightmaps | not used |
| [mikedh/trimesh](https://github.com/mikedh/trimesh) | MIT (own knowledge) | not checked | Python mesh processing and baking | build tool | n/a | **skip** | not used |
| [fogleman/sdf](https://github.com/fogleman/sdf) | MIT (own knowledge) | not checked | Python signed-distance modelling to meshes | build tool | n/a | **technique**: smooth organic props (glasses, vases) | not used |

### D3. Lighting and image

| Name and link | Licence | Last activity | Best at | Works with three 0.187 + postprocessing 6 | Size cost | Verdict | What it does in this game |
|---|---|---|---|---|---|---|---|
| [pmndrs/postprocessing `LUT3DEffect`](https://github.com/pmndrs/postprocessing) (6.39.6) | Zlib | npm 2026-11-01 | One-pass colour look-up grade | Yes (installed) | none | **skip** in the end | not used: the grade is hue, saturation, contrast and AgX tone mapping |
| [N8python/n8ao](https://www.npmjs.com/package/n8ao) (2.1.2) | CC0 | npm 2026-12-17 | Ambient occlusion | Yes (peer postprocessing >= 6.30) | in use | **use** (already) | contact shading |
| [0beqz/realism-effects](https://github.com/0beqz/realism-effects) (1.1.2) | MIT | npm 2023-05 | SSGI, screen-space reflections | Not shown; no version pin, v2 "in the works" | 540 kB | **skip**: stale | not used |
| [gkjohnson/three-gpu-pathtracer](https://www.npmjs.com/package/three-gpu-pathtracer) (0.0.31) | MIT | npm 2026-12-09 | Reference path-traced renders | Yes | 749 kB | **technique**: compare our look to a path-traced frame; bake offline | not used |
| [@react-three/lightmap](https://www.npmjs.com/package/@react-three/lightmap) (0.0.8) | MIT | npm 2026-08 | In-browser lightmap bake for R3F | Alpha | 726 kB | **skip** | not used |
| [drei `AccumulativeShadows`](https://github.com/pmndrs/drei) | MIT | in drei 10.7.9 | Progressive soft baked shadows | Yes | none | **skip** in the end | not used: the hall has baked light maps instead (see the row below) |
| [Blender](https://www.blender.org/) as a Python module (`bpy` 5.3) | GPL tool, output is ours | live | Path-traced light baking, modelling by script | glTF and image files | build tool | **use** | builds the casino hall and bakes its bounced light into two light maps, one per lamp group (`tools/casino`); also shades the characters |
| three `CubeCamera` + `PMREMGenerator.fromCubemap` | MIT | in three | A one-off local reflection probe | Yes | one 256 px cube | **use** | brass, glass and chips reflect the real hall, captured once at the table (`lounge/Hall.tsx`) |
| [MONOGRID/gainmap-js](https://www.npmjs.com/package/@monogrid/gainmap-js) (3.7.5) | MIT | npm 2026-12-09 | JPEG gain-map HDR for small HDRIs | Yes | 886 kB | **skip**: our environment is procedural | not used |
| [LYGIA shader library](https://github.com/patriciogonzalezvivo/lygia) | **Prosperity (non-commercial) licence; commercial use needs a paid licence** (own knowledge, check) | not checked | Large GLSL function library | GLSL | per use | **skip**: restrictive licence; write the few functions we need | not used |
| [pmndrs/maath](https://www.npmjs.com/package/maath) (0.10.8) | MIT | npm 2026-08 | Damped springs, easing, random | Yes (peer three >= 0.134) | 305 kB unpacked | **skip** in the end | not used: a few lines of our own damping are enough |

### D4. Effects and feel

| Name and link | Licence | Last activity | Best at | Works with three 0.187 | Size cost | Verdict | What it does in this game |
|---|---|---|---|---|---|---|---|
| [Alchemist0823/three.quarks](https://www.npmjs.com/package/three.quarks) (0.18.0) | MIT | npm 2026-11-17 | General particle system, editor, instancing | Yes (peer three >= 0.182) | 1.3 MB unpacked | **technique**: use only if `fx.tsx` cannot do cigar smoke | not used |
| [wass08/wawa-vfx](https://www.npmjs.com/package/wawa-vfx) (1.2.10) | MIT | npm 2025-09 | Simple R3F particles | Yes | 44 kB | **skip**: small, idle | not used |
| [creativelifeform/three-nebula](https://www.npmjs.com/package/three-nebula) (13.3.0) | MIT | npm 2026-09 | Emitters, initialisers and behaviours | README names an old three | 1.8 MB | **skip** | not used |
| [pmndrs/cannon-es](https://github.com/pmndrs/cannon-es) | MIT | in use | Dice physics | Yes | in use | **use** (already) | dice |
| [pmndrs/react-three-rapier](https://www.npmjs.com/package/@react-three/rapier) (2.2.0) | check | npm 2026-08 | Rapier physics for R3F | Yes | WASM, large | **skip**: cannon-es is enough | not used |
| Hit-stop, squash and stretch, camera shake ([awesome-gamedev-agent-skills `game-feel`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)) | Apache-2.0 | see section B | Game-feel recipes | n/a | none | **technique** | camera shake on table slams, springy bodies and hair, the camera leaning in for the wheel and for duels |

### D5. Sound

| Name and link | Licence | Last activity | Best at | Verdict | What it does in this game |
|---|---|---|---|---|---|
| [Tonejs/Tone.js](https://www.npmjs.com/package/tone) (15.1.22) | MIT | npm 2026-12-21 | Scheduling, synths, sampler, effects | **technique**: 5.4 MB unpacked; our own `audio/` already uses Web Audio | not used |
| [generative.fm](https://github.com/generative-music/generative.fm) | check repo | not checked | Generative ambient music in the browser on Tone.js | **technique** (reference only) | not used |
| Lounge jazz recipe: swing 2:1, band-pass noise brushes, sine + triangle walking bass through a low-pass at 600 Hz | n/a | n/a | Built from synthesis, no samples | **use** the recipe in our own code | a slow loop of soft chords, walking bass and brushed hats (`audio/sfx.ts`); straight time, not swung |

### D6. Mechanics: ideas only (own knowledge, no code or content copied)

| Source | Licence | Idea worth learning from | Verdict |
|---|---|---|---|
| [boardgame.io](https://github.com/boardgameio/boardgame.io) | MIT | Phases, moves and a replayable event log; already our model | **technique** (in use) |
| Card-roguelike scoring games (a genre, no one title) | n/a | Modifiers that stack and a score that visibly builds; fits "market power" perks | **technique**: our own perks, our own names |
| Party-board games (a genre) | n/a | Every character has one signature ability and one weakness; short, readable | **technique** |
| Casino table games | n/a | Side bets as optional, capped extras beside the main game | **technique**: a small "table bet" on the next roll |
| Cosmetic progression (a genre) | n/a | Unlock chips, felt colours and emotes by playing, never by paying | **technique** |
| Tactile dice | n/a | Pick up, shake (hold to charge), throw with a flick; the sim is replayed so the rules number lands | **technique** (already the shape of `diceSim.ts`) |

### What came of it

1. Done: skin, hair and sequin shading in `characters/materials.ts`; eyes that blink, follow, dart and always carry a catchlight.
2. Done: characters rebuilt from CC0 body data by our own Blender scripts, packed with glTF Transform and meshoptimizer.
3. Done: the casino hall built and light-baked by script, with one reflection capture taken at the table.
4. Done: perks, side bets, pranks, emotes, earned cosmetics, a wheel of events each round, duels for the rent and a bounty on the leader.
5. No new run-time package was added for any of this.
