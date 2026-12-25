# Notes of builder `stage`

## Where things stand
Package T1 (phones first, one interface) was stopped half way on the lead's word: the six people come first. Last commit c12dc17. Everything type-checks, all test
files green (628 tests before the last style fixes, the touched suites again after them).

## Tools in this folder
- `build.sh` type check + build to `site/`; served on port 5221 (`server.pid`, my process). `commit.sh "sentence"`.
- `shot.sh name size quality [opts] -- steps` = look.cjs into `pics/`. `sheet.py out.png height files...` = pictures side by side.
- `states.cjs size=390x844 name=t [only=a,b] [mode=shot|audit|dump] [flat=1]` = 30 game moments and 7 menus. audit: small targets, small text, off screen, covered.
  Lazy windows need `wait=3500` the first time at 1280x720, or the picture is taken before they are there.
- `play.cjs 390x844` = a whole Quick game on the FLAT board, only by pressing visible buttons (30 s).
- `dump/b-*.json` = computed styles, taken with the NEW HUD and BEFORE the style files are merged: to compare against when merging them.
- Shell: heredocs with template literals are refused by the safety check. Write files with the Write tool.

## Done
- `ui/hud/shape.ts` three shapes (tall, low, desk) + `room`; `three/framing.ts` solves the camera from it (tests/framing.test.ts, 12 screens).
- `styles/tokens.css` shared values, `styles/hud.css` the whole HUD; 312 old HUD selectors taken out of the other sheets. Walnut picture 4 KB (`assets/ui`).
- Name plates (press: all about the player), one menu, road ahead (`ui/hud/ahead.ts`, checked against the engine in 14 whole games), notices one at a time.
- `ui/hud/floor.ts`: one voice at a time (panel > banner > tip > question > notice > hint). Tips point at what they mean (`usePointAt.ts`).
- Subtitles (wheel, trick, skill) stand low, off the faces. Skill medal and cards can be read at any time.

## Open in T1
1. Not checked: a whole game in 3D (tools/checks/play.cjs ran into the 150 s limit, no verdict), 360x640 and 768x1024 beyond the resting view, medium quality beyond a few moments,
   online play, two people on one device, a real phone (notch, turning it, lock screen).
2. Part 3 not begun: tile lettering for small screens, light on the board, owner marks by shape on the board. The lamp glares on the near tiles in steep views (clearcoat in Board.tsx).
3. Court on an upright phone: the cage around your own seat fills the picture and hides Brick's face.
4. While buying or bidding, and while the wheel spins, heads are cut off at the top (camera leans to the tile). The tile panel and the jet's sheet cover the board on phones.
5. Merging app.css, portraits.css, noir.css into one source per part (compare with `dump/`).
6. Under 44 px: wheel chip on desk and sideways (38, 34), tile buttons of the flat map (36), small buttons in Manage (38), codex rows (42), menu entries on the title (40), Close in the
   player window (40). Under 12 px: names in the Meet strip (11.5), numbers on the flat map sideways (10).
7. Focus: side panels do not take or give back the focus yet; the trick and skill sheets do not give it back. Contrast of the new colours not measured.
8. No pull-to-refresh / double-tap / back-swipe guards yet (only no text selection on the HUD).

## Files of `rules` touched (small)
`ui/Skills.tsx`, `ui/Tricks.tsx`, `ui/Coach.tsx` (floor, pointing, readable any time), `ui/flat.css`; `tools/checks/shot.cjs` lost its `cam` option.
