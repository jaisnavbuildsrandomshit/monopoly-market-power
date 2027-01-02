# Handover to a local chat (2 January 2027)

Read this first, then `plan/M1-review-1.md`, `plan/M2.md`, `plan/M3.md`, `plan/M4.md` and `notes/maker.md`.

## State
- `master` (842e302) is live: https://jaisnavbuildsrandomshit.github.io/monopoly-market-power/play/ . It holds everything from `claude/season`, `season/maker`, `season/rules`, `season/stage`. The other `season/*` branches are history only.
- Released: six new Blender characters, a new interface for three screen shapes, play without a network, eight standoffs in the rules (no switch in the menus yet).
- Work is paused by the owner. Do not start building before the owner says so.

## Next, in this order
1. Character leftovers: Vik's jacket (dark holes at the lapel, torn pocket edges, brown patches by the collar), creases at Lucien's elbows, Brick's armhole, Zara's crest from the side, Odile's first row of hair.
2. M2 every other model: board, buildings, pieces, dice, cards, money, drinks, chairs, wardrobe.
3. M3 speed, plus open interface points (`notes/stage.md`). Never tried on a real phone or graphics card.
4. M4 the rest: finish standoffs (`notes/rules.md`), fairness, music, livelier people, season, online play.

## What the owner asked for
- Blender only, no Meshy. One agent only, no swarm. Short, plain updates.
- Clean, smooth, slightly cartoonish realism in a proper casino; short, fun games; fast; works on phones; stays a browser game.
- Pushing to `master` publishes the live page: ask before each release, never force-push. No pull request unless asked.
- Original work only: no characters, names or signature looks from existing games or films. All characters are adults, fully dressed.

## Setting up
- Game: Node 22, `cd game`, `npm install`, `npm run dev`. Tests `npm test`, types `npm run typecheck`, release build `npm run build` (writes `../play`).
- Characters: Python 3.13 in its own environment, `pip install -r docs/workshop/blender-requirements.txt` (`bpy` is Blender as a library). Clone https://github.com/makehumancommunity/mpfb2 and set `MPFB_DATA` to its `src/mpfb/data`.
  Then in `tools/characters`: `npm install`, `python export.py ruby`, `node pack.mjs ruby`, `node detail.mjs ruby`. The cache is not in git, so the first run is slow.
- The scripts in `tools/`, `maker-tools/` and `checks/` are written for Linux and hold paths of the cloud machine (`/tmp/claude-0/...`, `/home/user/...`, ports 5196 to 5251). Change them before use. The same goes for paths in the plans; the files they name are here under `docs/workshop`, except pictures and measurements, which were not kept.
