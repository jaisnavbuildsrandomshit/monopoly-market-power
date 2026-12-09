# Cinematic pass — shared brief

Project: `C:\Users\icg50\monopoly-market-power`
Preview: `http://127.0.0.1:8811/` (already running). Deep links: `#s01` … `#s18`, cache-buster `?v=NN`.
Read `docs/BUILD-SPEC.md` first. Hard constraints there still apply (no build step, no modules, no external assets, classic script tags, everything on `window`).

## The direction the user has now given

- **Slow.** Nothing snaps. Camera moves take 3–5 s, text arrives over ~1.2 s, lighting crossfades over ~3 s, pieces walk at a walking pace.
- **Cinematic.** First person: the camera is one of the six Monopoly tokens standing on the board. Slow dolly / push-in / orbit / crane moves, warm key light, cool rim, shallow-looking depth, gentle handheld, no whip pans, no snap cuts except one deliberate cut.
- **Readable.** The floating captions must be legible from the back of a room on a projector, still floating in the 3D scene (no card, no panel, no border).
- **Room = Andy's bedroom from Toy Story.** Bright sky-blue walls with hand-painted white clouds, honey-oak floor, white baseboards, kid's bed, toy chest, sunny window, warm afternoon light. Cheerful and toy-like, not a dark gentleman's study.
- **Brand.** 1:1 Monopoly look, procedural only. No Hasbro scans, no ® / Parker Brothers lines. Student project, no affiliation.

## House facts

- Board: 26 units, tiles on `y = 0.55`, ring `RING = 11.65`, `INSET = 10.3`, `TOP_Y = 0.55`, `HALF = 13`. GO corner `(11.65, 11.65)`. Tiles 0..39 run GO → bottom → left → top → right.
- Desk surface is at `WORLD.dims.deskY` (currently `-0.9`). The board shell sits on it.
- Six tokens come from `window.PIECES`: hat, thimble, boot, car, ship, dog. `PIECES.tokens[i].group.position` is the token's world position; `tileIndex` is where it stands.
- `ENGINE` contract: `scene, camera, renderer, reduce, toon(color,opts), flat(color,opts), canvasTexture(w,h,draw), roundRect, animate({dur,ease,update(k,raw),done,tag}), ease.{linear,inOut,out,in,smooth,back,outBack}, toonRamp(), lights.{hemi,key,sun,rim,fill,pool}, moveCamera, jumpCamera, onFrame`.
- `ENGINE.reduce` is the reduced-motion flag. Every animation must still land correctly with it on.
- `WORLD.named` holds props: `die1, die2, cash, pipes, card0..2, hotel, house10/11/30/31`. `app.js` reveals them per beat.
- `STORY.BEATS` is the 16-beat script. Acts: title, emptystreet, walk, chance, threegates, pipes, pricetag, mrbelow, decision, missing, discount, policy, digital, recap, question, end.
- `TYPE` owns floating text: `TYPE.build(scene, camera)` → `{ set(beat,{instant}), hide(), update(dt,t) }`. `app.js` calls `cap.set(beat)` and `cap.update`.
- `POV` owns the camera: `POV.build(engine, world, pieces)` → `{ enter(beat,{instant,fromIndex}), update(dt,t), setBeat(beat) }`. `app.js` calls all three.

## Rules for every file

1. **You own exactly one file.** Do not edit any other file, ever. If you need a change elsewhere, put it in your report as a one-line instruction for the main session.
2. Keep the public API named above exactly. `app.js` is already wired to it.
3. `node --check <your file>` must pass.
4. Load the real page and look at it: `?v=<random>#s01`, `#s04`, `#s09`, `#s14`, `#s16`. Console must be free of errors (the r160 deprecation warning is pre-existing).
5. Report: what changed, numbers (triangle counts, draw calls, timings), what you verified and where, what you could not verify, anything the main session must wire.
6. Reduced motion: jump to the final state, no long moves.
7. Keep total scene under ~150k triangles; reuse materials and geometry.

## What "slow and cinematic" means in numbers

| Thing | Before | Target |
|---|---|---|
| Camera move between beats | ~0.3 s spring | 3.0–4.8 s eased dolly, with settle |
| Hold breath (push-in) | none | 2–6 cm/s creep during the beat |
| Caption line arrival | 0.7 s, stagger 0.09 | 1.1–1.4 s, stagger 0.16 |
| Lighting mood change | 1.4 s | 2.8–3.5 s |
| Token walk per tile | 2.4 s for the whole route | ~0.55–0.7 s per tile |
| Prop pop-in | 0.62 s | 1.0 s, softer overshoot |

## Changelog — visual passes (Opus builder, 18-beat story)

Verified in headless Chrome over CDP at 1920x1080, 1280x720 and 1440x1080
(4:3); deep links `#s01..#s18` and a full ArrowRight run; console clean.

### Pass 1 — follow cam, turns, cards, floor, game.js errors
- `pov.js`: new `POV.follow(on[, tokenIndex])` and `POV.followActive()` (with the
  existing `POV.activeIndex()`). Chase rig: 2.75 behind, 2.05 above the board,
  0.55 outboard, looking 3.4 ahead along the route; heading glides round corners
  (70 deg/s cap); eased in (0.85 s) and out (1.25 s); `enter`/`setBeat` clear it;
  never in reduced motion. While chasing, the beat's own pose tracks the piece
  exactly, so the hand-back after landing is short.
- `turn.js`: `ROLL_BEATS = s02, s04, s07, s10, s13, s16`. Walks are 0.68 s/tile,
  quickened to fit 6.4 s on long routes (floor 0.44 s/tile; `pieces.js` HOP_MIN
  lowered to match). The card is dealt 0.55 s after the piece lands (not while it
  walks). `START_DELAY` 0.9 s so the lens starts moving first.
- `type.js`: card face 2048x1800 (was 1316 tall). Measured fit: title 86-118 px,
  body 52-74 px canvas, 1.3 leading, all paragraphs drawn, never clipped.
- `room.js`: the floor's `minFilter` was `THREE.LinearMipmapLinear` (undefined),
  which disabled mip filtering and logged "Texture filter not recognized": the
  floor shimmer. Now trilinear + max anisotropy, a proper 6-plank texture
  tiled 3x3 with soft seams.
- `game.js`: fixed `rot is not defined` (crashed s01) and an out-of-scope `sign`.

### Pass 2 — camera language, lighting, Mr Monopoly
- Card-aware composition: the gaze yaws 15 deg so the subject sits in the half
  of the frame the card leaves free (eased, released while chasing).
- Lower eye: rises cut (threegates 0.9, decision 1.1, question 1.2), min pitch
  18 deg, so frames show the street, the props and the bedroom behind.
- Mr Monopoly: scale 2.2 -> 1.5 (about 2.9 units) and moved behind the middle of
  the plate (>= 8.4 units from every street), so his hat is no longer cropped.
- `lights.js`: toy-photography rig. Warmer, stronger window key (raised ~8 deg),
  lower hemisphere/fill so shadows read, a tighter shadow frustum over the desk
  (about 0.022 u/texel), exposure ~1.0. Softer, warmer CSS vignette.

### Pass 3 — on-board set-pieces, visibility, keep-outs
- `game.js` rewritten: one chunky toy set-piece per beat id (SOLD, PRICE MAKER,
  three labelled fences, a ? block, one network, PRICE vs MR bars, a revenue
  hill, MR = MC, read-the-price, MARKUP, SURPLUS, LOST TRADES, NETWORK, two price
  tags, RULES). They're staged 2-3 tiles ahead on the inner field, dodge decks,
  cards, deeds, the GO arrow, Mr Monopoly and the company placard, and face the
  lens. `GAME.stage` is published and `pov.js` aims the settled gaze at it.
- `app.js`: tokens near the lens were hidden and never shown again (so the
  walking piece and others vanished). Now recomputed every frame with a 2.4 unit
  radius; `pov.js` always restores its own piece. 'question' no longer gathers
  everyone at GO (s09 is an ordinary beat); 'end' (s18) does.
- `pov.js`: lens keep-outs (jail cell at the Jail corner, Mr Monopoly), and
  cross-board moves crane up to 2.6 units over the field.
- Same-tile beats (s11) hop in place; the lens rides the hop.

### Pass 4 — opening, polish, verification
- s01: the opening crane plays on a clear frame; the card is dealt 3.2 s in.
- `game.js`: LOST TRADES reads as a red wedge with three crosses; stages near a
  corner stay clear of the perpendicular street; two-price tags moved off the
  card edge.
- `lights.js`: warmer hemisphere sky in the day moods, so the cream field no
  longer reads blue-grey. 'night' (s06, s10, s13) stays cooler for contrast.
- Tokens within 3.0 units of the lens hide (they were cropped giants at the edge).
- Verified: ArrowRight s01->s18 (walks on every beat but s01; s11 hops),
  reduced motion (everything placed instantly, cards instant), card bounds at
  1280x720 / 1920x1080 / 1440x1080, no console errors from these files.

Measured card bounds (screen fractions, worst case over s01-s18):
16:9 x 0.032-0.968, y 0.126-0.871 (HUD: brand ends 0.09, controls start 0.909);
4:3 x 0.034-0.966, y 0.197-0.802. Body text 62-74 px on the 2048 px face =
17.4-20.7 px at 1280x720, 26-31 px at 1920x1080. All 18 report `fits: true`.

Known: `story.js` CAM pos/look are only read by app.js's no-POV fallback;
`pov.js` frames every beat from the speaker's piece.

### Pass 5 (final) — live-talk timing, plaques, wordmark, desk, HUD, fades
- Timing (`turn.js`, `pieces.js`, `type.js`): walks capped at ~3.5 s; long
  routes stride two tiles a hop (max 8 hops, 0.44-0.8 s each) instead of
  scurrying. The piece sets off 0.9 s into the roll (was: on landing, 1.4 s).
  The card starts lifting 1.0 s before landing (never earlier than 60% of the
  walk, nor before 1.9 s on a roll beat, so the dice are seen) and deals in
  1.3 s (was 1.5). Chase cam: velocity lead and higher lens speed caps keep it
  ~3 units behind a striding piece; composition re-engages once the card lifts.
- `company.js` rewritten: printed case-file plaque in the board's style
  (category band, round emblem, name set large). Text-only cases get a generic
  pictogram (signal bars, TV, music note, gavel, magnifier), no logos. The
  plaque waits for the lens to settle (`POV.debug().settled`), then solves its
  spot against the live camera: in the card-free half, off the game.js
  set-piece's real screen box, away from every piece and the furniture
  (smaller stand, then a lot sign on the ring, as fallbacks), and pops up.
  Probe canvas uses `willReadFrequently`; logo pixels are read once.
  `app.js` shows the set-piece before the plaque.
- `branding.js`: the "EST. 1935" line is gone from the wordmark plate.
- `world.js`: the flat grey sheet on the desk (a 7 x 9.5 graph-paper plane,
  grey-tinted, 1 px rules) is now a thick score pad with ruled sheets, pencil
  totals and a curled top sheet, beside the existing pencil.
- `game.js`: thin posts, legs, rods and poles no longer cast shadows (the
  stray "antenna" marks).
- `deck.css`: brand line and counter get a feathered warm-dark halo and a
  tighter text shadow; the top bar idles at 0.72 opacity (was 0.32).
- `pieces.js` + `app.js` + `pov.js`: pieces near the lens fade (eased, 0.32 s)
  instead of popping: others between 3.2 and 2.4 units, the active piece by
  lens distance. Shared materials are copied per token once; shadows drop
  when faint.
- `pov.js`: hard pitch floor lowered to 5 deg so `POV.options.minPitch` can be
  set lower (default stays 18). Tested at 10: subjects sit mid-frame with less
  near-tile lettering; not enabled (item 7 skipped).

Measured keypress -> card (1920x1080, ~60 fps, page clock):

| Beat | piece sets off | card visible | card settled |
|---|---|---|---|
| s02 (roll, 1 tile) | 0.89 s | 1.96 s | 3.54 s |
| s06 (14 tiles) | 0.60 s | 3.18 s | 4.74 s |
| s12 (11 tiles) | 0.61 s | 3.24 s | 4.85 s |
| s16 (roll, 11 tiles) | 0.91 s | 3.43 s | 5.01 s |
