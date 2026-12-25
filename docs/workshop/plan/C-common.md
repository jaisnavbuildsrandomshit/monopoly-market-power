# Rebuilding the six people: what both builders need to know

Binding: `docs/superpowers/specs/2026-12-25-people-art-bible.md` in your working copy. Read it twice. The owner's words: "Make the models of the characters 100x better". This is the most important thing in the project right now.

## The workshop
- Blender 5.3.1 as a Python module: `$S/b3d/env/bin/python` (numpy, scipy, Pillow inside). Base data (CC0): `/home/user/makehumancommunity/mpfb2/src/mpfb/data` (found by `human.py` by itself).
- `tools/characters/` builds a person: `cast.py` (the six as numbers), `human.py`/`pose.py` (body, seated pose, weights), `sculpt.py`/`face.py` (head, face shapes, eyes, teeth), `skin.py` (painted skin), `hair.py`, `outfits.py`/`cloth.py`/`parts.py` (clothes),
  `rigged.py`, `export.py` (puts it together, bakes shade, writes `.cache/export/<name>.glb` + textures and `rigs.json`), `pack.mjs` (compresses, textures into the game), `detail.mjs` (full, lite, mini), `anchors.py` (`fit.json` for hats and glasses).
  I ran it today: `export.py ruby` takes 58 s and works. `node_modules` for the .mjs files are installed in your copy.
- You may rewrite as much of it as you like. Nobody needs the old look. Keep the game's contract (see the bible) or change both sides of it together.
- Rendering: Cycles on the CPU with few samples and the built-in denoiser is quick at 512 to 768 pixels (`bpy.context.scene.cycles`); EEVEE needs graphics hardware and does not run here. Make yourself ONE script that renders a person as a sheet: clay front, three-quarter, side, back;
  painted front and three-quarter under a warm key, cool fill and coloured rim; the face at 140 pixels as seen across the table; and the face shapes. Use it after every change. One render at a time per builder, the other one renders too (4 cores).
- In the game: `game/people.html` with the dev or preview server and `tools/checks/people.cjs`, `portraits.cjs` show people alone; `$S/tools/look.cjs` and `$S/art/scripts/cam.cjs` show them at the table; "Meet the players" shows them on the stage. The queue `$S/tools/slot.sh` is for browsers.

## How to get real quality out of code
- Design with numbers you can check: put landmarks on the head (eye corners, lids at five points, nose, mouth, jaw, cheek, brow, ears), write down where the design wants them, and warp the base mesh smoothly onto them (radial basis or Laplacian), then smooth, then sculpt forms with soft brushes. Measure the result against the bible.
- Work from big to small and judge every stage as a still picture: silhouette black on white first, clay second, colour last. If the clay is not appealing, no texture will save it.
- Put detail into high-resolution sculpts (subdivision, displacement, Blender's cloth solver) and bake it down: normal, ambient occlusion, curvature, thickness. Baked shade is what makes things sit together, on Low as well.
- Look at every picture as a stranger would: what is odd first? Compare with the last version side by side. Keep the better one. Change one thing at a time. Do not stop at "better than before"; stop when you would put it on the box.
- Write what works into NOTES.md, so that person two to six go quickly.

## Order
1. **The pilot: Ruby and Brick.** Each builder brings their half of these two to the finished standard, commits, and reports with pictures (old and new side by side, same camera: close up, across the table, on the stage). Stop there: I look at both halves together before anything is copied to the others.
2. The other four, one after the other, each reported with one sheet.
3. Everything that shows the old people: portraits, title picture, shared-link picture, icons of outfits, `fit.json`, standing figures on the board.
Commit small; assets (`game/src/assets/characters`) only when a person is really better than the committed one. Scratch renders stay out of the repository.
