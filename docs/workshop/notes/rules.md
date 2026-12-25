# rules: notes (package R1, standoffs), PAUSED on 25 Dec about 11:55 UTC
Paused by the lead: the character models come first. Everything is committed on `season/rules`; type check clean, 628 tests green.
Standoffs are NOT switched on anywhere a player can start a game, so the branch behaves as before for players.

## What works (committed)
- Rules: `engine/standoffGames.ts` (eight games: pot fund guess undercut crowd band deal tab; each has rule, choices, pay, tell, nice, habit, concept, min),
  `engine/standoffMind.ts` (one way of thinking for all games: habit + promises weighed by trust -> expected worth -> softmax, five temperaments),
  `engine/standoffs.ts` (deal, first game always has two cards, unitFor 30, 50, 60, 70 ... 100, words, trust). Codex: six new entries. `tests/standoffs.test.ts`: 48 tests.
- Clock: `store/standoffBeats.ts` (BELL, HUSH, FLIP, VERDICT, beatOf, turnedNow, brokeWord). `director.ts` takes its lengths from there. Everything must read this, no timeouts.
- Talk: `store/standoffTalk.ts` (promises at the bell, a rival's answer to yours), driven by `useTalk` in `ui/Standoff.tsx` through `say()`.
- UI: `ui/Standoff.tsx` + `styles/standoff.css` + `ui/standoffMarks.ts` (pictures as paths, for SVG and later for canvas): sheet, keys 1-5, promise line, waiting line,
  bell banner, result banner (4 s, goes at a tap or the next event), dark edges (`.st-hush`).
- Wired: `Decisions.tsx` (with PassGate, own seat also online), `ActionBar.tsx` (status lines, waiting line), `Hud.tsx` (`<StandoffShow />`), `CameraRig.tsx` (`SAT_BACK`, `meeting`),
  `gameStore.ts` (no codex notice for the idea the result has just explained). `Modal` moved to `ui/modals/Modal.tsx`.

## Seen in pictures
- Good: sheet at 1280x720 and 844x390 (faces above it), result at 1280x720. In `rules/pics`: d2-sheet, d2-turn, l2-sheet.
- 360x640: sheet fits, but the picture (p1-*) is from BEFORE the last fixes (record overlap, long promise words, dice hint over the result). Look again.
- NEVER seen yet: the bell banner (the picture came too late every time), the promise line opened, 2 and 3 seats, PassGate, still motion, flat board, 390x844, medium and high.

## Missing, in this order
1. `three/StandoffCards.tsx` in `Stage.tsx`. Idea: cards stand in the band between wheel and tiles (radius about 12 world units, one in front of each player): free of cups, deeds, money
   and hands, and in the picture on a phone too. Slide out as `pending.picks` fills, back to the viewer; flip on `turnedNow`; winners glow, losers slump; leave after the event. One shared back texture.
   The last pick clears `pending` at once, so keep the table yourself and take the last card from the `reveal` event.
2. `three/characters/standoffActs.ts` + the two cases in `Characters.tsx` (poll `beatOf`, `feel`/`react`, `actorLook`; `keen = 1` during bell and reveal).
3. Sound: at most three new names in `sfx.ts` (bell, flip); in `AudioDirector.tsx` play the flip when `turnedNow` goes up.
4. Into the game: `standoffs: true` in `Meet.tsx`, toggle in `Title.tsx` (with `draft`), `net/online.ts` start, new `PEER_PREFIX`, Coach tip, Help step, "card is down" sign on
   `PlayerCards.tsx` (`cardDown` is exported and still unused), `tools/checks/play.cjs` and `online.cjs` answer PICK.
5. Online: the host sends every pick to the guests in the state; hide others' picks (and sealed bids) per guest.
6. Tests for `standoffBeats`, `standoffTalk`, `toChoose`; an old save loads. Then play everything on the "Done when" list.

## Numbers
- Quick, 4 seats, rents median/q75/q90: r2 20/60/331, r5 50/269/478, r8 44/209/546, r11 59/290/817. Median cash 1446, 613, 531, 439.
- 800 games per habit: a fixed habit in standoffs moves the share of wins by at most 4 points at 4 seats; with 2 seats "always greedy" gains about 9 and "always kind" loses about 14.
- For R2: bankruptcies of seat 0 went 16.6 -> 20.1 % with standoffs on (a standoff replaces a spin of the wheel). Piggy wins only about 20 %, with and without.
- A promise is broken in 12 to 74 % of hands, depending on the game and the seats.

## Tools
- `build.sh` (type check + build to `rules/site`), `st.sh <stand.cjs args>` (pictures of a standoff), `commit.sh "message"`, `sim/` (`node build.mjs x.ts dist/x.mjs`: games, hands, lean, fixed, rents).
- Server: stopped. Start again: in `wt/rules/game`, `node_modules/.bin/vite preview --outDir $S/rules/site --port 5211 --strictPort`.
- Run at most two browsers at once and use early marks (`at:standoff:0.35`): the machine draws a few frames a second, and later marks are missed.
