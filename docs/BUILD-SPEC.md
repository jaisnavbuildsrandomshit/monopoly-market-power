# BUILD-SPEC — Monopoly deck

Read this fully before writing code. It is the contract.

## The thing being built

A **3D, Monopoly-branded presentation** that runs on GitHub Pages with no build step.
The camera lives *inside* a giant Monopoly board. Six player pieces — the classic
Monopoly tokens — move around the board as the six speakers take their turns.
Text floats in the air inside the world as caption plates, not as a web panel.

Live: `http://127.0.0.1:8811/` (Python `http.server` in the project folder).

## Hard constraints

- **No build step, no bundler, no npm, no imports.** Every file is a classic
  `<script>` tag, in order, and everything hangs off `window`.
- Three.js is already vendored at `lib/three.min.js` as global `THREE` (r160).
  Do not add loaders, do not add CDN links, do not use ES modules.
- Assets must be **procedural** (Canvas2D textures, generated geometry). No
  external image downloads, no GLB files, no fonts fetched over the network.
- Everything works offline and from `file://` as well as from the server.
- Target: 60 fps at 1920x1080 on integrated graphics. Keep total scene under
  roughly 150k triangles, and under ~40 draw-call-heavy materials reused where
  possible. Use `castShadow` selectively, never on everything.
- Respect `prefers-reduced-motion`: skip long moves, jump to final state.
- Never break the existing beats, navigation, or `?#s04` deep links.

## Existing API you must build on (do not change these)

`ENGINE` (`js/engine.js`)
- `ENGINE.scene`, `ENGINE.camera`, `ENGINE.renderer`, `ENGINE.reduce` (bool)
- `ENGINE.toon(color, opts)` → `MeshToonMaterial` with the shared ramp
- `ENGINE.flat(color, opts)` → `MeshBasicMaterial`
- `ENGINE.canvasTexture(w, h, drawFn)` → `CanvasTexture` (sRGB)
- `ENGINE.roundRect(ctx, x, y, w, h, r)`
- `ENGINE.animate({dur, ease, update(k, raw), done, tag})` — `update` gets the
  eased value as `k` and the raw 0..1 as `raw`
- `ENGINE.ease` — `linear, inOut, out, in, smooth, back, outBack`
- `ENGINE.toonRamp()` — the 4-step gradient map

`WORLD` (`js/world.js`)
- `WORLD.root` (Group, everything board-related)
- `WORLD.tiles[0..39]` — each `{ userData: { index, tile, centre: Vector3, rotY } }`
- `WORLD.tileAt(i)` → `{ pos:[x,z], rotY, w, d }`
- `WORLD.named` — named props, e.g. `players, die1, die2, cash, pipes, card0..2, hotel`
- `WORLD.const` → `{ L:26, CW:2.7, EDGE, RING:11.65, INSET:10.3, TOP_Y:0.55, HALF:13 }`
- `WORLD.colors` — `[red, blue, green, orange, purple, teal]`

Board geometry: origin at the centre, the ring of tiles sits on `y = 0.55`.
Corners are at `(±11.65, ±11.65)`. GO is at `(11.65, 11.65)`; play runs
GO → bottom edge → left edge → top edge → right edge, i.e. tile index 0..39.

## Files and ownership — one writer per file, strictly

| File | Owner | What it is |
|---|---|---|
| `js/pieces.js` | **Opus** | the six branded tokens and their movement |
| `js/branding.js` | **DeepSeek** | Monopoly brand furniture and artwork |
| `js/lights.js` | **Terra** | cinematic lighting rig and moods |
| `js/caption.js` | **Sonnet** | in-world floating caption plates |
| `docs/*`, `README.md`, `HOW-TO-PRESENT.txt`, `.nojekyll` | **Haiku** | docs and repo chores |
| `js/world.js`, `js/story.js`, `js/app.js`, `js/engine.js`, `index.html`, `css/deck.css` | **main session** | do not touch |

Each agent creates **only its own file** and reports back. Do not edit any other
file, even to "fix" something — report the problem instead.

## Interfaces to implement exactly

### `js/pieces.js` → `window.PIECES`
```js
PIECES.build(scene, WORLD)
// returns { group, tokens: [{ id, group, tileIndex, moveTo(tileIndex, dur) }],
//           setActive(i), update(dt, t), gather(tileIndex) }
```
- Six tokens, **high detail, cartoon Monopoly style**: top hat, thimble, boot,
  racing car, ship, Scottie dog. Built from procedural geometry, thick forms,
  rounded edges, crisp silhouettes. Each ~0.9–1.3 units tall so it reads at
  camera height. Distinct colour + tiny gold trim.
- They stand on the board ring (`y = WORLD.const.TOP_Y`), spaced along the
  bottom edge near GO at build time.
- `moveTo(i, dur)` walks the token along the **ring path** (shortest way round,
  never across the middle), hop-by-hop, with a small hop arc per tile, and sets
  `tileIndex` at the end. Must be interruptible: calling it again cancels.
- `setActive(i)` marks one token with a subtle glow/rim and idle bob; the others
  idle gently.
- `update(dt, t)` drives idle animation. `gather(i)` brings all six to tile `i`.

### `js/branding.js` → `window.BRANDING`
```js
BRANDING.build(scene, WORLD)
// returns { group, setVisible(bool), update(dt, t) }
```
Adds, all procedural and **as close to the real board as possible**:
1. The **MONOPOLY wordmark** — red plate, white outlined lettering, slight tilt,
   exactly the proportions of the real logo, as a texture used on plates.
2. A **centre-board** treatment: the classic inner field, the wordmark plate
   lying flat, the two card decks (Chance + Community Chest) as physical stacks
   with proper card backs.
3. **Card faces**: yellow CHANCE card and blue COMMUNITY CHEST card, with the
   correct header bars, the "?"/chest art and a body line of text.
4. **Monopoly money**: $100 / $500 style notes, correct green tint, portrait
   oval and denomination corners.
5. **Rich Uncle Pennybags** as a simple but unmistakable silhouette (top hat,
   moustache, cane) standing by the centre — optional but wanted.
6. Small board furniture: the "JAIL" cell bars, "FREE PARKING" car, the
   "GO" arrow, mortgage/deed card backs.

### `js/lights.js` → `window.LIGHTS`
```js
LIGHTS.build(scene, camera, WORLD)
// returns { setMood(name, dur), update(dt, t), moods: [...] }
```
- Moods: `dawn, day, spotlight, gold, night, finale`.
- Each mood is a full rig: hemisphere tint, key direction and colour, rim,
  fill, ambient/fog colour, and exposure. Transitions interpolate over `dur`.
- Add **cinematic extras**: a soft cone "spotlight" that follows the active
  tile, a warm pool of light on the floor under it, and slow-drifting dust motes
  or floating cash confetti for the finale. Keep them cheap.
- Must not fight the existing `ENGINE.lights` — take them over cleanly rather
  than duplicating: set `ENGINE.lights` values from the rig.

### `js/caption.js` → `window.CAPTION`
```js
const cap = CAPTION.create(scene, camera)
cap.set(beat, { instant })
cap.update(dt, t)
cap.hide()
```
- Renders the beat's `kicker`, `title`, `body[]` as **a plate floating in the
  world**, anchored in front of the camera in view space (so it is always
  readable), with visible parallax lag so it feels physical rather than pasted.
- Monopoly styling: cream paper, dark rule border, dashed inner rule, red
  kicker, serif title. Slight tilt, soft drop shadow, entry animation.
- Text must be crisp: render at 2x and cap width so lines stay under ~46 chars.
- Max ~3 body lines on screen; fade the plate out if the beat is a full-bleed
  visual (beat.act === 'recap' | 'end' keeps it).
- Must not flicker, must not clip through geometry, must not cover the whole
  board. Sit it in the lower-centre of the frame.

## Brand rules (all agents)

- Palette: board cream `#fbf4e2`, ink `#1d1d1d`, Monopoly red `#d8262c`,
  gold `#e8b21a`, money green `#2f9c63`, property colours from `WORLD` tiles.
- Everything is **cartoon**: thick outlines, flat colour fields, rounded
  silhouettes, no photorealism, no PBR.
- Nothing may read as official Hasbro artwork copied from a scan. Build the
  recognisable *look* procedurally and keep it a student project.

## Definition of done for each agent

1. Page loads with **no console errors** (the r160 UMD deprecation warning in
   `three.min.js` is pre-existing and fine).
2. Your feature is visible on beats `s01`, `s04` and `s06` at minimum.
3. Screenshot at 1920x1080 and at 1280x720, and confirm the frame still reads.
4. `prefers-reduced-motion` path tested (force it via `ENGINE.reduce`).
5. Report back: files touched (only your own), what you built, triangles added,
   anything you skipped and why, and what the main session must wire up.
